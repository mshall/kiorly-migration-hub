# Windows Desktop Migration Agent

Production-grade native agent for authorized extraction when browser-first methods are insufficient.

## Technology

- .NET 8 LTS (Windows)
- WPF UI (Arabic + English)
- Shared core library with portable packaging profile
- UI Automation / MSAA for assisted desktop RPA
- Outbound-only connectivity; job-bound enrollment; mTLS

## Status

| Capability | Status |
|---|---|
| Capability contract (shared) | FIXTURE_TESTED (`@kiorly/migration-core` agent contract) |
| Native UI shell | SCAFFOLD (this folder) |
| Desktop RPA recipes | MISSING |
| Signed MSI / code signing | EXTERNAL_BLOCKED (certificate + publisher account) |
| Production distribution | EXTERNAL_BLOCKED — never ship unsigned binaries to real providers |

## Prohibited

- Remote shell / arbitrary command execution
- Hidden permanent access
- OS credential harvesting
- Security software evasion
- Unauthorized privilege escalation
