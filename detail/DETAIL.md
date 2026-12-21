### Found it useful? [Give it a Star on GitHub](https://github.com/fan56/dsh-workflow/stargazers) · Follow the author on [Xiaohongshu](https://xhslink.cn/o/Qf1iWPJZiM)

![Example feature preview](preview.svg)

Declarative YAML workflows for dsh — named, reviewable, resumable pipelines over the host's own subagent/jobs/approval primitives.

## Highlights

- **One file = one pipeline.** Steps declared as a `needs` DAG in a `<name>.workflow.yaml`; the file lives in git and reviews like code. Unknown keys are load errors, `name` must equal the file stem — a broken file fails loudly before any agent starts.
- **One step = one subagent.** The executor is a roster agent from `~/.dsh/agents/<name>.md` (e.g. `workhorse`); runs dispatch through the host's own subagent, jobs and approval surfaces — official bundle form, zero core patches.
- **Resume, not restart.** Every step's terminal state lands in a durable Run Store under `.dsh/workflow-runs/<runId>/`; `/workflow resume` replays completed steps from checkpoints, and L1 repair reads each child's session log to salvage steps that actually finished before an interruption.
- **Fan out with `foreach`.** One templated child per item of an upstream array, queued at the workflow layer behind a concurrency bound (default 4).
- **Guardrails.** `retry` (max + backoff), `on-error` (fail / skip / continue), `acceptance` regex and substring postconditions, `output` JSON-schema results, `confirm` gates — a confirm step in a background job is skipped with an explicit error, never silently approved.
- **Live widget and token ledger.** The TUI widget draws the run as a horizontal stage chain (per-step rounds, tool calls, elapsed, token subtotal); per-step usage is folded from each child's session log — monitoring is best-effort and never affects execution.
- **Natural language works.** `workflow_run` / `workflow_manage` model tools cover run, inspect, stop, resume and prune in tui, web and headless; `/wf` opens a picker card.

## A workflow looks like this

```yaml
format: dsh-workflow
version: 1

name: hello
description: Minimal smoke workflow.

steps:
  - id: greet
    executor:
      agent: workhorse        # any ~/.dsh/agents/<name>.md roster agent
    prompt: |
      Reply with exactly this line and nothing else: workflow hello OK
    acceptance:
      - output-matches: "workflow hello OK"
```

More samples and the full spec live on GitHub:

- [examples/hello.workflow.yaml](https://github.com/fan56/dsh-workflow/blob/main/examples/hello.workflow.yaml)
- [examples/fan.workflow.yaml](https://github.com/fan56/dsh-workflow/blob/main/examples/fan.workflow.yaml) — structured seed plus a bounded `foreach` fan-out
- [examples/dsh-plugin-wave.workflow.yaml](https://github.com/fan56/dsh-workflow/blob/main/examples/dsh-plugin-wave.workflow.yaml) — the v1 acceptance migration pipeline
- [docs/SPEC.md](https://github.com/fan56/dsh-workflow/blob/main/docs/SPEC.md) — architecture, engine rules, run governance

## Install

Requires dsh >= 0.3.0-rc.1 (the 0.3.0-rc line) and a roster agent in `~/.dsh/agents/`.

Web:

```bash
dsh plugin --profile web add @aiwayds/dsh-workflow
```

Desktop:

```bash
dsh plugin --profile desktop add @aiwayds/dsh-workflow
```

Restart dsh after installing.

## Turn it on

| Where | What to do |
|---|---|
| Create | Ask the agent to write a `<name>.workflow.yaml` into the personal library `~/.dsh/workflows/`, or copy an example |
| Pick and run | `/wf` opens the picker card; `/workflow run <file> [--wait]` runs a file (default background) |
| Inspect | `/workflow runs` lists recent runs; `/workflow show <runId>` prints steps, tokens and errors |
| Resume | `/workflow resume <runId>` replays completed steps; `/workflow rerun <runId>` starts fresh |
| Manage | `/workflow stop [runId]`; `/workflow prune [--keep N]` (default 100) |

No config keys: governance defaults are built in (fan-out concurrency 4, prune keeps 100 runs). Scheduled runs are dsh-cron's job — v1 ships on-demand only.
