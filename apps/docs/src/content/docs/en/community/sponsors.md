---

title: Sponsor WompiKit
description: How to sponsor WompiKit maintenance on GitHub Sponsors and how sponsors are publicly recognized.
---

WompiKit is maintained as an MIT-licensed community project. If the SDK, checkout components, the Integration Lab SV emulator or the guides are useful to you, you can fund maintenance on **[GitHub Sponsors](https://github.com/sponsors/JaimeRiot)**.

Sponsoring is voluntary. It does not change the MIT license, grant exclusive access or control the project roadmap.

## Ways to contribute financially

On GitHub Sponsors you can choose:

- **Monthly recurring sponsorship** or a **one-time payment**, depending on the tiers configured by the maintainer.
- A **custom amount**, where the tier allows it.
- **Public or private visibility** for each sponsorship, at no extra cost.

## How sponsors are recognized

### 1. Official GitHub "Sponsor" badge (automatic)

Every sponsor receives GitHub's **Sponsor** badge. It appears on your GitHub profile and next to your comments in issues and pull requests of the repositories you sponsor, with no extra setup from the project.

### 2. Sponsors list in the README (automated)

The [repository README](https://github.com/JaimeRiot/wompikit#patrocinadores) shows:

- The public **sponsor count** badge at the top.
- **Avatars linked to GitHub** of active public sponsors, grouped by tier when tier data is available.
- Scheduled updates via GitHub Actions, opening an update pull request only when the list changes.

The list reflects **active sponsorships**: if a sponsorship ends, it is removed on the next sync. Past recognition remains visible in git history.

### 3. Optional manual recognition

If you contribute through another channel or want a custom link (such as your company or personal website), let us know in an issue. We only publish the name and link you approve.

### 4. Recognition at project milestones

On major releases or community announcements we may thank sponsors as a group, citing only public sponsorships.

## Privacy: what is and isn't published

| Data                               | Shown in the README?                              |
| ---------------------------------- | ------------------------------------------------- |
| GitHub handle and avatar           | Only for **public** sponsorships                  |
| Link to your GitHub profile        | Only for **public** sponsorships                  |
| Organization name                  | Only when sponsoring as a **public organization** |
| Exact amount or billing tier price | **No** — at most optional tier grouping           |
| Email address or billing details   | **Never**                                         |
| **Private** sponsorships           | **Never**                                         |

The updater script only queries public sponsorships (`privacyLevel: PUBLIC` and `includePrivate: false`) and filters results again before writing. If you want to keep sponsoring without appearing in the list, set your sponsorship visibility to **Private** in GitHub Sponsors settings; your entry is removed on the next sync.

## What your sponsorship supports

- Tracking changes to the Wompi El Salvador API and fixing integration bugs.
- Maintaining unit/integration tests and the local **Integration Lab SV** emulator.
- Maintaining the published npm packages, React components and checkout UI.
- Keeping Spanish and English documentation up to date.

## Maintainer note on automation

- `.github/FUNDING.yml` enables the **Sponsor** button on GitHub.
- `.github/workflows/sponsors.yml` runs `.github/scripts/update-sponsors.mjs` daily and on demand (`workflow_dispatch`).
- The default `GITHUB_TOKEN` fetches basic public sponsors (`login`, avatar, profile). An optional `SPONSORS_TOKEN` secret with GitHub Sponsors `read:user` scope enables tier grouping; the script never exposes private sponsorships and exits cleanly if no token is available.
