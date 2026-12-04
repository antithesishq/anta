import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { Module } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'

let runtime
before(async () => {
  const result = await build({
    stdin: {
      contents: `export * from './src/jsx-runtime';
        export { useNativeEventProps } from './src/native-event-props';
        export { Dialog } from './src/components/Dialog';
        export { Menu } from './src/components/Menu';
        export { Input } from './src/components/Input';
        export { InputTime } from './src/components/InputTime';
        export { InputDate } from './src/components/InputDate';
        export { Banner } from './src/components/Banner';
        export { Expander } from './src/components/Expander';
        export { Text } from './src/components/Text';
        export { Button } from './src/components/Button';
        export { ButtonCopy } from './src/components/ButtonCopy';
        export { MenuItemCopy } from './src/components/MenuItemCopy';
        export { useCopyElementProps } from './src/components/copy-props';
        export { Inspector } from './src/components/Inspector';
        export { Tree } from './src/components/Tree';`,
      resolveDir: process.cwd(),
    },
    bundle: true, write: false, platform: 'node', format: 'cjs',
    jsx: 'automatic', jsxImportSource: '@antadesign/anta',
    alias: { '@antadesign/anta/jsx-runtime': resolve('src/jsx-runtime.ts') },
  })
  const compiled = new Module(resolve('tests/native-event-props.fixture.cjs'))
  compiled._compile(result.outputFiles[0].text, compiled.id)
  runtime = compiled.exports
})

// A worker renderer keeps event functions in its projection for the UI bridge.
const h = (type, props, ...children) => {
  const attributes = { ...props, ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) }
  return typeof type === 'function' ? type(attributes) : { type, props: attributes }
}
const event = detail => ({ target: 'field', currentTarget: 'field', detail })

for (const browserShim of [false, true]) test(`Copy presets support state/memo-only runtimes (window shim: ${browserShim})`, () => {
  if (browserShim) globalThis.window = {}
  try {
    runtime.configure(h, undefined, {useState: initial => [initial, () => {}], useMemo: factory => factory()})
    assert.equal(runtime.ButtonCopy({copy:'Value',label:'Copy'}).type, 'a-button')
    assert.equal(runtime.MenuItemCopy({copy:'Value',label:'Copy'}).type, 'a-menu-item')
  } finally { if (browserShim) delete globalThis.window }
})

for (const browserShim of [false, true]) test(`Tree and Inspector render without lifecycle hooks (window shim: ${browserShim})`, () => {
  if (browserShim) globalThis.window = {}
  try {
    let id = 0
    runtime.configure(h, undefined, {
      useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
      useMemo: factory => factory(), useRef: current => ({ current }), useId: () => `id${++id}`,
    })
    const cycle = { name: 'run' }
    cycle.self = cycle
    assert.equal(runtime.Inspector({ value: 1, 'aria-label': 'One' }).type, 'a-inspector')
    assert.equal(runtime.Inspector({ value: cycle, searchable: true, 'aria-label': 'Run' }).type, 'a-inspector')
    assert.equal(runtime.Tree({ items: [{ id: 'a', label: 'A', children: [] }], 'aria-label': 'Files' }).type, 'a-tree')
  } finally { if (browserShim) delete globalThis.window }
})

test('Copy server projections do not invoke a configured layout effect', () => {
  runtime.configure(h, undefined, {
    useState: initial => [initial, () => {}], useMemo: factory => factory(),
    useLayoutEffect: () => {throw new Error('Server invoked layout effect')},
  })
  assert.equal(runtime.ButtonCopy({copy:'Value',label:'Copy'}).type, 'a-button')
  assert.equal(runtime.MenuItemCopy({copy:'Value',label:'Copy'}).type, 'a-menu-item')
})

