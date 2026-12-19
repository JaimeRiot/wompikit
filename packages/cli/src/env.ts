import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Parses the contents of a `.env` file into key/value pairs.
 *
 * Supports blank lines, `#` comments, an optional `export ` prefix and single
 * or double quoted values. It never throws on malformed lines: they are
 * ignored so a stray line cannot prevent the CLI from running.
 */
export function parseEnv(content: string): Record<string, string> {
  const result: Record<string, string> = {};

  for (const rawLine of content.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("export ")) line = line.slice("export ".length).trim();

    const separator = line.indexOf("=");
    if (separator <= 0) continue;

    const key = line.slice(0, separator).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = line.slice(separator + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    } else {
      const commentIndex = value.indexOf(" #");
      if (commentIndex !== -1) value = value.slice(0, commentIndex).trim();
    }

    result[key] = value;
  }

  return result;
}

/**
 * Reads a `.env` file if it exists. Missing files yield an empty object.
 */
export function readEnvFile(filePath: string): Record<string, string> {
  if (!existsSync(filePath)) return {};
  return parseEnv(readFileSync(filePath, "utf8"));
}

/**
 * Returns a single variable from the process environment or, when absent, from
 * a `.env` file in `cwd`. Real environment variables always win over the file.
 */
export function getEnvValue(
  name: string,
  options: { cwd?: string | undefined; env?: Record<string, string | undefined> | undefined } = {}
): string | undefined {
  const env = options.env ?? process.env;
  const fromEnv = env[name];
  if (fromEnv !== undefined && fromEnv !== "") return fromEnv;

  const fileEnv = readEnvFile(resolve(options.cwd ?? process.cwd(), ".env"));
  const fromFile = fileEnv[name];
  return fromFile !== undefined && fromFile !== "" ? fromFile : undefined;
}
