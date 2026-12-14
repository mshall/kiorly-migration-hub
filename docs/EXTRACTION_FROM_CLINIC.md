# Safe extraction from Clinic (ADR-211)

## Inventory (current)

- Pure cores → `@kiorly/migration-core` (copied; Clinic still has duplicates until consume cutover)
- Nest façade → `kiorly-clinic/apps/api/src/migration-hub/` (temporary)
- Mh* Prisma → Clinic DB (transfer to Hub DB after shadow-read)
- UI wizard/ops → Clinic web (switch consumers after Hub API ready)

## Transfer steps

1. Hub API + `MH_DATABASE_URL` independent role/DB
2. Publish versioned contracts (`migration.*` flags + OpenAPI)
3. Idempotent job state transfer (preserve IDs, timestamps, auth evidence, audit)
4. Shadow-read compare
5. UI/API consumers → Hub
6. Disable Clinic job creation
7. Retire duplicate orchestration only after dependency verification

**Never** two orchestrators advancing the same job. **Never** delete operational audit rows. **Never** use Dr Ahmed / live PHI for transfer testing.
