# Enterprise acceptance gates (Wave 0–3 snapshot)

| Gate | Scope | Status | Evidence |
|---|---|---|---|
| A | Architectural independence | FIXTURE_TESTED | `tests/architecture/independence.node.test.ts`; ADR-211 |
| B | Clinic extraction | PARTIAL | Cores copied; Nest façade remains; GH repo created — push pending |
| C | Independent persistence | IMPLEMENTED_UNVERIFIED | `apps/migration-api/prisma/schema.prisma` — no migrate deploy |
| D | Shared authz | MISSING | Identity integration Wave 1+ |
| E | Target Product SDK | FIXTURE_TESTED | SDK + synthetic 7th + six scaffolds |
| F | Execution Provider SDK | FIXTURE_TESTED | Browser file provider |
| G | Intelligent Execution Router | FIXTURE_TESTED | Scoring core; no live routing |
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
| R | Six-vertical integration | SCAFFOLD | Manifests only; receivers product-owned |
| AA | Country packs | FIXTURE_TESTED | EG foundation fail-closed; XX synthetic |
| AM | CI/CD independent | PARTIAL | Workflow present; GitHub remote now exists |
| AO | External activation | EXTERNAL_BLOCKED | Legal, signing, residency |

Honest maturity: Waves 0–3 foundations **FIXTURE_TESTED / SCAFFOLD** — not AUTHORIZED_LIVE, no unsigned production claims.
