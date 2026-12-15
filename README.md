# Kiorly Migration Hub

Independent shared platform service for universal, authorized data migration onto Kiorly for Business products.

**Not owned by Clinic, Pharmacy, Lab, Radiology, Dental, Nursing, or Marketplace.**

## Architecture

- `@kiorly/migration-core` — pure lifecycle, mapping, validation, cutover, connectors
- `@kiorly/migration-execution-router` — intelligent execution method selection + regional routing stub
- `@kiorly/migration-target-adapter-sdk` — product adapters (incl. synthetic 7th product)
- `@kiorly/migration-execution-provider-sdk` — browser / agent / RPA providers
- `@kiorly/migration-country-policy-sdk` — fail-closed country packs + residency helpers
- `@kiorly/migration-cloud-browser-rpa` — ephemeral browser session model + mock executor (no Playwright launch)
- `@kiorly/migration-intelligence` — non-authoritative mapping / prompt-injection stubs
- `@kiorly/migration-agent-protocol` — OS-agnostic enrollment + capability negotiation
- `@kiorly/migration-connectors-database` — read-only DB connector plan stubs
- `@kiorly/migration-connectors-backup` — quarantine restore-in-isolation stubs
- `@kiorly/migration-connector-studio` — connector draft schema + validate-only + AI factory stub
- `@kiorly/migration-switch-program` — Switch quotation + compatibility/cost estimate stubs
- `@kiorly/migration-ops-analytics` — operational analytics event names registry
- `@kiorly/migration-i18n-catalogue` — en + ar UI message catalogue stub
- `@kiorly/migration-deployment-profiles` — enterprise deployment profile manifests
- `apps/migration-api` — independent API + Hub-owned Prisma schema
- `apps/browser-execution-worker` — Wave 2 HTTP worker (`POST /sessions`, `GET /health`)
- `apps/portable-migration-agent` — temporary packaging profile (not zero-install)
- `deployment/profiles/` — dev / kx-test / pilot (SCAFFOLD); prod EXTERNAL_BLOCKED

See `docs/adr/ADR-211-independent-migration-hub.md` (supersedes Clinic ADR-210 ownership).

## Commands

```bash
npm install
npm run test:unit
npm run test:architecture
npm run start:browser-worker
```

## Status

Waves 0–9 foundations: cores/SDKs/router FIXTURE_TESTED; browser RPA + intelligence stubs FIXTURE_TESTED/SCAFFOLD; agent protocol + DB/backup connector stubs FIXTURE_TESTED; Waves 4–6 Hub API/authz/Prisma/cutover FIXTURE_TESTED/IMPLEMENTED_UNVERIFIED; Waves 7–9 global/strategic/enterprise closure stubs FIXTURE_TESTED/SCAFFOLD. See `_docs/ACCEPTANCE_GATES.md`, `_docs/GROUND_TRUTH_REGISTER.md`, `_docs/WAVE9_EVIDENCE.md`.

Production activation requires legal/residency/signing/connector gates. Never use live PHI for connector development. No unsigned production agent claims. Not AUTHORIZED_LIVE.
