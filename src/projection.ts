/**
 * Session projection — fold a run's lifecycle into the host's
 * `tool-workflow/*` Session event family so the official
 * `dsh-client-ui-workflow-run` conversation node (and `dsh-feishu`'s progress
 * card, which consumes the same events) render it accurately for free.
 *
 * Parallel runs allocate a unique `seq` per child session and pair
 * `agent-end` by `childId` (falling back to the last started `seq` for the
 * legacy 1-arg form) so concurrent DAG steps and `foreach` children never
 * clobber each other's completion status.
 *
 * Recording is observational: an append failure warns once and disables all
 * later writes for the run — the execution is never affected.
 *
 * @module @aiwayds/dsh-workflow/projection
 */

export type ProjectedAgentOutcome = 'completed' | 'failed' | 'cancelled'

export interface RunProjector {
  runStarted(name: string): void
  agentStarted(label: string, childId: string, phase?: string): number
  agentEnded(status: ProjectedAgentOutcome): void
  agentEnded(childId: string, status: ProjectedAgentOutcome): void
  runFinished(stopReason: 'completed' | 'error' | 'cancelled'): void
}

/** Structural minimum of the Session surface the projector appends to. */
export interface ProjectorSession {
  append(type: string, data: Record<string, unknown>): unknown
}

export interface RunProjectorOptions {
  runId: string
  warn?: (message: string) => void
}

export function createRunProjector(session: ProjectorSession, options: RunProjectorOptions): RunProjector {
  const warn = options.warn ?? ((message: string) => console.warn(`[dsh-workflow] projection: ${message}`))
  let enabled = true
  let nextSeq = 0
  let lastSeq = 0
  const seqByChild = new Map<string, number>()

  function append(type: string, data: Record<string, unknown>): boolean {
    if (!enabled) return false
    try {
      session.append(type, data)
      return true
    } catch (error) {
      enabled = false
      warn(`disabled durable record for run ${options.runId} after ${type} append failed: ${error instanceof Error ? error.message : String(error)}`)
      return false
    }
  }

  function agentEnded(status: ProjectedAgentOutcome): void
  function agentEnded(childId: string, status: ProjectedAgentOutcome): void
  function agentEnded(childIdOrStatus: string, maybeStatus?: ProjectedAgentOutcome): void {
    if (maybeStatus === undefined) {
      append('tool-workflow/agent-end', { runId: options.runId, seq: lastSeq, outcome: childIdOrStatus })
      return
    }
    const seq = seqByChild.get(childIdOrStatus)
    if (seq !== undefined) {
      seqByChild.delete(childIdOrStatus)
      append('tool-workflow/agent-end', { runId: options.runId, seq, outcome: maybeStatus })
      return
    }
    append('tool-workflow/agent-end', { runId: options.runId, seq: lastSeq, outcome: maybeStatus })
  }

  return {
    runStarted(name) {
      append('tool-workflow/run-start', { runId: options.runId, name })
    },
    agentStarted(label, childId, phase) {
      nextSeq += 1
      const seq = nextSeq
      lastSeq = seq
      seqByChild.set(childId, seq)
      append('tool-workflow/agent-start', {
        runId: options.runId,
        seq,
        label,
        childId,
        ...(phase !== undefined && phase !== '' ? { phase } : {}),
      })
      return seq
    },
    agentEnded,
    runFinished(stopReason) {
      append('tool-workflow/run-end', { runId: options.runId, stopReason })
    },
  }
}
