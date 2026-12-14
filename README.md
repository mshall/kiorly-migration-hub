# Kiorly Migration Hub

Independent shared platform service for universal, authorized data migration onto Kiorly for Business products.

**Not owned by Clinic, Pharmacy, Lab, Radiology, Dental, Nursing, or Marketplace.**

## Architecture

- `@kiorly/migration-core` — pure lifecycle, mapping, validation, cutover, connectors
- `@kiorly/migration-execution-router` — intelligent execution method selection
- `@kiorly/migration-target-adapter-sdk` — product adapters (incl. synthetic 7th product)
- `@kiorly/migration-execution-provider-sdk` — browser / agent / RPA providers
- `@kiorly/migration-country-policy-sdk` — fail-closed country packs
- `apps/migration-api` — independent API + Hub-owned Prisma schema

See `docs/adr/ADR-211-independent-migration-hub.md` (supersedes Clinic ADR-210 ownership).

## Commands

```bash
npm install
npm run test:unit
npm run test:architecture
```

## Status

Wave 0 architectural correction in progress. Production activation requires legal/residency/connector gates. Never use live PHI for connector development.
