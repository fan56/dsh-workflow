/**
 * Shared workflow orchestration service — single source of truth behind
 * `/wf` + `/workflow` commands, `workflow_run` / `workflow_manage` tools, and
 * the `/api/dsh-workflow/*` web/desktop panel RPC routes.
 *
 * @module @aiwayds/dsh-workflow/workflow-service
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { resolveConfig, type Config, type ResolvedConfig } from './config.ts'
import { installChildCompositionListener } from './composition.ts'
import { createDispatch, type DispatchHost } from './dispatch.ts'
import { createEngine, type ConfirmDecision, type RunOutcome, type StepOutcome } from './engine.ts'
import { WorkflowLoadError, type WorkflowViolation } from './errors.ts'
import { loadWorkflow } from './loader.ts'
import { createRunProjector } from './projection.ts'
import { reconcileInterruptedSteps } from './repair.ts'
import { defaultAgentsDir, loadRoster } from './roster.ts'
import { widgetRunSettled, widgetRunStarted, widgetStepUpdate } from './run-state.ts'
import {
  aggregateCost,
  createRunStore,
  findRunRoot,
  listRuns,
  listRunsAcrossRoots,
  listTrackedRoots,
  loadRun,
  pruneRuns,
  recordTrackedRoot,
  type RunCostSummary,
  type RunSummary,
} from './run-store.ts'
import { flushWidgetFile, resetWidgetFocus } from './tui-widget.ts'
import { isForeachStep, type AnyStepDef, type WorkflowDef, type WorkflowInputDecl } from './types.ts'

/** Structural view of the jobs registry (the shape executeRun uses). */
export interface JobsHost {
  jobs: {
    start(spec: {
      kind: string
      label: string
      owner?: string
      run(handle: { append(line: string): void }): {
        cancel(): void
        done: Promise<{ status: 'completed' | 'killed' | 'failed'; detail?: string; result?: string }>
      }
    }): string
  }
}

/** Structural view of the host context the workflow service needs. */
export interface WorkflowHost extends DispatchHost, JobsHost {
  effect(fn: () => () => void): void
  systemPrompt: {
    section(section: { name: string; text: string; order?: number }): unknown
    getSectionOrder(anchor: string): number
  }
  userQuestions?: {
    ask(request: {
      questions: Array<{ id: string; question: string; header?: string; options?: Array<{ label: string; description?: string }> }>
      agent?: Agent
      signal?: AbortSignal
    }): Promise<{ answers: Array<{ id: string; selected: string[] }> }>
  }
  commands: {
    register(definition: {
      name: string
      description: string
      handler: (invocation: { agent: Agent; rawInput: string; signal?: AbortSignal }) =>
        Promise<{ kind: 'success' | 'error'; text?: string }>
    }): () => void
  }
}

export interface WorkflowCandidate {
  file: string
  name: string
  description: string
  scope: 'workspace' | 'library'
}

export interface WorkflowStepSummary {
  id: string
  phase?: string
  needs: string[]
  agent?: string
  model?: string
  thinking?: string
  confirm: boolean
  cache: string
  onError: string
  isForeach: boolean
  foreachOver?: string
  maxConcurrency?: number
}

export interface WorkflowSummary {
  file: string
  name: string
  description: string
  scope: 'workspace' | 'library'
  valid: boolean
  violations: WorkflowViolation[]
  warnings: string[]
  inputs: WorkflowInputDecl[]
  phases: string[]
  steps: WorkflowStepSummary[]
  mtimeMs?: number
}

export interface WorkflowDetail extends WorkflowSummary {
  yamlText: string
}

export interface PendingConfirmView {
  runId: string
  stepId: string
  workflowName: string
  promptPreview: string
  agent?: string
  createdAt: string
}

interface PendingConfirmEntry extends PendingConfirmView {
  resolve(decision: 'approve' | 'skip' | 'stop'): void
  askAbort?: AbortController
  settled: boolean
}

export interface ActiveRun {
  runId: string
  abort: AbortController
  name: string
  workspace: string
  sessionId?: string
  jobId?: string
  startedAt: string
  workflow: WorkflowDef
  yamlText: string
  inputs: Record<string, unknown>
  steps: Record<string, StepOutcome>
}

export interface RunListItem extends RunSummary {
  live: boolean
  pendingConfirms: PendingConfirmView[]
}

export interface RunDetail {
  runId: string
  name: string
  status: string
  workspace: string
  sessionId?: string
  startedAt?: string
  finishedAt?: string
  live: boolean
  yamlText: string
  workflow?: WorkflowDef
  inputs: Record<string, unknown>
  steps: Record<string, StepOutcome>
  events: Array<Record<string, unknown>>
  cost: RunCostSummary
  pendingConfirms: PendingConfirmView[]
}

export function resolveLibraryDir(): string {
  const home = process.env.DSH_HOME ?? join(homedir(), '.dsh')
  return join(home, 'workflows')
}

/** Prefer the live Agent session's recorded cwd (multi-workspace Web/Desktop safe), fallback to process.cwd(). */
export function resolveAgentCwd(agent?: Agent): string {
  const headerCwd = (agent as { session?: { header?: { cwd?: unknown } } } | undefined)?.session?.header?.cwd
  if (typeof headerCwd === 'string' && headerCwd !== '' && isAbsolute(headerCwd)) {
    return headerCwd
  }
  return process.cwd()
}

function readPackageVersion(): string {
  try {
    const raw = readFileSync(new URL('../package.json', import.meta.url), 'utf8')
    const parsed = JSON.parse(raw) as { version?: unknown }
    return typeof parsed.version === 'string' ? parsed.version : '0.0.0'
  } catch {
    return '0.0.0'
  }
}

