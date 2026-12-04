import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'

const requireSite = createRequire(new URL('../site/package.json', import.meta.url))
const { chromium } = requireSite('playwright')
let browser, script, styles

before(async () => {
  const result = await build({
    stdin: { contents: "import './src/elements/a-button'; import './src/elements/a-input'", resolveDir: resolve('.') },
    bundle: true,
    write: false,
    outfile: 'button-form.js',
    format: 'iife',
    target: 'es2022',
  })
  script = result.outputFiles.find(file => file.path.endsWith('.js')).text
  styles = result.outputFiles.find(file => file.path.endsWith('.css')).text
  browser = await chromium.launch({ headless: true, channel: process.env.CAPTURE_TEST_BROWSER_CHANNEL || undefined })
})

after(async () => browser?.close())

test('raw Button supplies default accessibility semantics without changing authored roles', async t => {
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.setContent('<a-button id="raw" tabindex="0">Raw action</a-button><a-button id="override" role="switch" aria-checked="false">Toggle action</a-button>')
  await page.addScriptTag({content: script})
  const session = await page.context().newCDPSession(page)
  const role = async name => {
    const tree = await session.send('Accessibility.getFullAXTree')
    return tree.nodes.find(node => !node.ignored && node.name?.value === name)?.role?.value
  }
  assert.equal(await role('Raw action'), 'button')
  assert.equal(await role('Toggle action'), 'switch')
  assert.equal(await page.locator('#raw').getAttribute('role'), null)
  await page.locator('#override').evaluate(element => element.removeAttribute('role'))
  assert.equal(await role('Toggle action'), 'button')
  await page.locator('#override').evaluate(element => {element.role = 'menuitem'})
  assert.equal(await role('Toggle action'), 'menuitem')
  await page.locator('#raw').evaluate(element => {
    window.activations = 0
    element.addEventListener('click', () => window.activations++)
  })
  await page.locator('#raw').focus()
  await page.locator('#raw').press('Enter')
  await page.locator('#raw').press('Space')
  assert.equal(await page.evaluate(() => window.activations), 2)
  assert.equal(await page.locator('#raw').getAttribute('role'), null)
})

test('Button gathers repeated field names without losing values or special keys', async t => {
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.setContent('<form><input name="single" value="one"><input name="many" value="first"><input name="many" value="second"><input name="many" value="third"><input name="__proto__" value="safe"><a-button type="submit"></a-button></form>')
  await page.addScriptTag({ content: script })
  const result = await page.evaluate(() => {
    const form = document.querySelector('form')
    let gathered
    form.addEventListener('submit', event => event.preventDefault())
    form.addEventListener('submitdetailed', event => gathered = event.detail.formData)
    form.querySelector('a-button').click()
    return JSON.stringify(gathered)
  })
  assert.deepEqual(JSON.parse(result), {single:'one',many:['first','second','third'],['__proto__']:'safe'})
})

test('Button uses only HTML forms for explicit and ancestor targets', async t => {
  const page = await browser.newPage()
  t.after(() => page.close())
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setContent(`
    <form id="valid">
      <input name="field" value="original">
      <a-button id="implicit" type="submit"></a-button>
      <a-button id="empty" type="submit" form=""></a-button>
    </form>
    <div id="wrong"></div>
    <a-button id="nonform" type="submit" form="wrong"></a-button>
    <a-button id="missing" type="submit" form="absent"></a-button>
    <a-button id="external" type="submit" form="valid"></a-button>
    <a-button id="reset" type="reset" form="valid"></a-button>
  `)
  await page.addScriptTag({ content: script })
  const result = await page.evaluate(() => {
    const form = document.getElementById('valid')
    const input = form.querySelector('input')
    let submits = 0
    form.addEventListener('submit', event => { event.preventDefault(); submits++ })
    const svgForm = document.createElementNS('http://www.w3.org/2000/svg', 'form')
    svgForm.id = 'svg-form'
    document.body.append(svgForm)
    const svgChild = document.createElement('a-button')
    svgChild.setAttribute('type', 'reset')
    svgForm.append(svgChild)
    const svgSubmit = document.createElement('a-button')
    svgSubmit.setAttribute('type', 'submit')
    svgSubmit.setAttribute('form', 'svg-form')
    document.body.append(svgSubmit)

    for (const id of ['nonform', 'missing', 'empty']) document.getElementById(id).click()
    svgChild.click()
    svgSubmit.click()
    const invalidSubmits = submits
    document.getElementById('external').click()
    document.getElementById('implicit').click()
    input.value = 'changed'
    document.getElementById('reset').click()
    return { invalidSubmits, submits, resetValue: input.value }
  })

  assert.deepEqual(errors, [])
  assert.deepEqual(result, { invalidSubmits: 0, submits: 2, resetValue: 'original' })
})

