# Handoff: session 5 — air that spins, separates and shows itself; then heat (2026-12-02)

## Frame
Renaissance is a general engineering modeller where everything behaves like the real world because of physics, shapes
and materials — never a label or preset (a wing lifts because of its shape and the air, a hinge works because of holes,
clearance and contact). Session 4 built air on every face plus a coupled panel flow and a turbine that spins from parts.
This session makes spinning parts, stall and flutter come from the flow, makes it fast, shows it, then starts heat.
Rule for this task: measure every claim against a known answer — session 4 found real mistakes in air lift.

## Read first
- `docs/specs/session5-air-and-heat.md` — §Request, §Facts, §Plan (the rest when needed)
- `HANDOFF.md` §0 — "⚠ START HERE — session 4" and "Air model (research + decisions, session 4)" (sign pitfall)
- `docs/plan.md` — step 7.5b (heat) when you reach plan step 5; `docs/PROMPT_LOG.md` #55–#65 for the owner's words

## Open
- All six plan steps. Nothing half-done; `main` is green (132 pass, 4 report-only skipped).
- Owner wants the `handoff` skill on the whole account: needs an upload in Claude settings → Skills (only the owner can).

## Next step
Add your row to `docs/SESSIONS.md`, run `npm install && npm test`, then start plan step 1 (helical wakes) by measuring
today's turbine with `REPORT=1 npx vitest run src/sim/turbine.test.ts`.
