# Changelog

## 0.5.0 (2026-12-27)

### Added
- **Adapt to DSH `0.4.0-rc.1` Plugin Detail `设置` tab (`plugins.bundle.config`):**
  - Register `plugins.bundle.config` under `@aiwayds/dsh-workflow` sharing `RowPage` with `defaultTab: 'settings'` and `formSource` bound (no `standalone: true`), keeping `plugins.row.config` and the 3-effect contract intact.
  - Existing `navbarEntry` (`auto` / `show` / `hide`) continues to toggle `sidebar.panellist` and `sidebar.panellist.trailing`.

## 0.3.0 (2026-12-27)

### Added

- **Web & Desktop native UI** (`src/client.js` → `lib/client.js`, zero external dependencies, Scandinavian cool light/dark theme following `body[data-ds-dark-theme]`):
  - Shared `RowPage` mounted in both `main` (`standalone: true`) and `plugins.row.config` (`@aiwayds/dsh-workflow#dsh-workflow`), with 3 persistent tabs (**Workflows**, **Runs**, **Settings**).
  - Left sidebar navigation entry (`sidebar.panellist`, `order: 15`) with live running/waiting count pill (`sidebar.panellist.trailing`).
  - Lazy **Session Panel Activity** (`sessionPanelActivities`, `order: 260`) reporting live workflow runs for the active session.
  - Lazy **Right Sidebar Run Monitor** (`@aiwayds/dsh-workflow/run`, kind `dsh-workflow-run`) for side-by-side step inspection and inline human confirmations.
  - Lazy **`/wf` native popup picker** (`commandUi.decorate('wf')`) grouped by Current Workspace and Personal Library.
  - 3 built-in zero-roster workflow templates (`hello-check`, `fan-out-research`, `guarded-action`), dynamic input Run Form, inline YAML editor with live validation, roster quick-insert chips, Waiting Confirm banner (Approve / Skip / Stop), clickable phase filters, expandable `foreach` step trees, step inspector, and inline 2-step destructive confirmations.
- **Standalone zero-roster mode**: omitting `executor` or setting `executor.agent: default` dispatches using the active session's defaults without requiring `~/.dsh/agents/*.md` files. Inline `persona` and `deep` overrides are supported directly in YAML.
- **Shared `WorkflowService` and `/api/dsh-workflow/*` panel RPC** (`src/workflow-service.ts`, `src/panel-rpc.ts`) — 15 exact Fetch routes with envelope validation and workspace/library path-containment guards; lazily mounted only when `connection` is present so `dsh-base`/headless/TUI profiles boot cleanly.
- **4 live volatile settings** (`src/config.ts`): `navbarEntry` (`auto|show|hide`), `defaultConcurrency` (`1..16`), `maxRetainedRuns` (`5..1000`), and `showSessionActivity` (`boolean`).
- **Unified `waiting_confirm` gate** racing panel RPC, `/workflow confirm <runId> <stepId> <approve|skip|stop>`, and optional host `userQuestions.ask`.
- **Cross-workspace Run Store tracking** via `$DSH_HOME/workflow-roots.json` plus automatic `RunCostSummary` aggregation on finish.
- **Ecosystem lifecycle events**: `dsh-workflow/run-started`, `dsh-workflow/confirm-waiting`, and `dsh-workflow/run-settled`.

### Fixed

- Fixed `resolveInputs()` in `src/engine.ts` to fill defaults, validate/coerce `string`/`number`/`boolean`, and fail loudly on missing required inputs.
- Fixed parallel `seq` collisions in `src/projection.ts` by tracking per-child `seq` maps and emitting optional `phase` in `tool-workflow/agent-start`.
- Fixed L1 repair crash recovery by persisting `childId` immediately in `run.json` via `bindChild` and preserving it across `stepSettled`.
- Fixed `foreach` step validation in `src/loader.ts` to validate outer `needs` and `phase`.
- Fixed multi-workspace session cwd resolution via `resolveAgentCwd(agent)` (`agent.session.header.cwd`).
- Fixed bare `/wf` to open the picker or print the numbered list, and `/workflow run` to accept bare workflow names.
- Updated `examples/hello.workflow.yaml` and `examples/fan.workflow.yaml` to run standalone without hardcoded `workhorse`.

### Changed

- Added `dsh.client` manifest (`platform: "web"`, 6 core web packages) and `./client` + `./cordis.patch.yml` exports in `package.json`.
- Switch license from Apache-2.0 to Apache 2.0-NC (source-available, No Claude exclusion; see LICENSE).

### Added (earlier unreleased)