test('Button projections retain explicit roles for DOM-based queries and authored overrides', () => {
  runtime.configure(h, Symbol.for('fragment'), {})
  const button = runtime.Button({label: 'Save'})
  assert.equal(button.type, 'a-button')
  assert.equal(button.props.role, 'button')
  assert.equal(button.props.tabIndex, 0)
  assert.equal(runtime.Button({label: 'Save', role: 'gridcell'}).props.role, 'gridcell')
  const anchor = runtime.Button({label: 'Read docs', href: '/docs'})
  assert.equal(anchor.type, 'a')
  assert.equal(anchor.props.role, 'button')
  assert.equal(runtime.Button({label: 'Read docs', href: '/docs', role: 'link'}).props.role, 'link')
})

test('worker Input projection forwards edits and clear callbacks without lifecycle hooks', () => {
  runtime.configure(h, Symbol.for('fragment'), {})
  let value, canceled = false
  const field = runtime.Input({
    label: 'Draft',
    onValueChange: (_, attrs) => { value = attrs },
    onClearClick: e => e.preventDefault(),
  })
  assert.equal(field.type, 'a-input')
  field.props.oninput({ target: { value: 'Updated', name: 'draft', validity: { valid: true } } })
  assert.deepEqual(value, { value: 'Updated', name: 'draft', empty: false, valid: true, validationMessage: '' })
  field.props.onclearclick({ preventDefault: () => { canceled = true } })
  assert.equal(canceled, true)
})

test('worker InputDate time commits accept raw and renderer-wrapped change events only', () => {
  runtime.configure(h, Symbol.for('fragment'), {
    useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
    useMemo: factory => factory(),
  })
  const nodes = tree => Array.isArray(tree) ? tree.flatMap(nodes) : tree && typeof tree === 'object'
    ? [tree, ...nodes(tree.props?.children)] : []
  for (const wrapped of [false, true]) {
    const changes = []
    const tree = runtime.InputDate({time:true,value:'2026-06-15T09:00',locale:'en-US',onValueChange:value=>changes.push(value)})
    const time = nodes(tree).find(node=>node.type==='a-input-time').props
    const target = {value:'11:30'}
    const event = type => {
      const native = {type,target,currentTarget:target}
      return wrapped ? {...native,nativeEvent:native} : native
    }
    time.oninput(event('input'))
    assert.deepEqual(changes, [])
    time.onchange(event('change'))
    assert.deepEqual(changes, ['2026-06-15T11:30'])
    target.value = ''
    time.onchange(event('change'))
    assert.deepEqual(changes, ['2026-06-15T11:30', '2026-06-15'])
  }
})

test('worker Banner and Expander expose their callbacks in the first projection', () => {
  runtime.configure(h, Symbol.for('fragment'), {})
  let dismissed = 0, request
  const banner = runtime.Banner({ message: 'Saved', onDismiss: () => dismissed++ })
  banner.props.onstatechange(event({ next: 'closed', prev: 'open' }))
  assert.equal(dismissed, 1)
  banner.props.onstatechange({ target: 'child', currentTarget: 'field', detail: { next: 'closed' } })
  assert.equal(dismissed, 1)
  const expander = runtime.Expander({ title: 'Details', onStateChange: (e, detail) => { request = detail; e.preventDefault() } })
  let canceled = false
  expander.props.onstatechange({ ...event({ next: 'open', prev: 'closed' }), preventDefault: () => { canceled = true } })
  assert.deepEqual(request, { next: true, prev: false })
  assert.equal(canceled, true)
})

test('worker expandable Text can subscribe without running a layout effect', () => {
  let presentation
  runtime.configure(h, Symbol.for('fragment'), {
    useState: initial => [initial, next => { presentation = typeof next === 'function' ? next(initial) : next }],
    useMemo: factory => factory(),
  })
  const text = runtime.Text({ truncate: 2, expandable: true, expandableInert: true, children: 'Long content' })
  assert.equal(text.type, 'a-text')
  text.props.ontextpresentationchange(event({ expanded: true, overflowing: true }))
  assert.deepEqual(presentation, { expanded: true, overflowing: true })
})

