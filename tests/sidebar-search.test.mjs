import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'

const requireSite = createRequire(new URL('../site/package.json', import.meta.url))
const { chromium } = requireSite('playwright')
let browser, script, css

before(async () => {
  const result = await build({
    stdin: {
      contents: `
        import { h, render } from 'preact'
        import { configure } from './src/jsx-runtime'
        import SidebarSearch from './site/src/components/SidebarSearch'
        import './src/elements/a-input'
        import './src/elements/a-tooltip'
        configure(h)
        render(h(SidebarSearch), document.body)
        window.initialShortcut = document.querySelector('a-input > a-tooltip').textContent
      `,
      resolveDir: process.cwd(),
    },
    bundle: true, write: false, outfile: 'search.js', format: 'iife', target: 'es2022',
    jsx: 'automatic', jsxImportSource: '@antadesign/anta',
    nodePaths: [resolve('site/node_modules')],
    alias: {
      '@antadesign/anta': resolve('src/index.ts'),
      '@antadesign/anta/jsx-runtime': resolve('src/jsx-runtime.ts'),
      react: requireSite.resolve('preact/compat'),
    },
  })
  script = result.outputFiles.find(file => file.path.endsWith('.js')).text
  css = result.outputFiles.find(file => file.path.endsWith('.css')).text
  browser = await chromium.launch({ headless: true, channel: process.env.CAPTURE_TEST_BROWSER_CHANNEL || undefined })
})

after(async () => browser?.close())

test('search shortcut tooltip uses the platform modifier', async t => {
  for (const [platform, legacy, userAgent, expected] of [
    ['macOS', 'MacIntel', '', '⌘+K or /'],
    [null, 'MacIntel', '', '⌘+K or /'],
    ['Windows', 'Win32', '', 'Ctrl+K or /'],
    ['Linux', 'Linux x86_64', '', 'Ctrl+K or /'],
    [null, 'Linux x86_64', '', 'Ctrl+K or /'],
    [null, 'iPad', '', '⌘+K or /'],
    [null, '', 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', '⌘+K or /'],
  ]) {
    const context = await browser.newContext()
    t.after(() => context.close())
    const page = await context.newPage()
    await page.evaluate(({ platform, legacy, userAgent }) => {
      Object.defineProperties(navigator, {
        userAgentData: { value: platform ? { platform } : undefined },
        platform: { value: legacy },
        userAgent: { value: userAgent },
      })
    }, { platform, legacy, userAgent })
    await page.addScriptTag({ content: script })
    assert.equal(await page.evaluate(() => initialShortcut), '/', 'No guessed Ctrl label before platform detection')
    await page.waitForFunction(expected => document.querySelector('a-input > a-tooltip')?.textContent === expected, expected)
    assert.equal(await page.locator('a-input > [slot="trailing"]').count(), 0)
  }
})

test('the search trigger stays tertiary and dismisses its tooltip when the dialog opens', async t => {
  const context = await browser.newContext()
  t.after(() => context.close())
  const page = await context.newPage()
  await page.addScriptTag({ content: script })
  const input = page.locator('[data-sidebar-search-input]')
  const tooltip = input.locator('a-tooltip')
  await page.waitForFunction(() => document.querySelector('a-input > a-tooltip')?.textContent !== '/')
  await input.evaluate(element => { element.value = 'button' })
  for (const open of [true, false]) {
    await page.evaluate(open => document.dispatchEvent(new CustomEvent('anta-search-state', { detail: { open } })), open)
    await tooltip.waitFor({ state: open ? 'detached' : 'attached' })
    assert.equal(await input.locator('button[part="input"]').getAttribute('aria-expanded'), String(open))
    assert.equal(await input.getAttribute('priority'), 'tertiary')
    assert.equal(await input.evaluate(element => element.value), 'button')
  }
})

test('the shortcut tooltip opens on hover and focus without intercepting a click on the search trigger', async t => {
  const context = await browser.newContext()
  t.after(() => context.close())
  const page = await context.newPage()
  page.setDefaultTimeout(5_000)
  await page.addStyleTag({ content: css })
  await page.addScriptTag({ content: script })
  await page.evaluate(() => {
    window.searchClicks = 0
    document.addEventListener('click', event => {
      if (event.target.closest('[data-search-trigger]')) window.searchClicks++
    })
  })
  const input = page.locator('[data-sidebar-search-input]')
  const tooltip = input.locator('a-tooltip')
  const popover = tooltip.locator(':popover-open')
  assert.equal(await tooltip.getAttribute('delay'), '0')
  assert.equal(await tooltip.getAttribute('follow'), '')
  await page.keyboard.press('Tab')
  await popover.waitFor({ state: 'visible' })
  await input.locator('button[part="input"]').blur()
  await popover.waitFor({ state: 'hidden' })
  await input.hover({ position: { x: 32, y: 12 } })
  await popover.waitFor({ state: 'visible' })
  const start = await popover.boundingBox()
  await input.hover({ position: { x: 96, y: 12 } })
  const end = await popover.boundingBox()
  assert.ok(end.x > start.x)
  await input.click()
  assert.equal(await page.evaluate(() => window.searchClicks), 1)
  assert.equal(await page.evaluate(() => document.activeElement.localName), 'body')
})
