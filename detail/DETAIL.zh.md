### 觉得有用？[去 GitHub 点个 Star](https://github.com/fan56/dsh-workflow/stargazers) · 关注作者[小红书主页](https://xhslink.cn/o/Qf1iWPJZiM)

![功能预览](preview.zh.svg)

dsh 声明式 YAML 工作流——独立零依赖的 Web / Desktop 面板、断点续跑流水线与实时监控。

## 亮点

- **开箱独立运行**：省略 `executor` 或写 `agent: default` 即可继承当前会话的模型与工具——无需预先配置 `~/.dsh/agents/*.md` roster，也不依赖作者的其他插件。
- **原生 Web / Desktop 体验**：专属 **工作流** 面板（工作流 / 运行记录 / 设置与诊断）、左侧栏入口（带运行/待确认计数徽标）、**会话活动面板**、右侧栏 **工作流运行监控** 标签页，以及 `/wf` 原生选择弹窗。
- **人工确认闸门**：标记 `confirm: true` 的步骤会进入 `waiting_confirm`，同时支持面板横幅（批准 / 跳过 / 终止）、`/workflow confirm` 与宿主 `userQuestions`。
- **一个文件 = 一条流水线**：在 `<name>.workflow.yaml` 中声明 `needs` 有向图；未知字段直接报错，`name` 必须等于文件名。内置 3 个零 roster 模板（`hello-check`、`fan-out-research`、`guarded-action`）。
- **断点续跑与跨工作区记录**：步骤检查点落盘到 `.dsh/workflow-runs/<runId>/`，通过 `$DSH_HOME/workflow-roots.json` 跨工作区汇总；`/workflow resume` 零成本重放已完成步，L1 修复可从子会话日志捞回中断前已完成的步骤。
- **`foreach` 扇出与成本账**：并发上限受 `defaultConcurrency` 控制（1–16，默认 4），支持展开子步骤查看输出、报错与 token 用量。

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

更多样例与规格在 GitHub 上：

- [examples/hello.workflow.yaml](https://github.com/fan56/dsh-workflow/blob/main/examples/hello.workflow.yaml)
- [examples/fan.workflow.yaml](https://github.com/fan56/dsh-workflow/blob/main/examples/fan.workflow.yaml)
- [examples/dsh-plugin-wave.workflow.yaml](https://github.com/fan56/dsh-workflow/blob/main/examples/dsh-plugin-wave.workflow.yaml)
- [docs/SPEC.md](https://github.com/fan56/dsh-workflow/blob/main/docs/SPEC.md)

## 安装

要求 dsh >= 0.3.0-rc.1（`<0.4.0`）。无需 roster 文件，也不依赖其他外部插件。

Web：

```bash
dsh plugin --profile web add @aiwayds/dsh-workflow
```

Desktop：

```bash
dsh plugin --profile desktop add @aiwayds/dsh-workflow
```

装完重启 dsh 即可使用。

## 配置项

| 配置键 | 默认值 | 说明 |
|---|---|---|
| `navbarEntry` | `auto` | 左侧栏入口（`auto`、`show`、`hide`） |
| `defaultConcurrency` | `4` | 默认 `foreach` 并发上限（`1`–`16`） |
| `maxRetainedRuns` | `100` | 清理时默认保留的终态运行数（`5`–`1000`） |
| `showSessionActivity` | `true` | 是否在会话活动面板显示实时运行状态 |

## 使用方式

| 入口 | 做什么 |
|---|---|
| Web / Desktop 面板 | 点左侧栏「工作流」创建、编辑、运行、确认、续跑、重跑或清理 |
| `/wf` 与命令 | `/wf` 选择器、`/workflow run <名称\|文件> [--wait]`、`/workflow confirm <runId> <stepId> <approve\|skip\|stop>`、`/workflow runs`、`/workflow show <runId>`、`/workflow resume <runId>`、`/workflow stop [runId]`、`/workflow prune [--keep N]` |
| 自然语言 | `workflow_run` / `workflow_manage` 工具与 `dsh-workflow-config` 指南处处可用 |
