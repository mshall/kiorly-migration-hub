# Portable Migration Agent (packaging profile)

Temporary, attended packaging of the **same agent core** used by the installed Windows migration agent — not a separate product and **not zero-install**.

## How it differs from the installed agent

| Dimension | Installed Windows agent | Portable packaging profile |
|---|---|---|
| Lifetime | Persistent install (MSI / app registration) | Temporary session directory; remove after job |
| Privilege | Machine-scoped enrollment after install | Job-bound enrollment only; no permanent service |
| Distribution | Signed installer (EXTERNAL_BLOCKED until cert) | Signed portable bundle when available; same signing gate |
| Cleanup | Uninstall / residual logs under policy | Mandatory cleanup of working tree + temp extracts |
| Core library | Shared agent-protocol + extraction cores | **Same cores** (`@kiorly/migration-agent-protocol`, connector plans) |
| Platforms | Windows-first installed shell | Windows portable first; mac/linux adapters later via same protocol |

## What “portable” means here

1. **Same core** — enrollment (`EnrollmentToken`, `DeviceIdentity`, `JobAuthorization`), capability negotiation, and read-only extraction rules are shared with the installed agent. Portable is a *packaging and lifecycle* profile, not a fork of security policy.
2. **Temporary execution** — runs from an extracted working directory for one authorized job (or a short attended session). No background watcher, no always-on remote access.
3. **Cleanup** — after the job completes or is cancelled, delete the working tree, quarantine extracts, and local caches. Residual install footprints are out of scope for this profile by design.
4. **Not zero-install** — still requires unpacking a runtime (or using a pre-provisioned customer-approved toolkit). There is no “download a single script and escalate” path. Dependencies and runtimes remain explicit.

## Prohibited (same hard rules as installed agent)

- `remote_shell`, `arbitrary_exec`, `privilege_escalation`
- Hidden persistence / unattended install
- OS credential harvesting
- Writing to source clinical systems
- Shipping **unsigned** binaries as production agents (EXTERNAL_BLOCKED)

## Status

| Item | Evidence label |
|---|---|
| Packaging profile documented | BUILT (this README) |
| Shared enrollment protocol | FIXTURE_TESTED (`packages/agent-protocol`) |
| Portable binary / signed bundle | EXTERNAL_BLOCKED (signing + publisher) |
| mac/linux adapter shells | MISSING (protocol ready; shells not started) |

See also: `apps/windows-migration-agent/README.md` for the installed profile.
