# ADR-211: Independent Kiorly Migration Hub service

- Status: **ACCEPTED** (15 Dec 2026)
- Supersedes: Clinic [ADR-210](https://github.com/mshall/kiorly-clinic/blob/main/Docs/adr/ADR-210-migration-hub.md) **service ownership** decision (“Nest module inside Clinic / no new microservice”)
- Does **not** supersede ADR-210 honesty rules: AI non-authority, Marketplace never auto-on, evidence labels, read-only agent scope, no remote shell

## Context

ADR-210 placed Migration Hub inside `mshall/kiorly-clinic` as a Nest orchestration module linking `ImportJob`, `OpsMigrationJob`, and `BgSwitchProject`. That delivered useful groundwork (lifecycle, Mh* models, connector SDK cores, wizard/ops UI) but violates the long-term platform strategy:

- Clinic becomes the mandatory host of a cross-vertical capability.
- Pharmacy / Lab / Radiology / Dental / Nursing / future products cannot scale migration independently.
- Persistence, security roles, feature flags, deploy lifecycle, and failure isolation stay Clinic-coupled.
- Global country packs and execution providers cannot evolve without Clinic releases.

## Decision

1. **Kiorly Migration Hub is an independently deployable shared platform service** owned by repository `mshall/kiorly-migration-hub` (logical ownership). Physical infra may be shared during the pilot; databases, credentials, deploy artifacts, and service identity remain separate.
2. **Products never host the Hub.** Products publish **versioned target adapters** and **migration receivers**. Hub never writes product operational databases.
3. **Extension dimensions are separate registries:** target adapters, source connectors, execution providers, country packs, parsers, validators, transformation/reconciliation policies, AI providers, storage providers.
4. **Intelligent Execution Router** selects authorized extraction methods; security and correctness cannot be traded for cost or automation.
5. **Browser-first / zero-installation by default**; Windows Desktop Agent, portable agent, extension, cloud browser RPA, and remote desktop are first-class when required — never mocks-as-production.
6. **Clinic Nest module becomes a temporary compatibility façade** during extraction: soft-links to product importers remain; new durable orchestration jobs are created in the Hub after cutover. Two orchestrators must never advance the same job concurrently.
7. **Platform flags** use `migration.*` keys (e.g. `migration.hub.enabled`). Clinic `clinic.migration_hub_v1` is a temporary alias only.
8. **Dr Ahmed / live PHI** must not be used for extraction testing. Synthetic Legacy Lab is mandatory.

## Consequences

- Architecture fitness tests fail CI if Hub imports Clinic/vertical source, writes product DBs, or hardcodes vertical/country switches in core orchestration.
- Shared contracts publish via `kiorly-contracts`; pure engines may live in `@kiorly/engines` with versioned interfaces — no duplicate runtime orchestrators.
- BgSwitchProject remains the **commercial** project reference; Hub owns **technical** migration projects.
- Production activation still requires legal, residency, connector certification, and customer authorization — architecture independence ≠ authorized live.
- Cost: independent container + DB role on shared cluster for pilot; on-demand workers; no permanent unused browser fleets.

## Decommissioning conditions (Clinic façade)

Disable Clinic job creation only after:

1. Independent Hub API healthy in authorized env.
2. Idempotent state transfer + shadow-read parity for open jobs.
3. UI consumers switched.
4. Audit history preserved.
5. Fitness gates green.

Never delete operational Mh* / audit rows as “cleanup.”
