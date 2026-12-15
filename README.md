# Kiorly Migration Hub

Independent shared platform service for universal, authorized data migration onto Kiorly for Business products.

**Not owned by Clinic, Pharmacy, Lab, Radiology, Dental, Nursing, or Marketplace.**

## Architecture

- `@kiorly/migration-core` — pure lifecycle, mapping, validation, cutover, connectors
- `@kiorly/migration-execution-router` — intelligent execution method selection
- `@kiorly/migration-target-adapter-sdk` — product adapters (incl. synthetic 7th product)
- `@kiorly/migration-execution-provider-sdk` — browser / agent / RPA providers
- `@kiorly/migration-country-policy-sdk` — fail-closed country packs
- `@kiorly/migration-cloud-browser-rpa` — ephemeral browser session model + mock executor (no Playwright launch)
- `@kiorly/migration-intelligence` — non-authoritative mapping / prompt-injection stubs
- `@kiorly/migration-agent-protocol` — OS-agnostic enrollment + capability negotiation
- `@kiorly/migration-connectors-database` — read-only DB connector plan stubs
- `@kiorly/migration-connectors-backup` — quarantine restore-in-isolation stubs
- `apps/migration-api` — independent API + Hub-owned Prisma schema
- `apps/browser-execution-worker` — Wave 2 HTTP worker (`POST /sessions`, `GET /health`)
- `apps/portable-migration-agent` — temporary packaging profile (not zero-install)

See `docs/adr/ADR-211-independent-migration-hub.md` (supersedes Clinic ADR-210 ownership).

## Commands

```bash
npm install
npm run test:unit
npm run test:architecture
npm run start:api
npm run start:browser-worker
npm run prisma:validate
npm run prisma:migrate:dry-run
# npm run prisma:migrate:deploy   # requires MH_DATABASE_URL; IMPLEMENTED_UNVERIFIED without Hub DB
```

## Status

Waves 0–6 depth: cores/SDKs/router FIXTURE_TESTED; job HTTP API + shared authz stub FIXTURE_TESTED; Hub Prisma validate/dry-run FIXTURE_TESTED (migrate deploy IMPLEMENTED_UNVERIFIED); cutover/rollback rehearsal Hub surface FIXTURE_TESTED; switch quotation FIXTURE_TESTED; browser RPA + agents remain SCAFFOLD / EXTERNAL_BLOCKED. Production activation requires legal/residency/signing/live IdP/connector gates. Never use live PHI for connector development. No unsigned production agent claims. Not AUTHORIZED_LIVE.
