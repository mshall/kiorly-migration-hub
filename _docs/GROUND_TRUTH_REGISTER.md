# Migration Hub — Ground Truth Register

Evidence date: 15 Dec 2026 (Asia/Dubai). Labels are evidence-bound; do not upgrade without proof.

| Capability | Location | Status | Evidence |
|---|---|---|---|
| Clinic Nest MH module | `kiorly-clinic/apps/api/src/migration-hub/` | PARTIAL | Wired controller/service; live cutover worker SCAFFOLD — Hub must not edit Clinic façade in this wave |
| Mh* Prisma in Clinic | `schema.prisma` Mh* models | ARCHITECTURALLY_INCORRECT (ownership) | Must move to Hub DB; Clinic retain façade links during transfer |
| Pure lifecycle/validation/mapping cores | extracted to `@kiorly/migration-core` | FIXTURE_TESTED | Copied from Clinic; unit tests present |
| Independent repo `mshall/kiorly-migration-hub` | GitHub + local checkout | CREATED | Waves 0–3 on `main`; Waves 4–6 depth + Waves 7–9 on feature branches |
| ADR-211 supersedes ADR-210 ownership | Hub + Clinic docs | IMPLEMENTED_UNVERIFIED | Hub ADR present; Clinic docs may lag |
| Architecture fitness tests | `tests/architecture/independence.node.test.ts` | FIXTURE_TESTED | Forbids Nest/Prisma/Clinic imports; architecture script uses concrete path |
| Target Adapter SDK + 7th product | `packages/target-adapter-sdk` | FIXTURE_TESTED | SyntheticFutureProductAdapter |
| Country policy SDK + XX pack | `packages/country-policy-sdk` | FIXTURE_TESTED | EG fail-closed; SA/AE GCC stubs; XX synthetic |
| Residency corridor helpers | `packages/country-policy-sdk/src/residency-policy.core.ts` | FIXTURE_TESTED | Fail-closed; no live residency claims |
| Execution Router | `packages/execution-router` | FIXTURE_TESTED | Scoring only; no live providers |
| Regional routing stub | `packages/execution-router/src/regional-routing.core.ts` | FIXTURE_TESTED | Prefer region without live cloud |
| Execution Provider SDK | `packages/execution-provider-sdk` | FIXTURE_TESTED | BrowserFileImportProvider |
| Migration API binary | `apps/migration-api` | FIXTURE_TESTED | Health/ready + job create/list/get/transition + cutover/rollback rehearse; in-memory store; Nest not required |
| Shared authz stub (token/scope) | `packages/security-policy/src/token-scope-authz.core.ts` | FIXTURE_TESTED | Fail-closed Bearer `mh.*` fixtures; no Clinic ownership; live IdP EXTERNAL_BLOCKED |
| Hub Prisma schema | `apps/migration-api/prisma/schema.prisma` | IMPLEMENTED_UNVERIFIED | Schema + `scripts/mh-prisma.mjs` validate/dry-run; migrate deploy needs Hub DB |
| Hub Prisma migrate scripts | `npm run prisma:validate` / `prisma:migrate:dry-run` / `prisma:migrate:deploy` | FIXTURE_TESTED (validate/dry-run) / IMPLEMENTED_UNVERIFIED (deploy) | No live credentials required for validate/dry-run |
| Cutover checklist core | `packages/migration-core/src/cutover/` | FIXTURE_TESTED | Fail-closed GO_LIVE gates |
| Rollback plan core | `packages/migration-core/src/cutover/rollback-plan.core.ts` | FIXTURE_TESTED | Soft-delete inventory; hard-delete prohibited |
| Hub cutover/rollback rehearsal API | `apps/migration-api/src/cutover-rehearsal.core.ts` + HTTP routes | FIXTURE_TESTED | Rehearsal only; never live cutover/rollback |
| Switch quotation | `packages/switch-program` | FIXTURE_TESTED | Estimate + disclaimer; confidence from connector maturity |
| Compatibility / cost estimate | `packages/switch-program/src/compatibility-cost.core.ts` | FIXTURE_TESTED | Not a fixed price; Switch-style disclaimer |
| Connector Studio | `packages/connector-studio` | SCAFFOLD / FIXTURE_TESTED (validate) | Draft schema + validate-only; clinical samples rejected |
| AI connector factory | `packages/connector-studio/src/ai-connector-factory.core.ts` | SCAFFOLD | NON-AUTHORITATIVE + prompt-injection guard |
| Ops analytics event registry | `packages/ops-analytics` | FIXTURE_TESTED | Event names only; in-memory sink; no live telemetry |
| i18n catalogue (en/ar) | `packages/i18n-catalogue` | FIXTURE_TESTED | Switch/migration UI strings; no invented legal copy |
| Deployment profiles | `deployment/profiles` + `packages/deployment-profiles` | SCAFFOLD / EXTERNAL_BLOCKED (prod) | dev / kx-test / pilot scaffold; prod blocked |
| Wave 9 synthetic E2E path | `tests/e2e/synthetic-job-path.node.test.ts` | FIXTURE_TESTED | Orchestrator + authz + synthetic validate + cutover rehearsal |
| Windows Agent binary | — | MISSING / EXTERNAL_BLOCKED | Signing cert required for prod agent |
| Cloud Browser RPA session model | `packages/cloud-browser-rpa` | FIXTURE_TESTED | In-memory EphemeralBrowserSession; MockBrowserExecutor; SSRF blocked via security-policy; no Playwright launch |
| Browser execution worker | `apps/browser-execution-worker` | SCAFFOLD | POST `/sessions` + GET `/health`; mock executor only |
| Migration intelligence stubs | `packages/migration-intelligence` | FIXTURE_TESTED | Non-authoritative `suggestColumnMappings` + `promptInjectionGuard`; never invents clinical values |
| Agent enrollment protocol | `packages/agent-protocol` | FIXTURE_TESTED | Short-lived EnrollmentToken; capability negotiation rejects remote_shell / arbitrary_exec / privilege_escalation |
| Portable migration agent profile | `apps/portable-migration-agent` | BUILT (docs) / EXTERNAL_BLOCKED (binary) | Same core as installed agent; temporary execution + cleanup; not zero-install |
| DB connectors mssql/access/sqlite/postgres | `packages/connectors-database` | FIXTURE_TESTED | describeCapabilities + planExtraction; no live DB; never modify source schema/permissions |
| Backup restore-in-isolation | `packages/connectors-backup` | FIXTURE_TESTED | Quarantine + checksum stubs; no arbitrary SQL in privileged env |
| Six vertical product receivers | product repos | PARTIAL | Clinic receivers exist; others SCAFFOLD |
| Contracts catalogue `migration.*` flags | `kiorly-contracts` | PARTIAL | Verify separately |
| Workspace handoff update | `kiorly-workspace/_docs/LLM_HANDOFF.md` | PARTIAL | Coordinator-owned |
| Live IdP / production JWT validation | — | EXTERNAL_BLOCKED | Authz stub uses fixture tokens only |
| Production Hub PostgreSQL migrate deploy | — | EXTERNAL_BLOCKED / IMPLEMENTED_UNVERIFIED | Script present; no credentials in CI lab |
| Dr Ahmed PHI used in MH tests | — | UNSUPPORTED (forbidden) | Synthetic lab only |
| Real Playwright / live RPA | — | EXTERNAL_BLOCKED / MISSING | Wave 2 intentionally mock-only; no browser binaries |
| Signed Windows agent / notarization | — | EXTERNAL_BLOCKED | Cert + legal |
| AUTHORIZED_LIVE activation | — | EXTERNAL_BLOCKED | Legal, residency, signing, live connectors |

## Remaining EXTERNAL_BLOCKED (do not claim done)

1. Live identity provider / production JWT verification (Gate D beyond fixture stub)
2. Production Hub DB credentials + verified `prisma migrate deploy`
3. Live Playwright / cloud browser execution
4. Signed Windows desktop agent + portable binary distribution
5. Legal / residency / PDPC-style activation for live PHI corridors
6. Connector CERTIFIED_FOR_SCOPE / AUTHORIZED_LIVE against real source systems
7. Six-vertical product receivers beyond Clinic façades
8. Production deployment profile activation (`deployment/profiles/prod.json`)
