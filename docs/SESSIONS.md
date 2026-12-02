# Session ledger: who did what

> Every agent session that works on Renaissance adds a row here **when it starts** and fills in the outcome **before it ends or hands off**. Hand-offs between agents and sessions stay traceable.
> Columns: session number, the Claude Code session link (from the `Claude-Session:` trailer on its commits), its role, the branch it worked on, the commit range it produced, and a one-line outcome. Details always live in `HANDOFF.md` §0, `CHANGELOG.md` and `docs/PROMPT_LOG.md`.
> To see exactly which session wrote a commit: `git log --format='%h %s%n%(trailers:key=Claude-Session)'`.

| # | Session | Role | Branch | Commits | Outcome |
|---|---|---|---|---|---|
| 1 | (before trailers were used) | Builder | `main` | `463f53b` → `ebf84e8` | Everything up to Play mode core: kernel, Learn, design system, connections & structure check, patterns, smart guides, lift & drag, Rapier Play core; handoff prompt (#1–#40). |
| 2 | https://claude.ai/code/session_01NDoRcvBBCMRMjFGvjWm7Sk | Planner, then builder | `claude/inspiring-sagan-e9zyf6` → merged to `main` | `b3b3d4f` → end-of-session commit | Planner: verified baseline, hinge spike, `docs/plan.md`; owner answered questions (#42). Builder: step 1a contact accuracy, step 1b/c pin hinge from parts + tests, step 2 no preset mechanisms (sim + UI). Found the "sliding in a bore" problem, then fixed it (capsule colliders for round rods: slides at 60°, holds at 20°). Added the turbine test (#45) and friction pairs (#44) to the plan. Then steps 3–6: eyebrows, collision report, rigid-cluster editing + ⌥-detach, spring hand (found and documented the thin-wall levering limit). Merged to `main` after each step; ends at `2100215` + this handoff commit. |
| 3 | https://claude.ai/code/session_01NDoRcwT8Qn4v3jQpFZPTpT | Builder | `main` | `c85fecc` → end-of-session commit | Step 1 holes & cuts (manifold-3d): cut parts remove material — exact mass, rendering, collision check, Play colliders that keep holes open (VHACD measured and rejected: it closes a 6 mm hole to a 5 mm pin). Found + fixed Rapier's unit-scale tolerance (ran in metres → now centimetres): contact accuracy ≈1 mm → 0.06 mm. Pin hinge rebuilt with drilled knuckles. Step 2: measured Rapier vs Jolt on hard levering → Play now runs on Jolt (32/32 held vs Rapier 20/32). Then: layout fix (right panel/toolbar were off-screen), friction pairs (static/kinetic, dry/oiled/PTFE, per contact), cuts show removed mass, Wing preset replaced by a general Profile shape. Left for session 4: remove the `thinSection` lift rule → air on every surface (#56). |
| 4 | https://claude.ai/code/session_01FP3CYTRGc62YssAv3FAw8o | Builder | `main` | `695442f` → (in progress) | Removed the `thinSection` lifting-surface rule; layer 2 air v1 (per-face pressure + skin friction from the relative wind incl. spin) in Play and in the readouts; panel-vs-ball test #59 passes. Next: coupled-face flow model (owner #62). |

## Rules for the next agent
- Add your row first, with your session link from your commit trailer, role and branch.
- If your branch isn't `main`, merge it into `main` when a step is finished and green. The owner asked for `main` to stay current (prompt #42). Note the merge in your row.
- Never rewrite another session's commits.
