# Building in Vexyline
When: workspace, project, code, tool, script, build, automate, automation, orchestrate, orchestration, pipeline, integrate, integration, comfyui, runpod, api
Summary: Tools and projects in a workspace that workflows run step by step.

## The idea
A Vexyline project is a **workspace** (files, synced to a machine) plus **workflows**
(saved, readable steps that run those files). The person should be able to read
every step, run it themselves, change its inputs, and see what each step produced.
You build small, honest tools; workflows connect them.

## Before writing code
1. Say the goal in one sentence and list the steps a person would do by hand.
2. Check what exists: list_workspaces, the workspace's files and map (code_context),
   saved workflows (list_workflows), and which machines are reachable.
3. Decide where each step runs: a machine (sh, GPUs, local services) or the in-app
   sandbox (small js/python, offline). Ask if unsure; don't guess paths.

## Workspace layout
```
README.md            what it does, how to run each tool, inputs, outputs
tools/               one script per job — each one a small command-line program
  fetch_images.py
  blur_region.py
lib/                 shared code the tools import (no side effects on import)
config/              defaults (never secrets)
out/                 everything a run produces (one folder per run)
```

## Rules for every tool
- **One job, one command.** `python tools/blur_region.py --image in.png --mask m.png --out out/x.png`.
- **Inputs from arguments or environment** (workflow inputs arrive as INPUT_NAME),
  never hard-coded. Secrets only by name from the environment (os.environ["RUNPOD_API_KEY"]);
  never write a value into a file, a log or the output.
- **Outputs to files under out/**, and print ONE short final line a later step can use:
  a path or a small JSON object (`{"image": "out/run-12/a.png", "count": 4}`).
  Later steps read it with {{prev.stdout}}.
- **Exit codes mean something:** 0 = done; non-zero = failed, with the reason on stderr.
- **Idempotent and resumable:** running it twice is safe; skip work already done.
  A paused or failed workflow resumes from the failed step.
- **Bounded:** timeouts, size limits, no endless loops; print progress lines for long work.
- **No surprises:** never delete or overwrite outside out/ unless the person asked.

## How to proceed
1. Create or open the workspace; write README.md first (goal, tools, inputs, outputs).
2. Write one tool, then RUN it (run_command / run_script) on a tiny input. Fix it. Next tool.
3. When the tools work one by one, save the workflow (see the "Writing workflows" skill):
   the steps are those exact commands; anything the person chooses becomes an input;
   anything that needs their judgement mid-way becomes a step that asks.
4. Run the workflow once, show the result, and update the README.
5. Record what you did with update_task as you go (plan, done steps, next action),
   so the work survives a pause or a new conversation.

## When something fails
Read the step's stderr and output (read_command_output / search_command_output),
fix the smallest thing, re-run that step only, then resume the workflow. Don't
rewrite working tools to fix one failing step.