test('Button submits and resets forms when control names shadow native form properties', async t => {
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.addScriptTag({ content: script })
  const results = await page.evaluate(() => {
    const properties = ['localName', 'namespaceURI', 'noValidate', 'reportValidity', 'requestSubmit',
      'elements', 'dispatchEvent', 'reset']
    return properties.map((property, index) => {
      document.body.innerHTML = `
        <form id="checkout">
          <input ${index % 2 ? 'id' : 'name'}="${property}" value="" required>
          <select multiple name="choices"><option>First</option></select>
          <a-button type="submit" id="inside">Save</a-button>
        </form>
        <a-button type="submit" form="checkout" id="outside">Save externally</a-button>
        <a-button type="reset" form="checkout" id="reset-button">Reset</a-button>
      `
      const form = document.querySelector('form')
      const input = document.querySelector('input')
      const events = []
      form.addEventListener('submit', event => { event.preventDefault(); events.push('submit') })
      form.addEventListener('submitdetailed', event => {
        events.push([event.detail.submitter.attrs.id, event.detail.formData.choices])
      })
      form.addEventListener('reset', () => events.push('reset'))
      document.getElementById('inside').click()
      const invalidEvents = events.splice(0)
      input.value = 'changed'
      document.getElementById('inside').click()
      document.getElementById('outside').click()
      document.getElementById('reset-button').click()
      return { property, shadowed: form[property] === input, invalidEvents, events, value: input.value }
    })
  })
  for (const { property, ...result } of results) {
    assert.deepEqual(result, {
      shadowed: true,
      invalidEvents: [],
      events: ['submit', ['inside', []], 'submit', ['outside', []], 'reset'],
      value: '',
    }, property)
  }
})

test('Button retains array-valued field shapes with zero, one, and multiple entries',async t=>{
  const page=await browser.newPage();t.after(()=>page.close())
  await page.setContent(`<form id="values"><input name="single" value="one"><select multiple name="native"><option value="a" selected>A</option><option value="b">B</option></select><fieldset><a-input button name="custom" form-value='["first"]'></a-input></fieldset><a-button type="submit"></a-button></form><a-input form="values" name="external" form-value='[]'></a-input>`)
  await page.addScriptTag({content:script})
  const gather=()=>page.evaluate(()=>{
    const form=document.querySelector('form');let values
    const handler=event=>values=event.detail.formData
    form.addEventListener('submit',event=>event.preventDefault(),{once:true})
    form.addEventListener('submitdetailed',handler,{once:true})
    form.querySelector('a-button').click()
    return values
  })
  assert.deepEqual(await gather(),{single:'one',native:['a'],custom:['first'],external:[]})
  await page.evaluate(()=>{
    const select=document.querySelector('select');select.options[1].selected=true
    document.querySelector('[name="custom"]').formValue=['first','second']
  })
  assert.deepEqual(await gather(),{single:'one',native:['a','b'],custom:['first','second'],external:[]})
  await page.evaluate(()=>{
    const select=document.querySelector('select');select.selectedIndex=-1
    document.querySelector('[name="custom"]').formValue=[]
  })
  assert.deepEqual(await gather(),{single:'one',native:[],custom:[],external:[]})
  await page.evaluate(()=>{
    document.querySelector('fieldset').disabled=true
    document.querySelector('select').disabled=true
    document.querySelector('[name="external"]').setAttribute('disabled','')
  })
  assert.deepEqual(await gather(),{single:'one'})
})

