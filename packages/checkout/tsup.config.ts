import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  sourcemap: true,
  // NOTE: do NOT enable `treeshake: true` here. esbuild drops the
  // `"use client"` banner below when tree shaking is on ("Module level
  // directives cause errors when bundled ... was ignored"), which breaks
  // importing this package from a Next.js Server Component. `@wompikit/react`
  // ships the same banner without tree shaking.
  target: "es2022",
  banner: {
    js: '"use client";',
  },
  external: ["react", "react-dom", "@wompikit/core", "@wompikit/react", "@wompikit/types"],
});
