# MH-PARENT-2026-12-16 handover (19 Dec 2026)

Owner: claude-mh-sup02 (claimed 19 Dec; stream had no owner since 18 Dec). Branch `claude/mh-sup02`, Hub repo `mshall/kiorly-migration-hub`.
Scope: AWS TEST only, synthetic data, no AI at runtime, no production. Labels: FIXTURE_TESTED = executed locally with node:test; nothing is DEPLOYED.

## Gate status after this change

| Gate | Status | Evidence |
|---|---|---|
| F01 durable persistence | FIXTURE_TESTED (file journal, not Postgres) | `apps/migration-api/src/job-journal.core.ts`, `store-config.core.ts`; `main.ts` uses `MH_JOURNAL_DIR`, refuses to start in `NODE_ENV=production`, `MH_REQUIRE_DURABLE=1` or `MH_ENV=test-aws` without it. Tests: real `kill -9` of the served process then restart (`tests/e2e/hub-http-restart-journey.node.test.ts`), torn-tail replay, 3 OS processes racing one version = 1 winner. |
| F02 ownership/fencing (Hub side) | FIXTURE_TESTED | CAS on `version`, lease tokens (monotonic, survive restart), zombie token rejected, no-token write refused while leased, idempotency keys, transactional outbox. Clinic-side single-writer proof NOT done (see plan below). |
| F05 rehearsal evidence | FIXTURE_TESTED | Route rejects caller-asserted `stageOverride`/status fields (400 `CALLER_EVIDENCE_REJECTED`); evidence derived from recorded stage history; `satisfiesRealCommit:false`; no recorded freeze window so `canGoLive` stays false. Weak point: reaching a stage is not yet a real gate (no approval/reconciliation records exist). |
| F06 full E2E | FIXTURE_TESTED | HTTP-only journey REQUESTED to CUTOVER_APPROVAL across a SIGKILL restart; no `store.save` shortcut. Older component test left as is. |
| F10 typecheck/CI | FIXED | migration-core tsconfig to ESNext/Bundler (138 errors to 0), new `apps/migration-api/tsconfig.json`, `npm run typecheck` in CI. `npm ci` works (lockfile in sync in this checkout). |
| F03 real identity, F07 receivers, F08 browser worker, F09 | OPEN | unchanged |

Remaining F01 gap: the journal is single-node (shared directory). A Postgres store using the existing Prisma schema (needs `stage_event`, lease and outbox tables, additive migration) is the next slice; the `JobStore` interface and tests are written so a second backend must pass the same rules.

## Clinic still creates migration jobs (verified on Clinic origin/main dcfe9d3c)
`apps/api/src/migration-hub/migration-hub.service.ts`: `mhMigrationJob.create` line 131, `mhStageEvent.create` lines 147/250, `mhMigrationJob.update` at 9 sites (241-489). No Clinic client of the Hub API exists (no HUB URL/env in `apps/api/src`). Flag `clinic.migration_hub_v1` is OFF by default; TEMPORARY_FACADE (ADR-211). Nothing removed.

## Staged reversible handover plan (Clinic code stays until step 5)
1. Hub serves durable jobs on TEST (this PR + Postgres store). Reversible: flag off.
2. Add a Clinic Hub client behind a new flag `migration.hub.delegate` (default OFF): `createJob` calls Hub `POST /jobs` with an idempotency key and stores only the Hub job id (`MhJobLink`). Old path stays when OFF.
3. Shadow/backfill: copy existing `MhMigrationJob` rows into Hub (read-only, idempotent keys = Clinic job id, mark `ownedBy=HUB`), compare counts and stages; Clinic stops writing for backfilled jobs (`clinicFacadeOwnsJob` flips to false only per job after reconcile).
4. Flip delegate flag ON in TEST; Pharmacy synthetic migration completes with Clinic API stopped (test SW04).
5. After a clean 7-day TEST window and founder approval: remove Clinic writes (keep tables read-only one release), then drop in a later expand/contract migration. Rollback at any step before 5 = flag OFF, Hub rows retained.
Guards to add: architecture test that Clinic never calls `mhMigrationJob.create` when delegate is ON.

## Resume
`cd /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-migration-hub/claude-mh-sup02 && npm install && npm run typecheck && npm run test:architecture && npm run test:unit` (expect 245 tests passing). Next: Postgres-backed `JobStore` (F01 full), then F03 identity.
MH-SUP02 is queued, not started: `_docs/supplements/SUPPLEMENT_02_QUEUE_ENTRY.md`.
