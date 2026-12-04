import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createRequire, Module } from 'node:module'
import { dirname, resolve } from 'node:path'
import { after, before } from 'node:test'
import { build } from 'esbuild'
import { componentEngines, componentTest as test } from './component-tier.mjs'

const requireSite = createRequire(new URL('../site/package.json', import.meta.url))
const requireAstroPreact = createRequire(requireSite.resolve('@astrojs/preact'))
const requirePlot = createRequire(new URL('../plot/package.json', import.meta.url))
const { chromium, firefox, webkit } = requireSite('playwright')
const nodePaths = ['site/node_modules', 'plot/node_modules', 'virtual-scroll/node_modules'].map(path => resolve(path))

const app = `
import React from 'react'
import { Box, Button, Capture, Checkbox, Menu, MenuItem, Switch, configure } from '@antadesign/anta'
import { VirtualScroll } from '@antadesign/virtual-scroll'
import { PlotSurface } from '@antadesign/plot'
const h = React.createElement
const ids = ['checkbox', 'switch', 'item', 'box', 'capture', 'scroll', 'plot', 'worker']
const count = (key, detail) => {
  const events = window.callbacks[key] ??= []
  events.push(detail ?? true)
}
const callbacks = prefix => ({
  checkbox: () => count(prefix + 'checkbox'),
  checkboxChange: () => count(prefix + 'checkboxChange'),
  switch: () => count(prefix + 'switch'),
  switchChange: () => count(prefix + 'switchChange'),
  menu: () => count(prefix + 'menu'),
  width: (_, detail) => count(prefix + 'width', detail.current.width),
  wheel: () => count(prefix + 'wheel'),
  range: (_, detail) => count(prefix + 'range', detail.start),
  position: (_, detail) => count(prefix + 'position', detail.anchorIndex),
  size: () => count(prefix + 'size'),
  plot: event => count(prefix + 'plot', event.detail.current.width),
  transfer: event => count(prefix + 'transfer', event.detail.canvas instanceof OffscreenCanvas),
})
const initial = callbacks('')
const replacement = callbacks('updated-')
const app = (phase, ack) => {
  const cb = phase === 'initial' ? initial : phase === 'updated' ? replacement : {}
  return h(React.Fragment, null,
    h('output', {id: 'phase'}, phase),
    h(Checkbox, {id: 'checkbox', label: 'Checkbox', onStateChange: cb.checkbox, onChange: cb.checkboxChange}),
    h(Switch, {id: 'switch', label: 'Switch', onStateChange: cb.switch, onChange: cb.switchChange}),
    h(Button, {id: 'trigger', label: 'Menu'}),
    h(Menu, {'aria-label': 'Actions'}, h(MenuItem, {id: 'item', label: 'Item', onSelect: cb.menu})),
    h(Box, {id: 'box', observe: 'size', observeOffscreen: true, onMeasureChange: cb.width}, 'Measured'),
    h(Capture, {id: 'capture', wheelCapture: true, wheelActivation: 'hover', wheelModifier: 'any', wheelSettle: {delay: 0}, onWheelInput: cb.wheel}, 'Capture'),
    h(VirtualScroll, {id: 'scroll', count: 200, height: 100, itemMinHeight: 20, maxNonVirtualItems: 20,
      itemHeightFixed: true, renderItem: index => 'Row ' + index, onRangeChange: cb.range,
      onPositionChange: cb.position, onContentSizeChange: cb.size}),
    h(PlotSurface, {id: 'plot', onMeasureChange: cb.plot}, h('span', {id: 'authored'}, 'Plot label')),
    h(PlotSurface, {id: 'worker', canvasOwner: 'worker', onCanvasTransfer: cb.transfer}),
    ack
  )
}
`

const client = `
import '@antadesign/anta/tokens.css'
import '@antadesign/anta/reset.css'
import '@antadesign/anta/elements/a-box'
import '@antadesign/anta/elements/a-button'
import '@antadesign/anta/elements/a-capture'
import '@antadesign/anta/elements/a-checkbox'
import '@antadesign/anta/elements/a-menu'
import '@antadesign/anta/elements/a-menu-item'
import '@antadesign/anta/elements/a-switch'
import '@antadesign/virtual-scroll/elements/a-virtual-scroll'
import '@antadesign/plot/plot.css'

const mount = document.getElementById('app')
const host = id => document.getElementById(id)
const original = [...ids, 'authored'].map(host)
window.callbacks = {}
window.errors = []
window.reusedHosts = () => [...ids, 'authored'].every((id, index) => host(id) === original[index])
window.registerPlot = () => import('@antadesign/plot/elements/a-plot-surface')
window.start = async (mode, hydratingEvents) => {
  if (hydratingEvents) configure(h, React.Fragment, React, {hydratingEvents: true})
  let reactRoot
  await new Promise(resolve => {
    function Ack() {
      React.useLayoutEffect(() => { resolve() }, [])
      return null
    }
    const starting = app('initial', h(Ack))
    if (renderer === 'react') {
      if (mode === 'client') {
        reactRoot = createRoot(mount)
        reactRoot.render(starting)
      } else {
        reactRoot = hydrateRoot(mount, starting, {onRecoverableError: error => errors.push(error.message)})
      }
    } else if (mode === 'client') render(starting, mount)
    else hydrate(starting, mount)
  })
  window.update = phase => renderer === 'react' ? reactRoot.render(app(phase)) : render(app(phase), mount)
}
`

