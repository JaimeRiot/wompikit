---

## "@wompikit/cli": patch

`wompikit --version` now reads the version from `package.json` at runtime instead of a hardcoded `0.1.0` literal (it was already stale: the package is on 0.1.1). The CLI test asserts the value against `package.json` so the two can no longer drift.
