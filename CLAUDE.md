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
- **Current handoffs (owner #145: exactly two sessions):** larger = engine track `docs/handoffs/2026-12-03-engine-track.md` (spec `docs/specs/engine-track.md`: Play speed, wind tunnel, the roll-out drone, structures, air, heat); smaller = tools track `docs/handoffs/2026-12-03-tools-track.md` (spec `docs/specs/tools-track.md`: section lines any direction, loose lines in the app, tool gaps, clearance, pull-out). Each owns its files (see the specs). Start no other sessions. Ship a finished step with `scripts/ship.sh "message"`. Speed and tool checks in a real browser: `docs/bench/`.
- **If a session stopped (usage ran out):** paste the matching prompt from `docs/RESUME.md` (orchestrator, engine track, tools track) into a new session. The orchestrator keeps that file current.
