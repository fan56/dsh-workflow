<div align="center">
  <img src="icon.svg" width="72" height="72" alt="dsh-workflow 图标">

  # dsh-workflow

  **[dsh](https://github.com/deepseek-ai/deepseek-harness) 声明式 YAML 工作流——独立零依赖的 Web / Desktop 面板、断点续跑流水线与实时监控。**

  [![npm version](https://img.shields.io/npm/v/@aiwayds/dsh-workflow.svg?label=npm)](https://www.npmjs.com/package/@aiwayds/dsh-workflow)
  [![requires dsh](https://img.shields.io/badge/dsh-%3E%3D0.3.0--rc.1-2A7BFF.svg)](https://github.com/deepseek-ai/deepseek-harness)

  [English](README.md) | 简体中文
</div>

<div align="center">
  <h3>觉得有用？<a href="https://github.com/fan56/dsh-workflow/stargazers">去 GitHub 点个 Star</a><br>关注作者<a href="https://xhslink.cn/o/Qf1iWPJZiM">小红书主页</a></h3>
</div>

## 亮点

- **开箱独立运行**：省略 `executor` 或写 `agent: default` 即可继承当前会话的模型与工具——无需预先配置 `~/.dsh/agents/*.md` roster，也不依赖作者的其他插件。需要定制人设时仍可按需使用 roster。
- **原生 Web / Desktop 体验**：提供专属 **工作流** 面板（含「工作流」「运行记录」「设置与诊断」三个标签页）、左侧栏入口（`order: 15`，带运行/待确认数量徽标）、**会话活动面板**（`order: 260`）、右侧栏 **工作流运行监控** 标签页，以及聊天输入框 `/wf` 原生选择弹窗。
- **全场景人工确认闸门**：标记 `confirm: true` 的步骤会进入 `waiting_confirm`，同时支持面板横幅（批准 / 跳过 / 终止）、`/workflow confirm` 命令与宿主 `userQuestions` 竞态处理。
- **一个文件 = 一条流水线**：在 `<name>.workflow.yaml` 中声明 `needs` 有向图；未知字段直接报错，`name` 必须等于文件名。内置 3 个零 roster 模板（`hello-check`、`fan-out-research`、`guarded-action`）一键创建。
- **断点续跑与跨工作区记录**：每步终态落盘到 `.dsh/workflow-runs/<runId>/` 并通过 `$DSH_HOME/workflow-roots.json` 跨工作区汇总；`/workflow resume` 零成本重放已完成检查点，L1 修复会从子会话日志捞回中断前已完成的步骤。
- **`foreach` 扇出与成本账**：并发上限受 `defaultConcurrency` 控制（1–16，默认 4），面板支持展开子步骤查看输出与报错，并自动汇总每步与整次运行的 token 成本。
- **生态干净共存**：不抢占 `ctx.workflowEngine`，与 `dsh-subagent-registry`、`dsh-orchestrator`、`dsh-feishu`、`dsh-cron`、`dsh-ask-router`、`dsh-tui-pi` 和平共存；可选服务均懒绑定，headless / TUI / `dsh-base` 正常启动。

## 一个 workflow 长这样

```yaml
format: dsh-workflow
version: 1

name: hello
description: 最小独立冒烟 workflow。

steps:
  - id: greet
    prompt: |
      Reply with exactly this line and nothing else: workflow hello OK
    acceptance:
      - output-matches: "workflow hello OK"
```

在「工作流」面板、`/wf` 或 `/workflow run hello` 启动；中断后用 `/workflow resume <runId>` 续跑。更多样例见 [examples/](https://github.com/fan56/dsh-workflow/tree/main/examples)：[hello](https://github.com/fan56/dsh-workflow/blob/main/examples/hello.workflow.yaml)、[fan](https://github.com/fan56/dsh-workflow/blob/main/examples/fan.workflow.yaml)、[dsh-plugin-wave](https://github.com/fan56/dsh-workflow/blob/main/examples/dsh-plugin-wave.workflow.yaml)。

## 安装

要求 **dsh >= 0.3.0-rc.1**（`<0.4.0`）。无需 roster 文件，也无需安装其他 `@aiwayds/dsh-*` 插件。

**Web**

```bash
dsh plugin --profile web add @aiwayds/dsh-workflow
```

**Desktop**

```bash
dsh plugin --profile desktop add @aiwayds/dsh-workflow
```

装完重启 dsh 即可使用。

## 配置项（即时生效，无需重启）

| 配置键 | 默认值 | 说明 |
|---|---|---|
| `navbarEntry` | `auto` | 左侧导航「工作流」入口：`auto`（显示）、`show`（始终显示）、`hide`（隐藏） |
| `defaultConcurrency` | `4` | workflow 层 `foreach` 默认并发上限（`1`–`16`） |
| `maxRetainedRuns` | `100` | 清理历史记录时默认保留的最新终态运行数（`5`–`1000`） |
| `showSessionActivity` | `true` | 是否在聊天视图 Session 活动面板展示当前会话的工作流状态 |

## 使用方式

| 入口 | 做什么 |
|---|---|
| Web / Desktop 面板 | 点左侧栏「工作流」创建、预览、校验、编辑、运行、确认、续跑、重跑或清理 |
| 右侧栏运行监控 | 点 Session 活动面板条目或在 `/wf` 选择无参工作流，在聊天旁实时查看步骤 |
| 斜杠命令 | `/wf` 选择器、`/workflow run <名称\|文件> [--wait]`、`/workflow confirm <runId> <stepId> <approve\|skip\|stop>`、`/workflow runs`、`/workflow show <runId>`、`/workflow resume <runId>`、`/workflow rerun <runId>`、`/workflow stop [runId]`、`/workflow prune [--keep N]` |
| 自然语言 | `workflow_run` / `workflow_manage` 工具与内置 `dsh-workflow-config` 指南在 web / desktop / tui / headless 均可使用 |

## 更多细节

- **完整规格**——[docs/SPEC.md](https://github.com/fan56/dsh-workflow/blob/main/docs/SPEC.md)
- **更新日志**——[CHANGELOG.md](https://github.com/fan56/dsh-workflow/blob/main/CHANGELOG.md)
- **命令帮助**——dsh 里执行 `/workflow help`

<div align="center">
  <h3>觉得有用？<a href="https://github.com/fan56/dsh-workflow/stargazers">去 GitHub 点个 Star</a><br>关注作者<a href="https://xhslink.cn/o/Qf1iWPJZiM">小红书主页</a></h3>
</div>

---

本项目基于 [Apache 2.0-NC 许可证](./LICENSE) 发布（标识：LicenseRef-Apache-2.0-NC；NC 指 No Claude，不是 Non-Commercial）。source-available 许可，非 OSI 认可的开源许可证。Copyright 2026 fan56。
