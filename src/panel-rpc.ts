/**
 * Web/Desktop panel RPC data plane: `/api/dsh-workflow/*` exact Fetch routes
 * matching the DSH `client-request` / `server-response` envelope contract
 * (same pattern as `dsh-feishu` and `dsh-remote`).
 *
 * @module @aiwayds/dsh-workflow/panel-rpc
 */

import { WorkflowLoadError } from './errors.ts'
import type { WorkflowService } from './workflow-service.ts'

export const PANEL_API_PREFIX = '/api/dsh-workflow'
export const PANEL_ENDPOINTS = [
  'status',
  'workflows/list',
  'workflows/get',
  'workflows/validate',
  'workflows/save',
  'workflows/delete',
  'roster/list',
  'runs/list',
  'runs/get',
  'runs/start',
  'runs/stop',
  'runs/resume',
  'runs/rerun',
  'runs/confirm',
  'runs/prune',
] as const

export type PanelEndpoint = (typeof PANEL_ENDPOINTS)[number]

class PanelRpcError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'PanelRpcError'
    this.code = code
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function optionalString(obj: Record<string, unknown>, key: string): string | undefined {
  const v = obj[key]
  if (v === undefined || v === null || v === '') return undefined
  if (typeof v !== 'string') throw new PanelRpcError('invalid_input', `${key} must be a string`)
  return v
}

function requiredString(obj: Record<string, unknown>, key: string): string {
  const v = obj[key]
  if (typeof v !== 'string' || v === '') throw new PanelRpcError('invalid_input', `${key} must be a non-empty string`)
  return v
}

let clientRequestSchemaPromise: Promise<{ clientRequestSchema: { safeParse(raw: unknown): { success: boolean; data?: unknown } } } | undefined> | undefined
function loadClientRequestSchema(): Promise<{ clientRequestSchema: { safeParse(raw: unknown): { success: boolean; data?: unknown } } } | undefined> {
  clientRequestSchemaPromise ??= import('@deepseek-ai/dsh-client-connection')
    .then((m) => m as unknown as { clientRequestSchema: { safeParse(raw: unknown): { success: boolean; data?: unknown } } })
    .catch(() => undefined)
  return clientRequestSchemaPromise
}

export function parseClientRequestFallback(
  raw: unknown,
  expectedMethod: string,
): { success: boolean; data?: { type: 'client-request'; rpcId: string; method: string; payload: unknown } } {
  if (!isRecord(raw) || raw.type !== 'client-request' || typeof raw.rpcId !== 'string' || raw.rpcId.trim() === '') {
    return { success: false }
  }
  if (raw.method !== expectedMethod) return { success: false }
  return {
    success: true,
    data: { type: 'client-request', rpcId: raw.rpcId, method: raw.method, payload: raw.payload },
  }
}

async function parseClientRequest(
  raw: unknown,
  expectedMethod: string,
): Promise<{ success: boolean; data?: { type: 'client-request'; rpcId: string; method: string; payload: unknown } }> {
  const mod = await loadClientRequestSchema()
  if (mod?.clientRequestSchema?.safeParse !== undefined) {
    const parsed = mod.clientRequestSchema.safeParse(raw) as {
      success: boolean
      data?: { type: 'client-request'; rpcId: string; method: string; payload: unknown }
    }
    return parsed
  }
  return parseClientRequestFallback(raw, expectedMethod)
}

function failureOf(error: unknown): { code: string; message: string; violations?: unknown } {
  if (error instanceof PanelRpcError) return { code: error.code, message: error.message }
  if (error instanceof WorkflowLoadError) {
    return { code: 'workflow_invalid', message: error.message, violations: error.violations }
  }
  const code = error !== null && typeof error === 'object' && typeof (error as { code?: unknown }).code === 'string'
    ? (error as { code: string }).code
    : 'internal_error'
  const message = error instanceof Error ? error.message : String(error)
  return { code, message }
}

export interface PanelRpcHost {
  connection?: {
    fetch?: {
      register?: (route: {
        path: string
        methods: readonly string[]
        requestBody: 'buffered'
        fetch: (request: Request) => Promise<Response>
      }) => (() => void) | void
    }
  }
}

