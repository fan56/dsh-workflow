/**
 * The `/wf` and `/workflow` command family, delegating execution and state to
 * the shared {@link WorkflowService}.
 *
 * Registered on the host command registry (global scope) — tui and web both
 * consume that single registry. In web/desktop, `src/client.js` additionally
 * decorates `/wf` with a native searchable `PopupSelect` menu.
 *
 * @module @aiwayds/dsh-workflow/commands
 */

import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve as resolvePath } from 'node:path'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { WorkflowLoadError } from './errors.ts'
import type { StepOutcome } from './engine.ts'
import { loadWorkflow } from './loader.ts'
import { reconcileInterruptedSteps } from './repair.ts'
import { findRunRoot, listRuns, loadRun, pruneRuns } from './run-store.ts'
import {
  createWorkflowService,
  enumerateWorkflows,
  resolveAgentCwd,
  resolveWorkflowFile,
  type JobsHost,
  type WorkflowCandidate,
  type WorkflowHost,
  type WorkflowService,
} from './workflow-service.ts'

export type CommandHost = WorkflowHost
export type { JobsHost, WorkflowCandidate }
export { enumerateWorkflows, resolveAgentCwd }

const HELP = `usage:
  /workflow run <file|name> [json-args] [--wait]
  /workflow resume <runId> [--wait]               checkpoint resume (completed steps replay, cache:never re-runs)
  /workflow rerun <runId> [--wait]                fresh run of a stored workflow with its original inputs
  /workflow confirm <runId> <stepId> <approve|skip|stop>
  /workflow runs [limit]                          list recent runs
  /workflow show <runId>                          render one run's steps, usage, and errors
  /workflow stop [runId]                          stop the active (or named) background run
  /workflow prune [--keep N]                      delete terminal runs beyond the newest N (default 100)
  /workflow list [dir]                            list *.workflow.yaml files
  /workflow help`

function renderRunRow(row: { runId: string; status: string; name?: string; finishedAt?: string }): string {
  return `  ${row.runId}  ${row.status.padEnd(15)}  ${row.name ?? '?'}${row.finishedAt !== undefined ? `  (${row.finishedAt})` : ''}`
}

export type RegisteredWorkflowCommand = WorkflowService