const startup = `
window.nativeStartup = {}
for (const [id, name] of [['box', 'measurechange'], ['scroll', 'rangechange'], ['worker', 'canvastransfer']]) {
  document.addEventListener(name, event => {
    if (event.target.id === id) nativeStartup[id] = (nativeStartup[id] ?? 0) + 1
  }, true)
}
`

const assets = new Map()
const serverRenderers = new Map()
const browsers = new Map()
let server, origin

before(async () => {
  for (const renderer of ['react', 'preact']) {
    const react = renderer === 'react'
    const alias = react
      ? {'react-dom/client': requirePlot.resolve('react-dom/client'), 'react-dom/server': requirePlot.resolve('react-dom/server')}
      : {react: 'preact/compat', 'preact-render-to-string': resolve(dirname(requireAstroPreact.resolve('preact-render-to-string')), 'index.mjs')}
    const options = { alias, bundle: true, write: false, nodePaths, target: 'es2022',
      define: { 'process.env.NODE_ENV': '"production"' } }
    const ssr = react
      ? "import {renderToString} from 'react-dom/server'"
      : "import renderToString from 'preact-render-to-string'"
    const output = await build({
      ...options, platform: 'node', format: 'cjs',
      stdin: { contents: `${app}\n${ssr}\nexport const html = renderToString(app('initial'))`, resolveDir: process.cwd() },
    })
    const compiled = new Module(resolve(`event-${renderer}-server.cjs`))
    compiled._compile(output.outputFiles[0].text, compiled.id)
    serverRenderers.set(renderer, compiled.exports.html)
    const rendererImports = react
      ? "import {createRoot, hydrateRoot} from 'react-dom/client'; const render = undefined, hydrate = undefined"
      : "import {render, hydrate} from 'preact'; const createRoot = undefined, hydrateRoot = undefined"
    const browser = await build({
      ...options, platform: 'browser', format: 'esm', outfile: `${renderer}.js`,
      stdin: { contents: `${app}\n${rendererImports}\nconst renderer = "${renderer}"\n${client}`, resolveDir: process.cwd() },
    })
    for (const file of browser.outputFiles) assets.set('/' + file.path.split('/').at(-1), file.contents)
  }

  server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    const asset = assets.get(url.pathname)
    if (asset) {
      res.setHeader('Content-Type', url.pathname.endsWith('.js') ? 'text/javascript' : 'text/css')
      return res.end(asset)
    }
    const renderer = url.searchParams.get('renderer')
    if (!serverRenderers.has(renderer)) { res.statusCode = 404; return res.end() }
    const markup = url.searchParams.get('mode') === 'client' ? '' : serverRenderers.get(renderer)
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(`<!doctype html><link rel="stylesheet" href="/${renderer}.css"><style>
      main {display:grid;gap:8px;width:320px}
      #box, #capture, #plot, #worker {display:block;width:160px;height:36px}
      #scroll {width:240px}
      </style><main id="app">${markup}</main><script>${startup}</script><script type="module" src="/${renderer}.js"></script>`)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await Promise.all([...browsers.values()].map(browser => browser.close()))
  if (server) await new Promise(resolve => server.close(resolve))
})

async function openFixture(t, engine, renderer, mode) {
  let browser = browsers.get(engine)
  if (!browser) {
    const channel = engine === chromium ? process.env.CAPTURE_TEST_BROWSER_CHANNEL : undefined
    browser = await engine.launch({ channel })
    browsers.set(engine, browser)
  }
  const page = await browser.newPage()
  t.after(() => page.close())
  page.setDefaultTimeout(7000)
  const failures = []
  page.on('pageerror', error => failures.push(error.message))
  await page.goto(origin + '/?' + new URLSearchParams({renderer, mode}))
  await page.waitForFunction(() => window.start)
  return {page, failures}
}

