# Migration Hub — Ground Truth Register

Evidence date: 15 Dec 2026 (Asia/Qatar). Labels are evidence-bound; do not upgrade without proof.

| Capability | Location | Status | Evidence |
|---|---|---|---|
| Clinic Nest MH module | `kiorly-clinic/apps/api/src/migration-hub/` | PARTIAL | Wired controller/service; live cutover worker SCAFFOLD |
| Mh* Prisma in Clinic | `schema.prisma` Mh* models | ARCHITECTURALLY_INCORRECT (ownership) | Must move to Hub DB; Clinic retain façade links during transfer |
| Pure lifecycle/validation/mapping cores | extracted to `@kiorly/migration-core` | FIXTURE_TESTED | Copied from Clinic; unit tests present |
| Independent repo `mshall/kiorly-migration-hub` | local `/agent/repos/kiorly-migration-hub` | EXTERNAL_BLOCKED (GitHub create) | `gh` createRepository rate/permission blocked; local scaffold exists |
| ADR-211 supersedes ADR-210 ownership | Hub + Clinic docs | IMPLEMENTED_UNVERIFIED | Files written; merge pending |
| Architecture fitness tests | `tests/architecture/independence.node.test.ts` | FIXTURE_TESTED | Forbids Nest/Prisma/Clinic imports |
| Target Adapter SDK + 7th product | `packages/target-adapter-sdk` | FIXTURE_TESTED | SyntheticFutureProductAdapter |
| Country policy SDK + XX pack | `packages/country-policy-sdk` | FIXTURE_TESTED | EG fail-closed; XX synthetic |
| Execution Router | `packages/execution-router` | FIXTURE_TESTED | Scoring only; no live providers |
| Execution Provider SDK | `packages/execution-provider-sdk` | FIXTURE_TESTED | BrowserFileImportProvider |
| Migration API binary | `apps/migration-api` | STUB_ONLY | Health/ready HTTP; Nest Wave 1 |
| Hub Prisma schema | `apps/migration-api/prisma/schema.prisma` | IMPLEMENTED_UNVERIFIED | Schema only; no migrate deploy yet |
| Connector Studio / Windows Agent binary | — | MISSING / EXTERNAL_BLOCKED | Signing cert required for prod agent |
| Agent enrollment protocol | `packages/agent-protocol` | FIXTURE_TESTED | Short-lived EnrollmentToken; capability negotiation rejects remote_shell / arbitrary_exec / privilege_escalation |
| Portable migration agent profile | `apps/portable-migration-agent` | BUILT (docs) / EXTERNAL_BLOCKED (binary) | Same core as installed agent; temporary execution + cleanup; not zero-install |
| DB connectors mssql/access/sqlite/postgres | `packages/connectors-database` | FIXTURE_TESTED | describeCapabilities + planExtraction; no live DB; never modify source schema/permissions |
| Backup restore-in-isolation | `packages/connectors-backup` | FIXTURE_TESTED | Quarantine + checksum stubs; no arbitrary SQL in privileged env |
| Cloud Browser RPA | — | MISSING | Wave 2 |
| Six vertical product receivers | product repos | PARTIAL | Clinic receivers exist; others SCAFFOLD |
| Contracts catalogue `migration.*` flags | `kiorly-contracts` | MISSING | Publish Wave 0/1 |
| Workspace handoff update | `kiorly-workspace/_docs/LLM_HANDOFF.md` | MISSING | Pending this change |
| Dr Ahmed PHI used in MH tests | — | UNSUPPORTED (forbidden) | Synthetic lab only |
