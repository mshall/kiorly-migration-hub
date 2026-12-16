# Safe extraction from Clinic (ADR-211)

## Inventory (current)

- Pure cores → `@kiorly/migration-core` (copied; Clinic still has duplicates until consume cutover)
- Nest façade → `kiorly-clinic/apps/api/src/migration-hub/` (**TEMPORARY_FACADE**, PARTIAL thin 15 Dec 2026)
- Mh* Prisma → Clinic DB (transfer to Hub DB after shadow-read)
- UI wizard/ops → Clinic web (switch consumers after Hub API ready)

## Clinic PARTIAL thin (15 Dec 2026)

Done in Clinic without breaking pilot:

- Nest entrypoints + docs mark `TEMPORARY_FACADE`; fitness tests enforce Hub ownership
- Job create stamps `assessmentJson.platformOwnership` → durable owner `mshall/kiorly-migration-hub`, canonical flag `migration.hub.enabled`
- Nest-unused connector SDK/adapters/fixtures moved to Clinic `_quarantine/connector-sdk-duplicate/` (do not import from Nest)
- Prisma `Mh*` models and UI routes **retained**

Still open: Hub package consume / re-exports, Mh* state transfer + shadow-read, UI cutover, disable Clinic job creation, retire Nest module.

## Transfer steps

1. Hub API + `MH_DATABASE_URL` independent role/DB
2. Publish versioned contracts (`migration.*` flags + OpenAPI)
3. Idempotent job state transfer (preserve IDs, timestamps, auth evidence, audit)
4. Shadow-read compare
5. UI/API consumers → Hub
6. Disable Clinic job creation
7. Retire duplicate orchestration only after dependency verification

**Never** two orchestrators advancing the same job. **Never** delete operational audit rows. **Never** use Dr Ahmed / live PHI for transfer testing.
