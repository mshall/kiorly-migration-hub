# Migration Hub — Wave A baseline, F01–F10 (16 Dec 2026)

Pinned source: `main` at `cc2affd0ee833ac918f9c8de8f7e03729b0f1365` (clean clone, 16 Dec 2026).
Labels: OBSERVED_CODE (source read) / REPRODUCED_UNIT (executed locally) / DOCUMENTED_ONLY / NOT_RUN.
This is a baseline and one correction (F04); no hosted or production evidence is claimed.

Commands run (clean clone, Node 24.15.0):

- `npm ci` → **fails** EUSAGE: `package.json` and lockfile are out of sync (missing optional
  `@esbuild/*@0.28.2`, `fsevents@2.3.3`). CI uses `npm install`, so this is unguarded.
- `npm install` → modified `package-lock.json` (+440 lines); then
  `npm run test:unit` **191/191 pass**, `npm run test:architecture` **2/2 pass**.
- `npm run typecheck` → **138 errors** (93 TS2307, 44 TS7006, 1 TS2835). Root script only checks
  `packages/migration-core/tsconfig.json`; CI has no typecheck step.

| ID | Pri | Status | Observed evidence |
|---|---|---|---|
| F01 | P0 | OBSERVED_CODE / NOT_RUN | `apps/migration-api/src/main.ts:12` creates `createMemoryJobStore()`; `createHttpHandler({ store })` line 13. No Prisma use in `apps/migration-api/src` (grep). `server.listen(port, "127.0.0.1", …)` line 19 with default port 3040. A restart/process-loss proof was not run. The Hub Prisma schema exists (`apps/migration-api/prisma/schema.prisma`) but is not wired to the served API. |
| F02 | P0 | OBSERVED_CODE | Clinic `apps/api/src/migration-hub/migration-hub.service.ts` `createJob` calls `stampFacadeOwnership(input.assessmentJson ?? {})` and then `prisma.mhMigrationJob.create(...)` + `prisma.mhStageEvent.create(...)` (lines ~129–150), i.e. Clinic owns a second lifecycle record while Hub has a memory store. Clinic PR #226 (thin ADR-211 temporary façade) is **MERGED** (`cursor/mh-facade-thin-3a4f`). Exactly-one-writer fencing is not proven. |
| F03 | P0 | OBSERVED_CODE | Authz in THIS repo is the fixture Bearer `mh.*` token module (`packages/security-policy/src/token-scope-authz.core.ts`); `mintFixtureAuthToken` appears in unit tests only. No real shared-identity / revocation evidence in this pass. |
| F04 | P0 | REPRODUCED_UNIT → corrected | Six probes on the pinned `packages/execution-router/src/execution-router.core.ts` returned exactly: `emptyChecksEligible=true`, `regionMismatchSelected="NATIVE_EXPORT"`, `unknownCostEffort=1`, `measuredCostEffort=0.95`, `sameFingerprint=true`, `unknownOnly="NATIVE_EXPORT"`. Fixed in this change via `execution-policy.core.ts` (below). Legacy helpers stay as exploration-only and are pinned by the before test. |
| F05 | P0 | OBSERVED_CODE | `apps/migration-api/src/cutover-rehearsal.core.ts` takes `stageOverride` and caller-supplied `authorizationStatus`, `reconciliationStatus`, `providerAccepted`, `validationEvidencePresent`, `freezeWindowActive`; returns `liveCutover:false` and hard-coded `evidenceLabel: "FIXTURE_TESTED"`. Caller assertions are not operational evidence. HTTP reachability of the rehearsal route was not exercised here. |
| F06 | P0 | REPRODUCED_UNIT | `tests/e2e/synthetic-job-path.node.test.ts:89–92` directly `store.save({ ...job, stage: "CUTOVER_APPROVAL", version: job.version + 1 })` to jump the lifecycle. It remains a component test only. No full HTTP/UI/worker transition path exists as evidence. |
| F07 | P0 | DOCUMENTED_ONLY (not re-verified) | `_docs/ACCEPTANCE_GATES.md` Gate R = PARTIAL: six domain validators FIXTURE_TESTED; product receivers/commit paths SCAFFOLD. Per-product commit/retry/reconcile/compensate was not exercised in this pass. |
| F08 | P1 | OBSERVED_CODE | `apps/browser-execution-worker/src/main.ts` uses `InMemoryBrowserSessionStore` + `MockBrowserExecutor`; response says `playwright: "not_launched"`, `executor: "mock_record_only"`. No browser launch. |
| F09 | P1 | DOCUMENTED_ONLY | Country packs, deployment profiles, Studio, Switch, analytics registry, i18n exist per README/gates; no deployed surface proof in this pass. |
| F10 | P1 | REPRODUCED | `npm run typecheck` = 138 errors in `packages/migration-core` (unresolved extensionless imports under NodeNext → 93 TS2307 + downstream 44 TS7006 + 1 TS2835). CI (`ci.yml`) only runs `npm install`, `test:architecture`, `test:unit` — no typecheck and no other workspace check. `npm ci` lockfile drift above. Not fixed in this change. |

## F04 correction shipped in this change

`packages/execution-router/src/execution-policy.core.ts` (new, exported from package index):

- `requiredChecks(scope, method)` — server-derived, sorted check set from dataClass/method
  (CLINICAL adds `CLINICAL_INTEGRITY_MIN` + `CONNECTOR_SECURITY_CERT`; FINANCIAL adds
  `FINANCIAL_INTEGRITY_MIN`; automated-browser/agent methods add `VENDOR_RESTRICTION`).
- `decideExecution(input)` — strict executable decision over candidate assessments:
  - missing / denied / unknown / expired checks block; `NOT_APPLICABLE` needs a recorded authority;
  - wrong residency is rejected before ranking (`RESIDENCY_MISMATCH`);
  - metrics validated: 0..1 bounds, `unit=ratio`, sample size > 0, confidence 0..1, freshness vs
    `maxAgeDays` (`METRIC_STALE`);
  - unknown cost/effort/fidelity/completeness → `NEEDS_ASSESSMENT`; decision becomes
    `ASSESSMENT_ONLY` (never selected, score null);
  - score for executable candidates from profile weights (`weightsForProfile`) with deterministic
    id tie-break; `EXECUTABLE | ASSESSMENT_ONLY | BLOCKED`.
  - `digest` = SHA-256 over scope, residency, profile, normalized weights, source snapshot,
    mapping version, permissions digest, per-candidate required checks / normalized metrics / check
    evidence, selected plan. Any measure change changes the digest.
- `approvalProblem(decision, approval, now)` / `assertDispatchAllowed(...)` — approval bound to
  digest, approver ref and expiry; mismatch / expiry / missing are reason codes.
- Tests: `packages/execution-router/src/execution-policy.node.test.ts` 11/11 — pins the six original
  before observations and asserts the strict decisions above. Full unit suite after: **202/202**;
  architecture **2/2**.

Not claimed: durable persistence (F01), one-owner fence (F02), real identity (F03), HTTP rehearsal
rejection (F05), full transition E2E (F06), receivers (F07), browser worker (F08), hosted TEST
evidence, usability, or any production activation. Next: Prisma-backed JobStore with CAS + outbox
(F01), ownership fencing against the Clinic rows (F02), reject caller evidence in rehearsal (F05),
typecheck + lockfile/CI repair (F10).