const PLUGIN_VERSION = readPackageVersion()

function isWorkflowFilename(name: string): boolean {
  return name.endsWith('.workflow.yaml') || name.endsWith('.workflow.yml')
}

function isInsideDir(targetPath: string, dirPath: string): boolean {
  const absTarget = resolve(targetPath)
  const absDir = resolve(dirPath)
  const rel = relative(absDir, absTarget)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

function scopeOfFile(file: string, workspacePath?: string): 'workspace' | 'library' {
  const libDir = resolve(resolveLibraryDir())
  if (isInsideDir(file, libDir)) return 'library'
  if (workspacePath !== undefined && isInsideDir(file, workspacePath)) return 'workspace'
  return 'library'
}

function summarizeStep(step: AnyStepDef): WorkflowStepSummary {
  if (isForeachStep(step)) {
    const inner = step.foreach.step
    return {
      id: step.id,
      ...(step.phase !== undefined ? { phase: step.phase } : {}),
      needs: [...(step.needs ?? [])],
      ...(inner.executor?.agent !== undefined ? { agent: inner.executor.agent } : {}),
      ...(inner.executor?.model !== undefined ? { model: inner.executor.model } : {}),
      ...(inner.executor?.thinking !== undefined ? { thinking: inner.executor.thinking } : {}),
      confirm: inner.confirm === true,
      cache: inner.cache ?? step.cache ?? 'on-failure',
      onError: inner['on-error'] ?? step['on-error'] ?? 'fail',
      isForeach: true,
      foreachOver: step.foreach.over,
      maxConcurrency: step.foreach['max-concurrency'] ?? 4,
    }
  }
  return {
    id: step.id,
    ...(step.phase !== undefined ? { phase: step.phase } : {}),
    needs: [...(step.needs ?? [])],
    ...(step.executor?.agent !== undefined ? { agent: step.executor.agent } : {}),
    ...(step.executor?.model !== undefined ? { model: step.executor.model } : {}),
    ...(step.executor?.thinking !== undefined ? { thinking: step.executor.thinking } : {}),
    confirm: step.confirm === true,
    cache: step.cache ?? 'on-failure',
    onError: step['on-error'] ?? 'fail',
    isForeach: false,
  }
}

function parseWorkflowSummary(
  file: string,
  scope: 'workspace' | 'library',
  yamlText: string,
  agentsDir: string,
): WorkflowDetail {
  try {
    const { workflow, warnings } = loadWorkflow(yamlText, { filePath: file, agentsDir })
    return {
      file,
      name: workflow.name,
      description: workflow.description,
      scope,
      valid: true,
      violations: [],
      warnings,
      inputs: [...(workflow.inputs ?? [])],
      phases: [...(workflow.phases ?? [])],
      steps: workflow.steps.map(summarizeStep),
      yamlText,
    }
  } catch (error) {
    const head = yamlText.split('\n').slice(0, 40)
    const nameLine = head.find((l) => l.startsWith('name:'))
    const descLine = head.find((l) => l.startsWith('description:'))
    const stem = basename(file).replace(/\.workflow\.ya?ml$/, '')
    const violations = error instanceof WorkflowLoadError
      ? error.violations
      : [{ path: '(root)', message: error instanceof Error ? error.message : String(error) }]
    return {
      file,
      name: nameLine !== undefined ? nameLine.slice(5).trim() : stem,
      description: descLine !== undefined ? descLine.slice(12).trim() : '',
      scope,
      valid: false,
      violations,
      warnings: [],
      inputs: [],
      phases: [],
      steps: [],
      yamlText,
    }
  }
}

/**
 * Enumerate workflow files: workspace root first, then the personal library
 * (`$DSH_HOME/workflows`). Deduplicated by filename so workspace overrides library.
 */
export function enumerateWorkflows(cwd: string): WorkflowCandidate[] {
  const libDir = resolveLibraryDir()
  const sources: Array<{ dir: string; scope: 'workspace' | 'library' }> = [
    { dir: resolve(cwd), scope: 'workspace' },
  ]
  if (resolve(libDir) !== resolve(cwd)) {
    sources.push({ dir: resolve(libDir), scope: 'library' })
  }
  const out: WorkflowCandidate[] = []
  const seen = new Set<string>()
  for (const { dir, scope } of sources) {
    let entries: string[]
    try {
      entries = readdirSync(dir)
    } catch {
      continue
    }
    for (const file of entries.filter(isWorkflowFilename).sort()) {
      if (seen.has(file)) continue
      try {
        const fullPath = join(dir, file)
        const head = readFileSync(fullPath, 'utf8').split('\n').slice(0, 40)
        const nameLine = head.find((l) => l.startsWith('name:'))
        const descLine = head.find((l) => l.startsWith('description:'))
        seen.add(file)
        out.push({
          file: fullPath,
          name: nameLine !== undefined ? nameLine.slice(5).trim() : file.replace(/\.workflow\.ya?ml$/, ''),
          description: descLine !== undefined ? descLine.slice(12).trim() : '',
          scope,
        })
      } catch {
        /* unreadable files just don't appear */
      }
    }
  }
  return out
}

/** Resolve an explicit path, ~/ path, workspace-relative path, or bare workflow name. */
export function resolveWorkflowFile(cwd: string, target: string): string {
  if (target.startsWith('~')) {
    return target.replace(/^~(?=$|\/)/, process.env.HOME ?? homedir())
  }
  if (isAbsolute(target)) return target
  const direct = resolve(cwd, target)
  if (existsSync(direct)) return direct
  const libDir = resolveLibraryDir()
  const bare = target.replace(/\.workflow\.ya?ml$/, '')
  const candidates = [
    join(cwd, `${bare}.workflow.yaml`),
    join(cwd, `${bare}.workflow.yml`),
    join(libDir, target),
    join(libDir, `${bare}.workflow.yaml`),
    join(libDir, `${bare}.workflow.yml`),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  return direct
}

function emitHostEvent(host: WorkflowHost, name: string, payload: unknown): void {
  try {
    const emitter = (host as unknown as { emit?: (event: string, data: unknown) => void }).emit
    if (typeof emitter === 'function') emitter.call(host, name, payload)
  } catch {
    /* optional ecosystem notifications must never touch execution */
  }
}

export function renderOutcome(outcome: RunOutcome): string {
  const lines = [`workflow run ${outcome.runId}: ${outcome.status}`]
  for (const step of Object.values(outcome.steps)) {
    const replayed = step.replayed === true ? ' (replayed)' : ''
    const attempts = step.attempts > 1 ? ` (${step.attempts} attempts)` : ''
    const usage = step.usage === undefined ? '' : ` · ${step.usage.totalTokens} tok`
    const suffix = step.status === 'completed'
      ? `${replayed}${attempts}${usage}`
      : ` — ${step.status}${step.error === undefined ? '' : `: ${step.error}`}`
    lines.push(`  ${step.id}: ${suffix}`)
    if (step.status === 'completed' && step.output !== undefined && step.output !== '') {
      const preview = step.output.length > 300 ? `${step.output.slice(0, 300)}…` : step.output
      lines.push(`    ↳ ${preview.replace(/\n+/g, ' ⏎ ')}`)
    }
  }
  return lines.join('\n')
}

export interface WorkflowServiceOptions {
  getConfig?: () => ResolvedConfig
}

export interface ExecuteRunOptions {
  workflow: WorkflowDef
  yamlText: string
  inputs: Record<string, unknown>
  wait: boolean
  workspacePath?: string
  prior?: Record<string, StepOutcome>
}

export interface WorkflowService {
  readonly activeRuns: Map<string, ActiveRun>
  readonly pendingConfirms: Map<string, PendingConfirmEntry>
  executeRun(agent: Agent, signal: AbortSignal | undefined, options: ExecuteRunOptions): Promise<{
    kind: 'success' | 'error'
    text?: string
    runId: string
    jobId?: string
    outcome?: RunOutcome
  }>
  getStatus(): {
    version: string
    libraryDir: string
    agentsDir: string
    rosterCount: number
    brokenRosterCount: number
    live: { running: number; waitingConfirm: number }
    config: ResolvedConfig
  }
  listWorkflows(workspacePath?: string): WorkflowSummary[]
  getWorkflow(file: string, workspacePath?: string): WorkflowDetail
  validateWorkflow(yamlText: string, filePath?: string): { valid: boolean; violations: WorkflowViolation[]; warnings: string[]; workflow?: WorkflowDef }
  saveWorkflow(input: { file?: string; name?: string; scope?: 'workspace' | 'library'; workspacePath?: string; yamlText: string }): WorkflowDetail
  deleteWorkflow(file: string, workspacePath?: string): { deleted: boolean; file: string }
  listRoster(): {
    agentsDir: string
    agents: Array<{ name: string; displayName?: string; description?: string; model?: string; thinking?: string; deep: number; path: string }>
    broken: Array<{ file: string; error: string }>
  }
  listRuns(input?: { workspacePath?: string; scope?: 'workspace' | 'all'; limit?: number }): RunListItem[]
  getRun(input: { runId: string; workspacePath?: string }): RunDetail | undefined
  startRun(input: { file: string; inputs?: Record<string, unknown>; sessionId?: string; workspacePath?: string }): Promise<{ runId: string; jobId?: string; sessionId: string; name: string; workspace: string }>
  stopRun(input: { runId?: string }): { stopped: boolean; runId: string; name: string }
  resumeRun(input: { runId: string; sessionId?: string; workspacePath?: string }): Promise<{ runId: string; jobId?: string; sessionId: string; name: string; workspace: string }>
  rerunRun(input: { runId: string; sessionId?: string; workspacePath?: string }): Promise<{ runId: string; jobId?: string; sessionId: string; name: string; workspace: string }>
  confirmStep(input: { runId: string; stepId: string; decision: 'approve' | 'skip' | 'stop' }): { resolved: boolean; runId: string; stepId: string; decision: string }
  pruneRuns(input?: { workspacePath?: string; keep?: number }): { deleted: string[]; kept: number }
}

export function createWorkflowService(host: WorkflowHost, options: WorkflowServiceOptions = {}): WorkflowService {
  const getConfig = options.getConfig ?? (() => resolveConfig(undefined))
  const activeRuns = new Map<string, ActiveRun>()
  const pendingConfirms = new Map<string, PendingConfirmEntry>()

  // One listener for the whole plugin: parks persona/leaf composition at
  // dispatch and installs it on each child scope at the start edge.
  host.effect(() => installChildCompositionListener(host))

  function pendingForRun(runId: string): PendingConfirmView[] {
    const list: PendingConfirmView[] = []
    for (const entry of pendingConfirms.values()) {
      if (entry.runId === runId && !entry.settled) {
        list.push({
          runId: entry.runId,
          stepId: entry.stepId,
          workflowName: entry.workflowName,
          promptPreview: entry.promptPreview,
          ...(entry.agent !== undefined ? { agent: entry.agent } : {}),
          createdAt: entry.createdAt,
        })
      }
    }
    return list
  }

  function resolveConfirm(runId: string, stepId: string, decision: 'approve' | 'skip' | 'stop'): boolean {
    const key = `${runId}:${stepId}`
    const entry = pendingConfirms.get(key)
    if (entry === undefined || entry.settled) return false
    entry.settled = true
    pendingConfirms.delete(key)
    try {
      entry.askAbort?.abort()
    } catch {
      /* ignore abort race */
    }
    entry.resolve(decision)
    return true
  }

  function parseUserQuestionDecision(selected: string | undefined): 'approve' | 'skip' | 'stop' {
    if (selected === undefined) return 'skip'
    const lower = selected.toLowerCase()
    if (lower.startsWith('approve') || lower.startsWith('1.') || lower.includes('允许') || lower.includes('批准')) return 'approve'
    if (lower.startsWith('stop') || lower.startsWith('3.') || lower.includes('终止') || lower.includes('停止')) return 'stop'
    return 'skip'
  }

  function resolveParentAgent(sessionId?: string, workspacePath?: string): Agent | undefined {
    if (sessionId !== undefined && sessionId !== '') {
      const exact = host.agents.get(sessionId as SessionId)
      if (exact !== undefined) return exact
    }
    // Optional fallback when the host exposes a live agent listing method.
    const maybeList = (host.agents as { list?: () => readonly Agent[]; values?: () => Iterable<Agent> })
    const all: Agent[] = typeof maybeList.list === 'function'
      ? [...maybeList.list()]
      : typeof maybeList.values === 'function'
        ? [...maybeList.values()]
        : []
    const roots = all.filter((a) => {
      const depth = (a as { session?: { header?: { delegationDepth?: number } } }).session?.header?.delegationDepth
      return depth === undefined || depth === 0
    })
    if (workspacePath !== undefined && workspacePath !== '') {
      const matched = roots.find((a) => resolveAgentCwd(a) === resolve(workspacePath))
      if (matched !== undefined) return matched
    }
    return roots[0]
  }

  async function executeRun(agent: Agent, _signal: AbortSignal | undefined, runOpts: ExecuteRunOptions): Promise<{
    kind: 'success' | 'error'
    text?: string
    runId: string
    jobId?: string
    outcome?: RunOutcome
  }> {
    const { workflow, yamlText, inputs, wait } = runOpts
    const runId = Math.random().toString(36).slice(2, 10)
    const cwd = runOpts.workspacePath !== undefined && runOpts.workspacePath !== ''
      ? resolve(runOpts.workspacePath)
      : resolveAgentCwd(agent)
    const sessionId = typeof agent?.id === 'string' ? agent.id : String((agent as { session?: { id?: unknown } })?.session?.id ?? '')
    const cfg = getConfig()

    const store = createRunStore({
      runId,
      root: cwd,
      ...(sessionId !== '' ? { sessionId } : {}),
    })
    const projector = createRunProjector(agent.session as unknown as Parameters<typeof createRunProjector>[0], { runId })
    recordTrackedRoot(cwd)
    store.begin(workflow, yamlText, inputs)
    projector.runStarted(workflow.name)
    emitHostEvent(host, 'dsh-workflow/run-started', { runId, name: workflow.name, workspace: cwd, sessionId })

    const stepPhases = new Map<string, string>()
    for (const st of workflow.steps) {
      if ('phase' in st && typeof st.phase === 'string' && st.phase !== '') {
        stepPhases.set(st.id, st.phase)
      }
    }
    const phaseOfStep = (stepId: string): string | undefined => stepPhases.get(stepId.split('#')[0]!)

    widgetRunStarted(
      runId,
      workflow.name,
      workflow.steps.map((step) => step.id),
      Object.fromEntries(workflow.steps.map((step) => [step.id, step.needs ?? []])),
    )
    resetWidgetFocus()

    const abort = new AbortController()
    const liveSteps: Record<string, StepOutcome> = {}
    for (const s of workflow.steps) {
      const phase = phaseOfStep(s.id)
      liveSteps[s.id] = { id: s.id, status: 'pending', attempts: 0, ...(phase !== undefined ? { phase } : {}) }
    }
    const active: ActiveRun = {
      runId,
      abort,
      name: workflow.name,
      workspace: cwd,
      ...(sessionId !== '' ? { sessionId } : {}),
      startedAt: new Date().toISOString(),
      workflow,
      yamlText,
      inputs,
      steps: liveSteps,
    }
    activeRuns.set(runId, active)

    let jobLine: ((line: string) => void) | undefined
    const engine = createEngine({
      dispatch: createDispatch(host, {
        parent: agent,
        runId,
        agentsDir: defaultAgentsDir(),
        events: {
          childStarted: (childId, label, phase) => {
            const cid = String(childId)
            store.bindChild(label, cid)
            if (liveSteps[label] !== undefined) liveSteps[label]!.childId = cid
            projector.agentStarted(label, cid, phase ?? phaseOfStep(label))
          },
          childSettled: (childId, stopReason) => {
            const outcome: 'completed' | 'failed' | 'cancelled' =
              stopReason === 'completed' ? 'completed' : stopReason === 'aborted' ? 'cancelled' : 'failed'
            projector.agentEnded(String(childId), outcome)
          },
        },
      }),
    })

    const cleanupConfirmsForRun = (): void => {
      for (const [key, entry] of pendingConfirms) {
        if (entry.runId === runId) {
          entry.settled = true
          entry.askAbort?.abort()
          pendingConfirms.delete(key)
        }
      }
    }

    const settle = (outcome: RunOutcome): void => {
      cleanupConfirmsForRun()
      for (const [id, st] of Object.entries(outcome.steps)) {
        liveSteps[id] = st
      }
      store.finish({ status: outcome.status, steps: outcome.steps })
      projector.runFinished(outcome.status === 'completed' ? 'completed' : 'error')
      activeRuns.delete(runId)
      widgetRunSettled(runId, outcome.status)
      flushWidgetFile()
      emitHostEvent(host, 'dsh-workflow/run-settled', {
        runId,
        name: workflow.name,
        status: outcome.status,
        workspace: cwd,
        sessionId,
      })
    }

    const confirmGate = (stepId: string, details: { promptPreview: string; agent?: string }): Promise<ConfirmDecision> => {
      return new Promise<ConfirmDecision>((resolve) => {
        if (abort.signal.aborted) {
          resolve('stop')
          return
        }
        const key = `${runId}:${stepId}`
        const askAbort = new AbortController()
        const entry: PendingConfirmEntry = {
          runId,
          stepId,
          workflowName: workflow.name,
          promptPreview: details.promptPreview,
          ...(details.agent !== undefined ? { agent: details.agent } : {}),
          createdAt: new Date().toISOString(),
          resolve: (decision) => {
            abort.signal.removeEventListener('abort', onAbort)
            resolve(decision)
          },
          askAbort,
          settled: false,
        }
        const onAbort = (): void => {
          resolveConfirm(runId, stepId, 'stop')
        }
        abort.signal.addEventListener('abort', onAbort, { once: true })
        pendingConfirms.set(key, entry)

        emitHostEvent(host, 'dsh-workflow/confirm-waiting', {
          runId,
          stepId,
          workflowName: workflow.name,
          promptPreview: details.promptPreview,
          workspace: cwd,
          sessionId,
        })

        // Race with host userQuestions (works seamlessly with Chat UI and dsh-ask-router / dsh-feishu).
        if (host.userQuestions !== undefined && typeof host.userQuestions.ask === 'function') {
          void host.userQuestions.ask({
            questions: [{
              id: `wf-confirm-${runId}-${stepId}`,
              header: 'Confirm step',
              question: `Workflow "${workflow.name}" (${runId}) is waiting to run step "${stepId}":\n${details.promptPreview.slice(0, 400)}`,
              options: [
                { label: 'Approve', description: 'Run this step now' },
                { label: 'Skip', description: 'Skip this step and dependent steps' },
                { label: 'Stop', description: 'Abort the workflow run' },
              ],
            }],
            agent,
            signal: askAbort.signal,
          }).then((resp) => {
            if (entry.settled) return
            const picked = resp?.answers?.[0]?.selected?.[0]
            resolveConfirm(runId, stepId, parseUserQuestionDecision(picked))
          }).catch(() => {
            // Headless or dismissed question: remain in waiting_confirm until
            // resolved via web/desktop panel, /workflow confirm, or /workflow stop.
          })
        }
      })
    }

    const promise = engine.run(workflow, {
      inputs,
      runId,
      signal: abort.signal,
      prior: runOpts.prior,
      maxConcurrency: cfg.defaultConcurrency,
      confirm: confirmGate,
      observers: {
        stepStarted: (stepId, meta) => {
          const phase = meta?.phase ?? phaseOfStep(stepId)
          liveSteps[stepId] = {
            id: stepId,
            status: 'running',
            attempts: liveSteps[stepId]?.attempts ?? 0,
            startedAt: liveSteps[stepId]?.startedAt ?? new Date().toISOString(),
            ...(phase !== undefined ? { phase } : {}),
            ...(liveSteps[stepId]?.childId !== undefined ? { childId: liveSteps[stepId]!.childId } : {}),
          }
          store.stepStarted(stepId, meta)
          widgetStepUpdate(runId, stepId, 'running')
          flushWidgetFile()
        },
        stepWaitingConfirm: (info) => {
          const cur = liveSteps[info.stepId]
          liveSteps[info.stepId] = {
            ...(cur ?? { id: info.stepId, attempts: 0 }),
            status: 'waiting_confirm',
          }
          store.stepWaitingConfirm(info.stepId, {
            promptPreview: info.promptPreview,
            ...(info.agent !== undefined ? { agent: info.agent } : {}),
          })
          widgetStepUpdate(runId, info.stepId, 'waiting_confirm')
          flushWidgetFile()
          jobLine?.(`${info.stepId}: waiting_confirm — confirm in panel or /workflow confirm ${runId} ${info.stepId} approve|skip|stop`)
        },
        stepConfirmResolved: (stepId, decision) => {
          store.stepConfirmResolved(stepId, decision)
          if (decision === 'approve') {
            if (liveSteps[stepId] !== undefined) liveSteps[stepId]!.status = 'running'
            widgetStepUpdate(runId, stepId, 'running')
            flushWidgetFile()
          }
        },
        stepSettled: (step) => {
          const childId = step.childId ?? liveSteps[step.id]?.childId
          liveSteps[step.id] = { ...step, ...(childId !== undefined ? { childId } : {}) }
          store.stepSettled(step.id, liveSteps[step.id]!)
          widgetStepUpdate(runId, step.id, step.status, step.usage?.totalTokens, { rounds: step.usage?.rounds, toolCalls: step.usage?.toolCalls })
          flushWidgetFile()
          jobLine?.(`${step.id}: ${step.status}${step.usage !== undefined ? ` · ${step.usage.totalTokens} tok` : ''}`)
        },
      },
    })

    if (wait) {
      const outcome = await promise
      settle(outcome)
      return { kind: outcome.status === 'completed' ? 'success' : 'error', text: renderOutcome(outcome), runId, outcome }
    }

    const jobId = host.jobs.start({
      kind: 'workflow',
      label: `${workflow.name} (${runId})`,
      owner: agent.id,
      run(handle) {
        jobLine = (line) => {
          try {
            handle.append(line)
          } catch {
            /* the ring failing must never touch the run */
          }
        }
        return {
          cancel: () => {
            abort.abort(new Error('stopped via job_kill or /workflow stop'))
          },
          done: promise
            .then((outcome) => {
              settle(outcome)
              if (abort.signal.aborted) return { status: 'killed' as const, detail: 'stopped', result: renderOutcome(outcome) }
              return {
                status: outcome.status === 'completed' ? ('completed' as const) : ('failed' as const),
                ...(outcome.status !== 'completed' ? { detail: 'see /workflow show for the failing step' } : {}),
                result: renderOutcome(outcome),
              }
            })
            .catch((error: unknown) => {
              cleanupConfirmsForRun()
              activeRuns.delete(runId)
              widgetRunSettled(runId, 'failed')
              flushWidgetFile()
              return { status: 'failed' as const, detail: error instanceof Error ? error.message : String(error) }
            }),
        }
      },
    })
    active.jobId = jobId
    return {
      kind: 'success',
      runId,
      jobId,
      text: `workflow "${workflow.name}" started in background — run ${runId}, job ${jobId}. Watch: /workflow show ${runId} · Stop: /workflow stop ${runId}`,
    }
  }

  return {
    activeRuns,
    pendingConfirms,
    executeRun,

    getStatus() {
      const agentsDir = defaultAgentsDir()
      const roster = loadRoster(agentsDir)
      const waitingConfirm = [...pendingConfirms.values()].filter((c) => !c.settled).length
      return {
        version: PLUGIN_VERSION,
        libraryDir: resolveLibraryDir(),
        agentsDir,
        rosterCount: roster.agents.size,
        brokenRosterCount: roster.broken.length,
        live: {
          running: activeRuns.size,
          waitingConfirm,
        },
        config: getConfig(),
      }
    },

    listWorkflows(workspacePath) {
      const cwd = workspacePath !== undefined && workspacePath !== '' ? resolve(workspacePath) : process.cwd()
      const agentsDir = defaultAgentsDir()
      const candidates = enumerateWorkflows(cwd)
      return candidates.map((c) => {
        try {
          const text = readFileSync(c.file, 'utf8')
          const detail = parseWorkflowSummary(c.file, c.scope, text, agentsDir)
          const { yamlText: _ignored, ...summary } = detail
          return summary
        } catch (error) {
          return {
            file: c.file,
            name: c.name,
            description: c.description,
            scope: c.scope,
            valid: false,
            violations: [{ path: '(file)', message: error instanceof Error ? error.message : String(error) }],
            warnings: [],
            inputs: [],
            phases: [],
            steps: [],
          }
        }
      })
    },

    getWorkflow(file, workspacePath) {
      const cwd = workspacePath !== undefined && workspacePath !== '' ? resolve(workspacePath) : process.cwd()
      const resolved = resolveWorkflowFile(cwd, file)
      const libDir = resolveLibraryDir()
      if (!isWorkflowFilename(resolved) || (!isInsideDir(resolved, libDir) && !isInsideDir(resolved, cwd))) {
        throw new Error('workflow path is outside the allowed workspace and library directories')
      }
      const yamlText = readFileSync(resolved, 'utf8')
      return parseWorkflowSummary(resolved, scopeOfFile(resolved, cwd), yamlText, defaultAgentsDir())
    },

    validateWorkflow(yamlText, filePath) {
      try {
        const { workflow, warnings } = loadWorkflow(yamlText, {
          ...(filePath !== undefined && filePath !== '' ? { filePath } : {}),
          agentsDir: defaultAgentsDir(),
        })
        return { valid: true, violations: [], warnings, workflow }
      } catch (error) {
        if (error instanceof WorkflowLoadError) {
          return { valid: false, violations: error.violations, warnings: [] }
        }
        return {
          valid: false,
          violations: [{ path: '(root)', message: error instanceof Error ? error.message : String(error) }],
          warnings: [],
        }
      }
    },

    saveWorkflow(input) {
      const scope = input.scope ?? 'library'
      const libDir = resolveLibraryDir()
      const workspaceDir = input.workspacePath !== undefined && input.workspacePath !== ''
        ? resolve(input.workspacePath)
        : process.cwd()
      const targetDir = scope === 'workspace' ? workspaceDir : libDir

      let targetFile: string
      if (input.file !== undefined && input.file !== '') {
        targetFile = resolve(input.file)
        if (!isWorkflowFilename(targetFile) || (!isInsideDir(targetFile, libDir) && !isInsideDir(targetFile, workspaceDir))) {
          throw new Error('target file is outside the allowed workflow directories')
        }
      } else {
        const rawName = (input.name ?? '').trim()
        if (!/^[a-z][a-z0-9-]{0,63}$/.test(rawName)) {
          throw new Error('workflow name must be kebab-case (lowercase letters, digits, hyphens; <= 64 chars)')
        }
        targetFile = join(targetDir, `${rawName}.workflow.yaml`)
      }

      const { workflow, warnings } = loadWorkflow(input.yamlText, {
        filePath: targetFile,
        agentsDir: defaultAgentsDir(),
      })
      mkdirSync(resolve(targetFile, '..'), { recursive: true })
      writeFileSync(targetFile, input.yamlText)
      return {
        file: targetFile,
        name: workflow.name,
        description: workflow.description,
        scope: scopeOfFile(targetFile, workspaceDir),
        valid: true,
        violations: [],
        warnings,
        inputs: [...(workflow.inputs ?? [])],
        phases: [...(workflow.phases ?? [])],
        steps: workflow.steps.map(summarizeStep),
        yamlText: input.yamlText,
      }
    },

    deleteWorkflow(file, workspacePath) {
      const libDir = resolveLibraryDir()
      const workspaceDir = workspacePath !== undefined && workspacePath !== '' ? resolve(workspacePath) : process.cwd()
      const targetFile = resolve(file)
      if (!isWorkflowFilename(targetFile) || (!isInsideDir(targetFile, libDir) && !isInsideDir(targetFile, workspaceDir))) {
        throw new Error('target file is outside the allowed workflow directories')
      }
      if (!existsSync(targetFile)) return { deleted: false, file: targetFile }
      unlinkSync(targetFile)
      return { deleted: true, file: targetFile }
    },

    listRoster() {
      const agentsDir = defaultAgentsDir()
      const { agents, broken } = loadRoster(agentsDir)
      return {
        agentsDir,
        agents: [...agents.values()]
          .sort((a, b) => a.meta.name.localeCompare(b.meta.name))
          .map((a) => ({
            name: a.meta.name,
            ...(a.meta.displayName !== undefined ? { displayName: a.meta.displayName } : {}),
            ...(a.meta.description !== undefined ? { description: a.meta.description } : {}),
            ...(a.meta.model !== undefined ? { model: a.meta.model } : {}),
            ...(a.meta.thinking !== undefined ? { thinking: a.meta.thinking } : {}),
            deep: a.meta.deep,
            path: a.path,
          })),
        broken,
      }
    },

    listRuns(input = {}) {
      const limit = Math.max(1, Math.min(200, input.limit ?? 50))
      const scope = input.scope ?? 'all'
      const workspace = input.workspacePath !== undefined && input.workspacePath !== '' ? resolve(input.workspacePath) : undefined
      const diskRows = scope === 'workspace' && workspace !== undefined
        ? listRuns(workspace, limit)
        : listRunsAcrossRoots([
            ...(workspace !== undefined ? [workspace] : []),
            process.cwd(),
            ...([...activeRuns.values()].map((r) => r.workspace)),
            ...listTrackedRoots(),
          ].flatMap((x) => (typeof x === 'string' ? [x] : [])), limit)

      const merged = new Map<string, RunListItem>()
      for (const row of diskRows) {
        const isLive = activeRuns.has(row.runId)
        const pending = pendingForRun(row.runId)
        const status = pending.length > 0 ? 'waiting_confirm' : isLive ? 'running' : row.status
        merged.set(row.runId, {
          ...row,
          status,
          live: isLive,
          pendingConfirms: pending,
        })
      }
      for (const active of activeRuns.values()) {
        if (scope === 'workspace' && workspace !== undefined && resolve(active.workspace) !== workspace) continue
        const pending = pendingForRun(active.runId)
        const stepList = Object.entries(active.steps).filter(([id]) => !id.includes('#'))
        const counts = { total: stepList.length, completed: 0, failed: 0, skipped: 0, running: 0, waitingConfirm: 0 }
        for (const [, st] of stepList) {
          if (st.status === 'completed') counts.completed += 1
          else if (st.status === 'failed') counts.failed += 1
          else if (st.status === 'skipped') counts.skipped += 1
          else if (st.status === 'running') counts.running += 1
          else if (st.status === 'waiting_confirm') counts.waitingConfirm += 1
        }
        merged.set(active.runId, {
          runId: active.runId,
          name: active.name,
          status: pending.length > 0 ? 'waiting_confirm' : 'running',
          workspace: active.workspace,
          ...(active.sessionId !== undefined ? { sessionId: active.sessionId } : {}),
          startedAt: active.startedAt,
          cost: aggregateCost(active.steps),
          stepCounts: counts,
          live: true,
          pendingConfirms: pending,
        })
      }

      return [...merged.values()]
        .sort((a, b) => String(b.finishedAt ?? b.startedAt ?? '').localeCompare(String(a.finishedAt ?? a.startedAt ?? '')))
        .slice(0, limit)
    },

    getRun(input) {
      const active = activeRuns.get(input.runId)
      const root = active?.workspace
        ?? findRunRoot(input.runId, input.workspacePath ?? process.cwd(), [...activeRuns.values()].map((r) => r.workspace))
      const stored = root !== undefined ? loadRun(root, input.runId, (m) => host.logger?.warn(m)) : undefined
      if (active === undefined && stored === undefined) return undefined

      const pending = pendingForRun(input.runId)
      const steps: Record<string, StepOutcome> = { ...(stored?.steps ?? {}) }
      if (active !== undefined) {
        for (const [id, st] of Object.entries(active.steps)) {
          steps[id] = { ...(steps[id] ?? {}), ...st }
        }
      }
      const yamlText = active?.yamlText ?? stored?.workflowText ?? ''
      let workflow: WorkflowDef | undefined = active?.workflow
      if (workflow === undefined && yamlText !== '') {
        try {
          workflow = loadWorkflow(yamlText).workflow
        } catch {
          /* tolerate unparsable legacy snapshot */
        }
      }
      const rawStatus = pending.length > 0
        ? 'waiting_confirm'
        : active !== undefined
          ? 'running'
          : typeof stored?.meta['status'] === 'string'
            ? stored.meta['status']
            : '?'
      const name = active?.name
        ?? (typeof stored?.meta['name'] === 'string' ? stored.meta['name'] : undefined)
        ?? workflow?.name
        ?? '?'
      const startedAt = active?.startedAt ?? (typeof stored?.meta['startedAt'] === 'string' ? stored.meta['startedAt'] : undefined)
      const finishedAt = typeof stored?.meta['finishedAt'] === 'string' ? stored.meta['finishedAt'] : undefined
      const sessionId = active?.sessionId ?? (typeof stored?.meta['sessionId'] === 'string' ? stored.meta['sessionId'] : undefined)
      const diskCost = stored?.meta['cost'] as RunCostSummary | undefined
      const cost = active !== undefined || diskCost === undefined ? aggregateCost(steps) : diskCost

      return {
        runId: input.runId,
        name,
        status: rawStatus,
        workspace: active?.workspace ?? stored?.workspace ?? process.cwd(),
        ...(sessionId !== undefined ? { sessionId } : {}),
        ...(startedAt !== undefined ? { startedAt } : {}),
        ...(finishedAt !== undefined ? { finishedAt } : {}),
        live: active !== undefined,
        yamlText,
        ...(workflow !== undefined ? { workflow } : {}),
        inputs: active?.inputs ?? stored?.inputs ?? {},
        steps,
        events: stored?.events ?? [],
        cost,
        pendingConfirms: pending,
      }
    },

    async startRun(input) {
      const workspacePath = input.workspacePath !== undefined && input.workspacePath !== '' ? resolve(input.workspacePath) : undefined
      const agent = resolveParentAgent(input.sessionId, workspacePath)
      if (agent === undefined) {
        const err = new Error('no active session available — create or select a session first') as Error & { code: string }
        err.code = 'session_required'
        throw err
      }
      const cwd = workspacePath ?? resolveAgentCwd(agent)
      const file = resolveWorkflowFile(cwd, input.file)
      const yamlText = readFileSync(file, 'utf8')
      const { workflow } = loadWorkflow(yamlText, { filePath: file })
      const res = await executeRun(agent, undefined, {
        workflow,
        yamlText,
        inputs: input.inputs ?? {},
        wait: false,
        workspacePath: cwd,
      })
      return {
        runId: res.runId,
        ...(res.jobId !== undefined ? { jobId: res.jobId } : {}),
        sessionId: String(agent.id),
        name: workflow.name,
        workspace: cwd,
      }
    },

    stopRun(input) {
      const runId = input.runId ?? [...activeRuns.keys()].at(-1)
      if (runId === undefined) throw new Error('no active workflow runs')
      const active = activeRuns.get(runId)
      if (active === undefined) throw new Error(`run "${runId}" is not active`)
      active.abort.abort(new Error('stopped via /workflow stop'))
      if (active.jobId !== undefined) {
        try {
          (host.jobs as unknown as { kill?: (id: string) => unknown }).kill?.(active.jobId)
        } catch {
          /* abort already settles the run */
        }
      }
      return { stopped: true, runId, name: active.name }
    },

    async resumeRun(input) {
      const root = findRunRoot(input.runId, input.workspacePath ?? process.cwd(), [...activeRuns.values()].map((r) => r.workspace))
      if (root === undefined) throw new Error(`no run "${input.runId}" found`)
      const stored = loadRun(root, input.runId, (m) => host.logger?.warn(m))
      if (stored === undefined) throw new Error(`no run "${input.runId}" found`)
      const agent = resolveParentAgent(input.sessionId ?? (typeof stored.meta['sessionId'] === 'string' ? stored.meta['sessionId'] : undefined), root)
      if (agent === undefined) {
        const err = new Error('no active session available — create or select a session first') as Error & { code: string }
        err.code = 'session_required'
        throw err
      }
      await reconcileInterruptedSteps(host, stored.steps)
      const { workflow } = loadWorkflow(stored.workflowText)
      const res = await executeRun(agent, undefined, {
        workflow,
        yamlText: stored.workflowText,
        inputs: stored.inputs ?? {},
        wait: false,
        workspacePath: root,
        prior: stored.steps,
      })
      return {
        runId: res.runId,
        ...(res.jobId !== undefined ? { jobId: res.jobId } : {}),
        sessionId: String(agent.id),
        name: workflow.name,
        workspace: root,
      }
    },

    async rerunRun(input) {
      const root = findRunRoot(input.runId, input.workspacePath ?? process.cwd(), [...activeRuns.values()].map((r) => r.workspace))
      if (root === undefined) throw new Error(`no run "${input.runId}" found`)
      const stored = loadRun(root, input.runId, (m) => host.logger?.warn(m))
      if (stored === undefined) throw new Error(`no run "${input.runId}" found`)
      const agent = resolveParentAgent(input.sessionId ?? (typeof stored.meta['sessionId'] === 'string' ? stored.meta['sessionId'] : undefined), root)
      if (agent === undefined) {
        const err = new Error('no active session available — create or select a session first') as Error & { code: string }
        err.code = 'session_required'
        throw err
      }
      const { workflow } = loadWorkflow(stored.workflowText)
      const res = await executeRun(agent, undefined, {
        workflow,
        yamlText: stored.workflowText,
        inputs: stored.inputs ?? {},
        wait: false,
        workspacePath: root,
      })
      return {
        runId: res.runId,
        ...(res.jobId !== undefined ? { jobId: res.jobId } : {}),
        sessionId: String(agent.id),
        name: workflow.name,
        workspace: root,
      }
    },

    confirmStep(input) {
      const resolved = resolveConfirm(input.runId, input.stepId, input.decision)
      return { resolved, runId: input.runId, stepId: input.stepId, decision: input.decision }
    },

    pruneRuns(input = {}) {
      const keep = Math.max(0, Math.min(10000, input.keep ?? getConfig().maxRetainedRuns))
      const root = input.workspacePath !== undefined && input.workspacePath !== '' ? resolve(input.workspacePath) : process.cwd()
      const deleted = pruneRuns(root, keep, (m) => host.logger?.warn(m))
      return { deleted, kept: keep }
    },
  }
}
