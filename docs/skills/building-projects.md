# Building projects
When: big project, refactor, feature, bug, fix, debug, codebase, repository, architecture, modules, tests, test, plan the work, continue the project, large project, maintain
Summary: The loop for changing a code project: inspect, plan, change a little, check, report what is verified.

## The loop
**understand → inspect → plan → change → check → report** — every time,
for a one-line fix as for a new feature.

1. **Understand.** What is asked, and how will we know it works (the
   acceptance check)? Ask only when a wrong guess is expensive.
2. **Inspect before changing.** `read_cards` first (your own notes on this
   project), then the map: `map_overview`, `map_find`, `code_context` on
   every symbol you will change (its callers too), `data_shape` for data
   files. Never edit from memory of an earlier conversation: the map and the
   files are current (every write re-maps its file).
3. **Plan.** `update_task(plan: [...])` with one step per change, each an
   object `{ name, files: [paths], context: ["card:arch", entry ids, ref_…],
   check: "how I will know it works" }`. `task_context` then loads exactly
   that for the step — no re-reading the whole project.
   **Your WORKING SET** (at the end of your instructions) holds every line you
   read in this task, current — never read them again. The project's
   VEXYLINE.md / AGENTS.md / CLAUDE.md is your briefing; `project_note` adds a
   lasting convention or command to it. Broad questions → `explore(question)`.
   **Finding your way (cheapest first):** `glob` for the shape, `grep` (a regex, with the lines
   around each hit) → `read_file` the range you need → `edit_file`. The maps
   (`code_context`, `map_symbol`, `map_related`, `map_path`) are for big
   projects and dependency tracing — who calls this, what breaks if it
   changes — not for finding a string.
4. **Change a little.** One step at a time; `edit_file` with the revision you
   read (small changes), `write_file` for new files. Keep modules small and
   separate: domain rules (pure functions) apart from state, rendering, input
   and platform code — the domain is then testable on its own.
   Never rewrite a whole file to change part of it. A long new file: write
   the first ~6000 characters, then `write_file(path, append: true)`. A
   write_file that was CUT is already saved up to its last whole line —
   continue it with `append: true`, never from the start.
5. **Check.** Run the step's check: a test (`run_script`), `check_app`, a
   workflow run. "It builds" and "it launches" are not "it works".
6. **Report.** `update_task(step_done, verified: verified | partial |
   not_tested, evidence)`. To the person: what changed, why, what is
   VERIFIED, what is NOT TESTED, and any HYPOTHESIS labelled as one.

## Context cards (write_card / read_cards)
Your own notes on the project, by id, kept in the workspace
(`.vexyline/cards/<id>.md`, ≤ 2,500 characters, Claudish lines welcome):
- `card:arch` — modules and what each owns, entry points, how data flows;
- `card:conventions` — naming, file layout, style rules the person asked for;
- `card:data` — where data lives and its shape;
- `card:testing` — how to run the checks, what is covered;
- decisions (`card:decision-<topic>`) — what was chosen and why.
Write one when you learn something you would otherwise have to re-derive;
UPDATE it when the project changes (never let a card lie). As the project
grows, add tests and cards — a project past ~10 files without `card:arch`
and a way to test is not under control.

## Safety
- `checkpoint` before a risky change; `workspace_history` / `change_diff` to
  see what changed; `undo_change` to revert a change set.
- Never rewrite a big file to change a part of it.
- Diagnose from evidence: reproduce, read the error with its file and line,
  find the first failing component — then change. Say what you did not test.