test('Button blocks native and detailed submission for invalid fields and respects novalidate',async t=>{
  const page=await browser.newPage();t.after(()=>page.close())
  await page.setContent('<form><input name="value" required><a-button type="submit"></a-button></form>')
  await page.addScriptTag({content:script})
  const result=await page.evaluate(()=>{
    const form=document.querySelector('form'),button=form.querySelector('a-button')
    let submits=0,details=0
    form.addEventListener('submit',event=>{event.preventDefault();submits++})
    form.addEventListener('submitdetailed',()=>details++)
    const read=()=>({submits,details})
    button.click();const invalid=read()
    form.noValidate=true;button.click();const bypass=read()
    form.noValidate=false;form.querySelector('input').value='present';button.click()
    return {invalid,bypass,valid:read()}
  })
  assert.deepEqual(result,{invalid:{submits:0,details:0},bypass:{submits:1,details:1},valid:{submits:2,details:2}})
})

test('Button follows fieldset ancestry independently of its form owner', async t => {
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.setContent(`
    <form id="checkout">
      <input name="street">
      <a-button id="length" name="reset" type="button">Internal action</a-button>
    </form>
    <fieldset disabled>
      <legend><a-button id="legend" tabindex="0" type="submit" form="checkout">Legend action</a-button></legend>
      <a-button id="save" tabindex="0" type="submit" form="checkout">Save</a-button>
      <a-button id="explicit" tabindex="0" disabled>Disabled action</a-button>
    </fieldset>
    <a-button id="outside" tabindex="0" type="submit" form="checkout">Outside action</a-button>
  `)
  await page.addScriptTag({ content: script })
  await page.addStyleTag({ content: styles })
  await page.evaluate(() => {
    window.submits = 0
    window.activations = 0
    document.querySelector('#save').addEventListener('click', () => window.activations++)
    document.querySelector('form').addEventListener('submit', event => {
      event.preventDefault()
      window.submits++
    })
  })

  const save = page.locator('#save')
  const active = () => page.evaluate(() => document.activeElement.id)
  const submits = () => page.evaluate(() => window.submits)
  const pointerEvents = () => save.evaluate(element => getComputedStyle(element).pointerEvents)

  const form = page.locator('#checkout')
  assert.deepEqual(await form.evaluate(element => ({
    controls: Array.from(element.elements, control => control.getAttribute('name')),
    length: element.length,
    reset: typeof element.reset,
    namedSave: typeof element['save'],
  })), { controls: ['street'], length: 1, reset: 'function', namedSave: 'undefined' })
  assert.equal(await pointerEvents(), 'none')
  await page.locator('#legend').focus()
  assert.equal(await active(), 'legend')
  await save.evaluate(element => element.focus())
  assert.equal(await active(), 'legend')
  await page.keyboard.press('Tab')
  assert.equal(await active(), 'outside')
  await page.mouse.click(...await save.evaluate(element => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return [x + width / 2, y + height / 2]
  }))
  await save.evaluate(element => {
    element.click()
    for (const key of ['Enter', ' ']) {
      element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      element.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }))
    }
  })
  assert.equal(await submits(), 0)
  assert.equal(await page.evaluate(() => window.activations), 0)
  await page.locator('#legend').click()
  await page.locator('#outside').click()
  assert.equal(await submits(), 2)

  await page.locator('fieldset').evaluate(element => {
    const explicit = element.querySelector('#explicit')
    explicit.tabIndex = 2
    explicit.removeAttribute('tabindex')
    element.disabled = false
  })
  assert.equal(await pointerEvents(), 'auto')
  assert.equal(await save.getAttribute('disabled'), null)
  assert.equal(await page.locator('#explicit').getAttribute('disabled'), '')
  assert.equal(await page.locator('#explicit').getAttribute('tabindex'), null)
  await page.locator('#legend').focus()
  await page.keyboard.press('Tab')
  assert.equal(await active(), 'save')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  await save.click()
  assert.equal(await submits(), 5)
})

