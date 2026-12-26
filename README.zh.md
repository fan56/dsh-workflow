<div align="center">
  <img src="icon.svg" width="72" height="72" alt="dsh-workflow 图标">

  # dsh-workflow

  **[dsh](https://github.com/deepseek-ai/deepseek-harness) 声明式 YAML 工作流——把发版波、迁移波、巡检等日常流水线变成具名、可评审、可断点续跑的 agent 管道。**

  [![npm version](https://img.shields.io/npm/v/@aiwayds/dsh-workflow.svg?label=npm)](https://www.npmjs.com/package/@aiwayds/dsh-workflow)
  [![requires dsh](https://img.shields.io/badge/dsh-%3E%3D0.3.0--rc.1-2A7BFF.svg)](https://github.com/deepseek-ai/deepseek-harness)

  [English](README.md) | 简体中文
</div>

<div align="center">
  <h3>觉得有用？<a href="https://github.com/fan56/dsh-workflow/stargazers">去 GitHub 点个 Star</a><br>关注作者<a href="https://xhslink.cn/o/Qf1iWPJZiM">小红书主页</a></h3>
</div>

## 亮点

- **一个文件 = 一条流水线**：步骤在 `<name>.workflow.yaml` 里声明成 `needs` 有向图；文件进 git、像代码一样评审。schema 外字段直接报错、`name` 必须等于文件名——坏文件在任何 agent 启动前就响亮地失败。
- **跑在宿主自己的原语上**：每一步就是一次子代理派发（执行者 = `~/.dsh/agents/<name>.md` 里的 roster agent）；运行走 dsh 的 subagent / jobs / approval 表面——官方 bundle 形态，零内核补丁。
- **断点续跑，不是从头再来**：每步终态都落盘到持久 Run Store（`.dsh/workflow-runs/<runId>/`）；`/workflow resume` 从检查点零成本重放已完成步，L1 修复还会读子会话日志，把中断前实际已完成的步骤抢救回来。
- **`foreach` 扇出**：对上游数组逐项派发模板化子步，在 workflow 层排队限并发（默认 4）。
- **派发前的护栏**：`retry`（次数 + 退避）、`on-error`（fail / skip / continue）、`acceptance` 正则与子串后置校验、`output` JSON Schema 结构化结果、`confirm` 人工闸门——后台运行里的 confirm 步会带显式报错跳过，绝不会被静默批准。
- **实时观看**：TUI 小部件把运行画成横向阶段链——每步的轮次、工具调用、耗时、token 小计——走文件缝驱动，没装 tui 就是干净的无操作。
- **每步一本 token 账**：子代理落定后，插件读它的会话日志折算出每步用量：输入 / 输出 / 总 token、轮次、工具调用、provider 与模型路由。监控是尽力而为的旁路，绝不影响执行。
- **自然语言也能用**：`workflow_run` / `workflow_manage` 模型工具加一段引导文案，agent 在 tui、web、headless 里都能创建、运行、检查 workflow——不敲斜杠命令也行。
- **`/wf` 给懒人**：`/wf` 弹出选择卡，列出工作区和个人库（`$DSH_HOME/workflows/`，缺省 `~/.dsh/workflows/`）里的全部 workflow；`/wf <序号>` 直接跑；`/wf list` 打印表格。
- **不和原生 workflow 工具抢活**：一次性编排留在 dsh 原生 `workflow` 工具上；本插件只管持久、具名、可重复的流水线。定时调度是 dsh-cron 的事——v1 只做按需运行。

## 一个 workflow 长这样

```yaml
format: dsh-workflow
version: 1

name: hello
description: 最小冒烟 workflow——端到端验证 loader、engine 与派发。

steps:
  - id: greet
    executor:
      agent: workhorse        # 任意 ~/.dsh/agents/<name>.md 里的 roster agent
    prompt: |
      Reply with exactly this line and nothing else: workflow hello OK
    acceptance:
      - output-matches: "workflow hello OK"
```

`/workflow run hello.workflow.yaml` 跑起来；中断了用 `/workflow resume <runId>` 续。[examples/](https://github.com/fan56/dsh-workflow/tree/main/examples) 里还有两个样例——结构化 seed 加限并发 `foreach` 扇出的 [fan](https://github.com/fan56/dsh-workflow/blob/main/examples/fan.workflow.yaml)，以及 v1 验收用的迁移流水线 [dsh-plugin-wave](https://github.com/fan56/dsh-workflow/blob/main/examples/dsh-plugin-wave.workflow.yaml)。

## 安装

要求 **dsh >= 0.3.0-rc.1**（0.3.0-rc 线，peer 范围 `<0.4.0`），且 `~/.dsh/agents/` 里至少有一个 roster agent。按你的版本复制一条命令。

**Web**

```bash
dsh plugin --profile web add @aiwayds/dsh-workflow
```

**Desktop**

```bash
dsh plugin --profile desktop add @aiwayds/dsh-workflow
```

装完重启 dsh，用 `dsh --profile <你的 profile>` 启动。要手动把插件接进自定义 profile，包里带了一个安装脚本：`node scripts/install-profile.mjs --profile <名>`（加 `--npm [版本]` 从 registry 安装而非本地链接；`--check` 静态校验，`--uninstall` 卸载）。

## 开启

| 场景 | 做什么 |
|---|---|
| 第一个 workflow | 让 agent 写一个 `<name>.workflow.yaml` 进个人库 `~/.dsh/workflows/`（仅项目专属的放启动目录），或从 [examples/](https://github.com/fan56/dsh-workflow/tree/main/examples) 抄一个 |
| 选择与运行 | `/wf` 弹选择卡；`/workflow run <文件> [--wait]` 跑文件（默认后台：立即返回 run id 和 job id） |
| 观看 | TUI 阶段链小部件实时更新；`/workflow runs [limit]` 列最近运行；`/workflow show <runId>` 打印每步状态、token 与报错 |
| 中断了 | `/workflow resume <runId>` 从检查点重放已完成步；`/workflow rerun <runId>` 用原输入全新重跑 |
| 收尾 | `/workflow stop [runId]` 中止后台运行；`/workflow prune [--keep N]` 只保留最近 N 条终态运行（默认 100） |

## 更多细节

- **完整规格**——[docs/SPEC.md](https://github.com/fan56/dsh-workflow/blob/main/docs/SPEC.md)：架构、引擎规则、运行治理与失败矩阵
- **命令全表**——dsh 里跑 `/workflow help`
- **内置技能**——让 agent 创建、运行或检查 workflow 时，`dsh-workflow-config` 指南自动加载
- **没有配置键**——治理默认值内建（扇出并发 4，prune 保留 100 条运行）；workflow 就是纯 YAML，插件侧没有配置面

<div align="center">
  <h3>觉得有用？<a href="https://github.com/fan56/dsh-workflow/stargazers">去 GitHub 点个 Star</a><br>关注作者<a href="https://xhslink.cn/o/Qf1iWPJZiM">小红书主页</a></h3>
</div>

---

本项目基于 [Apache 2.0-NC 许可证](./LICENSE) 发布（标识：LicenseRef-Apache-2.0-NC；NC 指 No Claude，不是 Non-Commercial）。该许可证为 source-available 许可，不是 OSI 认可的开源许可证。许可证文本取自 [try-works/apachenc](https://github.com/try-works/apachenc)，仅删去了其中可选的自动化代理提示段。Copyright 2026 fan56。
