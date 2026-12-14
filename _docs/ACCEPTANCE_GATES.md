# Enterprise acceptance gates (Waves 0–9 snapshot)

Evidence labels are honest: **FIXTURE_TESTED** / **SCAFFOLD** / **IMPLEMENTED_UNVERIFIED** / **EXTERNAL_BLOCKED**. Never AUTHORIZED_LIVE; no signed production agents.

| Gate | Scope | Status | Evidence |
|---|---|---|---|
| A | Architectural independence | FIXTURE_TESTED | `tests/architecture/independence.node.test.ts`; ADR-211; `npm run test:architecture` uses concrete file path |
| B | Clinic extraction | PARTIAL | Cores copied; Nest façade remains in Clinic; Hub is independent repo |
| C | Independent persistence | IMPLEMENTED_UNVERIFIED | `apps/migration-api/prisma/schema.prisma` + `npm run prisma:validate` / `prisma:migrate:dry-run`; migrate deploy needs `MH_DATABASE_URL` |
| D | Shared authz | FIXTURE_TESTED | `@kiorly/migration-security-policy` `token-scope-authz.core.ts` — Bearer `mh.*` fixture tokens; fail-closed; no Clinic ownership |
| E | Target Product SDK | FIXTURE_TESTED | SDK + synthetic 7th + six Wave-4 adapters (domain validate FIXTURE_TESTED; commit wire-up product-owned) |
| F | Execution Provider SDK | FIXTURE_TESTED | Browser file provider |
| G | Intelligent Execution Router | FIXTURE_TESTED | Scoring core; no live routing |
| G2 | Regional execution routing | FIXTURE_TESTED | `packages/execution-router` `regional-routing.core.ts` — prefer region without live cloud |
| H | Connector SDK/Registry | FIXTURE_TESTED | Lifecycle registry + file adapters |
| I | Agent enrollment protocol (OS-agnostic) | FIXTURE_TESTED | `packages/agent-protocol` — EnrollmentToken / DeviceIdentity / JobAuthorization; rejects remote_shell / arbitrary_exec / privilege_escalation |
| I2 | Cloud Browser RPA policy + session | FIXTURE_TESTED | `packages/cloud-browser-rpa` + `@kiorly/migration-security-policy` SSRF/action gates |
| I3 | Browser execution worker HTTP | SCAFFOLD | `apps/browser-execution-worker` health + session create |
| J | Portable agent packaging profile | BUILT | `apps/portable-migration-agent/README.md` — temporary + cleanup; not zero-install; binary EXTERNAL_BLOCKED |
| K | Native installed Windows agent | SCAFFOLD / EXTERNAL_BLOCKED | `apps/windows-migration-agent`; signing blocked |
| L | Database connectors (read-only) | FIXTURE_TESTED | `packages/connectors-database` — mssql/access/sqlite/postgres plan stubs; no live DB; never mutate source schema/permissions |
| M | Backup restore-in-isolation | FIXTURE_TESTED | `packages/connectors-backup` — quarantine + checksum stubs; no arbitrary SQL in privileged env |
| N–O | Browser/RPA live | SCAFFOLD / EXTERNAL_BLOCKED | Extension scaffolds; live Playwright EXTERNAL_BLOCKED |
| P | Non-authoritative AI assist | FIXTURE_TESTED | `packages/migration-intelligence` mapping suggestions + prompt-injection guard; never invents clinical values |
| Q | Hub job API (create/list/get/transition) | FIXTURE_TESTED | `apps/migration-api` HTTP + orchestrator; synthetic jobs only; authz-gated; no PHI |
| Q2 | Cutover / rollback rehearsal (Hub surface) | FIXTURE_TESTED | Wraps `migration-core` cutover/rollback cores; `liveCutover`/`liveRollback` always false |
| R | Six-vertical integration | PARTIAL | Domain validators FIXTURE_TESTED; product receivers / commit path still product-owned SCAFFOLD |
| S | Switch quotation | FIXTURE_TESTED | `packages/switch-program` estimate + disclaimer; LOW confidence when volume unknown; not a fixed price |
| S2 | Compatibility / cost estimate | FIXTURE_TESTED | `compatibility-cost.core.ts` — heuristic score + Switch-style disclaimer; `fixedPrice: false` |
| CS | Connector Studio | SCAFFOLD / FIXTURE_TESTED (validate) | `@kiorly/migration-connector-studio` draft schema + validate-only; no clinical invent |
| CS-AI | AI connector factory | SCAFFOLD | NON-AUTHORITATIVE drafts + prompt-injection guard reuse |
| OA | Ops analytics event registry | FIXTURE_TESTED | `@kiorly/migration-ops-analytics` — names only; no live telemetry sink |
| I18N | Multilingual catalogue | FIXTURE_TESTED | `@kiorly/migration-i18n-catalogue` en + ar Switch/migration UI keys |
| DEP | Enterprise deployment profiles | SCAFFOLD / EXTERNAL_BLOCKED (prod) | `deployment/profiles` + `@kiorly/migration-deployment-profiles` |
| AA | Country packs | FIXTURE_TESTED | EG foundation fail-closed; SA/AE GCC stubs; XX synthetic |
| AA2 | Residency policy helpers | FIXTURE_TESTED | `residency-policy.core.ts` — fail-closed; no live residency claims |
| E2E | Synthetic job path | FIXTURE_TESTED | `tests/e2e/synthetic-job-path.node.test.ts` — orchestrator + authz + product validate + cutover rehearsal |
| AM | CI/CD independent | PARTIAL | Workflow present; GitHub remote exists |
| AO | External activation | EXTERNAL_BLOCKED | Legal, signing, residency, live IdP, live Playwright, signed Windows agent, production Hub DB credentials |

Honest maturity: Waves 0–9 foundations **FIXTURE_TESTED / SCAFFOLD / IMPLEMENTED_UNVERIFIED** — not AUTHORIZED_LIVE, no unsigned production claims, no Dr Ahmed / live PHI. See `_docs/WAVE9_EVIDENCE.md`.
