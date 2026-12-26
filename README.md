<div align="center">
  <img src="icon.svg" width="72" height="72" alt="dsh-workflow icon">

  # dsh-workflow

  **Declarative YAML workflows for [dsh](https://github.com/deepseek-ai/deepseek-harness) — turn recurring pipelines (release waves, migration waves, inspections) into named, reviewable, resumable agent pipelines.**

  [![npm version](https://img.shields.io/npm/v/@aiwayds/dsh-workflow.svg?label=npm)](https://www.npmjs.com/package/@aiwayds/dsh-workflow)
  [![requires dsh](https://img.shields.io/badge/dsh-%3E%3D0.3.0--rc.1-2A7BFF.svg)](https://github.com/deepseek-ai/deepseek-harness)

  [English](README.md) | [简体中文](README.zh.md)
</div>

<div align="center">
  <h3>Found it useful? <a href="https://github.com/fan56/dsh-workflow/stargazers">Give it a Star on GitHub</a><br>Follow the author on <a href="https://xhslink.cn/o/Qf1iWPJZiM">Xiaohongshu</a></h3>
</div>

## Highlights

- **One file = one pipeline.** Steps declared as a `needs` DAG in a `<name>.workflow.yaml`; the file lives in git and reviews like code. Unknown keys are load errors and `name` must equal the file stem — a broken file fails loudly before any agent starts.
- **Runs on the host's own primitives.** Every step is one subagent dispatch (executor = a roster agent from `~/.dsh/agents/<name>.md`); runs ride dsh's subagent, jobs and approval surfaces — official bundle form, zero core patches.
- **Resume, not restart.** Every step's terminal state lands in a durable Run Store (`.dsh/workflow-runs/<runId>/`); `/workflow resume` replays completed steps from checkpoints, and L1 repair reads each child's session log to salvage steps that actually finished before an interruption.
- **Fan out with `foreach`.** One templated child per item of an upstream array, queued at the workflow layer behind a concurrency bound (default 4).
- **Guardrails before dispatch.** `retry` (max + backoff), `on-error` (fail / skip / continue), `acceptance` regex and substring postconditions, `output` JSON-schema results, `confirm` gates — a confirm step in a background job is skipped with an explicit error, never silently approved.
- **Watch it live.** The TUI widget draws the run as a horizontal stage chain — per-step rounds, tool calls, elapsed time and token subtotal — driven by a file seam, so no tui installed means a clean no-op.
- **Token ledger per step.** After each child settles, the plugin folds its session log into per-step usage: input / output / total tokens, rounds, tool calls, provider and model route. Monitoring is best-effort and can never affect execution.
- **Natural language works too.** `workflow_run` / `workflow_manage` model tools plus a guidance section let the agent create, run and inspect workflows in tui, web or headless — no slash command required.
- **`/wf` for the lazy.** `/wf` opens a picker card over every workflow in the workspace and your personal library (`$DSH_HOME/workflows/`, default `~/.dsh/workflows/`); `/wf <number>` runs it; `/wf list` prints the table.
- **Not competing with the native workflow tool.** One-off orchestration stays on dsh's `workflow` tool; this plugin owns durable, named, repeatable pipelines. Scheduled runs are dsh-cron's job — v1 ships on-demand only.

## A workflow looks like this

```yaml
format: dsh-workflow
version: 1

name: hello
description: Minimal smoke workflow — proves the loader, engine, and dispatch end to end.

steps:
  - id: greet
    executor:
      agent: workhorse        # any ~/.dsh/agents/<name>.md roster agent
    prompt: |
      Reply with exactly this line and nothing else: workflow hello OK
    acceptance:
      - output-matches: "workflow hello OK"
```

Run it with `/workflow run hello.workflow.yaml`; resume an interrupted run with `/workflow resume <runId>`. Two more samples ship in [examples/](https://github.com/fan56/dsh-workflow/tree/main/examples) — a structured seed with a bounded `foreach` fan-out ([fan](https://github.com/fan56/dsh-workflow/blob/main/examples/fan.workflow.yaml)) and the v1 acceptance migration pipeline ([dsh-plugin-wave](https://github.com/fan56/dsh-workflow/blob/main/examples/dsh-plugin-wave.workflow.yaml)).

## Install

Requires **dsh >= 0.3.0-rc.1** (the 0.3.0-rc line; peer range `<0.4.0`) and at least one roster agent in `~/.dsh/agents/`. Pick your build and copy one command.

**Web**

```bash
dsh plugin --profile web add @aiwayds/dsh-workflow
```

**Desktop**

```bash
dsh plugin --profile desktop add @aiwayds/dsh-workflow
```

Restart dsh after installing, then start it with `dsh --profile <your-profile>`. To integrate a custom profile by hand, the package ships an installer: `node scripts/install-profile.mjs --profile <name>` (add `--npm [version]` to install from the registry instead of linking a checkout; `--check` verifies, `--uninstall` removes).

## Turn it on

| Where | What to do |
|---|---|
| First workflow | Ask the agent to write a `<name>.workflow.yaml` into the personal library `~/.dsh/workflows/` (project-only ones go in the launch directory), or copy one from [examples/](https://github.com/fan56/dsh-workflow/tree/main/examples) |
| Pick & run | `/wf` opens the picker card; `/workflow run <file> [--wait]` runs a file (default background: returns the run id and job id immediately) |
| Watch | The TUI stage-chain widget updates live; `/workflow runs [limit]` lists recent runs; `/workflow show <runId>` prints steps, tokens and errors |
| Interrupted | `/workflow resume <runId>` replays completed steps from checkpoints; `/workflow rerun <runId>` starts the stored workflow fresh |
| Housekeeping | `/workflow stop [runId]` aborts a background run; `/workflow prune [--keep N]` keeps only the newest N terminal runs (default 100) |

## More details

- **Full spec** — [docs/SPEC.md](https://github.com/fan56/dsh-workflow/blob/main/docs/SPEC.md): architecture, engine rules, run governance and the failure matrix
- **Command table** — `/workflow help` in dsh
- **Bundled skill** — `dsh-workflow-config` loads automatically when you ask the agent to create, run or inspect workflows
- **No config keys.** Governance defaults are built in (fan-out concurrency 4, prune keeps 100 runs); workflows are plain YAML with no plugin-side config surface

<div align="center">
  <h3>Found it useful? <a href="https://github.com/fan56/dsh-workflow/stargazers">Give it a Star on GitHub</a><br>Follow the author on <a href="https://xhslink.cn/o/Qf1iWPJZiM">Xiaohongshu</a></h3>
</div>

---

Licensed under the [Apache 2.0-NC License](./LICENSE) (identifier: LicenseRef-Apache-2.0-NC; NC = No Claude, not Non-Commercial). Source-available, not OSI-approved open source. The license text comes from [try-works/apachenc](https://github.com/try-works/apachenc) with its optional automated-agent notice removed. Copyright 2026 fan56.