test('configure replaces the hooks object and reports missing hooks without retaining previous ones', () => {
  runtime.configure(h, undefined, { useId: () => 'first', useState: initial => [initial, () => {}] })
  assert.equal(runtime.useId(), 'first')
  const hooks = { useState: initial => [initial, () => {}] }
  runtime.configure(h, undefined, hooks)
  assert.equal(runtime.useState('second')[0], 'second')
  assert.throws(() => runtime.useId(), /configured renderer is missing useId/)
  assert.throws(() => runtime.useLayoutEffect(() => {}), /configured renderer is missing useLayoutEffect/)
})

test('browser Input reports the missing configured effect instead of invoking React hooks', () => {
  runtime.configure(h, undefined, { useState: initial => [initial, () => {}] }, { hydratingEvents: true })
  globalThis.window = {}
  try {
    assert.throws(() => runtime.Input({ label: 'Name' }), /configured renderer is missing useLayoutEffect/)
  } finally {
    delete globalThis.window
  }
})

test('direct mode forwards browser-like projections without listener hooks', () => {
  globalThis.window = {}
  try {
    const unexpectedHook = () => { throw new Error('Direct event props must not use listener hooks') }
    runtime.configure(h, undefined, { useState: unexpectedHook, useLayoutEffect: unexpectedHook }, { hydratingEvents: false })
    let value, dismissed = false, expanded = false
    const input = runtime.Input({ label: 'Draft', onInput: e => { value = e.target.value } })
    input.props.oninput({ target: { value: 'Immediate' } })
    assert.equal(value, 'Immediate')
    runtime.Banner({ message: 'Saved', onDismiss: () => { dismissed = true } }).props.onstatechange(event({ next: 'closed' }))
    runtime.Expander({ title: 'Details', onStateChange: (_, attrs) => { expanded = attrs.next } }).props.onstatechange(event({ next: 'open', prev: 'closed' }))
    assert.equal(dismissed, true)
    assert.equal(expanded, true)

    let stateCalls = 0, presentation
    runtime.configure(h, undefined, {
      useState: initial => { stateCalls++; return [initial, next => { presentation = next(initial) }] },
      useMemo: factory => factory(),
      useLayoutEffect: unexpectedHook,
    }, { hydratingEvents: false })
    const text = runtime.Text({ truncate: 1, expandable: true, children: 'Long content' })
    text.props.ontextpresentationchange(event({ expanded: true, overflowing: true }))
    assert.equal(stateCalls, 1, 'Only Text presentation state remains')
    assert.deepEqual(presentation, { expanded: true, overflowing: true })
  } finally {
    delete globalThis.window
  }
})

test('omitting renderer options restores immediate browser forwarding', () => {
  globalThis.window = {}
  try {
    runtime.configure(h, undefined, {useState: initial => [initial, () => {}]}, {hydratingEvents: true})
    assert.throws(() => runtime.Input({ label: 'Name' }), /configured renderer is missing useLayoutEffect/)
    runtime.configure(h, undefined, {})
    assert.equal(runtime.hydratingEventsEnabled(), false)
    assert.equal(runtime.Input({ label: 'Name' }).type, 'a-input')
  } finally {
    delete globalThis.window
  }
})

for (const option of [undefined, false, true]) test(`hydratingEvents=${option} selects browser listener work only when enabled`, () => {
  globalThis.window = {}
  try {
    let stateCalls=0,effectCalls=0
    runtime.configure(h, undefined, {
      useState: initial => {stateCalls++;return [initial,()=>{}]},
      useLayoutEffect: () => {effectCalls++},
    }, option === undefined ? {} : {hydratingEvents: option})
    const field=runtime.Input({onInput:()=>{}})
    assert.equal(typeof field.props.oninput, option === true ? 'undefined' : 'function')
    assert.equal(stateCalls,option === true ? 1 : 0)
    assert.equal(effectCalls,option === true ? 1 : 0)
  } finally {delete globalThis.window}
})

test('server rendering skips listener hooks even when hydratingEvents is enabled', () => {
  const unexpected=()=>{throw new Error('Server projection ran listener hooks')}
  runtime.configure(h, undefined, {useState:unexpected,useLayoutEffect:unexpected}, {hydratingEvents:true})
  assert.equal(typeof runtime.Input({onInput:()=>{}}).props.oninput,'function')
})

