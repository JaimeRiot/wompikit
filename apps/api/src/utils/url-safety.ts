import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * SSRF protection for tenant-supplied webhook URLs.
 *
 * A tenant can register an arbitrary URL that the API will POST to on every
 * ingested event. Without validation that turns the API into an SSRF proxy
 * (cloud IMDS at 169.254.169.254, internal services on 127.0.0.0/8 or
 * 10.0.0.0/8, file://, gopher://, ...).
 *
 * Rules enforced here:
 * - only `https:` (blocks `file:`, `gopher:`, `http:` and friends)
 * - no embedded credentials
 * - literal IPs in private / loopback / link-local / reserved ranges are rejected
 * - hostnames are resolved (all records) and rejected if ANY answer is private
 *
 * DNS rebinding note: the hostname is resolved again right before every
 * delivery (see routes/webhooks.ts), so a record that flips to a private
 * address after registration is still rejected at delivery time. Fully
 * pinning the resolved IP would require a custom fetch dispatcher; re-checking
 * at delivery time is the pragmatic mitigation available with global fetch.
 */

export type HostResolver = (hostname: string) => Promise<string[]>;

const defaultResolver: HostResolver = async (hostname) => {
  const records = await lookup(hostname, { all: true, verbatim: true });
  return records.map((record) => record.address);
};

export class UnsafeWebhookUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeWebhookUrlError";
  }
}

const MAX_URL_LENGTH = 2048;

function isPrivateIpv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4) return true;
  const [a = 0, b = 0] = parts;
  if (parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;

  if (a === 0) return true; // 0.0.0.0/8 (includes 0.0.0.0)
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local (IMDS)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 192 && b === 0) return true; // 192.0.0.0/24 IETF + 192.0.2.0/24 TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a === 198 && b === 51) return true; // 198.51.100.0/24 TEST-NET-2
  if (a === 203 && b === 0) return true; // 203.0.113.0/24 TEST-NET-3
  if (a >= 224) return true; // multicast (224/4) and reserved (240/4)
  return false;
}

/** Parses any valid IPv6 literal into its 16 bytes (null when malformed). */
function parseIpv6ToBytes(address: string): number[] | null {
  const addr = (address.toLowerCase().split("%")[0] ?? "").trim();
  const halves = addr.split("::");
  if (halves.length > 2) return null;

  const parseGroups = (part: string): number[] | null => {
    if (part === "") return [];
    const bytes: number[] = [];
    for (const group of part.split(":")) {
      if (group.includes(".")) {
        // Embedded IPv4 (e.g. ::ffff:127.0.0.1)
        const octets = group.split(".").map(Number);
        if (
          octets.length !== 4 ||
          octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)
        ) {
          return null;
        }
        bytes.push(...octets);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
        const value = Number.parseInt(group, 16);
        bytes.push((value >> 8) & 0xff, value & 0xff);
      }
    }
    return bytes;
  };

  const head = parseGroups(halves[0] ?? "");
  if (!head) return null;

  if (halves.length === 1) {
    return head.length === 16 ? head : null;
  }

  const tail = parseGroups(halves[1] ?? "");
  if (!tail) return null;
  const missing = 16 - head.length - tail.length;
  if (missing < 0) return null;
  return [...head, ...new Array<number>(missing).fill(0), ...tail];
}

function isPrivateIpv6(address: string): boolean {
  const bytes = parseIpv6ToBytes(address);
  if (!bytes) return true; // malformed IPv6 -> reject

  const allZero = bytes.every((byte) => byte === 0);
  if (allZero) return true; // :: unspecified
  if (bytes.slice(0, 15).every((byte) => byte === 0) && bytes[15] === 1) return true; // ::1

  if ((bytes[0] ?? 0) === 0xff) return true; // ff00::/8 multicast
  if (((bytes[0] ?? 0) & 0xfe) === 0xfc) return true; // fc00::/7 unique local
  if ((bytes[0] ?? 0) === 0xfe && ((bytes[1] ?? 0) & 0xc0) === 0x80) return true; // fe80::/10

  const lastFour = bytes.slice(12).join(".");
  const firstTwelveZero = bytes.slice(0, 12).every((byte) => byte === 0);
  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (deprecated, ::a.b.c.d)
  if (firstTwelveZero) return isPrivateIpv4(lastFour);
  const mappedPrefix = bytes.slice(0, 10).every((byte) => byte === 0);
  if (mappedPrefix && bytes[10] === 0xff && bytes[11] === 0xff) return isPrivateIpv4(lastFour);
  // NAT64 well-known prefix 64:ff9b::/96
  const nat64 = bytes[0] === 0x00 && bytes[1] === 0x64 && bytes[2] === 0xff && bytes[3] === 0x9b;
  if (nat64 && bytes.slice(4, 12).every((byte) => byte === 0)) return isPrivateIpv4(lastFour);

  return false;
}

/**
 * Returns true when the given IP literal is private, loopback, link-local,
 * reserved or otherwise not a valid public destination. Non-IP inputs are
 * treated as unsafe (callers must resolve hostnames first).
 */
export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return isPrivateIpv4(address);
  if (version === 6) return isPrivateIpv6(address);
  return true;
}

/**
 * Validates a tenant webhook URL and returns the parsed URL.
 * Throws UnsafeWebhookUrlError when the URL is not a public https endpoint.
 */
export async function assertSafeWebhookUrl(
  rawUrl: string,
  resolve: HostResolver = defaultResolver
): Promise<URL> {
  if (rawUrl.length > MAX_URL_LENGTH) {
    throw new UnsafeWebhookUrlError("Webhook URL is too long");
  }

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new UnsafeWebhookUrlError("Webhook URL is not a valid URL");
  }

  if (url.protocol !== "https:") {
    throw new UnsafeWebhookUrlError("Only https:// webhook URLs are allowed");
  }
  if (url.username || url.password) {
    throw new UnsafeWebhookUrlError("Webhook URLs must not contain credentials");
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!hostname) {
    throw new UnsafeWebhookUrlError("Webhook URL must include a hostname");
  }
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new UnsafeWebhookUrlError("Webhook URL must target a public host");
  }

  // Literal IPs do not need DNS resolution.
  if (isIP(hostname)) {
    if (isPrivateAddress(hostname)) {
      throw new UnsafeWebhookUrlError(
        "Webhook URL must not target a private, loopback or link-local address"
      );
    }
    return url;
  }

  let addresses: string[];
  try {
    addresses = await resolve(hostname);
  } catch {
    throw new UnsafeWebhookUrlError("Webhook host could not be resolved");
  }

  if (addresses.length === 0) {
    throw new UnsafeWebhookUrlError("Webhook host could not be resolved");
  }
  for (const address of addresses) {
    if (isPrivateAddress(address)) {
      throw new UnsafeWebhookUrlError(
        "Webhook URL must not resolve to a private, loopback or link-local address"
      );
    }
  }

  return url;
}