async function interact(page, prefix = '') {
  await page.locator('#checkbox').click()
  await page.locator('#switch').click()
  await page.locator('#trigger').click()
  await page.locator('#item').click()
  await page.locator('#capture').hover()
  await page.mouse.wheel(0, 50)
  await page.waitForFunction(prefix => ['checkbox', 'checkboxChange', 'switch', 'switchChange', 'menu', 'wheel']
    .every(key => callbacks[prefix + key]?.length === 1), prefix)
}

for (const engine of componentEngines([chromium, firefox, webkit])) {
  for (const plotOrder of ['early', 'late']) {
    const tier = plotOrder === 'early' ? 'fast' : 'slow'
    test(`${engine.name()} attaches native callbacks after React hydration with ${plotOrder} PlotSurface registration`, {tier}, async t => {
      const {page, failures} = await openFixture(t, engine, 'react', 'hydrate')
      if (plotOrder === 'early') {
        await page.evaluate(() => registerPlot())
        assert.equal(await page.locator('#plot canvas').count(), 0)
        assert.equal(await page.locator('#worker canvas').count(), 0)
      }

      // Allow both elements to publish before any renderer listener exists.
      await page.waitForFunction(() => nativeStartup.box && nativeStartup.scroll)
      assert.deepEqual(await page.evaluate(() => callbacks), {})
      assert.equal(await page.evaluate(() => nativeStartup.worker), undefined)
      await page.evaluate(() => start('hydrate', true))
      if (plotOrder === 'late') await page.evaluate(() => registerPlot())
      assert.equal(await page.evaluate(() => reusedHosts()), true)
      await page.waitForFunction(() => callbacks.width?.at(-1) === 160 && callbacks.range?.at(-1) === 0
        && callbacks.size?.length && callbacks.position?.length && callbacks.plot?.at(-1) === 160
        && callbacks.transfer?.length === 1)
      assert.deepEqual(await page.evaluate(() => callbacks.transfer), [true])

      await interact(page)
      await page.locator('#scroll').focus()
      await page.keyboard.press('End')
      await page.waitForFunction(() => document.querySelector('#scroll [data-index="199"]'))
      assert.ok(await page.evaluate(() => callbacks.range.at(-1) > 0))

      await page.evaluate(() => update('updated'))
      await page.waitForFunction(() => document.querySelector('#phase').textContent === 'updated')
      await interact(page, 'updated-')
      assert.deepEqual(await page.evaluate(() => ['checkbox', 'checkboxChange', 'switch', 'switchChange', 'menu', 'wheel']
        .map(key => callbacks[key]?.length)), [1, 1, 1, 1, 1, 1])
      await page.locator('#box').evaluate(node => { node.style.width = '180px' })
      await page.waitForFunction(() => callbacks['updated-width']?.at(-1) === 180)
      const counts = await page.evaluate(() => Object.fromEntries(Object.entries(callbacks)
        .filter(([key]) => /checkbox|switch|menu|width|transfer/i.test(key)).map(([key, events]) => [key, events.length])))

      await page.evaluate(() => update('removed'))
      await page.waitForFunction(() => document.querySelector('#phase').textContent === 'removed')
      await page.locator('#checkbox').click()
      await page.locator('#switch').click()
      await page.locator('#trigger').click()
      await page.locator('#item').click()
      const beforeResize = await page.evaluate(() => nativeStartup.box)
      await page.locator('#box').evaluate(node => { node.style.width = '200px' })
      await page.waitForFunction(before => nativeStartup.box > before, beforeResize)
      const final = await page.evaluate(() => ({
        counts: Object.fromEntries(Object.entries(callbacks)
          .filter(([key]) => /checkbox|switch|menu|width|transfer/i.test(key)).map(([key, events]) => [key, events.length])),
        transfers: nativeStartup.worker, reused: reusedHosts(), errors,
      }))
      assert.deepEqual(final, {counts, transfers: 1, reused: true, errors: []})
      assert.deepEqual(failures, [])
    })
  }

  for (const [renderer, mode] of [['react', 'client'], ['preact', 'hydrate']]) {
    test(`${engine.name()} preserves direct callbacks for ${renderer} ${mode}`, async t => {
      const {page, failures} = await openFixture(t, engine, renderer, mode)
      await page.evaluate(() => registerPlot())
      await page.evaluate(mode => start(mode, false), mode)
      await page.waitForFunction(() => callbacks.transfer?.length === 1)
      assert.deepEqual(await page.evaluate(() => callbacks.transfer), [true])
      await interact(page)
      if (mode === 'hydrate') assert.equal(await page.evaluate(() => reusedHosts()), true)
      assert.deepEqual(await page.evaluate(() => errors), [])
      assert.deepEqual(failures, [])
    })
  }
}