- **npm packaged upgrade regression test** (`test/packaged-upgrade.test.mjs`) — installs the published baseline release and upgrades it to the locally packed tarball, asserting the published manifest carries no `preinstall`/`install`/`postinstall` hook, that the upgrade emits no pnpm 11 unapproved-build report, and that the bundle patch and plugin entry still ship — the npm upgrade path regression for pnpm 11 `strictDepBuilds` (see dsh-subagent-registry#10).

### Tests

- 84 unit tests pass, 0 fail (including `standalone-and-fixes.test.mjs`, `panel-rpc.test.mjs`, `client.test.mjs`, built-in template schema validation, and `packaged-upgrade.test.mjs`).

## 0.2.5 (2026-12-15)

### Changed
- **0.3.0-rc.2 wave**: devDependencies exact pins `0.3.0-rc.1` -> `0.3.0-rc.2`; peer ranges unchanged; CI/release host pins and canary PIN moved to `0.3.0-rc.2`; lockfile regenerated from origin/main for the rc.2 closure. Zero runtime/code changes.


## 0.2.3 - 2026-11-13

### Fixed
- **The published package no longer carries an install lifecycle hook — `postinstall` became `prepare` — so pnpm 11 updates stop failing with `ERR_PNPM_IGNORED_BUILDS` (see dsh-subagent-registry#10).** pnpm 11 defaults to `strictDepBuilds`: an install of a dependency declaring an unapproved `preinstall`/`install`/`postinstall` exits non-zero, and the dsh host plugin manager rolls the update back — with the previous `postinstall` every update of this plugin failed that way. npm and pnpm never run `prepare` for registry dependencies, and pnpm's gate set is exactly those three install hooks, so the published manifest is now hook-free while dev closure linking keeps running from the root `prepare` hook. The linker also stands down when `INIT_CWD` is set and is not the repo root (npm's throwaway-clone `prepare` runs for git dependencies, and root installs invoked from a subdirectory), and `scripts/smoke-boot.mjs` packs with `--ignore-scripts` and locates the tarball by directory enumeration.
- **Dispatch over the 0.2.2-rc.2 host**: the host flattened `SubagentActivationSpec` (`extends Omit<SubagentStartRequest, 'label' | 'signal'>` — the start-request fields ride the spec itself), and the host implementation reads `spec.parent.id` / `spec.prompt` directly. The plugin's nested `request: { … }` block therefore caused a `TypeError` on every dispatch under rc.2 — invisible to repo typecheck because `DispatchHost` self-declared the nested shape. The call now feature-detects the host line via the `waitForTreeWork` surface (shipped with rc.2, absent on pre-rc.2 lines): rc.2 hosts get the flattened spec (with a never-aborted `signal` backing the now-required field when the caller supplies none), pre-rc.2 hosts keep the nested block — matching the peer floors (`>=0.2.0-rc.2`, unchanged). `DispatchHost`'s declaration is flattened to the rc.2 shape so a future host reshape is visible to tsc again.

### Changed
- Dev closure re-pinned to `0.2.2-rc.2`: devDependencies `dsh-agent` / `dsh-session` / `dsh-subagent` move `0.2.2-rc.1` → `0.2.2-rc.2` (official registry, lockfile advanced; the prepare linker re-links `node_modules/@deepseek-ai/*` to the closure). Peer floors untouched.
- **ci.yml's newest-of(latest,next) comparator now mirrors publish.yml**: the rc segments compare NUMERICALLY per dot segment (`rc.10` > `rc.2` — the leftover plain string prerelease compare in ci.yml would have picked the OLDER rc once an index reaches two digits; publish.yml got the numeric form in 0.2.0).

## 0.2.1 - 2026-11-09

### Fixed
- Mark the `@deepseek-ai/dsh-agent`, `@deepseek-ai/dsh-session` and `@deepseek-ai/dsh-subagent` peers optional in `peerDependenciesMeta` per the optional-peer contract.

## 0.2.0 - 2026-11-06

### Changed
- **Dev closure re-pinned to `0.2.2-rc.1`**: devDependencies `dsh-agent` / `dsh-session` / `dsh-subagent` move `0.2.1-rc.5` → `0.2.2-rc.1`; `@deepseek-ai/cordis` follows the closure `4.0.5` → `4.1.0` (the 0.2.2-rc.1 packages hard-peer `cordis ~4.1.0`; resolved by the "dev pin follows the host closure" precedent). A repo `.npmrc` with `legacy-peer-deps=true` joins per the same precedent, so plain `npm install` no longer auto-installs the closure peers (e.g. `dsh-agent`'s `dsh-llm` peer) from the stable tower over the linked closure. Peer floors stay `>= 4.0.4` (cordis) — untouched; the host preflight satisfies ranges with `includePrerelease`, so the floors already match the new rc. The CI host-resolution step already resolves the newest of the `latest`/`next` dist-tags with the prerelease-aware comparator; publish.yml's leftover `sort -V` pick is now switched to the same compare (see below). Verified against a scratch 0.2.2-rc.1 host closure (the CI install shape): tsc check clean, 64 pass / 0 fail, boot smoke PASS on the real host.
- **publish.yml picks the host closure with ci.yml's prerelease-aware compare** — the leftover `sort -V` decision (which ranks an rc above a same-version stable once one lands on `latest`) is replaced by the same node comparator ci.yml uses, so the release gates against exactly the closure CI installs. Review hardening on top: the rc segments compare NUMERICALLY per dot segment (`rc.10` > `rc.2` — the plain string compare would pick the OLDER rc once an index reaches two digits; latent only, `latest` has always been a stable, and the pre-existing ci.yml copies keep the string form, so the two agree in practice today).

## 0.1.0 - 2026-11-04

Initial release: the declarative workflow plugin for dsh — recurring daily pipelines (release waves, migration waves, inspections) as named, reviewable, resumable YAML workflows running on the host's own subagent/jobs/approval primitives, zero core patches.

### Added

- YAML workflow loader with reference checking (`loader`, `refs`) — named, reviewable workflow files (`examples/` ships hello/fan/dsh-plugin-wave samples).
- Execution engine: durable, resumable runs over `ctx.subagents`/`ctx.jobs`/`ctx.approval` (`engine`, `dispatch`, `composition`, `repair`, `roster`).
- Monitoring: a durable Run Store with lifecycle events and per-agent cost accounting (`run-store`, `cost`).
- Presentation: the `/workflow` command family with a TUI widget — horizontal stage chain, per-step stats (rounds, tool calls, elapsed, token subtotal), needs graph drawn as a real tree (`commands`, `projection`, `tui-overlay`).
- Scheduling delegated to dsh-cron; config surface documented via the bundled `dsh-workflow-config` skill.

Licensed Apache-2.0 (appendix `Copyright 2026 fan56`); sole author, no NOTICE file needed.