test('Button updates when the first legend changes or another fieldset disables it', async t => {
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.setContent(`
    <fieldset id="outer">
      <fieldset id="inner" disabled>
        <legend><a-button id="first" tabindex="2">First</a-button></legend>
        <legend><a-button id="second" tabindex="3">Second</a-button></legend>
      </fieldset>
    </fieldset>
  `)
  await page.addScriptTag({ content: script })
  const first = page.locator('#first')
  const second = page.locator('#second')
  const isDisabled = element => element.evaluate(node => node.matches(':state(fieldset-disabled)'))
  assert.equal(await isDisabled(first), false)
  assert.equal(await isDisabled(second), true)
  await page.locator('#inner').evaluate(element => element.prepend(element.lastElementChild))
  assert.equal(await isDisabled(first), true)
  assert.equal(await second.getAttribute('tabindex'), '3')
  await page.locator('#outer').evaluate(element => { element.disabled = true })
  assert.equal(await isDisabled(second), true)
  await first.evaluate(element => {
    element.tabIndex = 4
    document.body.append(element)
  })
  assert.equal(await isDisabled(first), false)
  assert.equal(await first.getAttribute('tabindex'), '4')
})

function buildReactFixture(contents) {
  const requirePlot = createRequire(new URL('../plot/package.json', import.meta.url))
  return build({
    stdin: { contents, resolveDir: resolve('.') },
    outfile: 'button-react-fixture.js',
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2022',
    jsx: 'automatic',
    jsxImportSource: '@antadesign/anta',
    alias: {
      '@antadesign/anta/jsx-runtime': resolve('src/jsx-runtime.ts'),
      'react-dom/client': requirePlot.resolve('react-dom/client'),
      react: resolve('node_modules/react'),
    },
  })
}

test('Button native renders a styled HTML submitter and preserves native form behavior', async t => {
  const result = await buildReactFixture(`
    import { createElement as h } from 'react'
    import { createRoot } from 'react-dom/client'
    import { Button } from './src/components/Button'
    createRoot(document.querySelector('#mount')).render(h('form', { id: 'native-form' },
      h(Button, { native: true, id: 'action', label: 'Action' }),
      h(Button, { native: true, loading: true, id: 'loading', label: 'Loading' }),
      h('fieldset', { disabled: true },
        h(Button, { native: true, type: 'submit', id: 'publish', label: 'Publish',
          className: 'publish-action', size: 'small', selected: true,
          name: 'intent', value: 'publish', formAction: '/publish' }),
      ),
    ))
  `)

  const page = await browser.newPage()
  t.after(() => page.close())
  await page.setContent('<div id="mount"></div>')
  await page.addScriptTag({ content: script })
  await page.addStyleTag({ content: styles })
  await page.addScriptTag({ content: result.outputFiles.find(file => file.path.endsWith('.js')).text })
  const submit = page.locator('button#publish[data-anta]')
  await submit.waitFor()
  assert.equal(await submit.getAttribute('native'), null)
  assert.equal(await submit.getAttribute('class'), 'publish-action')
  assert.equal(await submit.getAttribute('data-size'), 'small')
  assert.equal(await submit.getAttribute('data-selected'), '')
  assert.equal(await submit.getAttribute('formaction'), '/publish')
  assert.equal(await submit.isDisabled(), true)
  assert.equal(await submit.evaluate(element => getComputedStyle(element).pointerEvents), 'none')
  assert.equal(await page.locator('#action').getAttribute('type'), 'button')
  assert.equal(await page.locator('#loading').isDisabled(), true)

  await page.locator('form').evaluate(form => {
    window.submissions = []
    form.addEventListener('submit', event => {
      event.preventDefault()
      window.submissions.push([event.submitter.id, ...new FormData(form, event.submitter).entries()])
    })
  })
  await page.locator('#action').click()
  assert.deepEqual(await page.evaluate(() => window.submissions), [])
  await page.locator('fieldset').evaluate(element => { element.disabled = false })
  await submit.press('Enter')
  assert.deepEqual(await page.evaluate(() => window.submissions), [['publish', ['intent', 'publish']]])
})

