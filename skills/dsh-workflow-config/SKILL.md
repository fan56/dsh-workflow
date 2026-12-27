---
name: dsh-workflow-config
description: dsh-workflow 插件使用与配置指南。凡涉及创建/修改/删除/运行 workflow、.workflow.yaml 文件的写法(schema/字段/示例)、独立零 roster 模式、阶段 phase 与 foreach 扇出、confirm 人工确认、断点续跑 resume、token 成本账、run 记录查询、Web/Desktop 面板与 4 项实时设置,先读本指南。触发词:workflow、工作流、流水线、dsh-workflow、run、resume、confirm、增删改查 workflow。
---

# dsh-workflow 使用指南

dsh-workflow 把可重复的工作（发版波/迁移波/巡检/情报搜集）固化成 **声明式 YAML 文件**：一个文件一个 workflow，可进 git、可审、可断点续跑，**独立零外部插件依赖即可运行**。

## 心智模型

- **一个 Workflow = 一个 `.workflow.yaml` 文件**：步骤图 + 依赖 + 重试 + 验收
- **一个 Step = 一次子代理派发**：省略 `executor` 或写 `agent: default` 即可继承当前会话模型与工具（无需 `~/.dsh/agents/*.md`）；也支持在 YAML 里内联 `persona` / `deep` / `model` / `thinking`，或引用可选 roster agent
- **执行是 `needs` 有向图，展示支持 `phase` 分组与 `foreach` 展开树**
- **每步终态即落盘**（`<工作区>/.dsh/workflow-runs/<runId>/`，并记录于 `$DSH_HOME/workflow-roots.json` 跨工作区汇总）
- **硬规则**：YAML 只声明结构；JS 只允许出现在单步 `action` 内；未知键报错；`name` 必须等于文件名

## 增（创建）

用户说"建一个 workflow 做 X"时：**写到个人库 `$DSH_HOME/workflows/`**（缺省 `~/.dsh/workflows/`；文件名 kebab-case，`name` = 文件名），写完跑 `/wf list` 确认出现。仅项目专属的 workflow 才放启动目录（cwd）。也可直接在 Web/Desktop 的「工作流」面板用内置 3 个零 roster 模板创建。

最小独立骨架：

```yaml
format: dsh-workflow
version: 1
name: my-first
description: 一句话说明
steps:
  - id: main
    prompt: |
      具体任务指令，可用 {{inputs.x}} 引用输入
```

常用字段：`inputs[]`（支持 `default`/`required`/`string|number|boolean`）、`phases[]`、`needs: [步id]`、`executor: { agent?, model?, thinking?, persona?, deep? }`、`foreach:`（`over`/`as`/`max-concurrency`/`step`，外层支持 `needs`/`phase`）、`retry: {max, backoff-ms}`、`on-error: fail|skip|continue`、`cache: always|on-failure|never`、`confirm: true`、`phase`、`output`（object JSON-schema）、`acceptance`、`action`。

## 运行 / 确认 / 续跑 / 停止

- `/wf` — 聊天弹窗选择或列出工作流
- `/workflow run <名称或文件> [json参数] [--wait]` — 默认后台启动
- `/workflow confirm <runId> <stepId> <approve|skip|stop>` — 处理 `waiting_confirm` 人工确认闸门（与 Web/Desktop 横幅及宿主 `userQuestions` 竞态）
- `/workflow resume <runId>` — 断点续跑（已完成步零成本重放，L1 修复捞回中断前已完成子会话）
- `/workflow rerun <runId>` — 用当前定义或原输入全新重跑
- `/workflow stop [runId]` — 停止后台运行
- `/workflow runs [N]` / `/workflow show <runId>` / `/workflow prune [--keep N]`

## 实时配置（Web / Desktop「设置与诊断」或 profile patch）

- `navbarEntry`：`auto`（默认显示）/ `show` / `hide`
- `defaultConcurrency`：`1`–`16`（默认 `4`）
- `maxRetainedRuns`：`5`–`1000`（默认 `100`）
- `showSessionActivity`：`boolean`（默认 `true`）

## 常见错误速查

| 现象 | 原因 |
|---|---|
| `unknown key "x"` | YAML 写了 schema 外字段（白名单校验） |
| `missing required input "x"` | 未传入且无 `default` 的必填输入参数 |
| `unknown agent "x"` | 指定的 roster agent 在 `~/.dsh/agents/` 中不存在（可省略或改为 `default`） |
| `name "x" must equal the file stem` | 文件名与 `name` 不一致 |
| `reference {{…}} points at an undeclared input` | 引用了未声明的 `inputs` |
