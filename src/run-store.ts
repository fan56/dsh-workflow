/**
 * The Run Store — durable record of workflow runs:
 *
 *   <root>/.dsh/workflow-runs/<runId>/
 *     run.json          snapshot: name, status, workspace, sessionId, cost, steps
 *     events.jsonl      append-only {seq,time,type,...data} lines
 *     workflow.yaml     immutable definition snapshot
 *     results/<stepId>.json   per-step settled output
 *
 * Every write is wrapped: a store failure warns and degrades — monitoring
 * must never affect execution. Path pieces are validated against a safe-id
 * pattern so run/step ids can never escape the run directory.
 *
 * @module @aiwayds/dsh-workflow/run-store
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { StepOutcome } from './engine.ts'
import type { WorkflowDef } from './types.ts'

/** The closed event vocabulary events.jsonl may contain. */
export type RunStoreEventType =
  | 'run-started'
  | 'run-completed'
  | 'run-failed'
  | 'step-started'
  | 'step-waiting-confirm'
  | 'step-confirm-resolved'
  | 'step-completed'
  | 'step-failed'
  | 'step-skipped'
  | 'step-child'

/** Aggregated token/round/duration ledger for a run. */
export interface RunCostSummary {
  inputTokens: number
  outputTokens: number
  totalTokens: number
  reasoningTokens: number
  cacheReadTokens: number
  rounds: number
  toolCalls: number
  durationMs: number
}

