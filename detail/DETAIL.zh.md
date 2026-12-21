### 觉得有用？[去 GitHub 点个 Star](https://github.com/fan56/dsh-workflow/stargazers) · 关注作者[小红书主页](https://xhslink.cn/o/Qf1iWPJZiM)

![功能预览](preview.zh.svg)

dsh 声明式 YAML 工作流——具名、可评审、可断点续跑的流水线，跑在宿主自身的 subagent / jobs / approval 原语上。

## 亮点

- **一个文件 = 一条流水线**：步骤在 `<name>.workflow.yaml` 里声明成 `needs` 有向图；文件进 git、像代码一样评审。schema 外字段直接报错、`name` 必须等于文件名——坏文件在任何 agent 启动前就响亮地失败。
- **一步 = 一次子代理**：执行者是 `~/.dsh/agents/<name>.md` 里的 roster agent（如 `workhorse`）；运行走宿主自己的 subagent / jobs / approval 表面——官方 bundle 形态，零内核补丁。
- **断点续跑，不是从头再来**：每步终态落盘到 `.dsh/workflow-runs/<runId>/` 下的持久 Run Store；`/workflow resume` 从检查点零成本重放已完成步，L1 修复还会读子会话日志，把中断前实际已完成的步骤抢救回来。
- **`foreach` 扇出**：对上游数组逐项派发模板化子步，在 workflow 层排队限并发（默认 4）。
- **护栏**：`retry`（次数 + 退避）、`on-error`（fail / skip / continue）、`acceptance` 正则与子串后置校验、`output` JSON Schema 结构化结果、`confirm` 人工闸门——后台运行里的 confirm 步会带显式报错跳过，绝不会被静默批准。
- **实时小部件与 token 账**：TUI 小部件把运行画成横向阶段链（每步轮次、工具调用、耗时、token 小计）；每步用量从子会话日志折算——监控是尽力而为的旁路，绝不影响执行。
- **自然语言也能用**：`workflow_run` / `workflow_manage` 模型工具覆盖运行、检查、停止、续跑、清理，tui / web / headless 都可用；`/wf` 弹出选择卡。

## 一个 workflow 长这样

```yaml
format: dsh-workflow
version: 1

name: hello
description: 最小冒烟 workflow。

steps:
  - id: greet
    executor:
      agent: workhorse        # 任意 ~/.dsh/agents/<name>.md 里的 roster agent
    prompt: |
      Reply with exactly this line and nothing else: workflow hello OK
    acceptance:
      - output-matches: "workflow hello OK"
```

更多样例与完整规格在 GitHub 上：

- [examples/hello.workflow.yaml](https://github.com/fan56/dsh-workflow/blob/main/examples/hello.workflow.yaml)
- [examples/fan.workflow.yaml](https://github.com/fan56/dsh-workflow/blob/main/examples/fan.workflow.yaml)——结构化 seed 加限并发 `foreach` 扇出
- [examples/dsh-plugin-wave.workflow.yaml](https://github.com/fan56/dsh-workflow/blob/main/examples/dsh-plugin-wave.workflow.yaml)——v1 验收用的迁移流水线
- [docs/SPEC.md](https://github.com/fan56/dsh-workflow/blob/main/docs/SPEC.md)——架构、引擎规则、运行治理

## 安装

要求 dsh >= 0.3.0-rc.1（0.3.0-rc 线），且 `~/.dsh/agents/` 里有 roster agent。

Web：

```bash
dsh plugin --profile web add @aiwayds/dsh-workflow
```

Desktop：

```bash
dsh plugin --profile desktop add @aiwayds/dsh-workflow
```

装完重启 dsh。

## 开启

| 场景 | 做什么 |
|---|---|
| 创建 | 让 agent 写一个 `<name>.workflow.yaml` 进个人库 `~/.dsh/workflows/`，或从样例抄一个 |
| 选择与运行 | `/wf` 弹选择卡；`/workflow run <文件> [--wait]` 跑文件（默认后台） |
| 检查 | `/workflow runs` 列最近运行；`/workflow show <runId>` 打印每步状态、token 与报错 |
| 续跑 | `/workflow resume <runId>` 重放已完成步；`/workflow rerun <runId>` 全新重跑 |
| 管理 | `/workflow stop [runId]`；`/workflow prune [--keep N]`（默认 100） |

没有配置键：治理默认值内建（扇出并发 4，prune 保留 100 条运行）。定时调度是 dsh-cron 的事——v1 只做按需运行。
