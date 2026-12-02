---
name: handoff
description: Hand the next task to a fresh session instead of compacting. Use when the context is getting full (long session, many large tool results, a context warning) and the user moves on to a new task, or when the user says "hand off", "new session for this", "start fresh". Compact only when still in the middle of the same task.
---

# Handoff instead of compaction

In this project a long session is not compacted for a new task: it hands off. Compaction loses detail silently; a
handoff writes down what matters and the next task starts with a clean context.

## When
- **Hand off**: the context is heavy (roughly two thirds full, or earlier details are getting hazy) AND the work moves
  to a new task or a clearly separate phase. Also whenever the user asks.
- **Compact**: the context is heavy but you are in the middle of the same task (a half-done change, a failing test
  you are fixing). Reach a clean stopping point first when you can.
- **Neither**: plenty of room left. Keep going.

## Layers (progressive disclosure: each session reads only what it needs)
1. **Always loaded** – the project memory index (`MEMORY.md` + memory files). Permanent rules and project facts live
   there, never in a handoff. Add to it only what stays true across tasks.
2. **The handoff** – `docs/handoffs/YYYY-MM-DD-<task>.md`. Lean, under ~40 lines: the frame, what to read, what's
   open. It routes; it doesn't explain. Too thin loses things, too long bloats the next context: if a section grows,
   move it into a spec and link it.
3. **Spec + plan** – `docs/specs/<task>.md`: the request verbatim, facts already found, design, open questions,
   numbered steps. Sections with clear headings, so a session can be told "read §Facts and §Step 3" only.
4. **What exists** – the numbered docs in `docs/` (01–NN) describe what has been built. The handoff links the
   relevant ones; it never copies them.

## How
1. **Clean point.** Nothing half-edited. Run the builds/tests you'd run anyway; note anything red.
2. **Write or update the spec** (`docs/specs/<task>.md`, template below) when the next task needs one.
3. **Write the handoff** (`docs/handoffs/...`, template below).
4. **Memory**: one line in the project memory: what was finished, where the handoff is.
5. **Start the next session** with `mcp__ccd_session__start_session` (`context: "fresh"`). The brief: the task in one
   line and "read `docs/handoffs/<file>` first". `background`: the 3–5 facts that matter most. If the user asked
   for the next task in this message, `initiation: "user_asked"`.
6. **Tell the user** in two lines: what was finished here, and the link to the new session.

## Handoff template (lean)

```markdown
# Handoff: <task> (<date>)

## Frame
<3–5 lines: what the product is, where this task fits, the one or two rules that matter for it>

## Read first
- `docs/specs/<task>.md` – §Request, §Facts, §Plan (the rest when needed)
- `docs/NN-....md` – §<section> (only the parts that matter)

## Open
- <what is not done, what is blocked, questions waiting on the user>

## Next step
<the single first thing to do>
```

## Spec template

```markdown
# <Task>
## Request (verbatim)
## Facts (found already, with where)
## Decisions (with reasons)
## Files
## Build, test, deploy
## Open questions
## Plan (numbered steps; mark each done as you go)
```

## Picking up and pruning
A session started from a handoff reads it, checks "Open" against the code (things may have moved), then works from
the spec's plan. When the task is done: mark the plan's steps done, write what was built into the numbered docs,
and prune the handoff (delete it, or reduce it to one "Finished <date>, see docs/NN" line).

## In this repository (Renaissance)
- Layer 1 (always loaded) is `CLAUDE.md` at the repo root. Layer 4 ("what exists") is `HANDOFF.md` §0 + `CHANGELOG.md`
  + `docs/plan.md` (there are no numbered docs yet). Every owner prompt also goes verbatim into `docs/PROMPT_LOG.md`.
- In cloud sessions the session-starting tool is `mcp__claude-code-remote__create_session` (source_url = this repo,
  source_revision = main); `mcp__ccd_session__start_session` exists only in the desktop app.
