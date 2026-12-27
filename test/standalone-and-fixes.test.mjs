import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { resolveConfig, DEFAULT_CONFIG } from '../lib/config.js'
import { createDispatch } from '../lib/dispatch.js'
import { createEngine } from '../lib/engine.js'
import { loadWorkflow } from '../lib/loader.js'
import { createRunProjector } from '../lib/projection.js'
import {
  createRunStore,
  findRunRoot,
  listRunsAcrossRoots,
  listTrackedRoots,
  loadRun,
  recordTrackedRoot,
} from '../lib/run-store.js'
import { createWorkflowService } from '../lib/workflow-service.js'

test('standalone loader accepts omitted executor, agent: default, inline persona/deep, and foreach outer needs/phase', () => {
  const yaml = `
format: dsh-workflow
version: 1
name: standalone-demo
description: Runs without any roster agent files.
phases: [plan, fan]
inputs:
  - id: topic
    type: string
    default: testing
steps:
  - id: seed
    phase: plan
    prompt: "Seed {{inputs.topic}}"
  - id: worker
    phase: fan
    needs: [seed]
    foreach:
      over: "{{steps.seed.output}}"
      as: item
      step:
        executor:
          agent: default
          persona: "Be concise."
          deep: 2
        prompt: "Check {{item}}"
`
  const missingAgentsDir = join(tmpdir(), 'nonexistent-dsh-agents-' + Date.now())
  const { workflow, warnings } = loadWorkflow(yaml, { agentsDir: missingAgentsDir })
  assert.equal(workflow.name, 'standalone-demo')
  assert.equal(warnings.length, 0)
  assert.equal(workflow.steps[1].phase, 'fan')
  assert.deepEqual(workflow.steps[1].needs, ['seed'])
})

test('examples/hello.workflow.yaml and examples/fan.workflow.yaml load cleanly without roster agents', () => {
  const missingAgentsDir = join(tmpdir(), 'nonexistent-dsh-agents-ex-' + Date.now())
  for (const name of ['hello.workflow.yaml', 'fan.workflow.yaml']) {
    const file = new URL(`../examples/${name}`, import.meta.url)
    const text = readFileSync(file, 'utf8')
    const { workflow } = loadWorkflow(text, { agentsDir: missingAgentsDir })
    assert.ok(workflow.steps.length >= 1)
  }
})

test('standalone dispatch skips roster resolution when agentName is omitted or default', async () => {
  let capturedSpec = null
  const host = {
    agents: { get: () => undefined },
    subagents: {
      waitForTreeWork: async () => undefined,
      startActivation: async (spec) => {
        capturedSpec = spec
        return {
          childId: 'child-standalone-1',
          result: Promise.resolve({ output: [{ type: 'text', text: 'ok' }], stopReason: 'completed' }),
          dispose: async () => {},
        }
      },
    },
  }
  const parent = { id: 'parent-1', options: { subagentDepth: 0 }, session: { id: 'parent-1', header: { cwd: '/tmp' } } }
  const started = []
  const dispatch = createDispatch(host, {
    parent,
    runId: 'run1',
    agentsDir: join(tmpdir(), 'no-such-roster-' + Date.now()),
    events: {
      childStarted: (childId, label, phase) => started.push({ childId, label, phase }),
      childSettled: () => {},
    },
  })
  const res = await dispatch({
    label: 'greet',
    prompt: 'hi',
    phase: 'plan',
    persona: 'Custom inline persona',
    deep: 1,
  })
  assert.equal(res.text, 'ok')
  assert.equal(started.length, 1)
  assert.equal(started[0].phase, 'plan')
  assert.ok(capturedSpec !== null)
})

