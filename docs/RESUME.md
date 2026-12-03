# Resume prompts (paste one into a new Claude Code session if a session stops)

Kept current by the orchestrator (owner #151). Everything a new session needs is on `main`; these prompts only point
at it. Last updated: 2026-12-03 evening (owner #172), `main` at `f75958d` + this commit.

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
- 2026-12-03 evening, local on the owner's Mac, both tracks in the one folder `~/Projects/Renaissance` on `main` (disk
  nearly full, no worktrees). In a shared folder: commit only your own files by path, do NOT use `scripts/ship.sh` (its
  `git add -A` sweeps the other's work); push with `git pull --rebase --autostash`, deploy with `scripts/deploy.sh`.
- **Priority (owner #152-#172): editing speed outside Play.** Tools step 0 shipped (`d10f8bc`), then inside/outside radius
  and turned parts 5x quicker to drag (`f75958d`: Inlet Cone 1.1 s -> 0.22 s per mouse move; collision check 0.9 -> 0.3 s).
  Still far from the ~30 ms target, plus a ~3 s freeze dragging the bearing group. Next: tools step 0c, a contact stop
  that checks only parts actually close, and the hundreds of long grey edge lines in the owner's screenshot (#162).
  The owner's file (Save with Cmd+S) is still wanted. Rule: speed never from rougher surfaces (printable).
- Engine track: wind tunnel done in two halves (`2c6d89a`, `ac30419`; the second cut down and shipped untested at the
  owner's word, #161). Play "still super slow" (#161) is the next engine step. Engine session stopped.
- Queued (tools): measure tool between two edges (#166), clearance readout, step 3 gaps.
