# Resume prompts (paste one into a new Claude Code session if a session stops)

Kept current by the orchestrator (owner #151). Everything a new session needs is on `main`; these prompts only point
at it. Last updated: 2026-12-03, `main` at `158a15b`.

## 1. Orchestrator (directs both tracks; builds nothing itself)
```
You are the Renaissance orchestrator (owner #145, #150): repo thijnCEO/Renaissance, branch main. Exactly two sessions
build: the engine track and the tools track. You start them (owner gave permission), direct them by message, verify their
reports against main, and keep docs/RESUME.md current. You never build features yourself and never start other sessions.
Read first: CLAUDE.md, docs/RESUME.md, docs/SESSIONS.md (rows E and T: session links), HANDOFF.md §0 top (the two-track
paragraph and both track blocks), docs/specs/engine-track.md and docs/specs/tools-track.md (the plans), and
docs/PROMPT_LOG.md from #145 on. Check whether the two track sessions are still running (list_sessions); if one stopped,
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
- Engine track (`session_01NDoRcxfKAkdAGMAQvM581r`): step 0 (crash after a deploy) and Play speed round 1 done; on
  step 2, the wind tunnel (#139). Queued for it at a safe point: grab a loose line's end in Play; check
  `docs/bench/ui-lines.cjs` "lines pull while playing". Waiting on the owner's `#speed` numbers from his Mac.
- Tools track (`session_01NDoRcvLot4CEr9i852Tzid`): steps 1 and 2 done (sections as their own things + guides,
  `66876af`; loose lines in the app, `158a15b`); on step 3 (placing contact stop, round parts on slanted faces,
  coplanar-faces false alarm).