test('engine resolveInputs fills defaults, coerces number/boolean, and fails loudly on missing required', async () => {
  const yaml = `
format: dsh-workflow
version: 1
name: inputs-check
description: Validates input coercion and defaults.
inputs:
  - id: target
    type: string
    required: true
  - id: count
    type: number
    default: 3
  - id: dryRun
    type: boolean
    default: true
steps:
  - id: run
    prompt: "{{inputs.target}} / {{inputs.count}} / {{inputs.dryRun}}"
`
  const { workflow } = loadWorkflow(yaml)
  let seenPrompt = ''
  const engine = createEngine({
    dispatch: async (req) => {
      seenPrompt = req.prompt
      return { text: 'done', stopReason: 'completed' }
    },
  })
  await assert.rejects(
    () => engine.run(workflow, { inputs: {} }),
    /target/i,
  )
  const outcome = await engine.run(workflow, {
    inputs: { target: 'prod', count: '5', dryRun: 'false' },
  })
  assert.equal(outcome.status, 'completed')
  assert.equal(seenPrompt, 'prod / 5 / false')
})

test('projection allocates distinct non-colliding seq per parallel child and emits phase', () => {
  const events = []
  const session = {
    append: (type, data) => events.push({ type, data }),
  }
  const projector = createRunProjector(session, { runId: 'r123' })
  projector.runStarted('demo')
  const s1 = projector.agentStarted('fan#0', 'child-a', 'research')
  const s2 = projector.agentStarted('fan#1', 'child-b', 'research')
  assert.notEqual(s1, s2)
  projector.agentEnded('child-b', 'completed')
  projector.agentEnded('child-a', 'failed')
  projector.runFinished('error')

  const starts = events.filter((e) => e.type === 'tool-workflow/agent-start')
  const ends = events.filter((e) => e.type === 'tool-workflow/agent-end')
  assert.equal(starts.length, 2)
  assert.equal(starts[0].data.phase, 'research')
  assert.equal(starts[1].data.phase, 'research')
  assert.equal(ends[0].data.seq, s2)
  assert.equal(ends[1].data.seq, s1)
})

test('run-store persists bindChild immediately, preserves childId on settle, aggregates cost, and tracks roots', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'wf-store-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = join(scratch, 'dsh-home')
  try {
    const ws = join(scratch, 'ws-alpha')
    const store = createRunStore({ runId: 'runabc1', root: ws, sessionId: 'sess-1' })
    const { workflow } = loadWorkflow(`
format: dsh-workflow
version: 1
name: cost-demo
description: Check cost and bindChild.
steps:
  - id: step1
    prompt: hello
`)
    recordTrackedRoot(ws)
    store.begin(workflow, 'name: cost-demo\n', {})
    store.stepStarted('step1', { phase: 'main' })
    store.bindChild('step1', 'child-999')

    // Even before settle/finish, childId must already be persisted in run.json.
    const mid = loadRun(ws, 'runabc1')
    assert.equal(mid.steps.step1.childId, 'child-999')

    store.stepSettled('step1', {
      id: 'step1',
      status: 'completed',
      attempts: 1,
      output: 'hi',
      usage: { inputTokens: 100, outputTokens: 50, totalTokens: 150, rounds: 2, toolCalls: 1 },
    })
    store.finish({
      status: 'completed',
      steps: {
        step1: {
          id: 'step1',
          status: 'completed',
          attempts: 1,
          output: 'hi',
          childId: 'child-999',
          usage: { inputTokens: 100, outputTokens: 50, totalTokens: 150, rounds: 2, toolCalls: 1 },
        },
      },
    })

    const done = loadRun(ws, 'runabc1')
    assert.equal(done.steps.step1.childId, 'child-999')
    assert.equal(done.meta.cost.totalTokens, 150)
    assert.equal(done.meta.sessionId, 'sess-1')
    assert.ok(listTrackedRoots().includes(ws))
    assert.equal(findRunRoot('runabc1', join(scratch, 'other')), ws)
    const across = listRunsAcrossRoots([ws], 10)
    assert.equal(across.length, 1)
    assert.equal(across[0].runId, 'runabc1')
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    rmSync(scratch, { recursive: true, force: true })
  }
})

