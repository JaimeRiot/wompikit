---

## "@wompikit/checkout": patch

Restore the `"use client"` directive in the published bundles. `treeshake: true` made esbuild drop the banner ("Module level directives cause errors when bundled ... was ignored"), so importing `@wompikit/checkout` from a Next.js Server Component failed. Tree shaking is no longer enabled for this entry (matching `@wompikit/react`) and a regression test now builds the real tsup config and asserts the directive is the first line of both `dist/index.js` and `dist/index.cjs`.