for (const hydratingEvents of [false, true]) {
test(`Preact without React aliases supports hydratingEvents=${hydratingEvents}`, async t => {
  const { createRequire } = await import('node:module')
  const requireSite = createRequire(new URL('../site/package.json', import.meta.url))
  const { chromium } = requireSite('playwright')
  const result = await build({
    stdin: {
      contents: `
        import { h, Fragment, render } from 'preact'
        import * as hooks from 'preact/hooks'
        import { configure } from './src/jsx-runtime'
        import { Input } from './src/components/Input'
        import { Banner } from './src/components/Banner'
        import { Expander } from './src/components/Expander'
        import { Text } from './src/components/Text'
        import './src/tokens.css'
        import './src/reset.css'
        import './src/elements/a-input'
        import './src/elements/a-banner'
        import './src/elements/a-expander'
        import './src/elements/a-text'
        import './src/elements/a-button'
        import './src/elements/a-icon'
        configure(h, Fragment, {
          ...hooks,
          useLayoutEffect: (...args) => {
            if (!${hydratingEvents}) throw new Error('Direct mode ran a listener effect')
            return hooks.useLayoutEffect(...args)
          },
        }, { hydratingEvents: ${hydratingEvents} })
        window.reports = []
        window.show = version => render(<>
          <Input label="Draft" defaultValue="Original" clearable
            onValueChange={(_, attrs) => reports.push([version, attrs.value])} />
          <Banner message="Saved" onDismiss={() => reports.push(['dismiss'])} />
          <Expander title="Details" onStateChange={(_, attrs) => reports.push(['expand', attrs.next])}>Details content</Expander>
          <Text truncate={1} expandable expandableInert style={{width:'100px'}}>{'Long content '.repeat(30)}</Text>
        </>, document.getElementById('mount'))
        show('first')
      `,
      resolveDir: process.cwd(), loader: 'tsx',
    },
    bundle: true, write: false, outfile: 'fixture.js', format: 'esm',
    jsx: 'automatic', jsxImportSource: '@antadesign/anta',
    alias: { '@antadesign/anta/jsx-runtime': resolve('src/jsx-runtime.ts') },
    nodePaths: [resolve('site/node_modules')],
  })
  const browser = await chromium.launch({ headless: true, channel: process.env.CAPTURE_TEST_BROWSER_CHANNEL || undefined })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const assets = new Map(result.outputFiles.map(file => [file.path.endsWith('.css') ? '/fixture.css' : '/fixture.js', file.text]))
  await page.route('http://native-events.test/**', route => {
    const path = new URL(route.request().url()).pathname
    route.fulfill({ contentType: path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'text/html',
      body: assets.get(path) ?? '<!doctype html><link rel="stylesheet" href="/fixture.css"><main id="mount"></main><script type="module" src="/fixture.js"></script>' })
  })
  await page.goto('http://native-events.test/')
  const input = page.locator('a-input').locator('[part="input"]')
  await input.fill('Edited')
  await page.waitForFunction(() => reports.some(entry => entry[0] === 'first' && entry[1] === 'Edited'))
  await page.locator('a-input').evaluate(el => { window.originalField = el })
  await page.evaluate(() => show('second'))
  assert.equal(await page.locator('a-input').evaluate(el => el === originalField), true)
  assert.equal(await input.inputValue(), 'Edited')
  await page.locator('a-input [slot="clear"] a-button').click()
  await page.waitForFunction(() => reports.some(entry => entry[0] === 'second' && entry[1] === ''))
  await page.locator('a-banner-close a-button').click()
  await page.waitForFunction(() => reports.some(entry => entry[0] === 'dismiss'))
  await page.locator('a-expander').getByRole('button', { name: 'Details', exact: true }).click()
  await page.waitForFunction(() => reports.some(entry => entry[0] === 'expand' && entry[1] === true))
  await page.waitForFunction(() => document.querySelector('a-text-content')?.inert)
  await page.locator('a-text > a-button').click()
  await page.waitForFunction(() => !document.querySelector('a-text-content').inert)
  assert.deepEqual(errors, [])
})
}

