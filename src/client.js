/**
 * Browser / Desktop half of @aiwayds/dsh-workflow.
 *
 * Hand-authored classic script (no top-level import/export; copied verbatim
 * into lib/client.js by scripts/copy-client.mjs). Registers via
 * window.__ModuleLoader__.load and uses only host-provided React.
 *
 * Surfaces:
 *   1. Shared RowPage in `plugins.row.config`, `plugins.bundle.config`, and `main` (standalone: true)
 *   2. Left sidebar `sidebar.panellist` (order 15) + `sidebar.panellist.trailing`
 *   3. Lazy `sessionPanelActivities` (order 260) + activity icon
 *   4. Lazy `sidebarRightTabs` compact Run Monitor (`@aiwayds/dsh-workflow/run`)
 *   5. Lazy `commandUi.decorate('wf', ...)` native popup picker
 */
;(function () {
  window.__ModuleLoader__.load({
    id: '@aiwayds/dsh-workflow',
    factory: function (require) {
      var React = require('react')
      var h = React.createElement
      var useState = React.useState
      var useEffect = React.useEffect
      var useRef = React.useRef
      var useCallback = React.useCallback
      var useMemo = React.useMemo

      var PACKAGE = '@aiwayds/dsh-workflow'
      var NS = 'dshWorkflowPanel'
      var PANEL_ID = 'dsh-workflow'
      var ROW_KEY = '@aiwayds/dsh-workflow#dsh-workflow'
      var RPC_NAMESPACE = 'dsh-workflow'
      var RIGHT_TAB_ID = '@aiwayds/dsh-workflow/run'
      var RIGHT_TAB_KIND = 'dsh-workflow-run'
      var ACTIVITY_ID = 'dsh-workflow'

      var zh = {
        panel: '工作流',
        summary: '声明式 YAML 工作流与运行监控（独立零依赖可用）',
        title: '工作流',
        runMonitorTitle: '工作流运行',
        tabWorkflows: '工作流',
        tabRuns: '运行记录',
        tabSettings: '设置与诊断',
        refresh: '刷新',
        loading: '读取中…',
        retry: '重试',
        cancel: '取消',
        save: '保存',
        saving: '保存中…',
        saved: '已保存',
        saveFailed: '保存失败',
        delete: '删除',
        confirmDelete: '确认删除',
        confirmHint: '再次点击以确认',
        deleted: '已删除',
        scopeAll: '全部',
        scopeWorkspace: '当前工作区',
        scopeLibrary: '个人库',
        newWorkflow: '新建工作流',
        templateLabel: '模板',
        tplHello: '最小冒烟检查',
        tplFanOut: '并行扇出调研',
        tplGuarded: '人工确认闸门',
        newNameLabel: '名称（kebab-case）',
        newScopeLabel: '保存位置',
        create: '创建',
        emptyWorkflowsTitle: '暂无工作流',
        emptyWorkflowsDesc: '可在当前工作区或个人库（~/.dsh/workflows/）新建一个独立工作流，无需预先配置 roster agent。',
        valid: '有效',
        invalid: '校验失败',
        warnings: '提示',
        stepsCount: '{n} 步',
        inputsCount: '{n} 参数',
        defaultAgent: 'default（继承当前会话）',
        pipelinePreview: '流水线预览',
        needs: '依赖',
        foreachTag: '扇出',
        confirmTag: '需确认',
        cacheTag: '缓存',
        runSection: '运行工作流',
        noInputs: '此工作流无需输入参数。',
        required: '必填',
        sessionMode: '目标会话',
        sessionCurrent: '当前会话',
        sessionNew: '新建会话',
        runNow: '运行工作流',
        starting: '启动中…',
        startedRun: '已启动运行 {runId}',
        scheduleHintTitle: '定时触发提示',
        scheduleHintBody: '若已安装 dsh-cron 或使用宿主 Schedule，可配置定时发送以下指令：',
        editYaml: '编辑 YAML',
        hideYaml: '收起 YAML',
        validate: '校验',
        validOk: '校验通过',
        rosterChips: '快捷插入执行者',
        rosterEmptyNote: '未发现 ~/.dsh/agents/*.md：独立模式正常工作，省略 executor 或使用 agent: default 即可继承当前会话模型与工具。',
        lastUpdated: '上次更新',
        prune: '清理历史',
        confirmPrune: '确认清理',
        pruned: '已清理 {n} 条记录',
        metricRunning: '运行中',
        metricWaiting: '待确认',
        metricTotal: '总运行数',
        metricTokens: '总 Token',
        emptyRunsTitle: '暂无运行记录',
        emptyRunsDesc: '从「工作流」标签页或聊天输入框 /wf 启动一条流水线后，状态与成本账会显示在这里。',
        selectRunHint: '选择左侧一条运行记录查看步骤与输出。',
        stop: '停止',
        confirmStop: '确认停止',
        stopping: '停止中…',
        stopped: '已发送停止请求',
        resume: '断点续跑',
        rerun: '全新重跑',
        openFullPanel: '打开完整面板',
        openSession: '打开子会话',
        waitingConfirmTitle: '等待人工确认：{stepId}',
        approve: '批准执行',
        skip: '跳过步骤',
        stopRun: '终止运行',
        allPhases: '全部阶段',
        stepInspector: '步骤详情',
        outputLabel: '文本输出',
        structuredLabel: '结构化结果',
        actionOutputLabel: 'Action 输出',
        errorLabel: '错误',
        metaModel: '模型',
        metaTokens: 'Token（入/出/总）',
        metaRounds: '轮次 / 工具调用',
        metaDuration: '耗时',
        metaChild: '子会话 ID',
        replayed: '重放',
        noStepOutput: '此步骤暂无输出内容。',
        statusPending: '等待中',
        statusRunning: '运行中',
        statusWaitingConfirm: '待确认',
        statusCompleted: '已完成',
        statusFailed: '失败',
        statusSkipped: '已跳过',
        statusAborted: '已中止',
        settingsTitle: '运行设置',
        settingsNote: '以上设置均即时生效并写入配置，无需额外点保存。',
        settingsUnavailable: '宿主未提供可写设置表单（重启 dsh 后可在此修改）。',
        rpcUnavailable: '当前环境未提供面板数据通道，暂时无法读取工作流与运行记录。',
        key_navbarEntry: '左侧导航入口',
        explain_navbarEntry: '控制左侧栏「工作流」入口的显示方式：auto（默认显示）、show（强制显示）、hide（隐藏）。',
        opt_auto: '自动（显示）',
        opt_show: '始终显示',
        opt_hide: '隐藏',
        key_defaultConcurrency: '默认并发上限',
        explain_defaultConcurrency: 'workflow 层 foreach 扇出的默认最大并发子代理数量（1–16）。',
        key_maxRetainedRuns: '默认保留运行数',
        explain_maxRetainedRuns: '清理历史记录时默认保留的最新终态运行条数（5–1000）。',
        key_showSessionActivity: '会话活动面板状态',
        explain_showSessionActivity: '在聊天视图右侧 Session 活动列表中显示当前会话正在运行或待确认的工作流。',
        switchOn: '开',
        switchOff: '关',
        conflictRetry: '已被其他端修改，请重试',
        invalidNumber: '请输入整数',
        outOfRange: '必须在 {min} 到 {max} 之间',
        diagTitle: '环境诊断',
        diagVersion: '插件版本',
        diagLibrary: '个人工作流库',
        diagAgents: 'Roster 目录',
        diagRosterCount: '可用 Roster',
        diagRosterZero: '0（独立模式正常启用）',
        diagBrokenRoster: '异常 Roster 文件',
        diagLive: '活跃 / 待确认',
        diagMode: '运行模式',
        diagModeStandalone: '独立运行（零外部插件依赖）',
        sectionUnavailable: '该区块在当前宿主不可用：{msg}',
        popupPlaceholder: '搜索工作流…',
        popupEmpty: '工作区与个人库中暂无工作流',
        popupNoResults: '没有匹配的工作流',
        unknown: '未知',
        none: '（无）',
      }

      var en = {
        panel: 'Workflows',
        summary: 'Declarative YAML workflows & run monitor (standalone, zero extra plugins)',
        title: 'Workflows',
        runMonitorTitle: 'Workflow Run',
        tabWorkflows: 'Workflows',
        tabRuns: 'Runs',
        tabSettings: 'Settings',
        refresh: 'Refresh',
        loading: 'Loading…',
        retry: 'Retry',
        cancel: 'Cancel',
        save: 'Save',
        saving: 'Saving…',
        saved: 'Saved',
        saveFailed: 'Save failed',
        delete: 'Delete',
        confirmDelete: 'Confirm delete',
        confirmHint: 'Click again to confirm',
        deleted: 'Deleted',
        scopeAll: 'All',
        scopeWorkspace: 'Workspace',
        scopeLibrary: 'Personal Library',
        newWorkflow: 'New Workflow',
        templateLabel: 'Template',
        tplHello: 'Minimal smoke check',
        tplFanOut: 'Parallel fan-out research',
        tplGuarded: 'Human confirm gate',
        newNameLabel: 'Name (kebab-case)',
        newScopeLabel: 'Location',
        create: 'Create',
        emptyWorkflowsTitle: 'No workflows yet',
        emptyWorkflowsDesc: 'Create a standalone workflow in this workspace or your personal library (~/.dsh/workflows/). No roster agent required.',
        valid: 'Valid',
        invalid: 'Invalid',
        warnings: 'Warnings',
        stepsCount: '{n} steps',
        inputsCount: '{n} inputs',
        defaultAgent: 'default (inherits session)',
        pipelinePreview: 'Pipeline preview',
        needs: 'needs',
        foreachTag: 'foreach',
        confirmTag: 'confirm',
        cacheTag: 'cache',
        runSection: 'Run workflow',
        noInputs: 'This workflow takes no inputs.',
        required: 'required',
        sessionMode: 'Target session',
        sessionCurrent: 'Current session',
        sessionNew: 'Create new session',
        runNow: 'Run workflow',
        starting: 'Starting…',
        startedRun: 'Started run {runId}',
        scheduleHintTitle: 'Schedule hint',
        scheduleHintBody: 'With dsh-cron or host Schedule, trigger this command on a schedule:',
        editYaml: 'Edit YAML',
        hideYaml: 'Hide YAML',
        validate: 'Validate',
        validOk: 'Validation passed',
        rosterChips: 'Insert executor',
        rosterEmptyNote: 'No ~/.dsh/agents/*.md found: standalone mode works out of the box — omit executor or set agent: default.',
        lastUpdated: 'Updated',
        prune: 'Prune',
        confirmPrune: 'Confirm prune',
        pruned: 'Pruned {n} runs',
        metricRunning: 'Running',
        metricWaiting: 'Waiting',
        metricTotal: 'Total runs',
        metricTokens: 'Total tokens',
        emptyRunsTitle: 'No runs yet',
        emptyRunsDesc: 'Start a pipeline from the Workflows tab or /wf in chat to see live steps and token usage here.',
        selectRunHint: 'Select a run to inspect its steps and outputs.',
        stop: 'Stop',
        confirmStop: 'Confirm stop',
        stopping: 'Stopping…',
        stopped: 'Stop requested',
        resume: 'Resume',
        rerun: 'Rerun',
        openFullPanel: 'Open full panel',
        openSession: 'Open session',
        waitingConfirmTitle: 'Waiting confirmation: {stepId}',
        approve: 'Approve',
        skip: 'Skip',
        stopRun: 'Stop run',
        allPhases: 'All phases',
        stepInspector: 'Step inspector',
        outputLabel: 'Output',
        structuredLabel: 'Structured output',
        actionOutputLabel: 'Action output',
        errorLabel: 'Error',
        metaModel: 'Model',
        metaTokens: 'Tokens (in/out/total)',
        metaRounds: 'Rounds / tool calls',
        metaDuration: 'Duration',
        metaChild: 'Child session',
        replayed: 'replayed',
        noStepOutput: 'No output recorded for this step.',
        statusPending: 'Pending',
        statusRunning: 'Running',
        statusWaitingConfirm: 'Waiting',
        statusCompleted: 'Completed',
        statusFailed: 'Failed',
        statusSkipped: 'Skipped',
        statusAborted: 'Aborted',
        settingsTitle: 'Runtime settings',
        settingsNote: 'Changes apply immediately without a global Save button.',
        settingsUnavailable: 'Host settings form is unavailable (restart dsh to enable editable fields).',
        rpcUnavailable: 'Panel data channel is unavailable in this host.',
        key_navbarEntry: 'Sidebar entry',
        explain_navbarEntry: 'Control the left sidebar Workflows entry: auto (show), show, or hide.',
        opt_auto: 'Auto (show)',
        opt_show: 'Always show',
        opt_hide: 'Hide',
        key_defaultConcurrency: 'Default concurrency',
        explain_defaultConcurrency: 'Maximum parallel foreach children queued at the workflow layer (1–16).',
        key_maxRetainedRuns: 'Default retained runs',
        explain_maxRetainedRuns: 'Number of newest terminal runs kept when pruning (5–1000).',
        key_showSessionActivity: 'Session activity status',
        explain_showSessionActivity: 'Show running or waiting workflows in the Session panel activity list.',
        switchOn: 'On',
        switchOff: 'Off',
        conflictRetry: 'Modified elsewhere — please retry',
        invalidNumber: 'Enter an integer',
        outOfRange: 'Must be between {min} and {max}',
        diagTitle: 'Diagnostics',
        diagVersion: 'Plugin version',
        diagLibrary: 'Personal library',
        diagAgents: 'Roster directory',
        diagRosterCount: 'Roster agents',
        diagRosterZero: '0 (standalone mode active)',
        diagBrokenRoster: 'Broken roster files',
        diagLive: 'Running / waiting',
        diagMode: 'Mode',
        diagModeStandalone: 'Standalone (zero external plugins)',
        sectionUnavailable: 'This section is unavailable in the current host: {msg}',
        popupPlaceholder: 'Search workflows…',
        popupEmpty: 'No workflows found in workspace or personal library',
        popupNoResults: 'No matching workflows',
        unknown: 'Unknown',
        none: '(none)',
      }

      var TEMPLATES = {
        'hello-check': function (name) {
          return [
            'format: dsh-workflow',
            'version: 1',
            '',
            'name: ' + name,
            'description: Minimal standalone smoke workflow.',
            '',
            'steps:',
            '  - id: greet',
            '    prompt: |',
            '      Reply with exactly this line and nothing else: workflow hello OK',
            '    acceptance:',
            '      - output-matches: "workflow hello OK"',
            '',
          ].join('\n')
        },
        'fan-out-research': function (name) {
          return [
            'format: dsh-workflow',
            'version: 1',
            '',
            'name: ' + name,
            'description: Seed topics then fan out in parallel and synthesize.',
            '',
            'inputs:',
            '  - id: topic',
            '    type: string',
            '    default: dsh plugins',
            '',
            'phases:',
            '  - plan',
            '  - research',
            '  - synthesize',
            '',
            'steps:',
            '  - id: seed',
            '    phase: plan',
            '    prompt: |',
            '      List 3 focused research sub-questions for "{{inputs.topic}}".',
            '      Return JSON matching the schema.',
            '    output:',
            '      type: object',
            '      required: [items]',
            '      properties:',
            '        items:',
            '          type: array',
            '          items:',
            '            type: string',
            '  - id: explore',
            '    phase: research',
            '    needs: [seed]',
            '    foreach:',
            '      over: "{{steps.seed.output.items}}"',
            '      as: question',
            '      max-concurrency: 3',
            '      step:',
            '        prompt: |',
            '          Research this question briefly and cite facts: {{item}}',
            '  - id: summary',
            '    phase: synthesize',
            '    needs: [explore]',
            '    prompt: |',
            '      Synthesize the research findings into a concise markdown brief:',
            '      {{steps.explore.output}}',
            '',
          ].join('\n')
        },
        'guarded-action': function (name) {
          return [
            'format: dsh-workflow',
            'version: 1',
            '',
            'name: ' + name,
            'description: Draft a plan, pause for human confirmation, then execute.',
            '',
            'inputs:',
            '  - id: target',
            '    type: string',
            '    default: staging',
            '',
            'phases:',
            '  - prepare',
            '  - execute',
            '',
            'steps:',
            '  - id: draft',
            '    phase: prepare',
            '    prompt: |',
            '      Draft a concise checklist for acting on "{{inputs.target}}".',
            '  - id: apply',
            '    phase: execute',
            '    needs: [draft]',
            '    confirm: true',
            '    cache: never',
            '    prompt: |',
            '      Execute the approved plan for "{{inputs.target}}":',
            '      {{steps.draft.output}}',
            '',
          ].join('\n')
        },
      }

      var CSS = [
        '.wf-page{',
        '  --wf-bg:#F4F6F8;--wf-surface:#FFFFFF;--wf-surface-2:#EAEFF3;',
        '  --wf-ink:#14212B;--wf-ink-2:#3E4E5B;--wf-ink-3:#566673;',
        '  --wf-line:#D5DDE4;--wf-line-strong:#7F8F9C;',
        '  --wf-accent:#0C5B66;--wf-accent-hover:#094A53;--wf-accent-ink:#FFFFFF;--wf-accent-soft:#DDEEF0;',
        '  --wf-ok:#196A43;--wf-ok-bg:#E2F1E9;',
        '  --wf-warn:#7E4A0D;--wf-warn-bg:#FBF0DC;',
        '  --wf-danger:#A1242E;--wf-danger-bg:#F8E5E7;',
        '  --wf-focus:#0C5B66;',
        '  --wf-top-clearance:0px;--wf-topbar-h:58px;',
        '  --wf-font:"SF Pro Text",-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Noto Sans SC","Microsoft YaHei","Segoe UI",sans-serif;',
        '  --wf-mono:"SF Mono",ui-monospace,"JetBrains Mono",Menlo,Consolas,"Liberation Mono",monospace;',
        '  --wf-motion:150ms;--wf-ease:cubic-bezier(0.2,0,0,1);',
        '  box-sizing:border-box;width:100%;background:var(--wf-bg);color:var(--wf-ink);',
        '  font-family:var(--wf-font);font-size:14px;line-height:1.55;letter-spacing:0.01em;',
        '  -webkit-font-smoothing:antialiased;',
        '}',
        'body[data-ds-dark-theme] .wf-page{',
        '  --wf-bg:#121417;--wf-surface:#181C20;--wf-surface-2:#1E2429;',
        '  --wf-ink:#E8EEF2;--wf-ink-2:#B7C3CB;--wf-ink-3:#93A2AD;',
        '  --wf-line:#2A3238;--wf-line-strong:#5F6E79;',
        '  --wf-accent:#74C7D0;--wf-accent-hover:#8ED4DB;--wf-accent-ink:#0A1B1E;--wf-accent-soft:#1B2E33;',
        '  --wf-ok:#6FCB95;--wf-ok-bg:#14261C;',
        '  --wf-warn:#E3AD63;--wf-warn-bg:#2A2115;',
        '  --wf-danger:#F08A92;--wf-danger-bg:#2F1A1E;',
        '  --wf-focus:#74C7D0;',
        '}',
        '.wf-page *,.wf-page *::before,.wf-page *::after{box-sizing:border-box}',
        '.wf-page :where(button,input,select,textarea){font:inherit;color:inherit}',
        '.wf-page [hidden]{display:none!important}',
        '.wf-page :focus-visible{outline:2px solid var(--wf-focus);outline-offset:2px}',
        '.wf-page-standalone{box-sizing:border-box;flex:1 1 0%;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;display:flex;flex-direction:column;scroll-padding-top:calc(var(--wf-top-clearance,0px) + var(--wf-topbar-h,58px) + 8px)}',
        '.wf-page-standalone > *{flex-shrink:0}',
        'html[data-platform="darwin"] .wf-page-standalone{--wf-top-clearance:var(--dsh-frame-top-clearance,0px)}',
        '.wf-page-row{border-radius:8px}',
        '.wf-page-row .wf-title-block{display:none}',
        '.wf-topbar{position:sticky;top:0;z-index:20;background:var(--wf-bg);border-bottom:1px solid var(--wf-line);padding-top:var(--wf-top-clearance,0px);container-type:inline-size;container-name:wfbar}',
        '.wf-page-row .wf-topbar{position:static;background:transparent;padding-top:0}',
        '.wf-topbar-inner{max-width:1040px;margin:0 auto;padding:10px 24px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}',
        '.wf-page-row .wf-topbar-inner{max-width:960px;padding:4px 0 12px}',
        '.wf-title-block{display:flex;align-items:center;gap:10px;min-width:0}',
        '.wf-title{margin:0;font-size:18px;font-weight:650;line-height:1.25;color:var(--wf-ink)}',
        '.wf-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:550;font-family:var(--wf-mono);background:var(--wf-accent-soft);color:var(--wf-accent);line-height:1.4}',
        '.wf-tabs{display:inline-flex;align-items:center;gap:2px;padding:2px;background:var(--wf-surface-2);border:1px solid var(--wf-line);border-radius:6px}',
        '.wf-tab{appearance:none;border:1px solid transparent;background:transparent;color:var(--wf-ink-2);font-size:13px;font-weight:550;padding:4px 12px;min-height:28px;border-radius:4px;cursor:pointer;white-space:nowrap;transition:background-color var(--wf-motion) var(--wf-ease),color var(--wf-motion) var(--wf-ease),border-color var(--wf-motion) var(--wf-ease)}',
        '.wf-tab:hover{color:var(--wf-ink)}',
        '.wf-tab.is-active{background:var(--wf-surface);color:var(--wf-ink);border-color:var(--wf-line);font-weight:650}',
        '.wf-content{max-width:1040px;width:100%;margin:0 auto;padding:20px 24px 40px;container-type:inline-size;container-name:wfpanel}',
        '.wf-page-row .wf-content{max-width:960px;padding:16px 0 24px}',
        '.wf-tabpanel{display:flex;flex-direction:column;gap:16px;animation:wf-panel-in var(--wf-motion) var(--wf-ease)}',
        '@keyframes wf-panel-in{from{opacity:0.78;transform:translateY(2px)}to{opacity:1;transform:translateY(0)}}',
        '.wf-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
        '.wf-toolbar-group{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
        '.wf-card{background:var(--wf-surface);border:1px solid var(--wf-line);border-radius:8px;padding:16px;min-width:0}',
        '.wf-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-wrap:wrap}',
        '.wf-card-title{margin:0;font-size:15px;font-weight:650;color:var(--wf-ink)}',
        '.wf-muted{color:var(--wf-ink-3);font-size:12px}',
        '.wf-mono{font-family:var(--wf-mono);font-size:12px;font-variant-numeric:tabular-nums}',
        '.wf-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:32px;padding:0 12px;border-radius:6px;border:1px solid var(--wf-line-strong);background:var(--wf-surface);color:var(--wf-ink);font-size:13px;font-weight:550;cursor:pointer;white-space:nowrap;transition:background-color var(--wf-motion) var(--wf-ease),border-color var(--wf-motion) var(--wf-ease),color var(--wf-motion) var(--wf-ease)}',
        '.wf-btn:hover{background:var(--wf-surface-2)}',
        '.wf-btn-sm{min-height:28px;padding:0 10px;font-size:12px}',
        '.wf-btn-primary{background:var(--wf-accent);color:var(--wf-accent-ink);border-color:var(--wf-accent)}',
        '.wf-btn-primary:hover{background:var(--wf-accent-hover);border-color:var(--wf-accent-hover)}',
        '.wf-btn-danger{background:var(--wf-danger-bg);color:var(--wf-danger);border-color:var(--wf-danger)}',
        '.wf-btn-danger:hover{opacity:0.92}',
        '.wf-btn-quiet{background:transparent;color:var(--wf-ink-2);border-color:transparent}',
        '.wf-btn-quiet:hover{background:var(--wf-surface-2);color:var(--wf-ink)}',
        '.wf-btn[aria-disabled="true"],.wf-btn:disabled{opacity:0.55;cursor:not-allowed}',
        '.wf-input,.wf-select,.wf-textarea{background:var(--wf-surface);color:var(--wf-ink);border:1px solid var(--wf-line-strong);border-radius:6px;padding:6px 10px;font-size:13px;min-height:34px;max-width:100%}',
        '.wf-textarea{font-family:var(--wf-mono);font-size:12px;line-height:1.5;min-height:220px;width:100%;resize:vertical;padding:10px}',
        '.wf-input[aria-invalid="true"],.wf-textarea[aria-invalid="true"]{border-color:var(--wf-danger)}',
        '.wf-seg{display:inline-flex;gap:2px;padding:2px;background:var(--wf-surface-2);border:1px solid var(--wf-line);border-radius:6px}',
        '.wf-seg-btn{appearance:none;border:1px solid transparent;background:transparent;color:var(--wf-ink-2);font-size:12px;font-weight:550;padding:3px 9px;min-height:26px;border-radius:4px;cursor:pointer}',
        '.wf-seg-btn.is-active{background:var(--wf-surface);color:var(--wf-ink);border-color:var(--wf-line);font-weight:600}',
        '.wf-badge{display:inline-flex;align-items:center;gap:5px;padding:2px 7px;border-radius:4px;font-size:12px;font-weight:550;line-height:1.35;white-space:nowrap}',
        '.wf-badge-ok{background:var(--wf-ok-bg);color:var(--wf-ok)}',
        '.wf-badge-warn{background:var(--wf-warn-bg);color:var(--wf-warn)}',
        '.wf-badge-danger{background:var(--wf-danger-bg);color:var(--wf-danger)}',
        '.wf-badge-neutral{background:var(--wf-surface-2);color:var(--wf-ink-2)}',
        '.wf-dot{width:8px;height:8px;border-radius:999px;background:currentColor;flex:none}',
        '.wf-state{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600}',
        '.wf-state-ok{color:var(--wf-ok)}.wf-state-warn{color:var(--wf-warn)}.wf-state-danger{color:var(--wf-danger)}.wf-state-muted{color:var(--wf-ink-3)}',
        '.wf-notice{display:flex;align-items:flex-start;gap:8px;padding:10px 12px;border-radius:6px;font-size:13px;line-height:1.5}',
        '.wf-notice-warn{background:var(--wf-warn-bg);color:var(--wf-warn);border:1px solid var(--wf-line)}',
        '.wf-notice-danger{background:var(--wf-danger-bg);color:var(--wf-danger);border:1px solid var(--wf-danger)}',
        '.wf-notice-ok{background:var(--wf-ok-bg);color:var(--wf-ok);border:1px solid var(--wf-line)}',
        '.wf-notice-info{background:var(--wf-accent-soft);color:var(--wf-accent);border:1px solid var(--wf-line)}',
        '.wf-confirm-banner{background:var(--wf-warn-bg);border:1px solid var(--wf-warn);border-radius:8px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;color:var(--wf-ink)}',
        '.wf-confirm-title{font-weight:650;font-size:13px;color:var(--wf-warn)}',
        '.wf-confirm-preview{margin:0;padding:8px 10px;background:var(--wf-surface);border:1px solid var(--wf-line);border-radius:4px;font-family:var(--wf-mono);font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:120px;overflow:auto;color:var(--wf-ink)}',
        '.wf-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}',
        '.wf-metric{background:var(--wf-surface);border:1px solid var(--wf-line);border-radius:8px;padding:12px 14px;min-width:0}',
        '.wf-metric-label{font-size:12px;color:var(--wf-ink-3);margin-bottom:4px}',
        '.wf-metric-value{font-size:18px;font-weight:650;color:var(--wf-ink);font-variant-numeric:tabular-nums}',
        '.wf-split{display:grid;grid-template-columns:minmax(240px,300px) minmax(0,1fr);gap:16px;align-items:start}',
        '.wf-list{display:flex;flex-direction:column;gap:6px}',
        '.wf-list-group{font-size:12px;font-weight:600;color:var(--wf-ink-3);padding:6px 4px 2px}',
        '.wf-list-item{width:100%;text-align:left;appearance:none;background:var(--wf-bg);border:1px solid var(--wf-line);border-radius:6px;padding:10px 12px;cursor:pointer;display:flex;flex-direction:column;gap:4px;color:var(--wf-ink);transition:border-color var(--wf-motion) var(--wf-ease),background-color var(--wf-motion) var(--wf-ease)}',
        '.wf-list-item:hover{background:var(--wf-surface-2)}',
        '.wf-list-item.is-selected{background:var(--wf-accent-soft);border-color:var(--wf-accent)}',
        '.wf-list-item-top{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}',
        '.wf-list-item-name{font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--wf-ink)}',
        '.wf-list-item-desc{font-size:12px;color:var(--wf-ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.wf-list-item-meta{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--wf-ink-2);flex-wrap:wrap}',
        '.wf-steps-flow{display:flex;flex-direction:column;gap:8px}',
        '.wf-phase-strip{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
        '.wf-step-card{background:var(--wf-bg);border:1px solid var(--wf-line);border-radius:6px;padding:9px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
        '.wf-step-card-btn{width:100%;text-align:left;appearance:none;cursor:pointer;color:var(--wf-ink)}',
        '.wf-step-card-btn.is-selected{background:var(--wf-accent-soft);border-color:var(--wf-accent)}',
        '.wf-step-child{margin-left:20px;border-left:2px solid var(--wf-line);padding-left:10px}',
        '.wf-pre{margin:0;padding:10px;background:var(--wf-bg);border:1px solid var(--wf-line);border-radius:6px;font-family:var(--wf-mono);font-size:12px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;max-height:280px;overflow:auto;color:var(--wf-ink)}',
        '.wf-field-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(170px,240px) minmax(120px,160px);gap:4px 16px;padding:12px 0;border-top:1px solid var(--wf-line);align-items:center}',
        '.wf-field-row:first-of-type{border-top:none;padding-top:4px}',
        '.wf-field-name{font-size:13px;font-weight:600;color:var(--wf-ink)}',
        '.wf-field-desc{font-size:12px;color:var(--wf-ink-3);margin-top:2px}',
        '.wf-field-feedback{font-size:12px;min-height:18px;color:var(--wf-ink-3)}',
        '.wf-fb-ok{color:var(--wf-ok);font-weight:550}',
        '.wf-fb-err{color:var(--wf-danger);font-weight:550}',
        '.wf-switch{appearance:none;display:inline-flex;align-items:center;gap:8px;min-height:34px;padding:0;background:transparent;border:none;cursor:pointer;color:var(--wf-ink);font-size:13px;font-weight:550}',
        '.wf-switch-track{position:relative;width:32px;height:18px;border-radius:999px;background:var(--wf-surface-2);border:1px solid var(--wf-line-strong);flex:none;transition:background-color var(--wf-motion) var(--wf-ease),border-color var(--wf-motion) var(--wf-ease)}',
        '.wf-switch-thumb{position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:999px;background:var(--wf-ink-2);transition:transform var(--wf-motion) var(--wf-ease),background-color var(--wf-motion) var(--wf-ease)}',
        '.wf-switch[aria-checked="true"] .wf-switch-track{background:var(--wf-accent);border-color:var(--wf-accent)}',
        '.wf-switch[aria-checked="true"] .wf-switch-thumb{transform:translateX(14px);background:var(--wf-accent-ink)}',
        '.wf-kv{margin:0;display:grid;grid-template-columns:140px minmax(0,1fr);gap:8px 14px;font-size:13px}',
        '.wf-kv dt{color:var(--wf-ink-2);font-weight:550;padding-top:8px;border-top:1px solid var(--wf-line)}',
        '.wf-kv dd{margin:0;color:var(--wf-ink);padding-top:8px;border-top:1px solid var(--wf-line);overflow-wrap:anywhere}',
        '.wf-kv dt:first-of-type,.wf-kv dd:first-of-type{border-top:none;padding-top:0}',
        '.wf-empty{background:var(--wf-surface);border:1px solid var(--wf-line);border-radius:8px;padding:24px 18px;display:flex;flex-direction:column;align-items:flex-start;gap:8px}',
        '.wf-empty-title{margin:0;font-size:14px;font-weight:650;color:var(--wf-ink)}',
        '.wf-create-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;align-items:end}',
        '.wf-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}',
        '.wf-form-field{display:flex;flex-direction:column;gap:4px;min-width:0}',
        '.wf-chips{display:flex;flex-wrap:wrap;gap:6px}',
        '.wf-sidebar-badge{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:999px;font-size:11px;font-weight:650;font-variant-numeric:tabular-nums;background:#0C5B66;color:#FFFFFF}',
        'body[data-ds-dark-theme] .wf-sidebar-badge{background:#74C7D0;color:#0A1B1E}',
        '.wf-compact{padding:12px;display:flex;flex-direction:column;gap:12px}',
        '.wf-compact .wf-card{padding:12px}',
        '@container wfpanel (max-width:900px){.wf-metrics{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.wf-split{grid-template-columns:1fr}.wf-create-grid{grid-template-columns:1fr}}',
        '@container wfpanel (max-width:680px){.wf-field-row{grid-template-columns:1fr;gap:8px}.wf-form-grid{grid-template-columns:1fr}.wf-kv{grid-template-columns:1fr;gap:2px}.wf-kv dd{border-top:none;padding-top:0;padding-bottom:8px}.wf-card{padding:14px}.wf-metric-value{font-size:16px}}',
        '@container wfbar (max-width:560px){.wf-topbar-inner{padding:8px 16px}.wf-tab{padding:4px 8px;font-size:12px}}',
        '@media (max-width:767px){.wf-content{padding:14px 16px 32px}}',
        '@media (prefers-reduced-motion:reduce){.wf-page *,.wf-page *::before,.wf-page *::after{animation-duration:0.01ms!important;animation-iteration-count:1!important;transition-duration:0.01ms!important;scroll-behavior:auto!important}}',
      ].join('\n')

      function fmt(template, vars) {
        var out = String(template || '')
        if (!vars) return out
        Object.keys(vars).forEach(function (k) {
          out = out.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]))
        })
        return out
      }

      function safeT(t, key, vars) {
        try {
          if (typeof t === 'function') {
            var val = t(key)
            if (typeof val === 'string' && val !== '' && val !== key && val !== NS + '.' + key) {
              return fmt(val, vars)
            }
          }
        } catch (_err) { /* ignore throwing locale fn */ }
        var fallback = zh[key] !== undefined ? zh[key] : (en[key] !== undefined ? en[key] : key)
        return fmt(fallback, vars)
      }

      function readSnapshot(source) {
        if (!source) return undefined
        if (typeof source.getSnapshot === 'function') {
          try { return source.getSnapshot() } catch (_err) { return undefined }
        }
        return source.state
      }

      function resolveFormSource(props) {
        var fs = props && props.formSource
        if (fs && typeof fs.mutate === 'function' && typeof fs.getSnapshot === 'function') {
          return fs
        }
        var form = props && props.form
        if (form && typeof form.mutate === 'function') {
          return {
            getSnapshot: function () { return form.state },
            subscribe: function () { return function () {} },
            mutate: function (ops, revision) { return form.mutate(ops, revision) },
          }
        }
        return fs || undefined
      }

      function readSetting(snapshot, key, fallback) {
        if (snapshot && snapshot.value && Object.prototype.hasOwnProperty.call(snapshot.value, key)) {
          var v = snapshot.value[key]
          if (v !== undefined && v !== null) return v
        }
        return fallback
      }

      function formatDuration(ms) {
        if (typeof ms !== 'number' || !isFinite(ms) || ms < 0) return '—'
        if (ms < 1000) return Math.round(ms) + 'ms'
        var s = Math.round(ms / 100) / 10
        if (s < 60) return s + 's'
        var m = Math.floor(s / 60)
        return m + 'm ' + Math.round(s - m * 60) + 's'
      }

      function formatTokens(n) {
        if (typeof n !== 'number' || !isFinite(n) || n < 0) return '0'
        if (n >= 1000000) return (Math.round(n / 100000) / 10) + 'M'
        if (n >= 10000) return (Math.round(n / 100) / 10) + 'k'
        return String(Math.round(n))
      }

      function baseDirName(p) {
        if (!p || typeof p !== 'string') return ''
        var parts = p.replace(/[\\/]+$/, '').split(/[\\/]/)
        return parts[parts.length - 1] || p
      }

      function statusBadgeClass(status) {
        if (status === 'completed') return 'wf-badge wf-badge-ok'
        if (status === 'waiting_confirm') return 'wf-badge wf-badge-warn'
        if (status === 'failed' || status === 'aborted') return 'wf-badge wf-badge-danger'
        if (status === 'running') return 'wf-badge wf-badge-neutral'
        return 'wf-badge wf-badge-neutral'
      }

      function statusLabel(t, status) {
        if (status === 'completed') return safeT(t, 'statusCompleted')
        if (status === 'running') return safeT(t, 'statusRunning')
        if (status === 'waiting_confirm') return safeT(t, 'statusWaitingConfirm')
        if (status === 'failed') return safeT(t, 'statusFailed')
        if (status === 'skipped') return safeT(t, 'statusSkipped')
        if (status === 'aborted') return safeT(t, 'statusAborted')
        if (status === 'pending') return safeT(t, 'statusPending')
        return status || safeT(t, 'unknown')
      }

      function timeClock() {
        var d = new Date()
        var pad = function (n) { return n < 10 ? '0' + n : String(n) }
        return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
      }

      function shortTime(iso) {
        if (!iso || typeof iso !== 'string') return ''
        var d = new Date(iso)
        if (isNaN(d.getTime())) return iso
        var pad = function (n) { return n < 10 ? '0' + n : String(n) }
        return (d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
      }

      function Btn(props) {
        var variant = props.variant || 'secondary'
        var cls = 'wf-btn'
          + (variant === 'primary' ? ' wf-btn-primary' : '')
          + (variant === 'danger' ? ' wf-btn-danger' : '')
          + (variant === 'quiet' ? ' wf-btn-quiet' : '')
          + (props.small ? ' wf-btn-sm' : '')
          + (props.className ? ' ' + props.className : '')
        var softDisabled = props.softDisabled === true
        return h('button', {
          type: 'button',
          className: cls,
          disabled: props.disabled === true ? true : undefined,
          'aria-disabled': softDisabled ? 'true' : undefined,
          'data-wf-focus': props.focusKey,
          onClick: function (ev) {
            if (softDisabled || props.disabled) return
            if (typeof props.onClick === 'function') props.onClick(ev)
          },
          title: props.title,
        }, props.children)
      }

      function SwitchControl(props) {
        var checked = props.checked === true
        return h('button', {
          type: 'button',
          role: 'switch',
          id: props.id,
          className: 'wf-switch',
          'aria-checked': checked,
          'aria-labelledby': props.labelledBy,
          'aria-describedby': props.describedBy,
          'aria-disabled': props.softDisabled ? 'true' : undefined,
          disabled: props.disabled === true ? true : undefined,
          onClick: function () {
            if (props.softDisabled || props.disabled) return
            if (typeof props.onChange === 'function') props.onChange(!checked)
          },
        },
          h('span', { className: 'wf-switch-track', 'aria-hidden': true },
            h('span', { className: 'wf-switch-thumb' })),
          h('span', null, checked ? props.onLabel : props.offLabel))
      }

      function StatusBadge(props) {
        return h('span', { className: statusBadgeClass(props.status) },
          h('span', { className: 'wf-dot', 'aria-hidden': true }),
          statusLabel(props.t, props.status))
      }

      function MetricCard(props) {
        return h('div', { className: 'wf-metric' },
          h('div', { className: 'wf-metric-label' }, props.label),
          h('div', { className: 'wf-metric-value' }, props.value))
      }

      function defaultInputMap(inputs) {
        var map = {}
        if (!Array.isArray(inputs)) return map
        inputs.forEach(function (decl) {
          var key = decl && (decl.id || decl.name)
          if (!key) return
          if (decl.default !== undefined) map[key] = decl.default
          else if (decl.type === 'boolean') map[key] = false
          else map[key] = ''
        })
        return map
      }

      function RunDetailView(props) {
        var t = props.t
        var rpc = props.rpc
        var runId = props.runId
        var workspacePath = props.workspacePath
        var compact = props.compact === true
        var onOpenFull = props.onOpenFull
        var onOpenSession = props.onOpenSession
        var onRefreshList = props.onRefreshList

        var detailState = useState(null)
        var detail = detailState[0]
        var setDetail = detailState[1]

        var loadingState = useState(false)
        var loading = loadingState[0]
        var setLoading = loadingState[1]

        var errState = useState('')
        var errMsg = errState[0]
        var setErrMsg = errState[1]

        var busyState = useState('')
        var busyAction = busyState[0]
        var setBusyAction = busyState[1]

        var noticeState = useState(null)
        var notice = noticeState[0]
        var setNotice = noticeState[1]

        var stopConfirmState = useState(false)
        var stopConfirming = stopConfirmState[0]
        var setStopConfirming = stopConfirmState[1]

        var phaseState = useState('__all__')
        var phaseFilter = phaseState[0]
        var setPhaseFilter = phaseState[1]

        var selectedStepState = useState('')
        var selectedStepId = selectedStepState[0]
        var setSelectedStepId = selectedStepState[1]

        var expandedForeachState = useState({})
        var expandedForeach = expandedForeachState[0]
        var setExpandedForeach = expandedForeachState[1]

        var seqRef = useRef(0)

        var fetchDetail = useCallback(function (silent) {
          if (!runId || typeof rpc !== 'function') return
          var seq = ++seqRef.current
          if (!silent) setLoading(true)
          Promise.resolve(rpc('runs/get', { runId: runId, workspacePath: workspacePath || undefined }))
            .then(function (res) {
              if (seqRef.current !== seq) return
              setDetail(res || null)
              setErrMsg('')
              setLoading(false)
              var stepIds = res && res.steps ? Object.keys(res.steps) : []
              if (stepIds.length > 0) {
                setSelectedStepId(function (prev) {
                  return prev && res.steps[prev] ? prev : stepIds[0]
                })
              }
            })
            .catch(function (err) {
              if (seqRef.current !== seq) return
              setErrMsg(err && err.message ? err.message : String(err))
              setLoading(false)
            })
        }, [runId, workspacePath, rpc])

        useEffect(function () {
          setDetail(null)
          setErrMsg('')
          setNotice(null)
          setStopConfirming(false)
          setPhaseFilter('__all__')
          setSelectedStepId('')
          if (runId) fetchDetail(false)
        }, [runId, fetchDetail])

        var isLive = detail && (detail.status === 'running' || detail.status === 'waiting_confirm')
        useEffect(function () {
          if (!isLive || !runId) return
          var timer = setInterval(function () {
            fetchDetail(true)
          }, 1500)
          return function () { clearInterval(timer) }
        }, [isLive, runId, fetchDetail])

        if (!runId) {
          return h('div', { className: 'wf-empty' },
            h('p', { className: 'wf-muted', style: { margin: 0 } }, safeT(t, 'selectRunHint')))
        }

        if (loading && !detail) {
          return h('div', { className: 'wf-card' }, h('span', { className: 'wf-muted' }, safeT(t, 'loading')))
        }

        if (errMsg && !detail) {
          return h('div', { className: 'wf-card', style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
            h('div', { className: 'wf-notice wf-notice-danger', role: 'alert' }, errMsg),
            h('div', null, h(Btn, { small: true, onClick: function () { fetchDetail(false) } }, safeT(t, 'retry'))))
        }

        if (!detail) return null

        var handleStop = function () {
          if (!stopConfirming) {
            setStopConfirming(true)
            return
          }
          setBusyAction('stop')
          setNotice(null)
          Promise.resolve(rpc('runs/stop', { runId: detail.runId }))
            .then(function () {
              setBusyAction('')
              setStopConfirming(false)
              setNotice({ kind: 'ok', text: safeT(t, 'stopped') })
              fetchDetail(true)
              if (onRefreshList) onRefreshList()
            })
            .catch(function (err) {
              setBusyAction('')
              setStopConfirming(false)
              setNotice({ kind: 'danger', text: err && err.message ? err.message : String(err) })
            })
        }

        var handleRestart = function (endpoint) {
          setBusyAction(endpoint)
          setNotice(null)
          Promise.resolve(rpc(endpoint, { runId: detail.runId, workspacePath: detail.workspace }))
            .then(function (res) {
              setBusyAction('')
              setNotice({ kind: 'ok', text: safeT(t, 'startedRun', { runId: res && res.runId ? res.runId : '' }) })
              if (onRefreshList) onRefreshList(res && res.runId)
            })
            .catch(function (err) {
              setBusyAction('')
              setNotice({ kind: 'danger', text: err && err.message ? err.message : String(err) })
            })
        }

        var handleConfirm = function (stepId, decision) {
          var key = 'confirm:' + stepId
          setBusyAction(key)
          setNotice(null)
          Promise.resolve(rpc('runs/confirm', { runId: detail.runId, stepId: stepId, decision: decision }))
            .then(function () {
              setBusyAction('')
              fetchDetail(true)
              if (onRefreshList) onRefreshList()
            })
            .catch(function (err) {
              setBusyAction('')
              setNotice({ kind: 'danger', text: err && err.message ? err.message : String(err) })
            })
        }

        var pendingConfirms = Array.isArray(detail.pendingConfirms) ? detail.pendingConfirms : []
        var phases = detail.workflow && Array.isArray(detail.workflow.phases) ? detail.workflow.phases : []
        var stepsMap = detail.steps || {}
        var allStepKeys = Object.keys(stepsMap)
        var parentKeys = []
        var childrenByParent = {}
        allStepKeys.forEach(function (k) {
          var hashIdx = k.indexOf('#')
          if (hashIdx > 0) {
            var parentId = k.slice(0, hashIdx)
            if (!childrenByParent[parentId]) childrenByParent[parentId] = []
            childrenByParent[parentId].push(k)
          } else {
            parentKeys.push(k)
          }
        })
        var visibleParents = parentKeys.filter(function (k) {
          if (phaseFilter === '__all__') return true
          return stepsMap[k] && stepsMap[k].phase === phaseFilter
        })
        var selectedStep = selectedStepId && stepsMap[selectedStepId] ? stepsMap[selectedStepId] : null
        var cost = detail.cost || { inputTokens: 0, outputTokens: 0, totalTokens: 0, rounds: 0, toolCalls: 0, durationMs: 0 }

        return h('div', { className: compact ? 'wf-compact' : '', style: compact ? undefined : { display: 'flex', flexDirection: 'column', gap: '12px' } },
          h('div', { className: 'wf-card' },
            h('div', { className: 'wf-card-head' },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 } },
                h('h3', { className: 'wf-card-title' }, detail.name || detail.runId),
                h(StatusBadge, { t: t, status: detail.status }),
                h('span', { className: 'wf-mono wf-muted' }, detail.runId)),
              h('div', { className: 'wf-toolbar-group' },
                compact && onOpenFull
                  ? h(Btn, { small: true, variant: 'quiet', onClick: function () { onOpenFull(detail.runId) } }, safeT(t, 'openFullPanel'))
                  : null,
                h(Btn, { small: true, softDisabled: loading, onClick: function () { fetchDetail(false) } }, safeT(t, 'refresh')),
                isLive
                  ? (stopConfirming
                    ? h('span', { className: 'wf-toolbar-group' },
                      h('span', { className: 'wf-muted' }, safeT(t, 'confirmHint')),
                      h(Btn, { small: true, variant: 'danger', softDisabled: busyAction === 'stop', onClick: handleStop },
                        busyAction === 'stop' ? safeT(t, 'stopping') : safeT(t, 'confirmStop')),
                      h(Btn, { small: true, variant: 'quiet', softDisabled: busyAction === 'stop', onClick: function () { setStopConfirming(false) } }, safeT(t, 'cancel')))
                    : h(Btn, { small: true, variant: 'danger', onClick: handleStop }, safeT(t, 'stop')))
                  : null,
                !isLive
                  ? h(Btn, { small: true, softDisabled: busyAction === 'runs/resume', onClick: function () { handleRestart('runs/resume') } }, safeT(t, 'resume'))
                  : null,
                !isLive
                  ? h(Btn, { small: true, softDisabled: busyAction === 'runs/rerun', onClick: function () { handleRestart('runs/rerun') } }, safeT(t, 'rerun'))
                  : null)),
            h('div', { className: 'wf-list-item-meta' },
              h('span', null, baseDirName(detail.workspace)),
              h('span', { className: 'wf-mono' }, formatTokens(cost.totalTokens) + ' tok'),
              cost.durationMs ? h('span', { className: 'wf-mono' }, formatDuration(cost.durationMs)) : null,
              detail.startedAt ? h('span', { className: 'wf-muted' }, shortTime(detail.startedAt)) : null),
            notice ? h('div', { className: 'wf-notice wf-notice-' + notice.kind, role: 'status', style: { marginTop: '10px' } }, notice.text) : null),

          pendingConfirms.map(function (c) {
            var cBusy = busyAction === 'confirm:' + c.stepId
            return h('div', { key: c.stepId, className: 'wf-confirm-banner', role: 'alert' },
              h('div', { className: 'wf-confirm-title' }, safeT(t, 'waitingConfirmTitle', { stepId: c.stepId }) + (c.agent ? ' · ' + c.agent : '')),
              h('pre', { className: 'wf-confirm-preview' }, c.promptPreview || ''),
              h('div', { className: 'wf-toolbar-group' },
                h(Btn, { small: true, variant: 'primary', softDisabled: cBusy, onClick: function () { handleConfirm(c.stepId, 'approve') } }, safeT(t, 'approve')),
                h(Btn, { small: true, softDisabled: cBusy, onClick: function () { handleConfirm(c.stepId, 'skip') } }, safeT(t, 'skip')),
                h(Btn, { small: true, variant: 'danger', softDisabled: cBusy, onClick: function () { handleConfirm(c.stepId, 'stop') } }, safeT(t, 'stopRun'))))
          }),

          phases.length > 0
            ? h('div', { className: 'wf-phase-strip' },
              h('div', { className: 'wf-seg', role: 'group' },
                h('button', {
                  type: 'button',
                  className: 'wf-seg-btn' + (phaseFilter === '__all__' ? ' is-active' : ''),
                  onClick: function () { setPhaseFilter('__all__') },
                }, safeT(t, 'allPhases')),
                phases.map(function (ph) {
                  return h('button', {
                    key: ph,
                    type: 'button',
                    className: 'wf-seg-btn' + (phaseFilter === ph ? ' is-active' : ''),
                    onClick: function () { setPhaseFilter(ph) },
                  }, ph)
                })))
            : null,

          h('div', { className: 'wf-card' },
            h('div', { className: 'wf-steps-flow' },
              visibleParents.map(function (id) {
                var st = stepsMap[id]
                var kids = childrenByParent[id] || []
                var expanded = expandedForeach[id] !== false
                return h('div', { key: id, style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
                  h('button', {
                    type: 'button',
                    className: 'wf-step-card wf-step-card-btn' + (selectedStepId === id ? ' is-selected' : ''),
                    onClick: function () { setSelectedStepId(id) },
                  },
                    h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                      h(StatusBadge, { t: t, status: st.status }),
                      h('span', { className: 'wf-mono', style: { fontWeight: 600, color: 'var(--wf-ink)' } }, id),
                      st.phase ? h('span', { className: 'wf-badge wf-badge-neutral' }, st.phase) : null,
                      st.replayed ? h('span', { className: 'wf-badge wf-badge-ok' }, safeT(t, 'replayed')) : null,
                      kids.length > 0
                        ? h('span', {
                          className: 'wf-chip',
                          onClick: function (ev) {
                            ev.stopPropagation()
                            setExpandedForeach(function (prev) {
                              var next = Object.assign({}, prev)
                              next[id] = !expanded
                              return next
                            })
                          },
                        }, (expanded ? '▾ ' : '▸ ') + kids.length)
                        : null),
                    h('div', { className: 'wf-list-item-meta' },
                      st.usage && st.usage.totalTokens ? h('span', { className: 'wf-mono' }, formatTokens(st.usage.totalTokens) + ' tok') : null,
                      st.durationMs !== undefined ? h('span', { className: 'wf-mono' }, formatDuration(st.durationMs)) : null,
                      st.attempts > 1 ? h('span', { className: 'wf-muted' }, '×' + st.attempts) : null)),
                  kids.length > 0 && expanded
                    ? h('div', { className: 'wf-step-child wf-steps-flow' },
                      kids.map(function (cid) {
                        var cst = stepsMap[cid]
                        return h('button', {
                          key: cid,
                          type: 'button',
                          className: 'wf-step-card wf-step-card-btn' + (selectedStepId === cid ? ' is-selected' : ''),
                          onClick: function () { setSelectedStepId(cid) },
                        },
                          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                            h(StatusBadge, { t: t, status: cst.status }),
                            h('span', { className: 'wf-mono' }, cid),
                            cst.replayed ? h('span', { className: 'wf-badge wf-badge-ok' }, safeT(t, 'replayed')) : null),
                          h('div', { className: 'wf-list-item-meta' },
                            cst.usage && cst.usage.totalTokens ? h('span', { className: 'wf-mono' }, formatTokens(cst.usage.totalTokens) + ' tok') : null,
                            cst.durationMs !== undefined ? h('span', { className: 'wf-mono' }, formatDuration(cst.durationMs)) : null))
                      }))
                    : null)
              }))),

          selectedStep
            ? h('div', { className: 'wf-card' },
              h('div', { className: 'wf-card-head' },
                h('h4', { className: 'wf-card-title' }, safeT(t, 'stepInspector') + ' · ' + selectedStepId),
                selectedStep.childId && typeof onOpenSession === 'function'
                  ? h(Btn, { small: true, onClick: function () { onOpenSession(selectedStep.childId) } }, safeT(t, 'openSession'))
                  : null),
              h('dl', { className: 'wf-kv', style: { marginBottom: '12px' } },
                selectedStep.usage && (selectedStep.usage.model || selectedStep.usage.provider)
                  ? h(React.Fragment, null,
                    h('dt', null, safeT(t, 'metaModel')),
                    h('dd', { className: 'wf-mono' }, [selectedStep.usage.provider, selectedStep.usage.model].filter(Boolean).join(' / ')))
                  : null,
                selectedStep.usage
                  ? h(React.Fragment, null,
                    h('dt', null, safeT(t, 'metaTokens')),
                    h('dd', { className: 'wf-mono' },
                      (selectedStep.usage.inputTokens || 0) + ' / '
                      + (selectedStep.usage.outputTokens || 0) + ' / '
                      + (selectedStep.usage.totalTokens || 0)))
                  : null,
                selectedStep.usage && (selectedStep.usage.rounds !== undefined || selectedStep.usage.toolCalls !== undefined)
                  ? h(React.Fragment, null,
                    h('dt', null, safeT(t, 'metaRounds')),
                    h('dd', { className: 'wf-mono' }, (selectedStep.usage.rounds || 0) + ' / ' + (selectedStep.usage.toolCalls || 0)))
                  : null,
                selectedStep.durationMs !== undefined
                  ? h(React.Fragment, null,
                    h('dt', null, safeT(t, 'metaDuration')),
                    h('dd', { className: 'wf-mono' }, formatDuration(selectedStep.durationMs)))
                  : null,
                selectedStep.childId
                  ? h(React.Fragment, null,
                    h('dt', null, safeT(t, 'metaChild')),
                    h('dd', { className: 'wf-mono' }, selectedStep.childId))
                  : null),
              selectedStep.error
                ? h('div', { style: { marginBottom: '10px' } },
                  h('div', { className: 'wf-muted', style: { marginBottom: '4px' } }, safeT(t, 'errorLabel')),
                  h('div', { className: 'wf-notice wf-notice-danger wf-mono' }, selectedStep.error))
                : null,
              selectedStep.output
                ? h('div', { style: { marginBottom: '10px' } },
                  h('div', { className: 'wf-muted', style: { marginBottom: '4px' } }, safeT(t, 'outputLabel')),
                  h('pre', { className: 'wf-pre' }, selectedStep.output))
                : null,
              selectedStep.structured !== undefined
                ? h('div', { style: { marginBottom: '10px' } },
                  h('div', { className: 'wf-muted', style: { marginBottom: '4px' } }, safeT(t, 'structuredLabel')),
                  h('pre', { className: 'wf-pre' }, JSON.stringify(selectedStep.structured, null, 2)))
                : null,
              selectedStep.actionOutput !== undefined
                ? h('div', { style: { marginBottom: '10px' } },
                  h('div', { className: 'wf-muted', style: { marginBottom: '4px' } }, safeT(t, 'actionOutputLabel')),
                  h('pre', { className: 'wf-pre' }, typeof selectedStep.actionOutput === 'string' ? selectedStep.actionOutput : JSON.stringify(selectedStep.actionOutput, null, 2)))
                : null,
              !selectedStep.error && !selectedStep.output && selectedStep.structured === undefined && selectedStep.actionOutput === undefined
                ? h('div', { className: 'wf-muted' }, safeT(t, 'noStepOutput'))
                : null)
            : null)
      }

      function WorkflowsTab(props) {
        var t = props.t
        var rpc = props.rpc
        var hasRpc = props.hasRpc
        var workspacePath = props.workspacePath
        var currentSessionId = props.currentSessionId
        var createNewSession = props.createNewSession
        var roster = props.roster || []
        var preferredFile = props.preferredFile
        var onStartedRun = props.onStartedRun

        var scopeState = useState('all')
        var scope = scopeState[0]
        var setScope = scopeState[1]

        var listState = useState([])
        var workflows = listState[0]
        var setWorkflows = listState[1]

        var loadingState = useState(false)
        var loading = loadingState[0]
        var setLoading = loadingState[1]

        var errState = useState('')
        var errMsg = errState[0]
        var setErrMsg = errState[1]

        var selectedFileState = useState('')
        var selectedFile = selectedFileState[0]
        var setSelectedFile = selectedFileState[1]

        var detailState = useState(null)
        var detail = detailState[0]
        var setDetail = detailState[1]

        var inputsState = useState({})
        var inputValues = inputsState[0]
        var setInputValues = inputsState[1]

        var sessionModeState = useState('current')
        var sessionMode = sessionModeState[0]
        var setSessionMode = sessionModeState[1]

        var runNoticeState = useState(null)
        var runNotice = runNoticeState[0]
        var setRunNotice = runNoticeState[1]

        var runningState = useState(false)
        var starting = runningState[0]
        var setStarting = runningState[1]

        var editorOpenState = useState(false)
        var editorOpen = editorOpenState[0]
        var setEditorOpen = editorOpenState[1]

        var yamlDraftState = useState('')
        var yamlDraft = yamlDraftState[0]
        var setYamlDraft = yamlDraftState[1]

        var validationState = useState(null)
        var validation = validationState[0]
        var setValidation = validationState[1]

        var savingState = useState(false)
        var saving = savingState[0]
        var setSaving = savingState[1]

        var deleteConfirmState = useState(false)
        var deleteConfirming = deleteConfirmState[0]
        var setDeleteConfirming = deleteConfirmState[1]

        var createOpenState = useState(false)
        var createOpen = createOpenState[0]
        var setCreateOpen = createOpenState[1]

        var newNameState = useState('my-pipeline')
        var newName = newNameState[0]
        var setNewName = newNameState[1]

        var newTplState = useState('hello-check')
        var newTpl = newTplState[0]
        var setNewTpl = newTplState[1]

        var newScopeState = useState('library')
        var newScope = newScopeState[0]
        var setNewScope = newScopeState[1]

        var editNoticeState = useState(null)
        var editNotice = editNoticeState[0]
        var setEditNotice = editNoticeState[1]

        var validateTimerRef = useRef(null)

        var loadList = useCallback(function () {
          if (!hasRpc) return
          setLoading(true)
          Promise.resolve(rpc('workflows/list', { workspacePath: workspacePath || undefined }))
            .then(function (res) {
              var items = res && Array.isArray(res.workflows) ? res.workflows : []
              setWorkflows(items)
              setErrMsg('')
              setLoading(false)
              if (items.length > 0) {
                setSelectedFile(function (prev) {
                  if (preferredFile && items.some(function (w) { return w.file === preferredFile })) return preferredFile
                  if (prev && items.some(function (w) { return w.file === prev })) return prev
                  return items[0].file
                })
              } else {
                setSelectedFile('')
                setDetail(null)
              }
            })
            .catch(function (err) {
              setErrMsg(err && err.message ? err.message : String(err))
              setLoading(false)
            })
        }, [hasRpc, rpc, workspacePath, preferredFile])

        useEffect(function () { loadList() }, [loadList])

        useEffect(function () {
          if (preferredFile) setSelectedFile(preferredFile)
        }, [preferredFile])

        useEffect(function () {
          if (!selectedFile || !hasRpc) {
            setDetail(null)
            return
          }
          setDeleteConfirming(false)
          setEditNotice(null)
          setRunNotice(null)
          setValidation(null)
          Promise.resolve(rpc('workflows/get', { file: selectedFile, workspacePath: workspacePath || undefined }))
            .then(function (res) {
              setDetail(res)
              setYamlDraft(res && typeof res.yamlText === 'string' ? res.yamlText : '')
              setInputValues(defaultInputMap(res && res.inputs))
            })
            .catch(function (err) {
              setEditNotice({ kind: 'danger', text: err && err.message ? err.message : String(err) })
            })
        }, [selectedFile, hasRpc, rpc, workspacePath])

        useEffect(function () {
          return function () {
            if (validateTimerRef.current) clearTimeout(validateTimerRef.current)
          }
        }, [])

        var scheduleValidate = function (text, filePath) {
          if (validateTimerRef.current) clearTimeout(validateTimerRef.current)
          validateTimerRef.current = setTimeout(function () {
            Promise.resolve(rpc('workflows/validate', { yamlText: text, filePath: filePath }))
              .then(function (res) { setValidation(res) })
              .catch(function () { /* ignore transient validate error */ })
          }, 260)
        }

        if (!hasRpc) {
          return h('div', { className: 'wf-notice wf-notice-warn' }, safeT(t, 'rpcUnavailable'))
        }

        var filtered = workflows.filter(function (w) {
          return scope === 'all' || w.scope === scope
        })
        var wsItems = filtered.filter(function (w) { return w.scope === 'workspace' })
        var libItems = filtered.filter(function (w) { return w.scope !== 'workspace' })

        var handleCreate = function () {
          var cleanName = String(newName || '').trim()
          var tplFn = TEMPLATES[newTpl] || TEMPLATES['hello-check']
          var text = tplFn(cleanName)
          setSaving(true)
          setEditNotice(null)
          Promise.resolve(rpc('workflows/save', {
            name: cleanName,
            scope: newScope,
            workspacePath: workspacePath || undefined,
            yamlText: text,
          }))
            .then(function (saved) {
              setSaving(false)
              setCreateOpen(false)
              setSelectedFile(saved.file)
              setDetail(saved)
              setYamlDraft(saved.yamlText)
              setEditorOpen(true)
              loadList()
            })
            .catch(function (err) {
              setSaving(false)
              setEditNotice({ kind: 'danger', text: err && err.message ? err.message : String(err) })
            })
        }

        var handleSave = function () {
          if (!detail) return
          setSaving(true)
          setEditNotice(null)
          Promise.resolve(rpc('workflows/save', {
            file: detail.file,
            scope: detail.scope,
            workspacePath: workspacePath || undefined,
            yamlText: yamlDraft,
          }))
            .then(function (saved) {
              setSaving(false)
              setDetail(saved)
              setValidation({ valid: true, violations: [], warnings: saved.warnings || [] })
              setEditNotice({ kind: 'ok', text: safeT(t, 'saved') })
              loadList()
            })
            .catch(function (err) {
              setSaving(false)
              setEditNotice({ kind: 'danger', text: err && err.message ? err.message : String(err) })
            })
        }

        var handleDelete = function () {
          if (!detail) return
          if (!deleteConfirming) {
            setDeleteConfirming(true)
            return
          }
          setSaving(true)
          Promise.resolve(rpc('workflows/delete', { file: detail.file, workspacePath: workspacePath || undefined }))
            .then(function () {
              setSaving(false)
              setDeleteConfirming(false)
              setSelectedFile('')
              setDetail(null)
              setEditNotice({ kind: 'ok', text: safeT(t, 'deleted') })
              loadList()
            })
            .catch(function (err) {
              setSaving(false)
              setDeleteConfirming(false)
              setEditNotice({ kind: 'danger', text: err && err.message ? err.message : String(err) })
            })
        }

        var handleRun = function () {
          if (!detail) return
          setStarting(true)
          setRunNotice(null)
          var targetSessionPromise = (sessionMode === 'new' && typeof createNewSession === 'function')
            ? Promise.resolve(createNewSession(workspacePath))
            : Promise.resolve(currentSessionId || undefined)
          targetSessionPromise
            .then(function (sid) {
              return rpc('runs/start', {
                file: detail.file,
                inputs: inputValues,
                sessionId: sid || undefined,
                workspacePath: workspacePath || undefined,
              })
            })
            .then(function (res) {
              setStarting(false)
              setRunNotice({ kind: 'ok', text: safeT(t, 'startedRun', { runId: res.runId }) })
              if (onStartedRun) onStartedRun(res.runId, res.workspace)
            })
            .catch(function (err) {
              setStarting(false)
              setRunNotice({ kind: 'danger', text: err && err.message ? err.message : String(err) })
            })
        }

        var renderItem = function (w) {
          var selected = w.file === selectedFile
          return h('button', {
            key: w.file,
            type: 'button',
            className: 'wf-list-item' + (selected ? ' is-selected' : ''),
            onClick: function () { setSelectedFile(w.file) },
          },
            h('div', { className: 'wf-list-item-top' },
              h('span', { className: 'wf-list-item-name' }, w.name),
              h('span', { className: w.valid ? 'wf-badge wf-badge-ok' : 'wf-badge wf-badge-danger' },
                w.valid ? safeT(t, 'valid') : safeT(t, 'invalid'))),
            w.description ? h('div', { className: 'wf-list-item-desc' }, w.description) : null,
            h('div', { className: 'wf-list-item-meta' },
              h('span', null, safeT(t, 'stepsCount', { n: (w.steps || []).length })),
              (w.inputs || []).length > 0 ? h('span', null, safeT(t, 'inputsCount', { n: w.inputs.length })) : null))
        }

        return h('div', { className: 'wf-tabpanel', style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
          h('div', { className: 'wf-toolbar' },
            h('div', { className: 'wf-seg', role: 'group' },
              ['all', 'workspace', 'library'].map(function (s) {
                var label = s === 'all' ? safeT(t, 'scopeAll') : (s === 'workspace' ? safeT(t, 'scopeWorkspace') : safeT(t, 'scopeLibrary'))
                return h('button', {
                  key: s,
                  type: 'button',
                  className: 'wf-seg-btn' + (scope === s ? ' is-active' : ''),
                  onClick: function () { setScope(s) },
                }, label)
              })),
            h('div', { className: 'wf-toolbar-group' },
              h(Btn, { small: true, softDisabled: loading, onClick: loadList }, loading ? safeT(t, 'loading') : safeT(t, 'refresh')),
              h(Btn, { small: true, variant: 'primary', onClick: function () { setCreateOpen(!createOpen) } }, safeT(t, 'newWorkflow')))),

          createOpen
            ? h('div', { className: 'wf-card' },
              h('div', { className: 'wf-card-head' },
                h('h3', { className: 'wf-card-title' }, safeT(t, 'newWorkflow')),
                h(Btn, { small: true, variant: 'quiet', onClick: function () { setCreateOpen(false) } }, safeT(t, 'cancel'))),
              h('div', { className: 'wf-create-grid' },
                h('div', { className: 'wf-form-field' },
                  h('label', { className: 'wf-field-name', htmlFor: 'wf-new-name' }, safeT(t, 'newNameLabel')),
                  h('input', {
                    id: 'wf-new-name',
                    type: 'text',
                    className: 'wf-input wf-mono',
                    value: newName,
                    onChange: function (ev) { setNewName(ev.target.value) },
                  })),
                h('div', { className: 'wf-form-field' },
                  h('label', { className: 'wf-field-name', htmlFor: 'wf-new-tpl' }, safeT(t, 'templateLabel')),
                  h('select', {
                    id: 'wf-new-tpl',
                    className: 'wf-select',
                    value: newTpl,
                    onChange: function (ev) { setNewTpl(ev.target.value) },
                  },
                    h('option', { value: 'hello-check' }, safeT(t, 'tplHello')),
                    h('option', { value: 'fan-out-research' }, safeT(t, 'tplFanOut')),
                    h('option', { value: 'guarded-action' }, safeT(t, 'tplGuarded')))),
                h('div', { className: 'wf-form-field' },
                  h('label', { className: 'wf-field-name', htmlFor: 'wf-new-scope' }, safeT(t, 'newScopeLabel')),
                  h('select', {
                    id: 'wf-new-scope',
                    className: 'wf-select',
                    value: newScope,
                    onChange: function (ev) { setNewScope(ev.target.value) },
                  },
                    h('option', { value: 'library' }, safeT(t, 'scopeLibrary')),
                    h('option', { value: 'workspace' }, safeT(t, 'scopeWorkspace'))))),
              h('div', { style: { marginTop: '12px', display: 'flex', justifyContent: 'flex-end', gap: '8px' } },
                h(Btn, { variant: 'primary', softDisabled: saving, onClick: handleCreate }, saving ? safeT(t, 'saving') : safeT(t, 'create'))))
            : null,

          errMsg ? h('div', { className: 'wf-notice wf-notice-danger', role: 'alert' }, errMsg) : null,

          filtered.length === 0 && !loading
            ? h('div', { className: 'wf-empty' },
              h('h3', { className: 'wf-empty-title' }, safeT(t, 'emptyWorkflowsTitle')),
              h('p', { className: 'wf-muted', style: { margin: 0 } }, safeT(t, 'emptyWorkflowsDesc')),
              h(Btn, { small: true, variant: 'primary', onClick: function () { setCreateOpen(true) } }, safeT(t, 'newWorkflow')))
            : h('div', { className: 'wf-split' },
              h('div', { className: 'wf-card', style: { padding: '10px' } },
                h('div', { className: 'wf-list' },
                  wsItems.length > 0 ? h('div', { className: 'wf-list-group' }, safeT(t, 'scopeWorkspace')) : null,
                  wsItems.map(renderItem),
                  libItems.length > 0 ? h('div', { className: 'wf-list-group' }, safeT(t, 'scopeLibrary')) : null,
                  libItems.map(renderItem))),

              detail
                ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 } },
                  h('div', { className: 'wf-card' },
                    h('div', { className: 'wf-card-head' },
                      h('div', { style: { minWidth: 0 } },
                        h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                          h('h3', { className: 'wf-card-title' }, detail.name),
                          h('span', { className: detail.valid ? 'wf-badge wf-badge-ok' : 'wf-badge wf-badge-danger' },
                            detail.valid ? safeT(t, 'valid') : safeT(t, 'invalid')),
                          h('span', { className: 'wf-badge wf-badge-neutral' },
                            detail.scope === 'workspace' ? safeT(t, 'scopeWorkspace') : safeT(t, 'scopeLibrary'))),
                        detail.description ? h('p', { className: 'wf-muted', style: { margin: '4px 0 0' } }, detail.description) : null),
                      h('div', { className: 'wf-toolbar-group' },
                        h(Btn, { small: true, onClick: function () { setEditorOpen(!editorOpen) } },
                          editorOpen ? safeT(t, 'hideYaml') : safeT(t, 'editYaml')),
                        deleteConfirming
                          ? h('span', { className: 'wf-toolbar-group' },
                            h('span', { className: 'wf-muted' }, safeT(t, 'confirmHint')),
                            h(Btn, { small: true, variant: 'danger', softDisabled: saving, onClick: handleDelete }, safeT(t, 'confirmDelete')),
                            h(Btn, { small: true, variant: 'quiet', onClick: function () { setDeleteConfirming(false) } }, safeT(t, 'cancel')))
                          : h(Btn, { small: true, variant: 'quiet', onClick: handleDelete }, safeT(t, 'delete')))),

                    editNotice ? h('div', { className: 'wf-notice wf-notice-' + editNotice.kind, role: 'status', style: { marginBottom: '12px' } }, editNotice.text) : null,

                    (detail.phases || []).length > 0
                      ? h('div', { className: 'wf-phase-strip', style: { marginBottom: '10px' } },
                        detail.phases.map(function (ph) {
                          return h('span', { key: ph, className: 'wf-chip' }, ph)
                        }))
                      : null,

                    h('div', { className: 'wf-muted', style: { marginBottom: '6px' } }, safeT(t, 'pipelinePreview')),
                    h('div', { className: 'wf-steps-flow' },
                      (detail.steps || []).map(function (st) {
                        return h('div', { key: st.id, className: 'wf-step-card' },
                          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                            h('span', { className: 'wf-mono', style: { fontWeight: 600, color: 'var(--wf-ink)' } }, st.id),
                            st.phase ? h('span', { className: 'wf-badge wf-badge-neutral' }, st.phase) : null,
                            st.isForeach ? h('span', { className: 'wf-badge wf-badge-neutral' }, safeT(t, 'foreachTag') + ' ×' + (st.maxConcurrency || 4)) : null,
                            st.confirm ? h('span', { className: 'wf-badge wf-badge-warn' }, safeT(t, 'confirmTag')) : null,
                            st.cache === 'never' ? h('span', { className: 'wf-badge wf-badge-neutral' }, safeT(t, 'cacheTag') + ': never') : null),
                          h('div', { className: 'wf-list-item-meta' },
                            h('span', { className: 'wf-mono' }, st.agent || safeT(t, 'defaultAgent')),
                            (st.needs || []).length > 0 ? h('span', { className: 'wf-muted' }, safeT(t, 'needs') + ': ' + st.needs.join(', ')) : null))
                      }))),

                  h('div', { className: 'wf-card' },
                    h('div', { className: 'wf-card-head' },
                      h('h3', { className: 'wf-card-title' }, safeT(t, 'runSection'))),
                    (detail.inputs || []).length === 0
                      ? h('p', { className: 'wf-muted', style: { margin: '0 0 12px' } }, safeT(t, 'noInputs'))
                      : h('div', { className: 'wf-form-grid', style: { marginBottom: '12px' } },
                        detail.inputs.map(function (decl) {
                          var key = decl.id || decl.name
                          var val = inputValues[key]
                          if (decl.type === 'boolean') {
                            return h('div', { key: key, className: 'wf-form-field' },
                              h('span', { id: 'wf-in-lbl-' + key, className: 'wf-field-name' }, key + (decl.required ? ' *' : '')),
                              h(SwitchControl, {
                                id: 'wf-in-' + key,
                                labelledBy: 'wf-in-lbl-' + key,
                                checked: val === true,
                                onLabel: safeT(t, 'switchOn'),
                                offLabel: safeT(t, 'switchOff'),
                                onChange: function (next) {
                                  setInputValues(function (prev) {
                                    var copy = Object.assign({}, prev)
                                    copy[key] = next
                                    return copy
                                  })
                                },
                              }))
                          }
                          return h('div', { key: key, className: 'wf-form-field' },
                            h('label', { className: 'wf-field-name', htmlFor: 'wf-in-' + key },
                              key + (decl.required ? ' (' + safeT(t, 'required') + ')' : '')),
                            h('input', {
                              id: 'wf-in-' + key,
                              type: decl.type === 'number' ? 'number' : 'text',
                              className: 'wf-input',
                              value: val === undefined || val === null ? '' : String(val),
                              onChange: function (ev) {
                                var raw = ev.target.value
                                setInputValues(function (prev) {
                                  var copy = Object.assign({}, prev)
                                  copy[key] = decl.type === 'number' && raw !== '' ? Number(raw) : raw
                                  return copy
                                })
                              },
                            }))
                        })),
                    h('div', { className: 'wf-toolbar' },
                      h('div', { className: 'wf-toolbar-group' },
                        h('label', { className: 'wf-muted', htmlFor: 'wf-session-mode' }, safeT(t, 'sessionMode')),
                        h('select', {
                          id: 'wf-session-mode',
                          className: 'wf-select',
                          value: sessionMode,
                          onChange: function (ev) { setSessionMode(ev.target.value) },
                        },
                          h('option', { value: 'current' }, safeT(t, 'sessionCurrent')),
                          typeof createNewSession === 'function' ? h('option', { value: 'new' }, safeT(t, 'sessionNew')) : null)),
                      h(Btn, { variant: 'primary', softDisabled: starting || !detail.valid, onClick: handleRun },
                        starting ? safeT(t, 'starting') : safeT(t, 'runNow'))),
                    runNotice ? h('div', { className: 'wf-notice wf-notice-' + runNotice.kind, role: 'status', style: { marginTop: '10px' } }, runNotice.text) : null,
                    h('div', { className: 'wf-muted', style: { marginTop: '12px' } },
                      safeT(t, 'scheduleHintBody') + ' ',
                      h('span', { className: 'wf-mono' }, '/workflow run ' + detail.name))),

                  editorOpen
                    ? h('div', { className: 'wf-card', style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
                      h('div', { className: 'wf-card-head', style: { marginBottom: 0 } },
                        h('h3', { className: 'wf-card-title' }, safeT(t, 'editYaml')),
                        h('div', { className: 'wf-toolbar-group' },
                          h(Btn, { small: true, onClick: function () { scheduleValidate(yamlDraft, detail.file) } }, safeT(t, 'validate')),
                          h(Btn, { small: true, variant: 'primary', softDisabled: saving, onClick: handleSave }, saving ? safeT(t, 'saving') : safeT(t, 'save')))),
                      roster.length > 0
                        ? h('div', { className: 'wf-chips', style: { alignItems: 'center' } },
                          h('span', { className: 'wf-muted' }, safeT(t, 'rosterChips') + ':'),
                          roster.map(function (ag) {
                            return h('button', {
                              key: ag.name,
                              type: 'button',
                              className: 'wf-btn wf-btn-sm',
                              onClick: function () {
                                var next = yamlDraft + '\n# executor:\n#   agent: ' + ag.name + '\n'
                                setYamlDraft(next)
                                scheduleValidate(next, detail.file)
                              },
                            }, ag.name)
                          }))
                        : h('div', { className: 'wf-notice wf-notice-info' }, safeT(t, 'rosterEmptyNote')),
                      h('textarea', {
                        className: 'wf-textarea',
                        'aria-label': safeT(t, 'editYaml'),
                        'aria-invalid': validation && validation.valid === false ? 'true' : undefined,
                        value: yamlDraft,
                        onChange: function (ev) {
                          var next = ev.target.value
                          setYamlDraft(next)
                          scheduleValidate(next, detail.file)
                        },
                      }),
                      validation
                        ? (validation.valid
                          ? h('div', { className: 'wf-notice wf-notice-ok', role: 'status' }, safeT(t, 'validOk'))
                          : h('div', { className: 'wf-notice wf-notice-danger', role: 'alert' },
                            (validation.violations || []).map(function (v) { return v.path + ': ' + v.message }).join(' | ')))
                        : null)
                    : null)
                : null))
      }

      function RunsTab(props) {
        var t = props.t
        var rpc = props.rpc
        var hasRpc = props.hasRpc
        var workspacePath = props.workspacePath
        var preferredRunId = props.preferredRunId
        var onOpenSession = props.onOpenSession
        var onLiveCountChange = props.onLiveCountChange

        var scopeState = useState('all')
        var scope = scopeState[0]
        var setScope = scopeState[1]

        var runsState = useState([])
        var runs = runsState[0]
        var setRuns = runsState[1]

        var selectedIdState = useState('')
        var selectedRunId = selectedIdState[0]
        var setSelectedRunId = selectedIdState[1]

        var loadingState = useState(false)
        var loading = loadingState[0]
        var setLoading = loadingState[1]

        var updatedAtState = useState('')
        var updatedAt = updatedAtState[0]
        var setUpdatedAt = updatedAtState[1]

        var errState = useState('')
        var errMsg = errState[0]
        var setErrMsg = errState[1]

        var noticeState = useState(null)
        var notice = noticeState[0]
        var setNotice = noticeState[1]

        var pruneConfirmState = useState(false)
        var pruneConfirming = pruneConfirmState[0]
        var setPruneConfirming = pruneConfirmState[1]

        var loadRuns = useCallback(function (focusRunId) {
          if (!hasRpc) return
          setLoading(true)
          Promise.resolve(rpc('runs/list', { scope: scope, workspacePath: workspacePath || undefined, limit: 50 }))
            .then(function (res) {
              var items = res && Array.isArray(res.runs) ? res.runs : []
              setRuns(items)
              setErrMsg('')
              setUpdatedAt(timeClock())
              setLoading(false)
              var liveCount = items.filter(function (r) { return r.status === 'running' || r.status === 'waiting_confirm' }).length
              if (onLiveCountChange) onLiveCountChange(liveCount)
              var want = focusRunId || preferredRunId
              setSelectedRunId(function (prev) {
                if (want && items.some(function (r) { return r.runId === want })) return want
                if (prev && items.some(function (r) { return r.runId === prev })) return prev
                return items.length > 0 ? items[0].runId : ''
              })
            })
            .catch(function (err) {
              setErrMsg(err && err.message ? err.message : String(err))
              setLoading(false)
            })
        }, [hasRpc, rpc, scope, workspacePath, preferredRunId, onLiveCountChange])

        useEffect(function () { loadRuns() }, [loadRuns])

        useEffect(function () {
          if (preferredRunId) setSelectedRunId(preferredRunId)
        }, [preferredRunId])

        if (!hasRpc) {
          return h('div', { className: 'wf-notice wf-notice-warn' }, safeT(t, 'rpcUnavailable'))
        }

        var runningCount = runs.filter(function (r) { return r.status === 'running' }).length
        var waitingCount = runs.filter(function (r) { return r.status === 'waiting_confirm' }).length
        var totalTokens = runs.reduce(function (sum, r) { return sum + (r.cost && r.cost.totalTokens ? r.cost.totalTokens : 0) }, 0)

        var handlePrune = function () {
          if (!pruneConfirming) {
            setPruneConfirming(true)
            return
          }
          Promise.resolve(rpc('runs/prune', { workspacePath: workspacePath || undefined }))
            .then(function (res) {
              setPruneConfirming(false)
              var count = res && Array.isArray(res.deleted) ? res.deleted.length : 0
              setNotice({ kind: 'ok', text: safeT(t, 'pruned', { n: count }) })
              loadRuns()
            })
            .catch(function (err) {
              setPruneConfirming(false)
              setNotice({ kind: 'danger', text: err && err.message ? err.message : String(err) })
            })
        }

        var selectedItem = runs.find(function (r) { return r.runId === selectedRunId })

        return h('div', { className: 'wf-tabpanel', style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
          h('div', { className: 'wf-toolbar' },
            h('div', { className: 'wf-seg', role: 'group' },
              ['all', 'workspace'].map(function (s) {
                return h('button', {
                  key: s,
                  type: 'button',
                  className: 'wf-seg-btn' + (scope === s ? ' is-active' : ''),
                  onClick: function () { setScope(s) },
                }, s === 'all' ? safeT(t, 'scopeAll') : safeT(t, 'scopeWorkspace'))
              })),
            h('div', { className: 'wf-toolbar-group' },
              updatedAt ? h('span', { className: 'wf-muted wf-mono' }, safeT(t, 'lastUpdated') + ' ' + updatedAt) : null,
              pruneConfirming
                ? h('span', { className: 'wf-toolbar-group' },
                  h('span', { className: 'wf-muted' }, safeT(t, 'confirmHint')),
                  h(Btn, { small: true, variant: 'danger', onClick: handlePrune }, safeT(t, 'confirmPrune')),
                  h(Btn, { small: true, variant: 'quiet', onClick: function () { setPruneConfirming(false) } }, safeT(t, 'cancel')))
                : h(Btn, { small: true, variant: 'quiet', onClick: handlePrune }, safeT(t, 'prune')),
              h(Btn, { small: true, softDisabled: loading, onClick: function () { loadRuns() } }, loading ? safeT(t, 'loading') : safeT(t, 'refresh')))),

          h('div', { className: 'wf-metrics' },
            h(MetricCard, { label: safeT(t, 'metricRunning'), value: String(runningCount) }),
            h(MetricCard, { label: safeT(t, 'metricWaiting'), value: String(waitingCount) }),
            h(MetricCard, { label: safeT(t, 'metricTotal'), value: String(runs.length) }),
            h(MetricCard, { label: safeT(t, 'metricTokens'), value: formatTokens(totalTokens) })),

          errMsg ? h('div', { className: 'wf-notice wf-notice-danger', role: 'alert' }, errMsg) : null,
          notice ? h('div', { className: 'wf-notice wf-notice-' + notice.kind, role: 'status' }, notice.text) : null,

          runs.length === 0 && !loading
            ? h('div', { className: 'wf-empty' },
              h('h3', { className: 'wf-empty-title' }, safeT(t, 'emptyRunsTitle')),
              h('p', { className: 'wf-muted', style: { margin: 0 } }, safeT(t, 'emptyRunsDesc')))
            : h('div', { className: 'wf-split' },
              h('div', { className: 'wf-card', style: { padding: '10px' } },
                h('div', { className: 'wf-list' },
                  runs.map(function (r) {
                    var selected = r.runId === selectedRunId
                    var counts = r.stepCounts || { completed: 0, total: 0 }
                    return h('button', {
                      key: r.runId,
                      type: 'button',
                      className: 'wf-list-item' + (selected ? ' is-selected' : ''),
                      onClick: function () { setSelectedRunId(r.runId) },
                    },
                      h('div', { className: 'wf-list-item-top' },
                        h('span', { className: 'wf-list-item-name' }, r.name),
                        h(StatusBadge, { t: t, status: r.status })),
                      h('div', { className: 'wf-list-item-meta' },
                        h('span', { className: 'wf-mono' }, r.runId),
                        h('span', { className: 'wf-mono' }, counts.completed + '/' + counts.total),
                        r.cost && r.cost.totalTokens ? h('span', { className: 'wf-mono' }, formatTokens(r.cost.totalTokens) + ' tok') : null,
                        h('span', { className: 'wf-muted' }, baseDirName(r.workspace))))
                  }))),
              h(RunDetailView, {
                t: t,
                rpc: rpc,
                runId: selectedRunId,
                workspacePath: selectedItem ? selectedItem.workspace : workspacePath,
                onOpenSession: onOpenSession,
                onRefreshList: loadRuns,
              })))
      }

      function SettingsTab(props) {
        var t = props.t
        var formSource = props.formSource
        var status = props.status
        var hasRpc = props.hasRpc
        var snapshot = props.snapshot

        var fbState = useState({})
        var feedbacks = fbState[0]
        var setFeedbacks = fbState[1]

        var numDraftState = useState({})
        var numDrafts = numDraftState[0]
        var setNumDrafts = numDraftState[1]

        var seqRefs = useRef({})
        var draftRefs = useRef({})

        var setFieldFb = function (key, kind, text) {
          setFeedbacks(function (prev) {
            var next = Object.assign({}, prev)
            next[key] = { kind: kind, text: text }
            return next
          })
        }

        var writeVolatile = function (key, value, submittedDraft) {
          if (!formSource || typeof formSource.mutate !== 'function') {
            setFieldFb(key, 'err', safeT(t, 'settingsUnavailable'))
            return
          }
          var seq = (seqRefs.current[key] || 0) + 1
          seqRefs.current[key] = seq
          setFieldFb(key, 'saving', safeT(t, 'saving'))
          var snap = readSnapshot(formSource)
          var revision = snap && snap.revision !== undefined ? snap.revision : 0
          Promise.resolve(formSource.mutate([{ op: 'set', path: [key], value: value }], revision))
            .then(function (ok) {
              if (seqRefs.current[key] !== seq) return
              if (ok === false) {
                var latest = readSnapshot(formSource)
                var rev2 = latest && latest.revision !== undefined ? latest.revision : revision
                return Promise.resolve(formSource.mutate([{ op: 'set', path: [key], value: value }], rev2))
                  .then(function (ok2) {
                    if (seqRefs.current[key] !== seq) return
                    if (ok2 === false) {
                      setFieldFb(key, 'err', safeT(t, 'conflictRetry'))
                      if (submittedDraft !== undefined && draftRefs.current[key] === submittedDraft) {
                        setNumDrafts(function (prev) {
                          var copy = Object.assign({}, prev)
                          delete copy[key]
                          return copy
                        })
                      }
                    } else {
                      setFieldFb(key, 'ok', safeT(t, 'saved'))
                    }
                  })
              }
              setFieldFb(key, 'ok', safeT(t, 'saved'))
            })
            .catch(function (err) {
              if (seqRefs.current[key] !== seq) return
              setFieldFb(key, 'err', err && err.message ? err.message : safeT(t, 'saveFailed'))
              if (submittedDraft !== undefined && draftRefs.current[key] === submittedDraft) {
                setNumDrafts(function (prev) {
                  var copy = Object.assign({}, prev)
                  delete copy[key]
                  return copy
                })
              }
            })
        }

        var writable = !!(formSource && typeof formSource.mutate === 'function' && snapshot && snapshot.writable !== false)
        var navbarVal = String(readSetting(snapshot, 'navbarEntry', 'auto'))
        var concVal = readSetting(snapshot, 'defaultConcurrency', 4)
        var keepVal = readSetting(snapshot, 'maxRetainedRuns', 100)
        var actVal = readSetting(snapshot, 'showSessionActivity', true) !== false

        var handleNumInput = function (key, raw, min, max) {
          draftRefs.current[key] = raw
          setNumDrafts(function (prev) {
            var next = Object.assign({}, prev)
            next[key] = raw
            return next
          })
          var n = Number(raw)
          if (raw === '' || !Number.isInteger(n)) {
            seqRefs.current[key] = (seqRefs.current[key] || 0) + 1
            setFieldFb(key, 'err', safeT(t, 'invalidNumber'))
            return
          }
          if (n < min || n > max) {
            seqRefs.current[key] = (seqRefs.current[key] || 0) + 1
            setFieldFb(key, 'err', safeT(t, 'outOfRange', { min: min, max: max }))
            return
          }
          writeVolatile(key, n, raw)
        }

        var renderFb = function (key) {
          var fb = feedbacks[key]
          var cls = 'wf-field-feedback' + (fb && fb.kind === 'ok' ? ' wf-fb-ok' : (fb && fb.kind === 'err' ? ' wf-fb-err' : ''))
          return h('div', { id: 'wf-fb-' + key, className: cls, role: 'status', 'aria-live': 'polite' }, fb ? fb.text : '')
        }

        return h('div', { className: 'wf-tabpanel', style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
          h('div', { className: 'wf-card' },
            h('div', { className: 'wf-card-head' },
              h('h3', { className: 'wf-card-title' }, safeT(t, 'settingsTitle'))),
            !writable
              ? h('div', { className: 'wf-notice wf-notice-warn' }, safeT(t, 'settingsUnavailable'))
              : h(React.Fragment, null,
                h('div', { className: 'wf-field-row' },
                  h('div', null,
                    h('label', { className: 'wf-field-name', htmlFor: 'wf-set-navbar' }, safeT(t, 'key_navbarEntry')),
                    h('div', { id: 'wf-desc-navbarEntry', className: 'wf-field-desc' }, safeT(t, 'explain_navbarEntry'))),
                  h('select', {
                    id: 'wf-set-navbar',
                    className: 'wf-select',
                    value: navbarVal,
                    'aria-describedby': 'wf-desc-navbarEntry wf-fb-navbarEntry',
                    onChange: function (ev) { writeVolatile('navbarEntry', ev.target.value) },
                  },
                    h('option', { value: 'auto' }, safeT(t, 'opt_auto')),
                    h('option', { value: 'show' }, safeT(t, 'opt_show')),
                    h('option', { value: 'hide' }, safeT(t, 'opt_hide'))),
                  renderFb('navbarEntry')),

                h('div', { className: 'wf-field-row' },
                  h('div', null,
                    h('label', { className: 'wf-field-name', htmlFor: 'wf-set-conc' }, safeT(t, 'key_defaultConcurrency')),
                    h('div', { id: 'wf-desc-defaultConcurrency', className: 'wf-field-desc' }, safeT(t, 'explain_defaultConcurrency'))),
                  h('input', {
                    id: 'wf-set-conc',
                    type: 'number',
                    inputMode: 'numeric',
                    min: 1,
                    max: 16,
                    step: 1,
                    className: 'wf-input wf-mono',
                    value: numDrafts.defaultConcurrency !== undefined ? numDrafts.defaultConcurrency : String(concVal),
                    'aria-invalid': feedbacks.defaultConcurrency && feedbacks.defaultConcurrency.kind === 'err' ? 'true' : undefined,
                    'aria-describedby': 'wf-desc-defaultConcurrency wf-fb-defaultConcurrency',
                    onChange: function (ev) { handleNumInput('defaultConcurrency', ev.target.value, 1, 16) },
                  }),
                  renderFb('defaultConcurrency')),

                h('div', { className: 'wf-field-row' },
                  h('div', null,
                    h('label', { className: 'wf-field-name', htmlFor: 'wf-set-keep' }, safeT(t, 'key_maxRetainedRuns')),
                    h('div', { id: 'wf-desc-maxRetainedRuns', className: 'wf-field-desc' }, safeT(t, 'explain_maxRetainedRuns'))),
                  h('input', {
                    id: 'wf-set-keep',
                    type: 'number',
                    inputMode: 'numeric',
                    min: 5,
                    max: 1000,
                    step: 1,
                    className: 'wf-input wf-mono',
                    value: numDrafts.maxRetainedRuns !== undefined ? numDrafts.maxRetainedRuns : String(keepVal),
                    'aria-invalid': feedbacks.maxRetainedRuns && feedbacks.maxRetainedRuns.kind === 'err' ? 'true' : undefined,
                    'aria-describedby': 'wf-desc-maxRetainedRuns wf-fb-maxRetainedRuns',
                    onChange: function (ev) { handleNumInput('maxRetainedRuns', ev.target.value, 5, 1000) },
                  }),
                  renderFb('maxRetainedRuns')),

                h('div', { className: 'wf-field-row' },
                  h('div', null,
                    h('span', { id: 'wf-lbl-showSessionActivity', className: 'wf-field-name' }, safeT(t, 'key_showSessionActivity')),
                    h('div', { id: 'wf-desc-showSessionActivity', className: 'wf-field-desc' }, safeT(t, 'explain_showSessionActivity'))),
                  h(SwitchControl, {
                    id: 'wf-set-activity',
                    labelledBy: 'wf-lbl-showSessionActivity',
                    describedBy: 'wf-desc-showSessionActivity wf-fb-showSessionActivity',
                    checked: actVal,
                    onLabel: safeT(t, 'switchOn'),
                    offLabel: safeT(t, 'switchOff'),
                    onChange: function (next) { writeVolatile('showSessionActivity', next) },
                  }),
                  renderFb('showSessionActivity')),

                h('p', { className: 'wf-muted', style: { margin: '10px 0 0' } }, safeT(t, 'settingsNote')))),

          h('div', { className: 'wf-card' },
            h('div', { className: 'wf-card-head' },
              h('h3', { className: 'wf-card-title' }, safeT(t, 'diagTitle'))),
            !hasRpc
              ? h('div', { className: 'wf-notice wf-notice-warn' }, safeT(t, 'rpcUnavailable'))
              : h('dl', { className: 'wf-kv' },
                h('dt', null, safeT(t, 'diagVersion')),
                h('dd', { className: 'wf-mono' }, status && status.version ? status.version : safeT(t, 'unknown')),
                h('dt', null, safeT(t, 'diagMode')),
                h('dd', null, safeT(t, 'diagModeStandalone')),
                h('dt', null, safeT(t, 'diagLibrary')),
                h('dd', { className: 'wf-mono' }, status && status.libraryDir ? status.libraryDir : safeT(t, 'none')),
                h('dt', null, safeT(t, 'diagAgents')),
                h('dd', { className: 'wf-mono' }, status && status.agentsDir ? status.agentsDir : safeT(t, 'none')),
                h('dt', null, safeT(t, 'diagRosterCount')),
                h('dd', null, status ? (status.rosterCount > 0 ? String(status.rosterCount) : safeT(t, 'diagRosterZero')) : safeT(t, 'unknown')),
                h('dt', null, safeT(t, 'diagBrokenRoster')),
                h('dd', { className: 'wf-mono' }, status ? String(status.brokenRosterCount || 0) : safeT(t, 'unknown')),
                h('dt', null, safeT(t, 'diagLive')),
                h('dd', { className: 'wf-mono' }, status && status.live ? (status.live.running + ' / ' + status.live.waitingConfirm) : '0 / 0'))))
      }

      function PanelIcon(props) {
        var size = (props && props.size) || 18
        return h('svg', {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        },
          h('rect', { x: 3, y: 4, width: 6, height: 6, rx: 1.5 }),
          h('rect', { x: 15, y: 4, width: 6, height: 6, rx: 1.5 }),
          h('rect', { x: 15, y: 14, width: 6, height: 6, rx: 1.5 }),
          h('path', { d: 'M9 7h6M12 7v10h3' }))
      }

      function RowPageBody(props) {
        var t = props.t
        var rpc = props.rpc
        var hasRpc = props.hasRpc === true
        var standalone = props.standalone === true
        var formSource = useMemo(function () { return resolveFormSource(props) }, [props.formSource, props.form])
        var getContextInfo = props.getContextInfo
        var createNewSession = props.createNewSession
        var openSession = props.openSession
        var subscribeNav = props.subscribeNav
        var consumeNav = props.consumeNav
        var onLiveCountChange = props.onLiveCountChange

        var defaultTab = (props.defaultTab === 'workflows' || props.defaultTab === 'runs' || props.defaultTab === 'settings')
          ? props.defaultTab
          : (standalone ? 'workflows' : 'settings')
        var tabState = useState(defaultTab)
        var activeTab = tabState[0]
        var setActiveTab = tabState[1]

        var statusState = useState(null)
        var status = statusState[0]
        var setStatus = statusState[1]

        var rosterState = useState([])
        var roster = rosterState[0]
        var setRoster = rosterState[1]

        var snapState = useState(function () { return readSnapshot(formSource) })
        var snapshot = snapState[0]
        var setSnapshot = snapState[1]

        var prefFileState = useState('')
        var preferredFile = prefFileState[0]
        var setPreferredFile = prefFileState[1]

        var prefRunState = useState('')
        var preferredRunId = prefRunState[0]
        var setPreferredRunId = prefRunState[1]

        var rootRef = useRef(null)
        var topbarRef = useRef(null)
        var tabRefs = useRef({})

        useEffect(function () {
          setSnapshot(readSnapshot(formSource))
          if (!formSource || typeof formSource.subscribe !== 'function') return
          return formSource.subscribe(function () {
            setSnapshot(readSnapshot(formSource))
          })
        }, [formSource])

        useEffect(function () {
          if (!hasRpc) return
          Promise.resolve(rpc('status', {}))
            .then(function (res) { setStatus(res || null) })
            .catch(function () { /* keep null */ })
          Promise.resolve(rpc('roster/list', {}))
            .then(function (res) { setRoster(res && Array.isArray(res.agents) ? res.agents : []) })
            .catch(function () { setRoster([]) })
        }, [hasRpc, rpc])

        useEffect(function () {
          if (typeof consumeNav === 'function') {
            var pending = consumeNav()
            if (pending) {
              if (pending.tab) setActiveTab(pending.tab)
              if (pending.workflowFile) setPreferredFile(pending.workflowFile)
              if (pending.runId) setPreferredRunId(pending.runId)
            }
          }
          if (typeof subscribeNav !== 'function') return
          return subscribeNav(function (intent) {
            if (!intent) return
            if (intent.tab) setActiveTab(intent.tab)
            if (intent.workflowFile) setPreferredFile(intent.workflowFile)
            if (intent.runId) setPreferredRunId(intent.runId)
          })
        }, [subscribeNav, consumeNav])

        // Keep root scroll-padding-top matched to the actual sticky topbar height.
        useEffect(function () {
          if (!standalone) return
          var root = rootRef.current
          var bar = topbarRef.current
          if (!root || !bar || typeof ResizeObserver !== 'function') return
          var update = function () {
            var rect = bar.getBoundingClientRect()
            if (rect && rect.height > 0) {
              root.style.setProperty('--wf-topbar-h', Math.ceil(rect.height) + 'px')
            }
          }
          update()
          var ro = new ResizeObserver(update)
          ro.observe(bar)
          return function () { ro.disconnect() }
        }, [standalone])

        var ctxInfo = typeof getContextInfo === 'function' ? getContextInfo() : {}
        var workspacePath = ctxInfo && ctxInfo.workspacePath ? ctxInfo.workspacePath : ''
        var currentSessionId = ctxInfo && ctxInfo.sessionId ? ctxInfo.sessionId : ''

        var tabs = useMemo(function () {
          return [
            { id: 'workflows', label: safeT(t, 'tabWorkflows') },
            { id: 'runs', label: safeT(t, 'tabRuns') },
            { id: 'settings', label: safeT(t, 'tabSettings') },
          ]
        }, [t])

        var onTabKeyDown = function (ev, idx) {
          var nextIdx = -1
          if (ev.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length
          else if (ev.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length
          else if (ev.key === 'Home') nextIdx = 0
          else if (ev.key === 'End') nextIdx = tabs.length - 1
          if (nextIdx < 0) return
          ev.preventDefault()
          var nextTab = tabs[nextIdx]
          setActiveTab(nextTab.id)
          var btn = tabRefs.current[nextTab.id]
          if (btn && typeof btn.focus === 'function') btn.focus()
        }

        var pageCls = 'wf-page ' + (standalone ? 'wf-page-standalone' : 'wf-page-row')

        return h('div', { ref: rootRef, className: pageCls, 'data-wf-host': standalone ? 'main' : 'row' },
          h('header', { ref: topbarRef, className: 'wf-topbar' },
            h('div', { className: 'wf-topbar-inner' },
              h('div', { className: 'wf-title-block' },
                h('h1', { className: 'wf-title' }, safeT(t, 'title')),
                status && status.version ? h('span', { className: 'wf-chip' }, 'v' + status.version) : null),
              h('div', { className: 'wf-tabs', role: 'tablist', 'aria-label': safeT(t, 'title') },
                tabs.map(function (tab, idx) {
                  var selected = activeTab === tab.id
                  return h('button', {
                    key: tab.id,
                    ref: function (el) { tabRefs.current[tab.id] = el },
                    type: 'button',
                    role: 'tab',
                    id: 'wf-tab-' + tab.id,
                    'aria-controls': 'wf-panel-' + tab.id,
                    'aria-selected': selected,
                    tabIndex: selected ? 0 : -1,
                    className: 'wf-tab' + (selected ? ' is-active' : ''),
                    onClick: function () { setActiveTab(tab.id) },
                    onKeyDown: function (ev) { onTabKeyDown(ev, idx) },
                  }, tab.label)
                })))),

          h('main', { className: 'wf-content' },
            h('section', {
              id: 'wf-panel-workflows',
              role: 'tabpanel',
              'aria-labelledby': 'wf-tab-workflows',
              hidden: activeTab !== 'workflows',
            },
              h(WorkflowsTab, {
                t: t,
                rpc: rpc,
                hasRpc: hasRpc,
                workspacePath: workspacePath,
                currentSessionId: currentSessionId,
                createNewSession: createNewSession,
                roster: roster,
                preferredFile: preferredFile,
                onStartedRun: function (runId) {
                  setPreferredRunId(runId)
                  setActiveTab('runs')
                },
              })),

            h('section', {
              id: 'wf-panel-runs',
              role: 'tabpanel',
              'aria-labelledby': 'wf-tab-runs',
              hidden: activeTab !== 'runs',
            },
              h(RunsTab, {
                t: t,
                rpc: rpc,
                hasRpc: hasRpc,
                workspacePath: workspacePath,
                preferredRunId: preferredRunId,
                onOpenSession: openSession,
                onLiveCountChange: onLiveCountChange,
              })),

            h('section', {
              id: 'wf-panel-settings',
              role: 'tabpanel',
              'aria-labelledby': 'wf-tab-settings',
              hidden: activeTab !== 'settings',
            },
              h(SettingsTab, {
                t: t,
                formSource: formSource,
                status: status,
                hasRpc: hasRpc,
                snapshot: snapshot,
              }))))
      }

      /** Shared component reference mounted in `plugins.row.config`, `plugins.bundle.config`, and `main`. */
      function RowPage(props) {
        var safeProps = props || {}
        if (safeProps.view === 'summary') {
          return safeT(safeProps.t, 'summary')
        }
        try {
          return h(RowPageBody, safeProps)
        } catch (err) {
          var msg = err && err.message ? err.message : String(err)
          return h('div', { className: 'wf-page', style: { padding: '16px' } },
            h('div', { className: 'wf-notice wf-notice-danger', role: 'alert' },
              safeT(safeProps.t, 'sectionUnavailable', { msg: msg })))
        }
      }

      function RightRunTabBody(props) {
        var info = props && typeof props.useTabInfo === 'function' ? props.useTabInfo() : undefined
        var params = (info && info.tab && info.tab.navigation && info.tab.navigation.params)
          || (props && props.navigation && props.navigation.params)
          || {}
        return h('div', { className: 'wf-page', style: { height: '100%', overflowY: 'auto' } },
          h(RunDetailView, {
            t: props && props.t,
            rpc: props && props.rpc,
            runId: params.runId || '',
            workspacePath: params.workspacePath || '',
            compact: true,
            onOpenFull: function (runId) {
              if (props && typeof props.openMainPanel === 'function') {
                props.openMainPanel({ tab: 'runs', runId: runId })
              }
            },
            onOpenSession: props && props.openSession,
          }))
      }

      function RightRunTabTitle(props) {
        var info = props && typeof props.useTabInfo === 'function' ? props.useTabInfo() : undefined
        var params = (info && info.tab && info.tab.navigation && info.tab.navigation.params)
          || (props && props.navigation && props.navigation.params)
          || {}
        var label = safeT(props && props.t, 'runMonitorTitle')
        return params.runId ? label + ' · ' + params.runId : label
      }

      var inject = ['slots', 'locale', 'connection']

      function apply(ctx) {
        var t = ctx.locale.bind(NS)

        // Effect 1: dictionaries
        ctx.effect(function () {
          return ctx.locale.register(NS, { zh: zh, en: en })
        }, PACKAGE + ': dictionaries')

        // Effect 2: scoped stylesheet
        ctx.effect(function () {
          var doc = globalThis.document
          if (!doc) return
          var style = doc.createElement('style')
          style.dataset.plugin = PACKAGE
          style.textContent = CSS
          doc.head.append(style)
          return function () { style.remove() }
        }, PACKAGE + ': panel style')

        var hasRpc = !!(ctx.connection && typeof ctx.connection.rpc === 'object' && typeof ctx.connection.rpc.call === 'function')

        var rpc = function (endpoint, payload) {
          var conn = ctx.connection
          if (!conn || !conn.rpc || typeof conn.rpc.call !== 'function') {
            return Promise.reject(new Error('ctx.connection.rpc is unavailable in this deployment'))
          }
          return Promise.resolve(conn.rpc.call('/api', RPC_NAMESPACE + '/' + endpoint, payload || {}))
            .then(function (result) {
              if (!result || result.ok !== true) {
                var errObj = result && result.error
                var msg = (errObj && typeof errObj.message === 'string' && errObj.message)
                  || (typeof errObj === 'string' && errObj)
                  || (endpoint + ' failed')
                throw new Error(msg)
              }
              return result.value
            })
        }

        var svc = function (name) {
          try {
            if (typeof ctx.get === 'function') return ctx.get(name)
            return ctx[name]
          } catch (_err) {
            return undefined
          }
        }

        // Lazy configForms binding (volatile settings)
        var formListeners = new Set()
        var formSource
        var setFormSource = function (next) {
          formSource = next
          formListeners.forEach(function (fn) {
            try { fn() } catch (_err) { /* contain listener errors */ }
          })
        }
        var readForms = function (forms) {
          try { return forms && typeof forms.get === 'function' ? forms.get(PANEL_ID) : undefined }
          catch (_err) { return undefined }
        }
        setFormSource(readForms(svc('configForms')))
        if (typeof ctx.inject === 'function') {
          ctx.inject(['configForms'], function (formsCtx) {
            setFormSource(readForms(formsCtx.configForms))
            return function () { setFormSource(undefined) }
          })
        }
        var formSourceFace = {
          getSnapshot: function () { return readSnapshot(formSource) },
          subscribe: function (listener) {
            formListeners.add(listener)
            var off = formSource && typeof formSource.subscribe === 'function'
              ? formSource.subscribe(listener)
              : undefined
            return function () {
              formListeners.delete(listener)
              if (typeof off === 'function') off()
            }
          },
          mutate: function (ops, revision) {
            if (!formSource || typeof formSource.mutate !== 'function') return Promise.resolve(false)
            return formSource.mutate(ops, revision)
          },
        }

        // Navigation intent bus (popup / right-sidebar -> main panel)
        var pendingNav = null
        var navListeners = new Set()
        var openMainPanel = function (intent) {
          pendingNav = intent || null
          navListeners.forEach(function (fn) {
            try { fn(intent) } catch (_err) { /* ignore */ }
          })
          var layout = svc('layout')
          if (layout && typeof layout.selectPanel === 'function') {
            try { layout.selectPanel(PANEL_ID) } catch (_err) { /* ignore */ }
          }
        }
        var subscribeNav = function (fn) {
          navListeners.add(fn)
          return function () { navListeners.delete(fn) }
        }
        var consumeNav = function () {
          var v = pendingNav
          pendingNav = null
          return v
        }

        var getContextInfo = function () {
          var out = { sessionId: '', workspacePath: '' }
          try {
            var sessions = svc('sessions')
            var sSnap = sessions && typeof sessions.getSnapshot === 'function' ? sessions.getSnapshot() : undefined
            var selected = sSnap && (sSnap.selectedSessionId || sSnap.currentSessionId || sSnap.activeSessionId)
            if (typeof selected === 'string') out.sessionId = selected
            if (sSnap && Array.isArray(sSnap.items) && out.sessionId) {
              var match = sSnap.items.find(function (it) { return it && it.sessionId === out.sessionId })
              if (match && typeof match.cwd === 'string') out.workspacePath = match.cwd
            }
          } catch (_err) { /* optional */ }
          if (!out.workspacePath) {
            try {
              var workspaces = svc('workspaces')
              var wSnap = workspaces && typeof workspaces.getSnapshot === 'function' ? workspaces.getSnapshot() : undefined
              var activeWs = wSnap && Array.isArray(wSnap.items) ? wSnap.items[0] : undefined
              if (activeWs && typeof activeWs.path === 'string') out.workspacePath = activeWs.path
              else if (activeWs && typeof activeWs.cwd === 'string') out.workspacePath = activeWs.cwd
            } catch (_err) { /* optional */ }
          }
          return out
        }

        var createNewSession = function (workspacePath) {
          var sessions = svc('sessions')
          if (sessions && typeof sessions.create === 'function') {
            return Promise.resolve(sessions.create(workspacePath ? { cwd: workspacePath } : {}))
              .then(function (res) {
                if (res && res.ok && res.value && res.value.sessionId) return res.value.sessionId
                if (res && res.sessionId) return res.sessionId
                throw new Error('Failed to create session')
              })
          }
          var remote = svc('remote')
          if (remote && remote.session && typeof remote.session.create === 'function') {
            return Promise.resolve(remote.session.create(workspacePath ? { cwd: workspacePath } : {}))
              .then(function (res) {
                if (res && res.ok && res.value && res.value.sessionId) return res.value.sessionId
                if (res && res.sessionId) return res.sessionId
                throw new Error('Failed to create session')
              })
          }
          return Promise.reject(new Error('Session creation service is unavailable'))
        }

        var openSession = function (target) {
          var uiWs = svc('uiWorkspace')
          if (uiWs && typeof uiWs.openSession === 'function') {
            try { uiWs.openSession(target) } catch (_err) { /* ignore */ }
          }
        }

        var openRunMonitor = function (runId, workspacePath) {
          var sr = svc('sidebarRight')
          if (sr && typeof sr.openTab === 'function') {
            try {
              sr.openTab(RIGHT_TAB_KIND, { params: { runId: runId, workspacePath: workspacePath || '' } })
              return
            } catch (_err) { /* fall through to main panel */ }
          }
          openMainPanel({ tab: 'runs', runId: runId })
        }

        // Live badge store shared between sidebar.panellist.trailing and RunsTab
        var liveBadgeCount = 0
        var liveBadgeListeners = new Set()
        var setLiveBadgeCount = function (next) {
          var n = typeof next === 'number' && next >= 0 ? Math.floor(next) : 0
          if (n === liveBadgeCount) return
          liveBadgeCount = n
          liveBadgeListeners.forEach(function (fn) {
            try { fn() } catch (_err) { /* ignore */ }
          })
        }

        function SidebarTrailingBadge() {
          var state = useState(liveBadgeCount)
          var count = state[0]
          var setCount = state[1]
          useEffect(function () {
            setCount(liveBadgeCount)
            var listener = function () { setCount(liveBadgeCount) }
            liveBadgeListeners.add(listener)
            return function () { liveBadgeListeners.delete(listener) }
          }, [])
          if (count <= 0) return null
          return h('span', { className: 'wf-sidebar-badge', 'aria-hidden': true }, String(count))
        }

        var actions = {
          t: t,
          rpc: rpc,
          hasRpc: hasRpc,
          getContextInfo: getContextInfo,
          createNewSession: createNewSession,
          openSession: openSession,
          subscribeNav: subscribeNav,
          consumeNav: consumeNav,
          onLiveCountChange: setLiveBadgeCount,
          openMainPanel: openMainPanel,
        }

        // Guard against missing global loader in non-browser evaluation contexts.
        if (typeof globalThis.__ModuleLoader__ === 'undefined') { /* unreachable inside factory */ }
        // Surface 1a: Plugins row config (NO standalone)
        ctx.slots.inject('plugins.row.config', function () {
          return ctx.slots.register({
            name: 'plugins.row.config',
            key: ROW_KEY,
            locale: NS,
            inject: function () { return actions },
          }, RowPage)
        })

        // Surface 1b: Plugin detail Settings tab (DSH 0.4.0-rc.1, NO standalone)
        ctx.slots.inject('plugins.bundle.config', function () {
          return ctx.slots.register({
            name: 'plugins.bundle.config',
            key: PACKAGE,
            locale: NS,
            inject: function () {
              return Object.assign({}, actions, { formSource: formSourceFace, defaultTab: 'settings' })
            },
          }, RowPage)
        })

        // Surface 1c: Main standalone panel (SAME RowPage component reference!)
        ctx.slots.inject('main', function () {
          return ctx.slots.register({
            name: 'main',
            key: PANEL_ID,
            locale: NS,
            inject: function () {
              return Object.assign({}, actions, { formSource: formSourceFace, standalone: true })
            },
          }, RowPage)
        })

        // Effect 3: Surface 2 — Left sidebar entry (order 15) + trailing live badge
        ctx.effect(function () {
          var disposers = []
          var clear = function () {
            while (disposers.length > 0) {
              var d = disposers.pop()
              if (typeof d === 'function') {
                try { d() } catch (_err) { /* contain */ }
              }
            }
          }
          var registerSidebar = function () {
            clear()
            var d1 = ctx.slots.inject('sidebar.panellist', function () {
              return ctx.slots.register({
                name: 'sidebar.panellist',
                id: PANEL_ID,
                order: 15,
                label: function () { return safeT(t, 'panel') },
                locale: NS,
              }, PanelIcon)
            })
            if (typeof d1 === 'function') disposers.push(d1)
            var d2 = ctx.slots.inject('sidebar.panellist.trailing', function () {
              return ctx.slots.register({
                name: 'sidebar.panellist.trailing',
                id: PANEL_ID,
                locale: NS,
              }, SidebarTrailingBadge)
            })
            if (typeof d2 === 'function') disposers.push(d2)
          }
          var sync = function () {
            var mode = readSetting(formSourceFace.getSnapshot(), 'navbarEntry', 'auto')
            if (mode === 'hide') clear()
            else if (disposers.length === 0) registerSidebar()
          }
          sync()
          var off = formSourceFace.subscribe(sync)
          return function () {
            if (typeof off === 'function') off()
            clear()
          }
        }, PACKAGE + ': sidebar entry')

        // Surface 3: Lazy Session Panel Activity (order 260) + icon
        if (typeof ctx.inject === 'function') {
          ctx.inject(['sessionPanelActivities'], function (spaCtx) {
            var actSvc = spaCtx.sessionPanelActivities
            if (!actSvc || typeof actSvc.register !== 'function') return
            var listenersBySession = new Map()
            var cachedRuns = []
            var pollTimer = null
            var polling = false

            var notifyAll = function () {
              var liveCount = cachedRuns.filter(function (r) {
                return r.status === 'running' || r.status === 'waiting_confirm'
              }).length
              setLiveBadgeCount(liveCount)
              listenersBySession.forEach(function (set) {
                set.forEach(function (fn) {
                  try { fn() } catch (_err) { /* ignore */ }
                })
              })
            }

            var stopPolling = function () {
              if (pollTimer) {
                clearTimeout(pollTimer)
                pollTimer = null
              }
            }

            var scheduleNext = function () {
              stopPolling()
              if (listenersBySession.size === 0 || !hasRpc) return
              var anyLive = cachedRuns.some(function (r) { return r.status === 'running' || r.status === 'waiting_confirm' })
              pollTimer = setTimeout(doPoll, anyLive ? 2000 : 5000)
            }

            var doPoll = function () {
              if (polling || listenersBySession.size === 0 || !hasRpc) return
              polling = true
              Promise.resolve(rpc('runs/list', { scope: 'all', limit: 30 }))
                .then(function (res) {
                  polling = false
                  cachedRuns = res && Array.isArray(res.runs) ? res.runs : []
                  notifyAll()
                  scheduleNext()
                })
                .catch(function () {
                  polling = false
                  scheduleNext()
                })
            }

            var mapStatus = function (st) {
              if (st === 'waiting_confirm') return 'attention'
              if (st === 'running') return 'running'
              if (st === 'completed') return 'done'
              if (st === 'failed') return 'failed'
              if (st === 'aborted') return 'canceled'
              return 'inactive'
            }

            var disposeAct = actSvc.register({
              id: ACTIVITY_ID,
              order: 260,
              title: function () { return safeT(t, 'panel') },
              observe: function (sessionId) {
                return {
                  getSnapshot: function () {
                    var show = readSetting(formSourceFace.getSnapshot(), 'showSessionActivity', true) !== false
                    if (!show) return []
                    return cachedRuns
                      .filter(function (r) { return r.sessionId === sessionId })
                      .slice(0, 6)
                      .map(function (r) {
                        var ts = r.startedAt ? Date.parse(r.startedAt) : undefined
                        return {
                          id: r.runId,
                          status: mapStatus(r.status),
                          text: r.name + ' (' + r.runId + ')',
                          time: typeof ts === 'number' && !isNaN(ts) ? ts : null,
                          usage: r.cost ? {
                            tokens: r.cost.totalTokens || 0,
                            durationMs: r.cost.durationMs || undefined,
                          } : undefined,
                          action: {
                            kind: 'goto',
                            onClick: function () { openRunMonitor(r.runId, r.workspace) },
                          },
                        }
                      })
                  },
                  subscribe: function (listener) {
                    var set = listenersBySession.get(sessionId)
                    if (!set) {
                      set = new Set()
                      listenersBySession.set(sessionId, set)
                    }
                    set.add(listener)
                    if (listenersBySession.size === 1 && !pollTimer) doPoll()
                    return function () {
                      set.delete(listener)
                      if (set.size === 0) listenersBySession.delete(sessionId)
                      if (listenersBySession.size === 0) stopPolling()
                    }
                  },
                }
              },
            })

            var disposeIcon = ctx.slots.inject('conversation.session.panel.activity.icon', function () {
              return ctx.slots.register({
                name: 'conversation.session.panel.activity.icon',
                key: ACTIVITY_ID,
                locale: NS,
              }, PanelIcon)
            })

            return function () {
              stopPolling()
              if (typeof disposeAct === 'function') disposeAct()
              if (typeof disposeIcon === 'function') disposeIcon()
            }
          })
        }

        // Surface 4: Lazy Right Sidebar Run Monitor tab
        if (typeof ctx.inject === 'function') {
          ctx.inject(['sidebarRightTabs'], function (srCtx) {
            var tabsReg = srCtx.sidebarRightTabs
            if (!tabsReg || typeof tabsReg.register !== 'function') return
            var dDef = tabsReg.register({
              id: RIGHT_TAB_ID,
              kind: RIGHT_TAB_KIND,
              priority: 'extension',
              title: function () { return safeT(t, 'runMonitorTitle') },
            })
            var dBody = ctx.slots.inject('sidebar.right.pane.tab', function () {
              return ctx.slots.register({
                name: 'sidebar.right.pane.tab',
                key: RIGHT_TAB_ID,
                locale: NS,
                inject: function () { return actions },
              }, RightRunTabBody)
            })
            var dTitle = ctx.slots.inject('sidebar.right.pane.tab.title', function () {
              return ctx.slots.register({
                name: 'sidebar.right.pane.tab.title',
                key: RIGHT_TAB_ID,
                locale: NS,
                inject: function () { return actions },
              }, RightRunTabTitle)
            })
            return function () {
              if (typeof dDef === 'function') dDef()
              if (typeof dBody === 'function') dBody()
              if (typeof dTitle === 'function') dTitle()
            }
          })
        }

        // Surface 5: Lazy /wf native popupSelect decoration
        if (typeof ctx.inject === 'function') {
          ctx.inject(['commandUi'], function (cmdCtx) {
            var commandUi = cmdCtx.commandUi
            if (!commandUi || typeof commandUi.decorate !== 'function') return
            var byFile = new Map()
            return commandUi.decorate({
              name: 'wf',
              available: function () { return true },
              ui: {
                kind: 'popupSelect',
                searchLabels: function () {
                  return {
                    placeholder: safeT(t, 'popupPlaceholder'),
                    empty: safeT(t, 'popupEmpty'),
                    noResults: safeT(t, 'popupNoResults'),
                  }
                },
                options: function (session) {
                  var cwd = session && typeof session.cwd === 'string' ? session.cwd : undefined
                  return Promise.resolve(rpc('workflows/list', { workspacePath: cwd }))
                    .then(function (res) {
                      var items = res && Array.isArray(res.workflows) ? res.workflows : []
                      byFile.clear()
                      return items.map(function (w) {
                        byFile.set(w.file, w)
                        var isWs = w.scope === 'workspace'
                        return {
                          id: w.file,
                          label: w.name,
                          badge: safeT(t, 'stepsCount', { n: (w.steps || []).length }),
                          detail: w.description || ((w.inputs || []).length > 0 ? safeT(t, 'inputsCount', { n: w.inputs.length }) : ''),
                          group: {
                            name: isWs ? 'workspace' : 'library',
                            label: isWs ? safeT(t, 'scopeWorkspace') : safeT(t, 'scopeLibrary'),
                          },
                        }
                      })
                    })
                    .catch(function () { return [] })
                },
                onSelect: function (option, session) {
                  var wf = byFile.get(option.id)
                  var hasRequiredInputs = wf && Array.isArray(wf.inputs) && wf.inputs.length > 0
                  if (hasRequiredInputs) {
                    openMainPanel({ tab: 'workflows', workflowFile: option.id })
                    return
                  }
                  var cwd = session && typeof session.cwd === 'string' ? session.cwd : undefined
                  var sid = session && typeof session.sessionId === 'string' ? session.sessionId : undefined
                  return Promise.resolve(rpc('runs/start', {
                    file: option.id,
                    inputs: {},
                    sessionId: sid,
                    workspacePath: cwd,
                  }))
                    .then(function (res) {
                      if (res && res.runId) openRunMonitor(res.runId, res.workspace || cwd)
                    })
                    .catch(function () {
                      openMainPanel({ tab: 'workflows', workflowFile: option.id })
                    })
                },
              },
            })
          })
        }
      }

      return { inject: inject, apply: apply }
    },
  })
})()
