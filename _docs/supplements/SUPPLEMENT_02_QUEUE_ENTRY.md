# MH-SUP02 (Kiorly Switch) — queued successor, after MH-PARENT and MH-SUP01

- Durable queue: `_docs/WORK_QUEUE.json`, entry `MH-SUP02` (queued once, after `MH-SUP01`).
- Status: **QUEUED_AFTER_MH_PARENT — NOT STARTED.** `started: false`. Predecessors are NOT marked complete.
- Dependencies: `MH-PARENT-2026-12-16` (ACTIVE, claimed 19 Dec 2026 by claude-mh-sup02) and `MH-SUP01`.
- Stored brief: `_docs/supplements/MH_SUPPLEMENT_02.md` — 5288 bytes, 15 lines, SHA-256 `6d7d25bd397be0e66b92da53e3bdd87b57053c3d683983a08eecf8f052c1f300`.
- **Honesty note:** the stored file is the CONDENSED brief handed to the agent on 19 Dec 2026. The exact
  original founder text exists only in the founder conversation and is NOT reproduced here. Do not treat
  this file as the verbatim prompt; ask the founder for the original if wording matters.
- Trigger: manual (no scheduler exists). Resume = read `_docs/WORK_QUEUE.json`, this file and
  `_docs/HANDOVER_MH_PARENT.md`.
- Rule: no competing stream; SUP02 work starts only after the parent handover, on the same Hub state machine.