export function registerPanelRpc(ctx: PanelRpcHost, service: WorkflowService): Array<() => void> {
  const register = ctx.connection?.fetch?.register
  if (typeof register !== 'function') return []

  const handlers: Record<PanelEndpoint, (payload: unknown) => Promise<unknown> | unknown> = {
    status: () => service.getStatus(),
    'workflows/list': (payload) => {
      const obj = isRecord(payload) ? payload : {}
      return { workflows: service.listWorkflows(optionalString(obj, 'workspacePath')) }
    },
    'workflows/get': (payload) => {
      if (!isRecord(payload)) throw new PanelRpcError('invalid_input', 'workflows/get requires { file }')
      return service.getWorkflow(requiredString(payload, 'file'), optionalString(payload, 'workspacePath'))
    },
    'workflows/validate': (payload) => {
      if (!isRecord(payload)) throw new PanelRpcError('invalid_input', 'workflows/validate requires { yamlText }')
      const yamlText = typeof payload.yamlText === 'string' ? payload.yamlText : ''
      return service.validateWorkflow(yamlText, optionalString(payload, 'filePath'))
    },
    'workflows/save': (payload) => {
      if (!isRecord(payload)) throw new PanelRpcError('invalid_input', 'workflows/save requires { yamlText }')
      const yamlText = requiredString(payload, 'yamlText')
      const scopeRaw = optionalString(payload, 'scope')
      const scope = scopeRaw === 'workspace' ? 'workspace' : 'library'
      return service.saveWorkflow({
        yamlText,
        scope,
        ...(optionalString(payload, 'file') !== undefined ? { file: optionalString(payload, 'file') } : {}),
        ...(optionalString(payload, 'name') !== undefined ? { name: optionalString(payload, 'name') } : {}),
        ...(optionalString(payload, 'workspacePath') !== undefined ? { workspacePath: optionalString(payload, 'workspacePath') } : {}),
      })
    },
    'workflows/delete': (payload) => {
      if (!isRecord(payload)) throw new PanelRpcError('invalid_input', 'workflows/delete requires { file }')
      return service.deleteWorkflow(requiredString(payload, 'file'), optionalString(payload, 'workspacePath'))
    },
    'roster/list': () => service.listRoster(),
    'runs/list': (payload) => {
      const obj = isRecord(payload) ? payload : {}
      const scopeRaw = optionalString(obj, 'scope')
      const scope = scopeRaw === 'workspace' ? 'workspace' : 'all'
      const limit = typeof obj.limit === 'number' && Number.isFinite(obj.limit) ? obj.limit : undefined
      return { runs: service.listRuns({ workspacePath: optionalString(obj, 'workspacePath'), scope, limit }) }
    },
    'runs/get': (payload) => {
      if (!isRecord(payload)) throw new PanelRpcError('invalid_input', 'runs/get requires { runId }')
      const run = service.getRun({
        runId: requiredString(payload, 'runId'),
        workspacePath: optionalString(payload, 'workspacePath'),
      })
      if (run === undefined) throw new PanelRpcError('not_found', `run "${String(payload.runId)}" not found`)
      return run
    },
    'runs/start': async (payload) => {
      if (!isRecord(payload)) throw new PanelRpcError('invalid_input', 'runs/start requires { file }')
      const inputs = isRecord(payload.inputs) ? payload.inputs : {}
      return await service.startRun({
        file: requiredString(payload, 'file'),
        inputs,
        sessionId: optionalString(payload, 'sessionId'),
        workspacePath: optionalString(payload, 'workspacePath'),
      })
    },
    'runs/stop': (payload) => {
      const obj = isRecord(payload) ? payload : {}
      return service.stopRun({ runId: optionalString(obj, 'runId') })
    },
    'runs/resume': async (payload) => {
      if (!isRecord(payload)) throw new PanelRpcError('invalid_input', 'runs/resume requires { runId }')
      return await service.resumeRun({
        runId: requiredString(payload, 'runId'),
        sessionId: optionalString(payload, 'sessionId'),
        workspacePath: optionalString(payload, 'workspacePath'),
      })
    },
    'runs/rerun': async (payload) => {
      if (!isRecord(payload)) throw new PanelRpcError('invalid_input', 'runs/rerun requires { runId }')
      return await service.rerunRun({
        runId: requiredString(payload, 'runId'),
        sessionId: optionalString(payload, 'sessionId'),
        workspacePath: optionalString(payload, 'workspacePath'),
      })
    },
    'runs/confirm': (payload) => {
      if (!isRecord(payload)) throw new PanelRpcError('invalid_input', 'runs/confirm requires { runId, stepId, decision }')
      const decision = requiredString(payload, 'decision')
      if (decision !== 'approve' && decision !== 'skip' && decision !== 'stop') {
        throw new PanelRpcError('invalid_input', 'decision must be approve | skip | stop')
      }
      return service.confirmStep({
        runId: requiredString(payload, 'runId'),
        stepId: requiredString(payload, 'stepId'),
        decision,
      })
    },
    'runs/prune': (payload) => {
      const obj = isRecord(payload) ? payload : {}
      const keep = typeof obj.keep === 'number' && Number.isInteger(obj.keep) ? obj.keep : undefined
      return service.pruneRuns({ workspacePath: optionalString(obj, 'workspacePath'), keep })
    },
  }

  const disposers: Array<() => void> = []
  for (const endpoint of PANEL_ENDPOINTS) {
    const path = `${PANEL_API_PREFIX}/${endpoint}`
    const method = path.slice('/api/'.length)
    const disposer = register.call(ctx.connection!.fetch, {
      path,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request: Request): Promise<Response> {
        if (request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
          return Response.json({ error: 'unsupported_media_type' }, { status: 415 })
        }
        let raw: unknown
        try {
          raw = await request.json()
        } catch {
          return Response.json({ error: 'invalid_json' }, { status: 400 })
        }
        let rpcId: string | undefined = isRecord(raw) && typeof raw.rpcId === 'string' ? raw.rpcId : undefined
        try {
          const envelope = await parseClientRequest(raw, method)
          if (!envelope.success || envelope.data === undefined || envelope.data.method !== method) {
            return Response.json({ error: 'invalid_rpc_envelope' }, { status: 400 })
          }
          if (typeof envelope.data.rpcId !== 'string' || envelope.data.rpcId.trim() === '') {
            return Response.json({ error: 'invalid_rpc_envelope' }, { status: 400 })
          }
          rpcId = envelope.data.rpcId
          request.signal.throwIfAborted()
          const value = await handlers[endpoint](envelope.data.payload)
          return Response.json({ type: 'server-response', rpcId, result: { ok: true, value } })
        } catch (error) {
          return Response.json({
            type: 'server-response',
            rpcId,
            result: { ok: false, error: failureOf(error) },
          })
        }
      },
    })
    if (typeof disposer === 'function') disposers.push(disposer)
  }
  return disposers
}