// `#` is legal: foreach child checkpoints are named <foreachId>#<index>.
const SAFE_ID = /^[a-z0-9][a-z0-9#-]{0,63}$/
const MAX_TRACKED_ROOTS = 50

export interface RunStoreOptions {
  runId: string
  /** Directory the `.dsh/workflow-runs` store lives under (default: cwd). */
  root?: string
  /** Owning parent session id, when launched from a live session. */
  sessionId?: string
  warn?: (message: string) => void
}

export interface RunStoreStepSnapshot {
  status: string
  attempts: number
  startedAt?: string
  endedAt?: string
  durationMs?: number
  phase?: string
  error?: string
  output?: string
  childId?: string
  promptPreview?: string
  agent?: string
  usage?: StepOutcome['usage']
  replayed?: boolean
}

export interface RunStore {
  readonly runDir: string
  /** Snapshot the definition and open the run. Idempotent per store instance. */
  begin(workflow: WorkflowDef, yamlText?: string, inputs?: Record<string, unknown>): void
  stepStarted(stepId: string, meta?: { phase?: string }): void
  stepWaitingConfirm(stepId: string, details: { promptPreview: string; agent?: string }): void
  stepConfirmResolved(stepId: string, decision: 'approve' | 'skip' | 'stop'): void
  /** Bind the child session id a step dispatched (persisted immediately for L1 repair). */
  bindChild(stepId: string, childId: string): void
  stepSettled(stepId: string, outcome: StepOutcome): void
  /** Write the terminal snapshot. `finish` is terminal — later writes are dropped. */
  finish(outcome: { status: 'completed' | 'failed'; steps: Record<string, StepOutcome>; cost?: RunCostSummary }): void
}

/** Aggregate per-step usage and duration into a run-level cost summary. */
export function aggregateCost(
  steps: Record<string, { usage?: StepOutcome['usage']; durationMs?: number }>,
  wallDurationMs?: number,
): RunCostSummary {
  let inputTokens = 0
  let outputTokens = 0
  let totalTokens = 0
  let reasoningTokens = 0
  let cacheReadTokens = 0
  let rounds = 0
  let toolCalls = 0
  let summedDurationMs = 0

  for (const step of Object.values(steps)) {
    const u = step.usage
    if (u !== undefined) {
      inputTokens += u.inputTokens ?? 0
      outputTokens += u.outputTokens ?? 0
      totalTokens += u.totalTokens ?? (u.inputTokens ?? 0) + (u.outputTokens ?? 0)
      reasoningTokens += u.reasoningTokens ?? 0
      cacheReadTokens += u.cacheReadTokens ?? 0
      rounds += u.rounds ?? 0
      toolCalls += u.toolCalls ?? 0
    }
    if (typeof step.durationMs === 'number' && Number.isFinite(step.durationMs)) {
      summedDurationMs += step.durationMs
    }
  }

  return {
    inputTokens,
    outputTokens,
    totalTokens,
    reasoningTokens,
    cacheReadTokens,
    rounds,
    toolCalls,
    durationMs: wallDurationMs !== undefined && Number.isFinite(wallDurationMs) ? wallDurationMs : summedDurationMs,
  }
}

export function createRunStore(options: RunStoreOptions): RunStore {
  const warn = options.warn ?? ((message: string) => console.warn(`[dsh-workflow] run store: ${message}`))
  if (!SAFE_ID.test(options.runId)) throw new Error(`run store: unsafe run id "${options.runId}"`)
  const root = options.root ?? process.cwd()
  const runDir = join(root, '.dsh', 'workflow-runs', options.runId)
  const resultsDir = join(runDir, 'results')
  const eventsPath = join(runDir, 'events.jsonl')
  const snapshotPath = join(runDir, 'workflow.yaml')
  const runJsonPath = join(runDir, 'run.json')

  const startedAtMs = Date.now()
  const startedAt = new Date(startedAtMs).toISOString()
  let workflowName: string | undefined
  let finished = false
  let inputsSnapshot: Record<string, unknown> | undefined
  let eventSeq = 0
  const stepsSnapshot: Record<string, RunStoreStepSnapshot> = {}
  const stepPhaseMap = new Map<string, string>()

  function safeWrite(label: string, write: () => void): void {
    if (finished && label !== 'finish') return
    try {
      write()
    } catch (error) {
      warn(`${label} failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  function appendEvent(type: RunStoreEventType, data: Record<string, unknown>): void {
    safeWrite(`event append (${type})`, () => {
      appendFileSync(eventsPath, `${JSON.stringify({ seq: eventSeq++, time: new Date().toISOString(), type, ...data })}\n`)
    })
  }

  function writeRunJson(status: 'running' | 'waiting_confirm' | 'completed' | 'failed', extra: Record<string, unknown> = {}): void {
    safeWrite(`run.json write (${status})`, () => {
      const nowMs = Date.now()
      const finishedAt = status === 'completed' || status === 'failed' ? new Date(nowMs).toISOString() : undefined
      writeFileSync(runJsonPath, `${JSON.stringify({
        runId: options.runId,
        ...(workflowName !== undefined ? { name: workflowName } : {}),
        status,
        workspace: root,
        ...(options.sessionId !== undefined ? { sessionId: options.sessionId } : {}),
        startedAt,
        ...(finishedAt !== undefined ? { finishedAt } : {}),
        steps: stepsSnapshot,
        ...(inputsSnapshot !== undefined ? { inputs: inputsSnapshot } : {}),
        ...extra,
      }, null, 2)}\n`)
    })
  }

  function hasWaitingConfirm(): boolean {
    return Object.values(stepsSnapshot).some((s) => s.status === 'waiting_confirm')
  }

  const store: RunStore = {
    runDir,
    begin(workflow, yamlText, inputs) {
      workflowName = workflow.name
      inputsSnapshot = inputs
      for (const s of workflow.steps) {
        if ('phase' in s && typeof s.phase === 'string' && s.phase !== '') {
          stepPhaseMap.set(s.id, s.phase)
        }
      }
      safeWrite('run directory create', () => {
        mkdirSync(resultsDir, { recursive: true })
        if (yamlText !== undefined) writeFileSync(snapshotPath, yamlText)
        else writeFileSync(snapshotPath, JSON.stringify(workflow, null, 2))
      })
      appendEvent('run-started', { name: workflow.name })
      writeRunJson('running')
    },
    stepStarted(stepId, meta) {
      if (!SAFE_ID.test(stepId)) return
      const phase = meta?.phase ?? stepPhaseMap.get(stepId.split('#')[0]!)
      const existing = stepsSnapshot[stepId]
      stepsSnapshot[stepId] = {
        status: 'running',
        attempts: existing?.attempts ?? 0,
        startedAt: existing?.startedAt ?? new Date().toISOString(),
        ...(existing?.childId !== undefined ? { childId: existing.childId } : {}),
        ...(phase !== undefined ? { phase } : {}),
      }
      appendEvent('step-started', { stepId })
      writeRunJson(hasWaitingConfirm() ? 'waiting_confirm' : 'running')
    },
    stepWaitingConfirm(stepId, details) {
      if (!SAFE_ID.test(stepId)) return
      const existing = stepsSnapshot[stepId]
      stepsSnapshot[stepId] = {
        ...(existing ?? { attempts: 0 }),
        status: 'waiting_confirm',
        promptPreview: details.promptPreview.slice(0, 1200),
        ...(details.agent !== undefined ? { agent: details.agent } : {}),
      }
      appendEvent('step-waiting-confirm', { stepId })
      writeRunJson('waiting_confirm')
    },
    stepConfirmResolved(stepId, decision) {
      if (!SAFE_ID.test(stepId)) return
      const existing = stepsSnapshot[stepId]
      if (existing !== undefined) {
        delete existing.promptPreview
        if (decision === 'approve') existing.status = 'running'
      }
      appendEvent('step-confirm-resolved', { stepId, decision })
      writeRunJson(hasWaitingConfirm() ? 'waiting_confirm' : 'running')
    },
    bindChild(stepId, childId) {
      if (!SAFE_ID.test(stepId)) return
      const entry = stepsSnapshot[stepId]
      if (entry === undefined) {
        stepsSnapshot[stepId] = { status: 'running', attempts: 0, startedAt: new Date().toISOString(), childId }
      } else {
        entry.childId = childId
      }
      appendEvent('step-child', { stepId, childId })
      // Persist immediately so mid-step crashes keep childId for L1 repair.
      writeRunJson(hasWaitingConfirm() ? 'waiting_confirm' : 'running')
    },
    stepSettled(stepId, outcome) {
      if (!SAFE_ID.test(stepId)) return
      const existing = stepsSnapshot[stepId]
      const endedAt = outcome.endedAt ?? new Date().toISOString()
      const startedAtIso = outcome.startedAt ?? existing?.startedAt
      const durationMs = outcome.durationMs
        ?? (startedAtIso !== undefined ? Math.max(0, Date.parse(endedAt) - Date.parse(startedAtIso)) : undefined)
      const childId = outcome.childId ?? existing?.childId
      const phase = outcome.phase ?? existing?.phase ?? stepPhaseMap.get(stepId.split('#')[0]!)
      const type: RunStoreEventType =
        outcome.status === 'completed' ? 'step-completed' : outcome.status === 'skipped' ? 'step-skipped' : 'step-failed'
      stepsSnapshot[stepId] = {
        status: outcome.status,
        attempts: outcome.attempts,
        ...(startedAtIso !== undefined ? { startedAt: startedAtIso } : {}),
        endedAt,
        ...(durationMs !== undefined && Number.isFinite(durationMs) ? { durationMs } : {}),
        ...(phase !== undefined ? { phase } : {}),
        ...(childId !== undefined ? { childId } : {}),
        ...(outcome.error !== undefined ? { error: outcome.error } : {}),
        ...(outcome.output !== undefined && outcome.output.length <= 4000 ? { output: outcome.output } : {}),
        ...(outcome.usage !== undefined ? { usage: outcome.usage } : {}),
        ...(outcome.replayed === true ? { replayed: true } : {}),
      }
      appendEvent(type, { stepId, attempts: outcome.attempts, ...(outcome.error !== undefined ? { error: outcome.error } : {}) })
      safeWrite(`results/${stepId}.json write`, () => {
        writeFileSync(join(resultsDir, `${stepId}.json`), `${JSON.stringify({
          stepId,
          status: outcome.status,
          attempts: outcome.attempts,
          ...(startedAtIso !== undefined ? { startedAt: startedAtIso } : {}),
          endedAt,
          ...(durationMs !== undefined && Number.isFinite(durationMs) ? { durationMs } : {}),
          ...(phase !== undefined ? { phase } : {}),
          ...(childId !== undefined ? { childId } : {}),
          ...(outcome.output !== undefined ? { output: outcome.output } : {}),
          ...(outcome.structured !== undefined ? { structured: outcome.structured } : {}),
          ...(outcome.actionOutput !== undefined ? { actionOutput: outcome.actionOutput } : {}),
          ...(outcome.usage !== undefined ? { usage: outcome.usage } : {}),
          ...(outcome.error !== undefined ? { error: outcome.error } : {}),
          ...(outcome.replayed === true ? { replayed: true } : {}),
        }, null, 2)}\n`)
      })
      writeRunJson(hasWaitingConfirm() ? 'waiting_confirm' : 'running')
    },
    finish({ status, steps, cost }) {
      const merged: Record<string, { usage?: StepOutcome['usage']; durationMs?: number }> = { ...stepsSnapshot }
      for (const [id, st] of Object.entries(steps ?? {})) {
        if (merged[id] === undefined) merged[id] = st
        else if (merged[id]!.usage === undefined && st.usage !== undefined) merged[id] = { ...merged[id]!, usage: st.usage }
      }
      const wallMs = Math.max(0, Date.now() - startedAtMs)
      const finalCost = cost ?? aggregateCost(merged, wallMs)
      appendEvent(status === 'completed' ? 'run-completed' : 'run-failed', {})
      writeRunJson(status, { cost: finalCost })
      finished = true
    },
  }
  return store
}

// ---------------------------------------------------------------------------
// Workspace root registry ($DSH_HOME/workflow-roots.json)
// ---------------------------------------------------------------------------

function rootsRegistryPath(): string {
  const home = process.env.DSH_HOME ?? join(homedir(), '.dsh')
  return join(home, 'workflow-roots.json')
}

export function listTrackedRoots(): string[] {
  try {
    const file = rootsRegistryPath()
    if (!existsSync(file)) return []
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'))
    if (!Array.isArray(parsed)) return []
    return parsed.filter((r): r is string => typeof r === 'string' && r !== '')
  } catch {
    return []
  }
}

export function recordTrackedRoot(root: string): void {
  try {
    const abs = resolve(root)
    const file = rootsRegistryPath()
    mkdirSync(dirname(file), { recursive: true })
    const existing = listTrackedRoots().filter((r) => r !== abs)
    const next = [abs, ...existing].slice(0, MAX_TRACKED_ROOTS)
    writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`)
  } catch {
    /* best-effort index */
  }
}

// ---------------------------------------------------------------------------
// Read side: checkpoint loading, listing, events, pruning
// ---------------------------------------------------------------------------

/** One run's row in the store listing. */
export interface RunSummary {
  runId: string
  status: string
  name?: string
  workspace?: string
  sessionId?: string
  startedAt?: string
  finishedAt?: string
  cost?: RunCostSummary
  stepCounts?: {
    total: number
    completed: number
    failed: number
    skipped: number
    running: number
    waitingConfirm: number
  }
}

export interface StoredRun {
  meta: Record<string, unknown>
  steps: Record<string, StepOutcome>
  workflowText: string
  inputs?: Record<string, unknown>
  events?: Array<Record<string, unknown>>
  workspace: string
}

function runDirOf(root: string, runId: string): string {
  if (!SAFE_ID.test(runId)) throw new Error(`run store: unsafe run id "${runId}"`)
  return join(root, '.dsh', 'workflow-runs', runId)
}

function computeStepCounts(rawSteps: Record<string, Record<string, unknown>>): RunSummary['stepCounts'] {
  const entries = Object.entries(rawSteps).filter(([id]) => !id.includes('#'))
  let completed = 0
  let failed = 0
  let skipped = 0
  let running = 0
  let waitingConfirm = 0
  for (const [, st] of entries) {
    const status = st['status']
    if (status === 'completed') completed += 1
    else if (status === 'failed') failed += 1
    else if (status === 'skipped') skipped += 1
    else if (status === 'running') running += 1
    else if (status === 'waiting_confirm') waitingConfirm += 1
  }
  return { total: entries.length, completed, failed, skipped, running, waitingConfirm }
}

/** Load one run's durable state for resume/rerun/show. Undefined when absent/unreadable. */
export function loadRun(root: string, runId: string, warn?: (m: string) => void): StoredRun | undefined {
  const runDir = runDirOf(root, runId)
  const noopWarn = warn ?? (() => {})
  try {
    if (!existsSync(join(runDir, 'run.json'))) return undefined
    const meta = JSON.parse(readFileSync(join(runDir, 'run.json'), 'utf8')) as Record<string, unknown>
    const workflowText = existsSync(join(runDir, 'workflow.yaml'))
      ? readFileSync(join(runDir, 'workflow.yaml'), 'utf8')
      : ''
    const steps: Record<string, StepOutcome> = {}
    const rawSteps = (meta.steps ?? {}) as Record<string, Record<string, unknown>>
    for (const [stepId, raw] of Object.entries(rawSteps)) {
      let full: Record<string, unknown> = raw
      try {
        const resultPath = join(runDir, 'results', `${stepId}.json`)
        if (existsSync(resultPath)) full = { ...raw, ...(JSON.parse(readFileSync(resultPath, 'utf8')) as Record<string, unknown>) }
      } catch {
        noopWarn(`results/${stepId}.json unreadable; using the run.json view`)
      }
      steps[stepId] = {
        id: stepId,
        status: (full['status'] as StepOutcome['status'] ?? 'failed'),
        attempts: (full['attempts'] as number ?? 1),
        ...(typeof full['childId'] === 'string' ? { childId: full['childId'] } : {}),
        ...(typeof full['phase'] === 'string' ? { phase: full['phase'] } : {}),
        ...(typeof full['startedAt'] === 'string' ? { startedAt: full['startedAt'] } : {}),
        ...(typeof full['endedAt'] === 'string' ? { endedAt: full['endedAt'] } : {}),
        ...(typeof full['durationMs'] === 'number' ? { durationMs: full['durationMs'] } : {}),
        ...(typeof full['output'] === 'string' ? { output: full['output'] } : {}),
        ...(full['structured'] !== undefined ? { structured: full['structured'] } : {}),
        ...(full['actionOutput'] !== undefined ? { actionOutput: full['actionOutput'] } : {}),
        ...(full['usage'] !== undefined ? { usage: full['usage'] as StepOutcome['usage'] } : {}),
        ...(typeof full['error'] === 'string' ? { error: full['error'] } : {}),
        ...(full['replayed'] === true ? { replayed: true } : {}),
      }
    }
    let events: Array<Record<string, unknown>> | undefined
    const eventsPath = join(runDir, 'events.jsonl')
    if (existsSync(eventsPath)) {
      try {
        const lines = readFileSync(eventsPath, 'utf8').trim().split('\n').filter((l) => l !== '')
        events = lines.slice(-100).map((l) => JSON.parse(l) as Record<string, unknown>)
      } catch {
        /* ignore corrupt events tail */
      }
    }
    const workspace = typeof meta['workspace'] === 'string' && meta['workspace'] !== '' ? meta['workspace'] : root
    return {
      meta,
      steps,
      workflowText,
      workspace,
      ...(events !== undefined ? { events } : {}),
      ...((meta.inputs !== undefined && typeof meta.inputs === 'object') ? { inputs: meta.inputs as Record<string, unknown> } : {}),
    }
  } catch (error) {
    noopWarn(`loadRun(${runId}) failed: ${error instanceof Error ? error.message : String(error)}`)
    return undefined
  }
}

/** Find which tracked root holds a given runId (checking preferredRoot first). */
export function findRunRoot(runId: string, preferredRoot?: string, extraRoots: readonly string[] = []): string | undefined {
  if (!SAFE_ID.test(runId)) return undefined
  const candidates = new Set<string>()
  if (preferredRoot !== undefined && preferredRoot !== '') candidates.add(resolve(preferredRoot))
  for (const r of extraRoots) if (r !== '') candidates.add(resolve(r))
  for (const r of listTrackedRoots()) candidates.add(resolve(r))
  for (const root of candidates) {
    try {
      if (existsSync(join(root, '.dsh', 'workflow-runs', runId, 'run.json'))) return root
    } catch {
      /* skip unreadable root */
    }
  }
  return undefined
}

/** List runs under a single root, newest first. Only directories with a run.json. */
export function listRuns(root: string, limit = 20): RunSummary[] {
  const dir = join(root, '.dsh', 'workflow-runs')
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return []
  }
  const rows: RunSummary[] = []
  for (const runId of entries) {
    if (!SAFE_ID.test(runId)) continue
    const runJsonPath = join(dir, runId, 'run.json')
    try {
      if (!existsSync(runJsonPath)) continue
      const meta = JSON.parse(readFileSync(runJsonPath, 'utf8')) as Record<string, unknown>
      const rawSteps = (meta['steps'] ?? {}) as Record<string, Record<string, unknown>>
      const costRaw = meta['cost'] as RunCostSummary | undefined
      const computedCost = costRaw ?? aggregateCost(rawSteps as unknown as Record<string, { usage?: StepOutcome['usage']; durationMs?: number }>)
      rows.push({
        runId,
        status: typeof meta['status'] === 'string' ? meta['status'] : '?',
        workspace: typeof meta['workspace'] === 'string' && meta['workspace'] !== '' ? meta['workspace'] : root,
        ...(typeof meta['name'] === 'string' ? { name: meta['name'] } : {}),
        ...(typeof meta['sessionId'] === 'string' ? { sessionId: meta['sessionId'] } : {}),
        ...(typeof meta['startedAt'] === 'string' ? { startedAt: meta['startedAt'] } : {}),
        ...(typeof meta['finishedAt'] === 'string' ? { finishedAt: meta['finishedAt'] } : {}),
        ...(computedCost.totalTokens > 0 || computedCost.durationMs > 0 || costRaw !== undefined ? { cost: computedCost } : {}),
        stepCounts: computeStepCounts(rawSteps),
      })
    } catch {
      /* skip unparsable rows */
    }
  }
  rows.sort((a, b) => String(b.finishedAt ?? b.startedAt ?? '').localeCompare(String(a.finishedAt ?? a.startedAt ?? '')))
  return rows.slice(0, limit)
}

/** List runs across multiple roots, deduplicated by (workspace, runId), newest first. */
export function listRunsAcrossRoots(roots: readonly string[], limit = 50): RunSummary[] {
  const uniqueRoots = [...new Set(roots.filter((r) => r !== '').map((r) => resolve(r)))]
  const seen = new Set<string>()
  const out: RunSummary[] = []
  for (const root of uniqueRoots) {
    for (const row of listRuns(root, limit)) {
      const key = `${resolve(row.workspace ?? root)}:${row.runId}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push(row)
    }
  }
  out.sort((a, b) => String(b.finishedAt ?? b.startedAt ?? '').localeCompare(String(a.finishedAt ?? a.startedAt ?? '')))
  return out.slice(0, limit)
}

/** Delete terminal runs beyond the newest `keep`. Returns the deleted run ids. */
export function pruneRuns(root: string, keep = 100, warn?: (m: string) => void): string[] {
  const summaries = listRuns(root, 10000)
  const deletable = summaries.filter((s) => s.status === 'completed' || s.status === 'failed').slice(keep)
  const deleted: string[] = []
  for (const row of deletable) {
    try {
      rmSync(runDirOf(root, row.runId), { recursive: true, force: true })
      deleted.push(row.runId)
    } catch (error) {
      warn?.(`prune ${row.runId} failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return deleted
}
