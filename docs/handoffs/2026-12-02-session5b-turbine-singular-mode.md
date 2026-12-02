# Handoff: turbine air — near-singular panel mode, then structures (2026-12-02)

## Frame
Renaissance: a general engineering modeller where everything behaves like the real world because of physics, shapes
and materials — never a label or preset (owner: "dont build a rule 'this is considered a turbine'"). Session 5 part 1
built spiral (helical) wakes and a watertight panel pipeline; both are verified on blades, but on the real turbine
rotor the coupled air has a near-singular mode, so the new pipeline is switched off. Measure every claim.

## Read first
- `HANDOFF.md` §0 "START HERE — session 5" (all numbers, suspects, next steps)
- `docs/specs/session5-air-and-heat.md` §Facts, §Plan (step 1 in progress, new step 1b structures)
- `docs/PROMPT_LOG.md` #66–#70 (owner's words: no presets; bolts/glue/braces for bending)

## Open
- Near-singular μ mode on the turbine skin (flat blades run away to −4934 rpm with the pipeline on); guard + root cause.
- Then switch on `simplify` + budget 1200 in `src/sim/airFaces.ts` `PANEL_OPTIONS`, re-measure turbine vs BEM.
- Bearing rattle loses speed ~80× too fast (after the air).
- Plan step 1c ducts/nozzles incl. the owner's jet-engine case (rotor inside a casing + nozzle, one structure): needs one flow solve across bodies + a wake that slows/speeds by itself.
- Plan step 1b structures in Play (bend/snap; bolts, glue × area, braces) — owner asked twice.
- Deploy: owner connects Hostinger Git deploy to branch `deploy`; redeploy with `scripts/deploy.sh` after changes.
- Scratch harnesses (blade grid vs split, rotor torque vs rpm, flick) were in the old session's scratchpad: rebuild
  from the descriptions in HANDOFF if needed.

## Next step
`npm install && npm test`, add your row to `docs/SESSIONS.md`, then find which panels carry the huge μ on the
turbine rotor (pitch 0, `flowOf` with `{...PANEL_OPTIONS, budget: 1200, simplify: PANEL_SIMPLIFY}`).