test('engine waiting_confirm supports approve, skip, and stop', async () => {
  const { workflow } = loadWorkflow(`
format: dsh-workflow
version: 1
name: confirm-demo
description: Tests human confirm gate.
steps:
  - id: ask
    confirm: true
    prompt: Do risky thing
  - id: after
    needs: [ask]
    prompt: Follow up
`)
  const waiting = []
  const resolved = []
  const engine = createEngine({
    dispatch: async (req) => ({ text: `ran:${req.label}`, stopReason: 'completed' }),
  })

  // Approve
  const approved = await engine.run(workflow, {
    confirm: async () => 'approve',
    observers: {
      stepWaitingConfirm: (info) => waiting.push(info.stepId),
      stepConfirmResolved: (id, d) => resolved.push(`${id}:${d}`),
    },
  })
  assert.equal(approved.status, 'completed')
  assert.equal(approved.steps.ask.status, 'completed')
  assert.deepEqual(waiting, ['ask'])
  assert.deepEqual(resolved, ['ask:approve'])

  // Skip
  const skipped = await engine.run(workflow, { confirm: async () => 'skip' })
  assert.equal(skipped.steps.ask.status, 'skipped')
  assert.equal(skipped.steps.after.status, 'skipped')

  // Stop
  const stopped = await engine.run(workflow, { confirm: async () => 'stop' })
  assert.equal(stopped.status, 'failed')
  assert.equal(stopped.steps.ask.status, 'failed')
  assert.match(stopped.steps.ask.error ?? '', /stopped/i)
})

test('config resolveConfig unwraps plain values and volatile { get() } refs', () => {
  assert.deepEqual(resolveConfig(undefined), DEFAULT_CONFIG)
  const resolved = resolveConfig({
    navbarEntry: { get: () => 'hide' },
    defaultConcurrency: { get: () => 8 },
    maxRetainedRuns: { get: () => 250 },
    showSessionActivity: { get: () => false },
  })
  assert.deepEqual(resolved, {
    navbarEntry: 'hide',
    defaultConcurrency: 8,
    maxRetainedRuns: 250,
    showSessionActivity: false,
  })
})

test('WorkflowService.confirmStep resolves live waiting_confirm gate', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'wf-svc-confirm-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = join(scratch, 'dsh-home')
  try {
    const emitted = []
    const host = {
      effect: () => {},
      emit: (name, payload) => emitted.push({ name, payload }),
      systemPrompt: { section: () => () => {}, getSectionOrder: () => 0 },
      commands: { register: () => () => {} },
      agents: { get: () => undefined },
      jobs: { start: () => 'job-1' },
      subagents: {
        waitForTreeWork: async () => undefined,
        startActivation: async () => ({
          childId: 'c1',
          result: Promise.resolve({ output: [{ type: 'text', text: 'ok' }], stopReason: 'completed' }),
          dispose: async () => {},
        }),
      },
    }
    const service = createWorkflowService(host)
    const { workflow } = loadWorkflow(`
format: dsh-workflow
version: 1
name: live-gate
description: gate
steps:
  - id: gate
    confirm: true
    prompt: Check me
`)
    const agent = { id: 'sess-live', options: { subagentDepth: 0 }, session: { id: 'sess-live', header: { cwd: scratch }, append: () => {} } }
    const runPromise = service.executeRun(agent, undefined, {
      workflow,
      yamlText: 'name: live-gate\n',
      inputs: {},
      wait: true,
      workspacePath: scratch,
    })

    // Wait for confirm-waiting event
    for (let i = 0; i < 40 && service.pendingConfirms.size === 0; i++) {
      await new Promise((r) => setTimeout(r, 15))
    }
    assert.equal(service.pendingConfirms.size, 1)
    const pending = [...service.pendingConfirms.values()][0]
    const confirmRes = service.confirmStep({ runId: pending.runId, stepId: 'gate', decision: 'approve' })
    assert.equal(confirmRes.resolved, true)

    const result = await runPromise
    assert.equal(result.kind, 'success')
    assert.ok(emitted.some((e) => e.name === 'dsh-workflow/confirm-waiting'))
    assert.ok(emitted.some((e) => e.name === 'dsh-workflow/run-settled'))
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    rmSync(scratch, { recursive: true, force: true })
  }
})
