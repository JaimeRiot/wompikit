import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const START_MARKER = "<!-- SPONSORS:START -->";
const END_MARKER = "<!-- SPONSORS:END -->";
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

// Sponsorship requires read:user for tier fields; public sponsors never need it.
const TIER_QUERY = `query($login: String!, $cursor: String) {
  user(login: $login) {
    sponsorshipsAsMaintainer(first: 100, after: $cursor, activeOnly: true, includePrivate: false) {
      nodes {
        privacyLevel
        tier { name monthlyPriceInCents isOneTime }
        sponsorEntity {
          __typename
          ... on User { login name url avatarUrl }
          ... on Organization { login name url avatarUrl }
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

// Works with the default GITHUB_TOKEN; User.sponsors exposes public sponsors only.
const PUBLIC_QUERY = `query($login: String!, $cursor: String) {
  user(login: $login) {
    sponsors(first: 100, after: $cursor, orderBy: {field: RELEVANCE, direction: DESC}) {
      nodes {
        __typename
        ... on User { login name url avatarUrl }
        ... on Organization { login name url avatarUrl }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Only accept known GitHub HTTPS hosts to prevent HTML/script injection via API data. */
function safeHttpsUrl(raw, allowedHosts) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || !allowedHosts.includes(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

function normalizeEntity(entity) {
  if (!entity || typeof entity.login !== "string") return null;
  if (!/^[\w-]{1,39}$/.test(entity.login)) return null;

  const profile =
    safeHttpsUrl(entity.url, ["github.com"])?.href ?? `https://github.com/${entity.login}`;
  const avatarUrl = safeHttpsUrl(entity.avatarUrl, ["avatars.githubusercontent.com", "github.com"]);
  if (!avatarUrl) return null;
  avatarUrl.searchParams.set("size", "128");

  return {
    login: entity.login,
    url: profile,
    avatar: avatarUrl.href,
    name: String(entity.name || entity.login),
  };
}

async function graphql(token, query, variables) {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "wompikit-sponsors-bot",
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) {
    throw new Error(`GitHub GraphQL HTTP ${response.status}`);
  }
  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(payload.errors.map((e) => e.message).join("; "));
  }
  return payload.data;
}

async function collectFromPublicSponsors(token, login) {
  const items = [];
  let cursor = null;
  do {
    const data = await graphql(token, PUBLIC_QUERY, { login, cursor });
    const connection = data?.user?.sponsors;
    if (!connection) throw new Error("Usuario no encontrado en GitHub");
    for (const node of connection.nodes) {
      const item = normalizeEntity(node);
      if (item) items.push(item);
    }
    cursor = connection.pageInfo.hasNextPage ? connection.pageInfo.endCursor : null;
  } while (cursor && items.length < 500);
  items.sort((a, b) => a.login.localeCompare(b.login));
  return [{ label: null, items }];
}

async function collectByTier(token, login) {
  const groups = new Map();
  const seen = new Set();
  let cursor = null;
  do {
    const data = await graphql(token, TIER_QUERY, { login, cursor });
    const connection = data?.user?.sponsorshipsAsMaintainer;
    if (!connection) throw new Error("No se pudieron leer los patrocinios");
    for (const edge of connection.nodes) {
      // Hard privacy gate: never publish anything that is not explicitly PUBLIC.
      if (edge.privacyLevel !== "PUBLIC") continue;
      const item = normalizeEntity(edge.sponsorEntity);
      if (!item || seen.has(item.login)) continue;
      seen.add(item.login);
      const tierName = edge.tier?.isOneTime ? "Apoyo puntual" : edge.tier?.name || "Otros niveles";
      const price = Number(edge.tier?.monthlyPriceInCents) || 0;
      if (!groups.has(tierName)) groups.set(tierName, { price, items: [] });
      groups.get(tierName).items.push(item);
    }
    cursor = connection.pageInfo.hasNextPage ? connection.pageInfo.endCursor : null;
  } while (cursor && seen.size < 500);

  return [...groups.entries()]
    .sort((a, b) => b[1].price - a[1].price || a[0].localeCompare(b[0]))
    .map(([label, group]) => ({
      label,
      items: group.items.sort((a, b) => a.login.localeCompare(b.login)),
    }));
}

export function renderSponsorsBlock(groups, login) {
  const sponsorsUrl = `https://github.com/sponsors/${login}`;
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  if (total === 0) {
    return [
      START_MARKER,
      `_Aún no hay patrocinios públicos activos. Sé la primera persona en apoyar el proyecto en [GitHub Sponsors](${sponsorsUrl})._`,
      END_MARKER,
    ].join("\n");
  }

  const lines = [START_MARKER, `**${total} patrocinadores públicos apoyando a WompiKit.**`];
  for (const group of groups) {
    if (group.label) lines.push(`#### ${escapeHtml(group.label)}`);
    // Plain links (no "@") avoid sending unsolicited GitHub notifications to sponsors.
    const avatars = group.items
      .map(
        (item) =>
          `<a href="${escapeHtml(item.url)}" title="${escapeHtml(item.name)} (${escapeHtml(item.login)})"><img src="${escapeHtml(item.avatar)}" width="64" height="64" alt="${escapeHtml(item.login)}" /></a>`
      )
      .join(" ");
    lines.push(`<p align="left">${avatars}</p>`);
  }
  lines.push(END_MARKER);
  return lines.join("\n");
}

export function updateReadmeContent(markdown, block) {
  const pattern = new RegExp(
    `${START_MARKER.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\s\\S]*?${END_MARKER.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`
  );
  if (!pattern.test(markdown)) {
    throw new Error(`README.md no contiene las marcas ${START_MARKER} / ${END_MARKER}`);
  }
  return markdown.replace(pattern, block);
}

async function main() {
  const readmePath = process.env.README_PATH || resolve(REPO_ROOT, "README.md");
  const login = process.env.SPONSORS_LOGIN || "JaimeRiot";
  const sponsorsToken = process.env.SPONSORS_TOKEN?.trim();
  const publicToken = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim();

  let groups = null;
  if (sponsorsToken) {
    try {
      groups = await collectByTier(sponsorsToken, login);
    } catch (error) {
      console.warn(`[sponsors] No se pudieron leer niveles con SPONSORS_TOKEN: ${error.message}`);
    }
  }

  const token = publicToken || sponsorsToken;
  if (!groups && token) {
    try {
      groups = await collectFromPublicSponsors(token, login);
    } catch (error) {
      console.warn(`[sponsors] No se pudieron leer sponsors públicos: ${error.message}`);
    }
  }

  if (!groups) {
    console.log("[sponsors] Sin token disponible o API inaccesible; README.md sin cambios.");
    return;
  }

  const current = readFileSync(readmePath, "utf8");
  const next = updateReadmeContent(current, renderSponsorsBlock(groups, login));
  if (next === current) {
    console.log("[sponsors] Listado ya está actualizado.");
    return;
  }
  writeFileSync(readmePath, next);
  console.log("[sponsors] README.md actualizado correctamente.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    // Never break CI schedules because of a transient API error.
    console.warn(`[sponsors] Error no fatal: ${error.message}`);
  });
}