for (const hydratingEvents of [false, true]) test(`InputTime worker and browser projection uses shared hydratingEvents=${hydratingEvents}`, () => {
  let calls = 0
  runtime.configure(h, undefined, {
    useState: initial => { calls++; return [initial, () => {}] }, useLayoutEffect: () => {},
  }, { hydratingEvents })
  const props = { onValueChange: () => {}, onClearClick: () => {} }
  assert.equal(typeof runtime.InputTime(props).props.oninput, 'function')
  assert.equal(calls, 0, 'Server/worker forwarding never needs hooks')
  globalThis.window = {}
  try {
    const field = runtime.InputTime(props)
    assert.equal(typeof field.props.onclearclick, hydratingEvents ? 'undefined' : 'function')
    assert.equal(calls, hydratingEvents ? 1 : 0)
  } finally { delete globalThis.window }
})

test('worker copy props forward own request/result callbacks immediately, including a window shim', () => {
  for (const shim of [false, true]) {
    if (shim) globalThis.window = {}
    try {
      runtime.configure(h, undefined, {})
      let requested = 0, copied
      const props = runtime.useCopyElementProps({copy:'Value',onCopyRequest:()=>requested++,onCopied:ok=>{copied=ok}})
      props.oncopyrequest(event())
      props.oncopydone(event({ok:true}))
      assert.equal(requested,1)
      assert.equal(copied,true)
      props.oncopyrequest({target:'child',currentTarget:'copy'})
      props.oncopydone({target:'child',currentTarget:'copy',detail:{ok:false}})
      assert.equal(requested,1)
      assert.equal(copied,true)
    } finally { if (shim) delete globalThis.window }
  }
})

for (const shim of [false, true]) test(`Menu worker subscriptions are immediate without hooks (window shim: ${shim})`, () => {
  if (shim) globalThis.window = {}
  try {
    runtime.configure(h, undefined, {})
    let state, active
    const menu = runtime.Menu({onStateChange: (_, detail) => {state = detail}, onactivedescendant: e => {active = e.detail.id}})
    menu.props.onstatechange(event({next:'open',prev:'closed'}))
    menu.props.onactivedescendant(event({id:'option'}))
    assert.deepEqual(state, {next:true,prev:false})
    assert.equal(active,'option')
    menu.props.onstatechange({target:'child',currentTarget:'menu',detail:{next:'closed',prev:'open'}})
    assert.deepEqual(state, {next:true,prev:false})
  } finally { if (shim) delete globalThis.window }
})

for (const shim of [false, true]) test(`Dialog forwards worker requests immediately (window shim: ${shim})`, () => {
  if (shim) globalThis.window = {}
  try {
    runtime.configure(h, undefined, {})
    let detail, prevented = false
    const dialog = runtime.Dialog({onStateChange:(e,d)=>{detail=d;e.preventDefault()}})
    dialog.props.onstatechange({...event({next:'closed',prev:'open'}),preventDefault:()=>{prevented=true}})
    assert.deepEqual(detail,{next:false,prev:true})
    assert.equal(prevented,true)
    detail=undefined
    dialog.props.onstatechange({target:'child',currentTarget:'dialog',detail:{next:'closed',prev:'open'}})
    assert.equal(detail,undefined)
  } finally {if(shim)delete globalThis.window}
})

for (const shim of [false, true]) test(`workers project mount attributes without browser hooks (window shim ${shim})`, () => {
  if (shim) globalThis.window = {}
  try {
    runtime.configure(h, undefined, {})
    const oncanvastransfer = () => {}
    assert.deepEqual(runtime.useNativeEventProps({oncanvastransfer}, {afterMount: {'data-anta-plot-mount': 'ready'}}), {
      oncanvastransfer,
      'data-anta-plot-mount': 'ready',
    })
    assert.deepEqual(runtime.useNativeEventProps({oncanvastransfer}, {afterHydration: {'data-anta-observation-ready': ''}}), {
      oncanvastransfer,
    })
  } finally {
    if (shim) delete globalThis.window
  }
})
