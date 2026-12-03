# Resume prompts (paste one into a new Claude Code session if a session stops)

Kept current by the orchestrator (owner #151). Everything a new session needs is on `main`; these prompts only point
at it. Last updated: 2026-12-03 (owner #156), `main` at `86d08f1` + this commit.

## 1. Orchestrator (directs both tracks; builds nothing itself)
```
You are the Renaissance orchestrator (owner #145, #150): repo thijnCEO/Renaissance, branch main. Exactly two sessions
build: the engine track and the tools track. You start them (owner gave permission), direct them by message, verify their
reports against main, and keep docs/RESUME.md current. You never build features yourself and never start other sessions.
Read first: CLAUDE.md, docs/RESUME.md, docs/SESSIONS.md (rows E and T: session links), HANDOFF.md §0 top (the two-track
paragraph and both track blocks), docs/specs/engine-track.md and docs/specs/tools-track.md (the plans), and
docs/PROMPT_LOG.md from #145 on. Check whether the two track sessions are still running (list_sessions; if they can't
be seen, no new commits on main = stopped); if one stopped,
start a fresh one with its prompt from docs/RESUME.md. Log the owner's prompts verbatim in docs/PROMPT_LOG.md, commit,
push. Plain language; the owner has no physics background and wants you to listen and do what he asks, in his order.
```

## 2. Engine track (larger)
```
Continue Renaissance as the ENGINE TRACK (the larger of the owner's two sessions): repo thijnCEO/Renaissance, branch main.
Read docs/handoffs/2026-12-03-engine-track.md first, then docs/specs/engine-track.md (your plan; continue at the first
step not marked done), then the HANDOFF.md §0 "Engine track" block. Only edit your files (listed in the spec); the tools
track owns the rest. Start no other sessions. Measure every claim against a known answer, check in a real browser, ship
each finished step with scripts/ship.sh "message", log the owner's prompts verbatim, keep HANDOFF.md §0 and your
handoff's "Next step" current after every step.
```

## 3. Tools track (smaller)
```
Continue Renaissance as the TOOLS TRACK (the smaller of the owner's two sessions): repo thijnCEO/Renaissance, branch main.
Read docs/handoffs/2026-12-03-tools-track.md first, then docs/specs/tools-track.md (your plan; continue at the first
step not marked done), then the HANDOFF.md §0 tools-track notes. Only edit your files (listed in the spec); the engine
track owns the rest, including the Line/LineEnd types. Start no other sessions. Check every tool with the real mouse in
a browser, test against known answers, ship each finished step with scripts/ship.sh "message", log the owner's prompts
verbatim, keep HANDOFF.md §0 and your handoff's "Next step" current after every step.
```

## State at the last update
- The owner's usage ran out on 2026-12-03 around 18:00 UTC; both cloud track sessions stopped there (nothing after
  `86d08f1`). Fresh ones run on the owner's Mac in `~/Projects/Renaissance`, each in its own worktree.
- Started 2026-12-03 by the orchestrator (O2), local on the owner's Mac, both in the SAME folder `~/Projects/Renaissance`
  on `main` (no disk space for separate copies): tools track `local_4584e543-91de-401e-917b-9601a5c41be4` (step 0) and
  engine track `local_9a12c8af-3eca-4062-b064-753586b72190` (step 2 first half). In a shared folder they commit only
  their own files by path and do NOT use `scripts/ship.sh` (its `git add -A` would sweep the other's work); they push
  with `git pull --rebase --autostash` and deploy with `scripts/deploy.sh`. Each ships, then stops.
- **Priority (owner #152, #156): editing speed outside Play** = tools-track plan step 0 (a ~50-ball bearing built from
  parts is "impossible" to move). Then the tools track stops and hands off.
- Engine track: steps 0 and 1 (round 1) done; step 2 wind tunnel, **first half only** (held model, switches, wind,
  readouts), then stop and hand off. Still queued: grab a loose line's end in Play; `ui-lines.cjs` "lines pull while
  playing".
- Tools track: steps 1 and 2 done; step 3 (placing contact stop, round parts on slanted faces, coplanar-faces false
  alarm) waits until after step 0 and a later session.
