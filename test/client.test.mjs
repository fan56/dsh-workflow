import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const srcUrl = new URL('../src/client.js', import.meta.url)
const libUrl = new URL('../lib/client.js', import.meta.url)
const src = readFileSync(srcUrl, 'utf8')
const lib = readFileSync(libUrl, 'utf8')

function createFakeReact() {
  const states = []
  let idx = 0
  return {
    Fragment: Symbol('Fragment'),
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState: (init) => {
      const i = idx++
      if (!(i in states)) states[i] = typeof init === 'function' ? init() : init
      return [states[i], (v) => { states[i] = typeof v === 'function' ? v(states[i]) : v }]
    },
    useEffect: () => {},
    useRef: (init) => ({ current: init }),
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    _reset: () => { idx = 0 },
  }
}

function loadClientModule(fakeReact) {
  let loaded = null
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load: (spec) => { loaded = spec },
      },
    },
    globalThis: {},
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Promise,
    Set,
    Map,
    Date,
    Math,
    JSON,
    RegExp,
    Object,
    Array,
    Number,
    String,
    Error,
  }
  sandbox.globalThis = sandbox
  vm.runInNewContext(src, sandbox, { filename: 'src/client.js' })
  assert.ok(loaded, 'window.__ModuleLoader__.load was called')
  assert.equal(loaded.id, '@aiwayds/dsh-workflow')
  const mod = loaded.factory((name) => {
    if (name === 'react') return fakeReact
    throw new Error(`unexpected require("${name}")`)
  })
  return { mod, sandbox }
}

function makeCtx(options = {}) {
  const slots = new Map()
  const injected = []
  const effects = []
  const styles = []
  const dicts = new Map()
  const optionalServices = options.services ?? {}
  let navbar = options.navbarEntry ?? 'auto'
  const formListeners = new Set()

  const formSource = {
    getSnapshot: () => ({
      revision: 1,
      writable: true,
      value: {
        navbarEntry: navbar,
        defaultConcurrency: 4,
        maxRetainedRuns: 100,
        showSessionActivity: true,
      },
    }),
    subscribe: (fn) => {
      formListeners.add(fn)
      return () => formListeners.delete(fn)
    },
    mutate: async () => true,
  }

  const ctx = {
    locale: {
      register: (ns, dict) => { dicts.set(ns, dict); return () => dicts.delete(ns) },
      bind: (ns) => (k) => (dicts.get(ns)?.zh?.[k] ?? k),
    },
    effect: (fn, label) => {
      const dispose = fn()
      effects.push({ label, dispose })
      return dispose
    },
    connection: options.noRpc ? {} : {
      rpc: {
        call: async () => ({ ok: true, value: {} }),
      },
    },
    slots: {
      inject: (name, fn) => fn(),
      register: (meta, comp) => {
        const key = meta.key ?? meta.id ?? meta.name
        const id = `${meta.name}::${key}`
        slots.set(id, { meta, comp })
        return () => slots.delete(id)
      },
    },
    get: (name) => {
      if (name === 'configForms') return { get: () => formSource }
      return optionalServices[name]
    },
    inject: (names, cb) => {
      injected.push(names)
      if (names.length === 1 && names[0] === 'configForms') {
        cb({ configForms: { get: () => formSource } })
        return
      }
      const key = names[0]
      if (optionalServices[key]) {
        cb({ [key]: optionalServices[key] })
      }
    },
    _setNavbar: (val) => {
      navbar = val
      for (const fn of formListeners) fn()
    },
  }
  return { ctx, slots, injected, effects, styles, dicts }
}

test('lib/client.js matches src/client.js verbatim', () => {
  assert.equal(lib, src)
})

test('client.js is a clean classic script with no primitives import', () => {
  assert.ok(!/^\s*import\s+/m.test(src), 'no top-level import')
  assert.ok(!/^\s*export\s+/m.test(src), 'no top-level export')
  assert.ok(!src.includes('dsh-client-ui-primitives'), 'does not require primitives package')
  assert.ok(src.includes('--wf-accent:#0C5B66'), 'includes Scandinavian light accent')
  assert.ok(src.includes('--wf-accent:#74C7D0'), 'includes Scandinavian dark accent')
})

test('CSS uses :where() reset and required bounded-scroll rules', () => {
  assert.ok(src.includes('.wf-page :where(button,input,select,textarea){font:inherit;color:inherit}'))
  assert.ok(src.includes('flex:1 1 0%;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain'))
  assert.ok(src.includes('.wf-page-standalone > *{flex-shrink:0}'))
  assert.ok(src.includes('.wf-page [hidden]{display:none!important}'))
  assert.ok(!/\.wf-page\s+(?:button|input|select|textarea)\s*\{[^}]*(?:color|font)/.test(src), 'no un-:where() descendant reset setting color/font')
})

