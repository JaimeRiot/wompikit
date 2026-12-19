---

title: Contributing Guide
description: How to contribute to the WompiKit project, submit Pull Requests, and report issues.
---

Thank you for your interest in making WompiKit the best payment platform for Central America!

## Workflow

1. **Fork the repository** on GitHub: [https://github.com/JaimeRiot/wompikit](https://github.com/JaimeRiot/wompikit).
2. **Clone your fork**:

   ```bash
   git clone https://github.com/your-username/wompikit.git
   cd wompikit
   ```
3. **Install dependencies**:

   ```bash
   pnpm install
   ```
4. **Create a descriptive feature branch**:

   ```bash
   git checkout -b feat/my-improvement
   ```
5. **Run quality verification**:

   ```bash
   pnpm run lint
   pnpm run typecheck
   pnpm run test
   ```
6. **Add a Changeset** if publishing changes:

   ```bash
   pnpm run changeset
   ```
7. **Submit a Pull Request** describing your changes and tests.

## Release Process

Releases are published with [Changesets](https://github.com/changesets/changesets) from the `Release` workflow (`.github/workflows/release.yml`), which runs on every push to `main`:

1. If there are pending changesets, `changesets/action` opens (or updates) a PR titled **`chore(release): version packages`** with the version bumps and changelogs.
2. Once that PR is merged, the workflow runs again and executes `changeset publish` to publish the packages to npm.

The workflow already declares the permissions it needs (the default `GITHUB_TOKEN` is read-only):

```yaml
permissions:
  contents: write # push the version branch
  pull-requests: write # create and update the version PR
```

### Manual GitHub configuration (one-time)

This cannot be versioned in the repository: a maintainer must apply it under **Settings → Actions → General**.

1. **Workflow permissions → "Read and write permissions"** (recommended), then **Save**. The `permissions:` block in the YAML already overrides the repository default for the `Release` workflow, but while the default stays read-only any future workflow that does not declare permissions will inherit that limit.
2. **Check "Allow GitHub Actions to create and approve pull requests"** (required). Without this toggle, `changesets/action` fails with `Resource not accessible by integration` (403) when listing or creating the version PR, even if the YAML declares `pull-requests: write`.
3. **Add the `NPM_TOKEN` secret** (required to publish) under **Settings → Secrets and variables → Actions → New repository secret**: name `NPM_TOKEN`, value an npm token with publish rights (npm → Access Tokens → Generate New Token; the _Automation_ type avoids the OTP prompt in CI). Without it, `changeset publish` fails with `401 Unauthorized`.

:::caution
Items 2 and 3 cannot be solved from the repository: they are toggles and secrets in the GitHub and npm configuration. All three belong to the upstream repository; you do not need any of them in a fork.
:::

### How to verify

1. Push to `main` (or merge any PR that leaves a pending changeset).
2. Open **Actions → Release**: the run must finish green and open a PR titled `chore(release): version packages`.
3. Merge that PR: the workflow runs again and publishes the new versions to npm using `NPM_TOKEN`.
4. If the run fails:
   - `Resource not accessible by integration` (403) when listing or creating PRs → item 2 is missing.
   - `401 Unauthorized` when publishing → `NPM_TOKEN` is missing or lacks publish rights (item 3).
