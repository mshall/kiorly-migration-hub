# Kiorly Migration Hub

Independent shared platform service for universal, authorized data migration onto Kiorly for Business products.

**Not owned by Clinic, Pharmacy, Lab, Radiology, Dental, Nursing, or Marketplace.**

## Architecture

- `@kiorly/migration-core` — pure lifecycle, mapping, validation, cutover, connectors
- `@kiorly/migration-execution-router` — intelligent execution method selection
- `@kiorly/migration-target-adapter-sdk` — product adapters (incl. synthetic 7th product)
- `@kiorly/migration-execution-provider-sdk` — browser / agent / RPA providers
- `@kiorly/migration-country-policy-sdk` — fail-closed country packs
- `@kiorly/migration-agent-protocol` — OS-agnostic enrollment + capability negotiation
- `@kiorly/migration-connectors-database` — read-only DB connector plan stubs
- `@kiorly/migration-connectors-backup` — quarantine restore-in-isolation stubs
- `apps/migration-api` — independent API + Hub-owned Prisma schema
- `apps/portable-migration-agent` — temporary packaging profile (not zero-install)

See `docs/adr/ADR-211-independent-migration-hub.md` (supersedes Clinic ADR-210 ownership).

## Commands

```bash
npm install
npm run test:unit
npm run test:architecture
```

## Status

Wave 3 foundations in progress (agent protocol + DB/backup connector stubs FIXTURE_TESTED). Production activation requires legal/residency/signing/connector gates. Never use live PHI for connector development. No unsigned production agent claims.
