# Resume prompts (paste one into a new Claude Code session if a session stops)

Kept current by the orchestrator (owner #151). Everything a new session needs is on `main`; these prompts only point
at it. Last updated: 2026-12-03 late (owner #175, paused), `main` at `a95d8db` + this commit.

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
- **PAUSED by the owner (#175, 2026-12-03 late):** "forget this for a while"; he is looking at existing Mac software for
  modelling and wind-tunnel simulation instead. No session is building. Resume only when he asks.
- Everything shipped is live: the deploy branch's last build is `f75958d` (checked by the tools track, #174).
- Shared-folder rule still applies if two tracks run in `~/Projects/Renaissance` on `main` (disk nearly full, no
  worktrees): commit only your own files by path, never `scripts/ship.sh` (`git add -A`); push with
  `git pull --rebase --autostash`, deploy with `scripts/deploy.sh`.
- **On resume, first:**
  1. Engine track: the wind tunnel looks dead on the owner's glider (#173, screenshot in PROMPT_LOG): smoke stuck on
     "Working out the smoke..." after 33 s, lift -0.006 N at 25 m/s while drag 0.48 N, and the World tab's flow numbers
     read 0 because they follow "Airspeed", not "Wind in Play". The tunnel's second half shipped untested (#161).
     Also Play "still super slow" (#161).
  2. Tools track step 0c (not started): a contact stop that checks only parts actually close; the hundreds of long grey
     edge lines (#162). Now: Inlet Cone 0.22 s per mouse move (target ~0.03 s), ~3 s freeze dragging the bearing group.
     Notes in `docs/handoffs/2026-12-03-tools-track.md`. The owner's file (Cmd+S) is still wanted. Rule: speed never from
     rougher surfaces.
- Queued (tools): measure tool between two edges (#166), clearance readout, step 3 gaps.
