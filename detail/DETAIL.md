### Found it useful? [Give it a Star on GitHub](https://github.com/fan56/dsh-workflow/stargazers) · Follow the author on [Xiaohongshu](https://xhslink.cn/o/Qf1iWPJZiM)

![Example feature preview](preview.svg)

Declarative YAML workflows for dsh — standalone Web & Desktop UI, resumable pipelines, and live monitoring with zero extra plugin dependencies.

## Highlights

- **Standalone out of the box.** Omit `executor` or set `agent: default` to inherit the active session's model and tools — no `~/.dsh/agents/*.md` roster or companion plugins required.
- **Native Web & Desktop UI.** Dedicated **Workflows** panel (Workflows / Runs / Settings tabs), left sidebar entry with a live running/waiting badge, **Session Panel Activity** feed, compact **Right Sidebar Run Monitor** tab, and a native `/wf` popup picker.
- **Human confirmation gates.** Steps marked `confirm: true` pause in `waiting_confirm` and race the Web/Desktop banner (**Approve / Skip / Stop**), `/workflow confirm`, and host `userQuestions`.
- **One file = one pipeline.** Steps declared as a `needs` DAG in `<name>.workflow.yaml`; unknown keys fail loudly and `name` must match the file stem. Includes 3 zero-roster templates (`hello-check`, `fan-out-research`, `guarded-action`).
- **Resume, not restart.** Step checkpoints live in `.dsh/workflow-runs/<runId>/` and track across workspaces via `$DSH_HOME/workflow-roots.json`; `/workflow resume` replays completed steps and L1 repair salvages finished child sessions.
- **Fan out with `foreach` and watch cost.** Bound parallel runs behind `defaultConcurrency` (1–16, default 4) and inspect per-step outputs, errors, and folded token usage.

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

More samples and specs on GitHub:

- [examples/hello.workflow.yaml](https://github.com/fan56/dsh-workflow/blob/main/examples/hello.workflow.yaml)
- [examples/fan.workflow.yaml](https://github.com/fan56/dsh-workflow/blob/main/examples/fan.workflow.yaml)
- [examples/dsh-plugin-wave.workflow.yaml](https://github.com/fan56/dsh-workflow/blob/main/examples/dsh-plugin-wave.workflow.yaml)
- [docs/SPEC.md](https://github.com/fan56/dsh-workflow/blob/main/docs/SPEC.md)

## Install

Requires dsh >= 0.3.0-rc.1 (`<0.4.0`). No roster files or companion plugins required.

Web:

```bash
dsh plugin --profile web add @aiwayds/dsh-workflow
```

Desktop:

```bash
dsh plugin --profile desktop add @aiwayds/dsh-workflow
```

Restart dsh after installing.

## Settings

| Key | Default | What it controls |
|---|---|---|
| `navbarEntry` | `auto` | Left sidebar entry (`auto`, `show`, `hide`) |
| `defaultConcurrency` | `4` | Default `foreach` concurrency limit (`1`–`16`) |
| `maxRetainedRuns` | `100` | Default retained terminal runs (`5`–`1000`) |
| `showSessionActivity` | `true` | Show live workflow runs in Session Panel activity |

## Use it

| Where | What to do |
|---|---|
| Web / Desktop panel | Open **Workflows** in the left sidebar to create, edit, run, confirm, resume, rerun, or prune |
| `/wf` & commands | `/wf` picker, `/workflow run <name\|file> [--wait]`, `/workflow confirm <runId> <stepId> <approve\|skip\|stop>`, `/workflow runs`, `/workflow show <runId>`, `/workflow resume <runId>`, `/workflow stop [runId]`, `/workflow prune [--keep N]` |
| Natural language | `workflow_run` / `workflow_manage` tools and `dsh-workflow-config` skill work everywhere |
