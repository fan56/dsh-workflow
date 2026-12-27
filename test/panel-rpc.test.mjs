import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { PANEL_API_PREFIX, PANEL_ENDPOINTS, registerPanelRpc } from '../lib/panel-rpc.js'
import { createWorkflowService } from '../lib/workflow-service.js'

function makeHostAndService(scratch) {
  const routes = new Map()
  const host = {
    effect: () => {},
    systemPrompt: { section: () => () => {}, getSectionOrder: () => 0 },
    commands: { register: () => () => {} },
    agents: {
      get: () => undefined,
      list: () => [{ id: 'sess-1', options: { subagentDepth: 0 }, session: { id: 'sess-1', header: { cwd: scratch }, append: () => {} } }],
    },
    jobs: {
      start: (spec) => {
        spec.run({ append: () => {} })
        return 'job-mock'
      },
      kill: () => {},
    },
    subagents: {
      waitForTreeWork: async () => undefined,
      startActivation: async () => ({
        childId: 'child-1',
        result: Promise.resolve({ output: [{ type: 'text', text: 'ok' }], stopReason: 'completed' }),
        dispose: async () => {},
      }),
    },
    connection: {
      fetch: {
        register: (route) => {
          routes.set(route.path, route)
          return () => routes.delete(route.path)
        },
      },
    },
  }
  const service = createWorkflowService(host)
  const disposers = registerPanelRpc(host, service)
  return {
    routes,
    disposers,
    call: async (endpoint, payload, opts = {}) => {
      const path = `${PANEL_API_PREFIX}/${endpoint}`
      const route = routes.get(path)
      assert.ok(route, `route ${path} registered`)
      const method = path.slice('/api/'.length)
      const req = new Request(`http://localhost${path}`, {
        method: 'POST',
        headers: { 'content-type': opts.contentType ?? 'application/json' },
        body: opts.rawBody ?? JSON.stringify({
          type: 'client-request',
          rpcId: 'rpc-1',
          method: opts.method ?? method,
          payload,
        }),
      })
      const res = await route.fetch(req)
      return { status: res.status, json: await res.json() }
    },
  }
}

test('panel-rpc registers all 15 endpoints and rejects bad envelopes', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'wf-rpc-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = join(scratch, 'dsh-home')
  try {
    const rpc = makeHostAndService(scratch)
    assert.equal(rpc.routes.size, PANEL_ENDPOINTS.length)
    assert.equal(PANEL_ENDPOINTS.length, 15)

    // 415 on non-JSON
    const badCt = await rpc.call('status', {}, { contentType: 'text/plain' })
    assert.equal(badCt.status, 415)

    // 400 on invalid JSON
    const badJson = await rpc.call('status', {}, { rawBody: '{not json' })
    assert.equal(badJson.status, 400)

    // 400 on wrong envelope method
    const badMethod = await rpc.call('status', {}, { method: 'wrong/method' })
    assert.equal(badMethod.status, 400)

    // Valid status
    const st = await rpc.call('status', {})
    assert.equal(st.status, 200)
    assert.equal(st.json.type, 'server-response')
    assert.equal(st.json.result.ok, true)
    assert.equal(st.json.result.value.rosterCount, 0)

    // Roster list
    const ros = await rpc.call('roster/list', {})
    assert.equal(ros.json.result.ok, true)
    assert.deepEqual(ros.json.result.value.agents, [])

    // Dispose removes all routes
    for (const d of rpc.disposers) d()
    assert.equal(rpc.routes.size, 0)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    rmSync(scratch, { recursive: true, force: true })
  }
})

test('panel-rpc workflow CRUD, validation, run lifecycle, and path-traversal guards', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'wf-rpc-crud-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = join(scratch, 'dsh-home')
  try {
    const rpc = makeHostAndService(scratch)
    const yamlText = `
format: dsh-workflow
version: 1
name: rpc-sample
description: Created over panel RPC.
steps:
  - id: greet
    prompt: Say hello
`
    // Validate valid & invalid
    const vOk = await rpc.call('workflows/validate', { yamlText })
    assert.equal(vOk.json.result.ok, true)
    assert.equal(vOk.json.result.value.valid, true)

    const vBad = await rpc.call('workflows/validate', { yamlText: 'name: broken\nunknown: 1\n' })
    assert.equal(vBad.json.result.ok, true)
    assert.equal(vBad.json.result.value.valid, false)

    // Save to workspace
    const saved = await rpc.call('workflows/save', {
      name: 'rpc-sample',
      scope: 'workspace',
      workspacePath: scratch,
      yamlText,
    })
    assert.equal(saved.json.result.ok, true)
    const file = saved.json.result.value.file

    // List & Get
    const listed = await rpc.call('workflows/list', { workspacePath: scratch })
    assert.equal(listed.json.result.value.workflows.length, 1)
    assert.equal(listed.json.result.value.workflows[0].name, 'rpc-sample')

    const got = await rpc.call('workflows/get', { file, workspacePath: scratch })
    assert.equal(got.json.result.ok, true)
    assert.equal(got.json.result.value.yamlText, yamlText)

    // Path traversal blocked
    const badGet = await rpc.call('workflows/get', { file: '/etc/passwd', workspacePath: scratch })
    assert.equal(badGet.json.result.ok, false)
    const badSave = await rpc.call('workflows/save', {
      file: join(scratch, '..', 'escape.workflow.yaml'),
      scope: 'workspace',
      workspacePath: scratch,
      yamlText,
    })
    assert.equal(badSave.json.result.ok, false)
    const badDel = await rpc.call('workflows/delete', { file: '/etc/passwd', workspacePath: scratch })
    assert.equal(badDel.json.result.ok, false)

    // Start run & inspect
    const started = await rpc.call('runs/start', { file, workspacePath: scratch })
    assert.equal(started.json.result.ok, true)
    const runId = started.json.result.value.runId

    // Wait briefly for mock run to settle
    await new Promise((r) => setTimeout(r, 80))

    const runs = await rpc.call('runs/list', { scope: 'workspace', workspacePath: scratch })
    assert.equal(runs.json.result.ok, true)
    assert.ok(runs.json.result.value.runs.some((r) => r.runId === runId))

    const detail = await rpc.call('runs/get', { runId, workspacePath: scratch })
    assert.equal(detail.json.result.ok, true)
    assert.equal(detail.json.result.value.runId, runId)

    // Confirm on non-waiting returns resolved: false
    const conf = await rpc.call('runs/confirm', { runId, stepId: 'greet', decision: 'approve' })
    assert.equal(conf.json.result.ok, true)
    assert.equal(conf.json.result.value.resolved, false)

    // Resume / Rerun / Prune
    const resumed = await rpc.call('runs/resume', { runId, workspacePath: scratch })
    assert.equal(resumed.json.result.ok, true)
    const rerun = await rpc.call('runs/rerun', { runId, workspacePath: scratch })
    assert.equal(rerun.json.result.ok, true)
    await new Promise((r) => setTimeout(r, 80))

    const pruned = await rpc.call('runs/prune', { workspacePath: scratch, keep: 1 })
    assert.equal(pruned.json.result.ok, true)

    // Delete workflow
    const deleted = await rpc.call('workflows/delete', { file, workspacePath: scratch })
    assert.equal(deleted.json.result.ok, true)
    assert.equal(deleted.json.result.value.deleted, true)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    rmSync(scratch, { recursive: true, force: true })
  }
})
