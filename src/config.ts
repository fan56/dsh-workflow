/**
 * Plugin configuration schema and live volatile value readers.
 *
 * Uses `@deepseek-ai/schemastery` (host-provided) so dsh-settings automatically
 * projects all four volatile fields into `configForms` for instant updates
 * without restarting the host.
 *
 * @module @aiwayds/dsh-workflow/config
 */

import z from '@deepseek-ai/schemastery'

export type NavbarEntryMode = 'auto' | 'show' | 'hide'

export interface Config {
  /** Left sidebar navigation entry visibility (default `'auto'`). */
  navbarEntry?: NavbarEntryMode
  /** Default workflow-layer concurrency limit `[1, 16]` (default `4`). */
  defaultConcurrency?: number
  /** Default retained terminal runs for prune `[5, 1000]` (default `100`). */
  maxRetainedRuns?: number
  /** Report live workflow runs in the Session Panel activity list (default `true`). */
  showSessionActivity?: boolean
}

export interface ResolvedConfig {
  readonly navbarEntry: NavbarEntryMode
  readonly defaultConcurrency: number
  readonly maxRetainedRuns: number
  readonly showSessionActivity: boolean
}

export const Config = z.object({
  navbarEntry: z.union([z.const('auto'), z.const('show'), z.const('hide')]).default('auto').volatile(),
  defaultConcurrency: z.number().min(1).max(16).step(1).default(4).volatile(),
  maxRetainedRuns: z.number().min(5).max(1000).step(1).default(100).volatile(),
  showSessionActivity: z.boolean().default(true).volatile(),
}) as unknown as z<Config>

export const DEFAULT_CONFIG: ResolvedConfig = {
  navbarEntry: 'auto',
  defaultConcurrency: 4,
  maxRetainedRuns: 100,
  showSessionActivity: true,
}

/** Unwrap a plain value or a Cordis `.volatile()` `{ get() }` ref. */
export function readConfigValue<T>(slot: unknown, fallback: T): T {
  if (slot !== null && typeof slot === 'object' && typeof (slot as { get?: unknown }).get === 'function') {
    const val = (slot as { get(): unknown }).get()
    return (val === undefined ? fallback : val) as T
  }
  return (slot === undefined ? fallback : slot) as T
}

export function resolveConfig(raw?: Config): ResolvedConfig {
  const src = (raw ?? {}) as Record<string, unknown>
  const navbarRaw = readConfigValue<unknown>(src.navbarEntry, DEFAULT_CONFIG.navbarEntry)
  const navbarEntry: NavbarEntryMode =
    navbarRaw === 'show' || navbarRaw === 'hide' || navbarRaw === 'auto' ? navbarRaw : 'auto'
  const concRaw = Number(readConfigValue<unknown>(src.defaultConcurrency, DEFAULT_CONFIG.defaultConcurrency))
  const defaultConcurrency = Number.isInteger(concRaw) && concRaw >= 1 && concRaw <= 16 ? concRaw : 4
  const keepRaw = Number(readConfigValue<unknown>(src.maxRetainedRuns, DEFAULT_CONFIG.maxRetainedRuns))
  const maxRetainedRuns = Number.isInteger(keepRaw) && keepRaw >= 5 && keepRaw <= 1000 ? keepRaw : 100
  const showSessionActivity = readConfigValue<unknown>(src.showSessionActivity, DEFAULT_CONFIG.showSessionActivity) !== false
  return { navbarEntry, defaultConcurrency, maxRetainedRuns, showSessionActivity }
}
