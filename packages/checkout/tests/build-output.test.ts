// @vitest-environment node
// esbuild (used by tsup) cannot run inside jsdom: its TextEncoder/Uint8Array
// realm check fails there, so this build test runs in the node environment.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { type Options, build } from "tsup";
import { afterAll, describe, expect, it } from "vitest";
import tsupConfig from "../tsup.config.js";

const outDir = mkdtempSync(join(os.tmpdir(), "wompikit-checkout-build-"));

afterAll(() => {
  rmSync(outDir, { recursive: true, force: true });
});

/**
 * Regression test for the `"use client"` banner: enabling tsup's `treeshake`
 * makes esbuild drop the directive ("Module level directives cause errors when
 * bundled ... was ignored"), which breaks importing the package from a Next.js
 * Server Component. This test builds the real tsup config and asserts the
 * directive survives in both published formats.
 */
describe("@wompikit/checkout build output", () => {
  it('keeps the "use client" directive at the top of the ESM and CJS bundles', async () => {
    await build({
      ...(tsupConfig as Options),
      outDir,
      dts: false,
      sourcemap: false,
      clean: true,
      silent: true,
    });

    const esm = readFileSync(join(outDir, "index.js"), "utf8");
    const cjs = readFileSync(join(outDir, "index.cjs"), "utf8");

    expect(esm.startsWith('"use client";')).toBe(true);
    expect(cjs.startsWith('"use client";')).toBe(true);
  }, 60_000);
});