export function registerWorkflowCommand(
  host: CommandHost,
  existingService?: WorkflowService,
): RegisteredWorkflowCommand {
  const service = existingService ?? createWorkflowService(host)

  const wsLines = (candidates: WorkflowCandidate[]): string =>
    candidates.length === 0
      ? 'no workflows found — create a <name>.workflow.yaml in the workspace (or ~/.dsh/workflows/), or ask me to write one'
      : candidates.map((c, i) => `  ${i + 1}. ${c.name} [${c.scope}]  ${c.description !== '' ? `— ${c.description}` : `(${c.file})`}`).join('\n')

  host.effect(() => host.commands.register({
    name: 'wf',
    description: 'Pick and run a workflow (dsh-workflow): /wf opens the picker, /wf <number> runs it, /wf list shows the table',
    handler: async (invocation) => {
      const words = invocation.rawInput.trim().split(/\s+/).filter((w) => w !== '')
      const [sub] = words
      const cwd = resolveAgentCwd(invocation.agent)
      const candidates = enumerateWorkflows(cwd)

      if (sub === 'help') {
        return {
          kind: 'success',
          text: [
            'usage:',
            '  /wf                  pick a workflow (selection card / popup)',
            '  /wf <number>         run that workflow',
            '  /wf list             the numbered table',
          ].join('\n'),
        }
      }

      if (sub === 'list') {
        return { kind: 'success', text: wsLines(candidates) }
      }

      // Bare `/wf` opens the native picker card when available; falls back to the table.
      if (sub === undefined || sub === '') {
        if (candidates.length === 0) return { kind: 'success', text: wsLines(candidates) }
        const userQuestions = host.userQuestions
        if (userQuestions === undefined) {
          return { kind: 'success', text: `${wsLines(candidates)}\n\nRun with: /wf <number>` }
        }
        try {
          const { answers } = await userQuestions.ask({
            questions: [{
              id: 'workflow-pick',
              question: 'Run which workflow?',
              header: 'workflows',
              options: candidates.map((c, i) => ({
                label: `${i + 1}. ${c.name}`,
                description: c.description !== '' ? c.description : c.file,
              })),
            }],
            agent: invocation.agent,
            signal: invocation.signal,
          })
          const selected = answers[0]?.selected[0]
          const index = Number(selected?.split('.')[0])
          if (!Number.isInteger(index) || index < 1 || index > candidates.length) {
            return { kind: 'error', text: 'pick cancelled' }
          }
          const picked = candidates[index - 1]!
          const yamlText = readFileSync(picked.file, 'utf8')
          const { workflow } = loadWorkflow(yamlText, { filePath: picked.file })
          return await service.executeRun(invocation.agent, invocation.signal, { workflow, yamlText, inputs: {}, wait: false, workspacePath: cwd })
        } catch (error) {
          return { kind: 'error', text: `pick failed: ${error instanceof Error ? error.message : String(error)}` }
        }
      }

      const number = Number(sub)
      if (!Number.isInteger(number) || number < 1 || number > candidates.length) {
        return {
          kind: 'error',
          text: `${/^\d+$/.test(sub) ? `no workflow numbered "${sub}"` : `unknown argument "${sub}"`} — pick from:\n${wsLines(candidates)}`,
        }
      }

      const picked = candidates[number - 1]!
      try {
        const yamlText = readFileSync(picked.file, 'utf8')
        const { workflow } = loadWorkflow(yamlText, { filePath: picked.file })
        return await service.executeRun(invocation.agent, invocation.signal, { workflow, yamlText, inputs: {}, wait: false, workspacePath: cwd })
      } catch (error) {
        if (error instanceof WorkflowLoadError) return { kind: 'error', text: error.message }
        return { kind: 'error', text: `run failed: ${error instanceof Error ? error.message : String(error)}` }
      }
    },
  }))

  host.effect(() => host.commands.register({
    name: 'workflow',
    description: 'Run, resume, confirm, and inspect declarative YAML workflows (dsh-workflow plugin)',
    handler: async (invocation) => {
      const words = invocation.rawInput.trim().split(/\s+/).filter((w) => w !== '')
      const [sub, ...rest] = words
      const cwd = resolveAgentCwd(invocation.agent)
      const wait = rest.includes('--wait')
      const positional = rest.filter((w) => !w.startsWith('--'))
      const flagValue = (flag: string): string | undefined => {
        const idx = rest.indexOf(flag)
        return idx >= 0 ? rest[idx + 1] : undefined
      }

      if (sub === undefined || sub === '' || sub === 'help') {
        return { kind: 'success', text: HELP }
      }

      if (sub === 'list') {
        if (positional[0] !== undefined) {
          const dir = resolvePath(cwd, positional[0])
          let entries: string[]
          try {
            entries = readdirSync(dir)
          } catch (error) {
            return { kind: 'error', text: `cannot list ${dir}: ${error instanceof Error ? error.message : String(error)}` }
          }
          const files = entries.filter((e) => e.endsWith('.workflow.yaml') || e.endsWith('.workflow.yml')).sort()
          const rows = files.map((file) => {
            try {
              const { workflow } = loadWorkflow(readFileSync(join(dir, file), 'utf8'), { filePath: file })
              return `  ${file} — ${workflow.description}`
            } catch {
              return `  ${file} — (unparsable)`
            }
          })
          return { kind: 'success', text: rows.length === 0 ? `no *.workflow.yaml in ${dir}` : rows.join('\n') }
        }
        const candidates = enumerateWorkflows(cwd)
        return { kind: 'success', text: wsLines(candidates) }
      }

      if (sub === 'runs') {
        const limit = positional[0] !== undefined ? Math.max(1, Math.min(1000, Number(positional[0]) || 20)) : 20
        const rows = listRuns(cwd, limit)
        if (rows.length === 0) return { kind: 'success', text: `no runs under ${join(cwd, '.dsh', 'workflow-runs')}` }
        return { kind: 'success', text: rows.map(renderRunRow).join('\n') }
      }

      if (sub === 'show') {
        const runId = positional[0]
        if (runId === undefined) return { kind: 'error', text: 'show needs a run id: /workflow show <runId> (find one with /workflow runs)' }
        const root = findRunRoot(runId, cwd) ?? cwd
        const stored = loadRun(root, runId, (m) => host.logger?.warn(m))
        if (stored === undefined) return { kind: 'error', text: `no run "${runId}" under ${join(cwd, '.dsh', 'workflow-runs')}` }
        const metaName = typeof stored.meta['name'] === 'string' ? stored.meta['name'] : '?'
        const lines = [`run ${runId} (${String(stored.meta['status'] ?? '?')}): ${metaName}`]
        for (const step of Object.values(stored.steps)) {
          const usage = step.usage === undefined ? '' : ` · ${step.usage.totalTokens} tok`
          const replayed = step.replayed === true ? ' (replayed)' : ''
          const suffix = step.status === 'completed'
            ? `${replayed}${usage}`
            : ` — ${step.status}${step.error === undefined ? '' : `: ${step.error}`}`
          lines.push(`  ${step.id}: ${suffix}`)
          if (step.status === 'completed' && step.output !== undefined && step.output !== '') {
            const preview = step.output.length > 300 ? `${step.output.slice(0, 300)}…` : step.output
            lines.push(`    ↳ ${preview.replace(/\n+/g, ' ⏎ ')}`)
          }
        }
        return { kind: 'success', text: lines.join('\n') }
      }

      if (sub === 'confirm') {
        const [runId, stepId, decisionRaw] = positional
        if (!runId || !stepId || !decisionRaw) {
          return { kind: 'error', text: 'usage: /workflow confirm <runId> <stepId> <approve|skip|stop>' }
        }
        if (decisionRaw !== 'approve' && decisionRaw !== 'skip' && decisionRaw !== 'stop') {
          return { kind: 'error', text: 'decision must be one of: approve | skip | stop' }
        }
        const res = service.confirmStep({ runId, stepId, decision: decisionRaw })
        return res.resolved
          ? { kind: 'success', text: `confirmed ${runId}/${stepId}: ${decisionRaw}` }
          : { kind: 'error', text: `no pending confirmation for ${runId}/${stepId}` }
      }

      if (sub === 'stop') {
        try {
          const res = service.stopRun({ runId: positional[0] })
          return { kind: 'success', text: `stopping run ${res.runId} (${res.name})` }
        } catch (error) {
          return { kind: 'error', text: error instanceof Error ? error.message : String(error) }
        }
      }

      if (sub === 'prune') {
        const keep = flagValue('--keep') !== undefined ? Math.max(0, Number(flagValue('--keep')) || 100) : service.getStatus().config.maxRetainedRuns
        const deleted = pruneRuns(cwd, keep, (m) => host.logger?.warn(m))
        return { kind: 'success', text: deleted.length === 0 ? 'nothing to prune' : `pruned ${deleted.length} run(s): ${deleted.join(', ')}` }
      }

      if (sub === 'resume' || sub === 'rerun' || sub === 'run') {
        const target = positional[0]
        let workflowText: string
        let inputs: Record<string, unknown> = {}
        let prior: Record<string, StepOutcome> | undefined
        let filePath: string | undefined
        let workspacePath = cwd

        if (sub === 'run') {
          if (target === undefined) return { kind: 'error', text: 'run needs a file or name: /workflow run <file|name> [json-args] [--wait]' }
          const path = resolveWorkflowFile(cwd, target)
          filePath = path
          try {
            workflowText = readFileSync(path, 'utf8')
          } catch (error) {
            return { kind: 'error', text: `cannot read ${path}: ${error instanceof Error ? error.message : String(error)}` }
          }
          const jsonWords = rest.slice(rest.indexOf(target) + 1).filter((w) => !w.startsWith('--'))
          if (jsonWords.length > 0) {
            try {
              const parsed: unknown = JSON.parse(jsonWords.join(' '))
              if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) inputs = parsed as Record<string, unknown>
              else return { kind: 'error', text: 'json-args must be a JSON object' }
            } catch (error) {
              return { kind: 'error', text: `json-args is not valid JSON: ${error instanceof Error ? error.message : String(error)}` }
            }
          }
        } else {
          if (target === undefined) return { kind: 'error', text: `${sub} needs a run id (find one with /workflow runs)` }
          const root = findRunRoot(target, cwd) ?? cwd
          workspacePath = root
          const stored = loadRun(root, target, (m) => host.logger?.warn(m))
          if (stored === undefined) return { kind: 'error', text: `no run "${target}" under ${join(cwd, '.dsh', 'workflow-runs')}` }
          workflowText = stored.workflowText
          inputs = stored.inputs ?? {}
          if (sub === 'resume') {
            await reconcileInterruptedSteps(host, stored.steps)
            prior = stored.steps
          }
        }

        try {
          const { workflow } = loadWorkflow(workflowText, sub === 'run' && filePath !== undefined ? { filePath } : {})
          return await service.executeRun(invocation.agent, invocation.signal, { workflow, yamlText: workflowText, inputs, wait, prior, workspacePath })
        } catch (error) {
          if (error instanceof WorkflowLoadError) return { kind: 'error', text: error.message }
          return { kind: 'error', text: `${sub} failed: ${error instanceof Error ? error.message : String(error)}` }
        }
      }

      return { kind: 'error', text: `unknown subcommand "${sub}"\n${HELP}` }
    },
  }))

  return service
}