test('main and plugins.row.config mount the exact same RowPage component reference', () => {
  const fakeReact = createFakeReact()
  const { mod, sandbox } = loadClientModule(fakeReact)
  assert.deepEqual([...mod.inject], ['slots', 'locale', 'connection'])

  const appended = []
  sandbox.document = {
    createElement: () => ({ dataset: {}, textContent: '', remove: () => {} }),
    head: { append: (el) => appended.push(el) },
  }

  const { ctx, slots, effects } = makeCtx()
  mod.apply(ctx)

  assert.equal(effects.length, 3, 'apply registers exactly 3 ctx.effects (dicts, style, sidebar)')
  assert.equal(appended.length, 1, 'injects one stylesheet')

  const rowEntry = slots.get('plugins.row.config::@aiwayds/dsh-workflow#dsh-workflow')
  const bundleEntry = slots.get('plugins.bundle.config::@aiwayds/dsh-workflow')
  const mainEntry = slots.get('main::dsh-workflow')
  assert.ok(rowEntry, 'plugins.row.config registered')
  assert.ok(bundleEntry, 'plugins.bundle.config registered')
  assert.ok(mainEntry, 'main registered')
  assert.equal(rowEntry.comp, mainEntry.comp, 'EXACT same component reference (row vs main)')
  assert.equal(bundleEntry.comp, rowEntry.comp, 'EXACT same component reference (bundle vs row)')
  assert.equal(bundleEntry.meta.locale, 'dshWorkflowPanel')
  assert.equal(rowEntry.meta.inject().standalone, undefined)
  assert.equal(bundleEntry.meta.inject().standalone, undefined)
  assert.equal(bundleEntry.meta.inject().defaultTab, 'settings')
  assert.equal(typeof bundleEntry.meta.inject().formSource?.getSnapshot, 'function')
  assert.equal(typeof bundleEntry.meta.inject().formSource?.subscribe, 'function')
  assert.equal(typeof bundleEntry.meta.inject().formSource?.mutate, 'function')
  assert.equal(mainEntry.meta.inject().standalone, true)

  // view === 'summary' returns a string without running hooks
  const summary = rowEntry.comp({ view: 'summary', t: (k) => k })
  assert.equal(typeof summary, 'string')
  assert.ok(summary.length > 0)

  // Sidebar order 15 + trailing badge + reactive auto/hide/show toggling
  const sidebarEntry = slots.get('sidebar.panellist::dsh-workflow')
  const trailingEntry = slots.get('sidebar.panellist.trailing::dsh-workflow')
  assert.ok(sidebarEntry && sidebarEntry.meta.order === 15)
  assert.ok(trailingEntry)

  ctx._setNavbar('hide')
  assert.equal(slots.has('sidebar.panellist::dsh-workflow'), false)
  assert.equal(slots.has('sidebar.panellist.trailing::dsh-workflow'), false)

  ctx._setNavbar('show')
  assert.equal(slots.has('sidebar.panellist::dsh-workflow'), true)
  assert.equal(slots.has('sidebar.panellist.trailing::dsh-workflow'), true)

  ctx._setNavbar('auto')
  assert.equal(slots.has('sidebar.panellist::dsh-workflow'), true)
  assert.equal(slots.has('sidebar.panellist.trailing::dsh-workflow'), true)
})

test('plugins.bundle.config renders settings view cleanly with props.form === undefined', () => {
  const fakeReact = createFakeReact()
  const { mod, sandbox } = loadClientModule(fakeReact)
  sandbox.document = {
    createElement: () => ({ dataset: {}, textContent: '', remove: () => {} }),
    head: { append: () => {} },
  }

  const { ctx, slots } = makeCtx()
  mod.apply(ctx)

  const bundleEntry = slots.get('plugins.bundle.config::@aiwayds/dsh-workflow')
  assert.ok(bundleEntry, 'plugins.bundle.config registered')

  const injectedProps = bundleEntry.meta.inject()
  assert.equal(injectedProps.form, undefined)
  assert.equal(injectedProps.standalone, undefined)
  assert.equal(injectedProps.defaultTab, 'settings')
  assert.ok(injectedProps.formSource, 'formSource injected')

  // Render full element tree with per-component isolated hook state
  const renderNode = (node) => {
    if (node == null || typeof node !== 'object') return node
    if (Array.isArray(node)) return node.map(renderNode)
    if (typeof node.type === 'function') {
      const localStates = []
      let localIdx = 0
      const savedUseState = fakeReact.useState
      fakeReact.useState = (init) => {
        const i = localIdx++
        if (!(i in localStates)) localStates[i] = typeof init === 'function' ? init() : init
        return [localStates[i], (v) => { localStates[i] = typeof v === 'function' ? v(localStates[i]) : v }]
      }
      try {
        return renderNode(node.type(node.props))
      } finally {
        fakeReact.useState = savedUseState
      }
    }
    return {
      ...node,
      children: (node.children || []).map(renderNode),
    }
  }

  const findNodes = (node, predicate, out = []) => {
    if (node == null || typeof node !== 'object') return out
    if (Array.isArray(node)) {
      for (const item of node) findNodes(item, predicate, out)
      return out
    }
    if (predicate(node)) out.push(node)
    if (Array.isArray(node.children)) {
      for (const child of node.children) findNodes(child, predicate, out)
    }
    return out
  }

  let tree
  assert.doesNotThrow(() => {
    tree = renderNode(bundleEntry.comp({ ...injectedProps, form: undefined }))
  })

  // Non-standalone root class hides duplicate title and disables nested scroll
  assert.ok(tree.props.className.includes('wf-page-row'))
  assert.ok(!tree.props.className.includes('wf-page-standalone'))

  // Defaults directly to Settings tab
  const [settingsTab] = findNodes(tree, (n) => n.props?.id === 'wf-tab-settings')
  const [workflowsPanel] = findNodes(tree, (n) => n.props?.id === 'wf-panel-workflows')
  const [runsPanel] = findNodes(tree, (n) => n.props?.id === 'wf-panel-runs')
  const [settingsPanel] = findNodes(tree, (n) => n.props?.id === 'wf-panel-settings')
  assert.equal(settingsTab?.props?.['aria-selected'], true)
  assert.equal(workflowsPanel?.props?.hidden, true)
  assert.equal(runsPanel?.props?.hidden, true)
  assert.equal(settingsPanel?.props?.hidden, false)

  // Settings form reads formSource when props.form is undefined and renders editable controls
  const [navbarSelect] = findNodes(tree, (n) => n.props?.id === 'wf-set-navbar')
  assert.ok(navbarSelect, 'navbarEntry select renders writable from formSource')
  assert.equal(navbarSelect.props.value, 'auto')
})

