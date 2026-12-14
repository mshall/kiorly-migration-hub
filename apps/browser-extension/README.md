# Kiorly Smart Browser Extension

Chromium extension for authorized DOM/table extraction from customer-authenticated SaaS sessions.

## Principles

- Explicit installation approval
- Temporary host permissions / prefer `activeTab`
- Job-bound execution; local pause/stop
- No passwords, unrelated history, all-cookies, or remote code injection
- Cannot control native Windows apps (use Desktop Agent)

## Status

| Item | Status |
|---|---|
| Manifest V3 scaffold | SCAFFOLD |
| Chrome Web Store publisher | EXTERNAL_BLOCKED |
| Firefox/Safari | UNSUPPORTED until demand + compatibility |
