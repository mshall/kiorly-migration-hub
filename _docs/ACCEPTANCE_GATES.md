# Enterprise acceptance gates (Wave 0 snapshot)

| Gate | Scope | Status | Evidence |
|---|---|---|---|
| A | Architectural independence | FIXTURE_TESTED | `tests/architecture/independence.node.test.ts`; ADR-211 |
| B | Clinic extraction | PARTIAL | Cores copied; Nest façade remains; GH repo EXTERNAL_BLOCKED |
| C | Independent persistence | IMPLEMENTED_UNVERIFIED | `apps/migration-api/prisma/schema.prisma` — no migrate deploy |
| D | Shared authz | MISSING | Identity integration Wave 1 |
| E | Target Product SDK | FIXTURE_TESTED | SDK + synthetic 7th + six scaffolds |
| F | Execution Provider SDK | FIXTURE_TESTED | Browser file provider |
| G | Intelligent Execution Router | FIXTURE_TESTED | Scoring core; no live routing |
| H | Connector SDK/Registry | FIXTURE_TESTED | Lifecycle registry + file adapters |
| I–O | Browser/native/RPA/DB | SCAFFOLD / EXTERNAL_BLOCKED | Extension + Windows agent scaffolds; signing blocked |
| R | Six-vertical integration | SCAFFOLD | Manifests only; receivers product-owned |
| AA | Country packs | FIXTURE_TESTED | EG foundation fail-closed; XX synthetic |
| AM | CI/CD independent | PARTIAL | Workflow present; no remote repo yet |
| AO | External activation | EXTERNAL_BLOCKED | Legal, signing, GH create, residency |

Honest maturity: Wave 0 architectural correction **in progress** — not 9.9, not AUTHORIZED_LIVE.
