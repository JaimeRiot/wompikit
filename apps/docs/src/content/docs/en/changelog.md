---

title: Changelog
description: Version release history and notable changes in WompiKit.
---

All notable changes to this project will be documented in this file following [Keep a Changelog](https://keepachangelog.com/) and [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-09-16

### Added

- **`@wompikit/types`**: Exhaustive types for the public Wompi SV OpenAPI spec (48 HTTP calls to the API, 50 public SDK methods).
- **`@wompikit/core`**: Robust HTTP client with OAuth2 Single-Flight Mutex, automated exponential retries, and a client-side `Idempotency-Key` header (Wompi implements no server-side idempotency).
- **`@wompikit/webhooks`**: Cryptographic webhook signature validator with `timingSafeEqual`, 300s replay attack defense, and discriminated event parser.
- **`@wompikit/cli`**: CLI tooling with system diagnostics (`doctor`), local webhook listener (`listen`), and test event simulation (`test webhook`).
- **`create-wompikit`**: Interactive project generator with Next.js, Express, and Node script templates.
- **`apps/docs`**: Bilingual documentation site built with Astro Starlight.
