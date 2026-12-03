# Renaissance — always-loaded project memory

- **What it is:** a general engineering modeller (TypeScript, React, three.js, Jolt physics, manifold-3d, Tauri shell).
  Everything must behave like the real world **because of physics, shapes, connections and materials — never a
  label, preset or rule about what something "is"**. If it wouldn't work in real life it must not work here, and vice versa.
- **Owner:** no physics background — explain in plain language; every number gets a plain-language Why?.
  Design: calm, artisan Leonardo × defense ("Ink & Instrument", `docs/design-system.md`), no vibecoded tells.
- **Every step:** log the owner's prompts verbatim + interpretation in `docs/PROMPT_LOG.md`; update `HANDOFF.md` §0 and
  `CHANGELOG.md`; `npm test`; commit; push to `main`. Measure before claiming; check in the browser before saying it works.
- **Where things are:** vision/rules `docs/HANDOFF_PROMPT.md`; exact state `HANDOFF.md` §0; plan `docs/plan.md`;
  sessions `docs/SESSIONS.md`; long sessions hand off with the `handoff` skill (`.claude/skills/handoff/`).
- **Current handoff:** `docs/handoffs/2026-12-03-tailsitter-parts.md` (lines and springs done; next the owner's roll-out tail-sitter from parts; spec `docs/specs/rollout-tailsitter.md`). Components plan `docs/specs/components.md`; full plan `docs/handoffs/2026-12-02-full-plan.md`. Ship a finished step with `scripts/ship.sh "message"`. Speed and tool checks in a real browser: `docs/bench/`.