test('External Anta fields submit and reset through their associated form', async t => {
  const result = await buildReactFixture(`
    import { createElement as h, Fragment } from 'react'
    import { createRoot } from 'react-dom/client'
    import { Button, Calendar, Checkbox, InputAutocomplete, InputTime, RadioGroup, Slider, Switch } from './src/index'
    import './src/elements/index'
    const form = 'booking'
    createRoot(document.querySelector('#mount')).render(h(Fragment, null,
      h('form', { id: form }, h(Button, { type: 'submit', label: 'Save' })),
      h(Calendar, { form, name: 'day', defaultValue: '2026-06-12' }),
      h(Checkbox, { form, name: 'confirmed', label: 'Confirmed', defaultChecked: true }),
      h(Switch, { form, name: 'alerts', label: 'Alerts', defaultChecked: true }),
      h(RadioGroup, { form, name: 'delivery', defaultValue: 'daily',
        options: [{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }] }),
      h(Slider, { form, name: 'range', defaultValue: [20, 70] }),
      h(InputTime, { form, name: 'start', defaultValue: '09:30' }),
      h(InputAutocomplete, { form, name: 'city', defaultValue: 'Boston', suggestions: [] }),
    ))
  `)

  const page = await browser.newPage()
  t.after(() => page.close())
  await page.setContent('<div id="mount"></div>')
  await page.addStyleTag({ content: result.outputFiles.find(file => file.path.endsWith('.css')).text })
  await page.addScriptTag({ content: result.outputFiles.find(file => file.path.endsWith('.js')).text })

  const form = page.locator('#booking')
  const entries = () => form.evaluate(element => [...new FormData(element)])
  const defaults = [
    ['day', '2026-06-12'], ['confirmed', 'on'], ['alerts', 'on'], ['delivery', 'daily'],
    ['range', '20'], ['range', '70'], ['start', '09:30'], ['city', 'Boston'],
  ]
  assert.deepEqual(await entries(), defaults)

  await page.locator('a-calendar [data-date="2026-06-13"]').click()
  await page.getByRole('checkbox', { name: 'Confirmed' }).click()
  await page.getByRole('switch', { name: 'Alerts' }).click()
  await page.getByRole('radio', { name: 'Weekly' }).click()
  await page.getByRole('slider').first().press('ArrowRight')
  await page.locator('a-input-time').evaluate(field => { field.value = '10:45' })
  const city = page.getByRole('combobox')
  await city.fill('Providence')
  assert.deepEqual(await entries(), [
    ['day', '2026-06-13'], ['delivery', 'weekly'], ['range', '21'], ['range', '70'],
    ['start', '10:45'], ['city', 'Providence'],
  ])

  await form.evaluate(element => element.reset())
  await page.waitForFunction(() => document.querySelector('a-input[name="city"]').value === 'Boston')
  assert.deepEqual(await entries(), defaults)

  const detailed = await form.evaluate(element => {
    element.addEventListener('submit', event => event.preventDefault(), { once: true })
    let values
    element.addEventListener('submitdetailed', event => { values = event.detail.formData }, { once: true })
    element.querySelector('a-button').click()
    return values
  })
  assert.deepEqual(detailed, {
    day: '2026-06-12', confirmed: 'on', alerts: 'on', delivery: 'daily',
    range: ['20', '70'], start: '09:30', city: 'Boston',
  })
})
