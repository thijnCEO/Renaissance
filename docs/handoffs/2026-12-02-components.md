# Handoff: the component list (2026-12-02, end of session 7)

## Frame
Renaissance: an engineering modeller where things work because of physics, shapes, connections and materials. The owner
(no physics background, plain language) wants **real components under their real names that act like the real ones**.
A component = ordinary parts with real size and weight + a data sheet for the insides we don't model. Every number has a
source; every component passes a known-answer test before it is listed.

## Read first
- `docs/specs/components.md`: all of it (request, decisions, what exists, pitfalls, plan)
- `HANDOFF.md` §0, only "session 7", last five points
- `docs/design-system.md` before touching the interface

## State
Step 1 is live: list (⇧N), 608-2RS bearing, SG90 and MG996R servos, three Pololu gearmotors, controls with live
readings while playing, gyro effect. 215 tests green, checked in Chrome.

## Open, in order
~~Gyro~~ (done as gyro chips, session 8) → section lines in any direction (owner #113) → gears → thread/rope/line → propellers and rotors → pumps and fuel lines → spark plugs (spec §Plan).
One step at a time, shipped before the next. The rest of the project: `docs/handoffs/2026-12-02-full-plan.md`.

## After every step
Owner's prompts verbatim in `docs/PROMPT_LOG.md` (next: #114), `HANDOFF.md` §0, `CHANGELOG.md`, the spec's plan;
`npm test`; browser check; `scripts/ship.sh "message"`. Only `main`, one building session at a time: fetch first, a cloud
session may have pushed. Tell the owner to press Deploy (hPanel → Git) for the live site.

## Next step
Section lines in any direction (spec step 2b, owner #113), then gears: measure tooth contact first (step 3).
