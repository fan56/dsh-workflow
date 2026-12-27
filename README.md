<div align="center">
  <img src="icon.svg" width="72" height="72" alt="dsh-workflow icon">

  # dsh-workflow

  **Declarative YAML workflows for [dsh](https://github.com/deepseek-ai/deepseek-harness) — standalone Web & Desktop UI, resumable pipelines, and live monitoring with zero extra plugin dependencies.**

  [![npm version](https://img.shields.io/npm/v/@aiwayds/dsh-workflow.svg?label=npm)](https://www.npmjs.com/package/@aiwayds/dsh-workflow)
  [![requires dsh](https://img.shields.io/badge/dsh-%3E%3D0.3.0--rc.1-2A7BFF.svg)](https://github.com/deepseek-ai/deepseek-harness)

  [English](README.md) | [简体中文](README.zh.md)
</div>

<div align="center">
  <h3>Found it useful? <a href="https://github.com/fan56/dsh-workflow/stargazers">Give it a Star on GitHub</a><br>Follow the author on <a href="https://xhslink.cn/o/Qf1iWPJZiM">Xiaohongshu</a></h3>
</div>

## Highlights

- **Standalone out of the box.** Omit `executor` or set `agent: default` to inherit the active session's model and tools — no `~/.dsh/agents/*.md` roster or companion plugins required. Optional roster files add named personas whenever you want them.
- **Native Web & Desktop experience.** Ships a dedicated **Workflows** panel (with **Workflows**, **Runs**, and **Settings** tabs), a left sidebar entry (`order: 15`) with a live running/waiting badge, a **Session Panel Activity** feed (`order: 260`), a compact **Right Sidebar Run Monitor** tab, and a native `/wf` popup picker.
- **Human confirmation gates that work everywhere.** Steps marked `confirm: true` pause in `waiting_confirm` and race the Web/Desktop banner (**Approve / Skip / Stop**), `/workflow confirm`, and host `userQuestions`.
- **One file = one pipeline.** Steps declared as a `needs` DAG in `<name>.workflow.yaml`; unknown keys fail loudly and `name` must match the file stem. Start fast from 3 built-in standalone templates (`hello-check`, `fan-out-research`, `guarded-action`).
- **Resume, not restart.** Every step's terminal state lands in `.dsh/workflow-runs/<runId>/` with tracked cross-workspace discovery (`$DSH_HOME/workflow-roots.json`); `/workflow resume` replays completed checkpoints and L1 repair salvages finished child sessions after interruptions.
- **Fan out with `foreach` and watch cost.** Bound parallel child runs behind `defaultConcurrency` (1–16, default 4), inspect expandable child outputs and errors, and review folded per-step token ledgers.
- **Clean coexistence.** Coexists with `dsh-subagent-registry`, `dsh-orchestrator`, `dsh-feishu`, `dsh-cron`, `dsh-ask-router`, and `dsh-tui-pi` without claiming `ctx.workflowEngine`. Optional services are lazily bound so `dsh-base`, headless, and TUI profiles boot cleanly.

## A workflow looks like this

```yaml
format: dsh-workflow
version: 1

name: hello
description: Minimal standalone smoke workflow.

steps:
  - id: greet
    prompt: |
      Reply with exactly this line and nothing else: workflow hello OK
    acceptance:
      - output-matches: "workflow hello OK"
```

Run it from the **Workflows** panel, `/wf`, or `/workflow run hello`. Resume an interrupted run with `/workflow resume <runId>`. More samples live in [examples/](https://github.com/fan56/dsh-workflow/tree/main/examples) — [hello](https://github.com/fan56/dsh-workflow/blob/main/examples/hello.workflow.yaml), [fan](https://github.com/fan56/dsh-workflow/blob/main/examples/fan.workflow.yaml), and [dsh-plugin-wave](https://github.com/fan56/dsh-workflow/blob/main/examples/dsh-plugin-wave.workflow.yaml).

## Install

Requires **dsh >= 0.3.0-rc.1** (`<0.4.0`). No roster files or other `@aiwayds/dsh-*` plugins are required.

**Web**

```bash
dsh plugin --profile web add @aiwayds/dsh-workflow
```

**Desktop**

```bash
dsh plugin --profile desktop add @aiwayds/dsh-workflow
```

Restart dsh after installing.

## Settings (live, no restart)

| Key | Default | Description |
|---|---|---|
| `navbarEntry` | `auto` | Left sidebar Workflows entry: `auto` (show), `show`, or `hide` |
| `defaultConcurrency` | `4` | Default workflow-layer `foreach` concurrency limit (`1`–`16`) |
| `maxRetainedRuns` | `100` | Default newest terminal runs kept when pruning (`5`–`1000`) |
| `showSessionActivity` | `true` | Show running/waiting workflows in the Session Panel activity list |

## Use it

| Where | What to do |
|---|---|
| Web / Desktop panel | Open **Workflows** from the left sidebar to create, preview, validate, edit, run, inspect, confirm, resume, rerun, or prune |
| Right sidebar monitor | Click any run in Session Panel activity or pick a zero-input workflow in `/wf` to watch steps side by side with chat |
| Slash commands | `/wf` picker, `/workflow run <name\|file> [--wait]`, `/workflow confirm <runId> <stepId> <approve\|skip\|stop>`, `/workflow runs`, `/workflow show <runId>`, `/workflow resume <runId>`, `/workflow rerun <runId>`, `/workflow stop [runId]`, `/workflow prune [--keep N]` |
| Natural language | `workflow_run` / `workflow_manage` model tools and the bundled `dsh-workflow-config` skill work in web, desktop, tui, and headless |

## More details

- **Full spec** — [docs/SPEC.md](https://github.com/fan56/dsh-workflow/blob/main/docs/SPEC.md)
- **Changelog** — [CHANGELOG.md](https://github.com/fan56/dsh-workflow/blob/main/CHANGELOG.md)
- **Command help** — `/workflow help` in dsh

<div align="center">
  <h3>Found it useful? <a href="https://github.com/fan56/dsh-workflow/stargazers">Give it a Star on GitHub</a><br>Follow the author on <a href="https://xhslink.cn/o/Qf1iWPJZiM">Xiaohongshu</a></h3>
</div>

---

Licensed under the [Apache 2.0-NC License](./LICENSE) (identifier: LicenseRef-Apache-2.0-NC; NC = No Claude, not Non-Commercial). Source-available, not OSI-approved open source. Copyright 2026 fan56.
