# Handoff: stress-test the world (2026-12-02)

## Frame
Renaissance: a general engineering modeller — everything must behave like the real world because of physics,
shapes and materials, never a label or preset. If it wouldn't happen in real life it must not happen here, and
vice versa. This task: try to break it. Build scenes from plain parts, predict the real-world answer from a
textbook/published source first, run them (tests + Play + the live site), and record every mismatch with numbers.
Fix nothing big here — log findings so builder sessions (5b etc.) can fix them; small obvious bugs may be fixed.

## Read first
- `HANDOFF.md` §0 "START HERE — session 5" (what works, known limits) and §0.5 (owner's ideas)
- `docs/specs/session5-air-and-heat.md` §Facts, §Plan (what is known-broken: don't re-report it, measure it)
- `src/app/examples.ts` (scenes, incl. the "Test:" ones), `src/sim/*.test.ts` (how scenes are run headless)

## Stress list (each: real-world prediction with source → measured → verdict)
- Spin: flywheels/fans at 100–5000 rpm (cap now 5000), unbalanced rotors, spin-down in a bushing (known ~80× too fast).
- Contacts: stacks, ramps at μ thresholds, pins in bores of 5 sizes, fast impacts (tunnelling), heavy on thin walls.
- Air: drop tests (#59), wings past stall, holes, Mars/altitude, tilted sheets (should flutter — known: don't yet).
- Structure: 10 kg ball on Ø6 mm rod (readout fails, Play doesn't bend — step 1b), bolts/glue once built.
- Ducts/nozzles (owner #71–#72): open rotor vs the same rotor in a duct vs a jet-engine-like build (rotor inside a
  casing that narrows to a nozzle): thrust and power vs actuator-disc theory and published ducted-fan data. Expected
  today: no gain (bodies don't share one flow; prescribed wake) — measure and record, plan step 1c.
- App: big models (1000+ parts), long Play runs, save/reopen in the browser shelf, the live Hostinger site.

## Open
- Live site address: ask the owner (hPanel → Websites); deploy with `scripts/deploy.sh` (branch `deploy`).

## Next step
Add your row to `docs/SESSIONS.md`, `npm install && npm test`, then write `docs/stress-tests.md` (table:
scene, prediction + source, measured, verdict) and start with the spin and contact items.
