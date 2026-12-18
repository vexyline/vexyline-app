# Writing workflows
When: workflow, workflows, step, steps, routine, run, pipeline, inputs, input, ask, schedule, automate
Summary: The workflow format — steps, inputs, questions between steps, passing results, testing.

## Format
~~~
# Blur faces in new photos
Machine: Blade runner
Workspace ID: ws_abc123
Input: folder = ~/comfyui-exports — Where the photos are
Input: strength (number) = 12 — Blur strength
Input: mode (preview|apply) = preview — Preview only, or write the files

## 1. Find the photos
```sh
python tools/list_images.py --dir "$INPUT_FOLDER"
```
## 2. Check before changing files
> ask: go (yes|no) — Blur these photos now?
```sh
python tools/blur.py --list "{{prev.stdout}}" --strength "$INPUT_STRENGTH" --mode "$INPUT_MODE"
```
~~~

## Rules
- **A step = one command** that already worked by itself. Use the tools in the
  workspace (tools/…); keep step code short.
- **Inputs** for anything the person chooses (paths, counts, modes): `Input: name (type) = default — label`.
  Types: text, `(number)`, or choices `(a|b|c)`. Read them as environment variables
  `$INPUT_NAME` (quoted in sh) — not pasted into code. Sandbox steps get `INPUTS`.
- **A step that asks** (`> ask: name (yes|no) — question`) pauses the run until the
  person answers — use it before anything irreversible, or when a choice depends on
  what earlier steps found.
- **Passing results:** a step prints one final line; the next uses {{prev.stdout}},
  or {{steps.N.stdout}} for an earlier one. Prefer a path or small JSON.
- `> on failure: continue` for optional steps, `> on failure: retry 2` for flaky
  network calls, `> timeout: 600` for long ones.
- Secrets by name only ($RUNPOD_API_KEY), allowed by the person in Settings.

## Testing
Run each command alone first. Then run_workflow with inputs; if it says it needs
inputs, ask the person. If a run pauses on a question, ask exactly that question
and resume_workflow with the answer. After a failure, fix that step and resume.

## Telling the person
Say what the workflow does, its inputs (and defaults), where it pauses to ask,
and that they can run it themselves from the Library — changing the inputs there.