test('lazy optional services bind when present and skip cleanly when absent', () => {
  const fakeReact = createFakeReact()
  const { mod, sandbox } = loadClientModule(fakeReact)
  sandbox.document = {
    createElement: () => ({ dataset: {}, textContent: '', remove: () => {} }),
    head: { append: () => {} },
  }

  let actReg = null
  let rightTabReg = null
  let cmdDec = null
  const { ctx, slots } = makeCtx({
    services: {
      sessionPanelActivities: { register: (def) => { actReg = def; return () => {} } },
      sidebarRightTabs: { register: (def) => { rightTabReg = def; return () => {} } },
      commandUi: { decorate: (def) => { cmdDec = def; return () => {} } },
    },
  })
  mod.apply(ctx)

  assert.ok(actReg && actReg.id === 'dsh-workflow' && actReg.order === 260)
  assert.ok(slots.has('conversation.session.panel.activity.icon::dsh-workflow'))
  assert.ok(rightTabReg && rightTabReg.id === '@aiwayds/dsh-workflow/run' && rightTabReg.kind === 'dsh-workflow-run')
  assert.ok(slots.has('sidebar.right.pane.tab::@aiwayds/dsh-workflow/run'))
  assert.ok(slots.has('sidebar.right.pane.tab.title::@aiwayds/dsh-workflow/run'))
  assert.ok(cmdDec && cmdDec.name === 'wf' && cmdDec.ui.kind === 'popupSelect')
})

test('zh and en dictionaries have identical key sets and RowPage tolerates missing props', () => {
  const fakeReact = createFakeReact()
  const { mod, sandbox } = loadClientModule(fakeReact)
  sandbox.document = {
    createElement: () => ({ dataset: {}, textContent: '', remove: () => {} }),
    head: { append: () => {} },
  }
  const { ctx, slots, dicts } = makeCtx({ noRpc: true })
  mod.apply(ctx)
  const dict = dicts.get('dshWorkflowPanel')
  assert.deepEqual(Object.keys(dict.zh).sort(), Object.keys(dict.en).sort())

  // Missing props / throwing t must not throw
  const rowEntry = slots.get('plugins.row.config::@aiwayds/dsh-workflow#dsh-workflow')
  assert.doesNotThrow(() => rowEntry.comp({}))
  assert.doesNotThrow(() => rowEntry.comp({ t: () => { throw new Error('boom') } }))
})

test('all 3 built-in zero-roster YAML templates in client.js pass loadWorkflow()', async () => {
  const { loadWorkflow } = await import('../lib/loader.js')
  assert.ok(!src.includes("'  - name: topic'"), 'fan-out template uses id, not name')
  assert.ok(!src.includes("'  - name: target'"), 'guarded template uses id, not name')
  const tplMatch = src.match(/var TEMPLATES = \{([\s\S]*?)\n      \}/)
  assert.ok(tplMatch, 'TEMPLATES block exists')
  const templates = vm.runInNewContext(`({${tplMatch[1]}})`)
  for (const key of ['hello-check', 'fan-out-research', 'guarded-action']) {
    assert.equal(typeof templates[key], 'function', `template ${key} exists`)
    const yaml = templates[key](key)
    const { workflow, warnings } = loadWorkflow(yaml, { agentsDir: '/tmp/no-such-roster-dir' })
    assert.equal(workflow.name, key)
    assert.equal(warnings.length, 0)
  }
})
