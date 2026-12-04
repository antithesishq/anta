import assert from 'node:assert/strict'
import { after, before } from 'node:test'
import { componentTest as test } from './component-tier.mjs'
import { engines, startForm, stopForm, formPage, servedFormPage } from './form-harness.mjs'

before(startForm)
after(stopForm)

// An Input ahead of a Checkbox: Firefox files both under one position in the form.
const FIELDS = `<form id="plain" action="javascript:void(0)">
  <a-input name="image"></a-input>
  <a-checkbox name="setup" role="checkbox" tabindex="0"></a-checkbox>
</form>`
// Every field that saves form state, in the reverse of the order Anta defines
// them, so that in Firefox all seven are filed under position 0.
const EVERY_FIELD = `<form id="plain" action="javascript:void(0)">
  <a-radio-group name="faults" default-state="all" role="radiogroup">
    <a-radio value="all" role="radio" tabindex="0">All</a-radio>
    <a-radio value="none" role="radio" tabindex="-1">None</a-radio>
  </a-radio-group>
  <a-calendar name="day" default-state="2026-12-10"></a-calendar>
  <a-input-time name="time" defaultvalue="09:00"></a-input-time>
  <a-slider name="workers" default-value="4" tabindex="0"></a-slider>
  <a-input name="image"></a-input>
  <a-switch name="email" role="switch" tabindex="0"></a-switch>
  <a-checkbox name="setup" role="checkbox" tabindex="0"></a-checkbox>
</form>`
// The mark a field puts ahead of the state it saves: tag, the name's length, name.
const mark = (tag, name) => `${tag}\u001f${name.length}\u001f${name}\u001f`
const upgraded = page => page.waitForFunction(() => document.querySelector('a-input')?.shadowRoot && customElements.get('a-checkbox'))
const values = page => page.evaluate(() => ({
  image: document.querySelector('a-input').value,
  setup: new FormData(document.getElementById('plain')).get('setup'),
}))

for (const engine of engines) {
  test.fast(`${engine.name()}: an Input and a Checkbox take back their own restored state and ignore each other's`, async t => {
    const { page, errors } = await formPage(t, engine, FIELDS)
    await upgraded(page)
    await page.locator('a-input input').fill('registry/shop:v1')
    // The browser hands back whatever is filed under the field's key, with mode "restore".
    const restore = (selector, state) => page.locator(selector).evaluate((el, state) => el.formStateRestoreCallback(state, 'restore'), state)
    await restore('a-input', mark('a-checkbox', 'setup') + 'checked')
    await restore('a-checkbox', mark('a-input', 'image') + 'registry/shop:v1')
    assert.deepEqual(await values(page), { image: 'registry/shop:v1', setup: null }, 'state saved by the other field changes nothing')
    // A name that contains the separator must not pass for a shorter name followed by state.
    await restore('a-input', mark('a-input', 'image\u001fx') + 'registry/other')
    await restore('a-input', 'a-input\u001fimage\u001fx\u001fregistry/other')
    assert.deepEqual(await values(page), { image: 'registry/shop:v1', setup: null }, 'state saved under a longer name changes nothing')
    await restore('a-input', mark('a-input', 'image') + 'registry/shop:v2')
    await restore('a-checkbox', mark('a-checkbox', 'setup') + 'checked')
    assert.deepEqual(await values(page), { image: 'registry/shop:v2', setup: 'on' }, 'each field applies the state it saved')
    assert.deepEqual(errors, [])
  })

  test.fast(`${engine.name()}: a field renamed after the user set it saves its state under the new name`, async t => {
    const { page, errors } = await formPage(t, engine, EVERY_FIELD)
    await upgraded(page)
    const entries = suffix => page.evaluate(suffix => Object.fromEntries(
      ['faults', 'day', 'time', 'workers', 'image', 'email', 'setup'].map(name => [name, new FormData(document.getElementById('plain')).get(name + suffix)])), suffix)
    const defaults = await entries('')
    await page.locator('a-input input').fill('registry/shop:v1')
    await page.locator('a-radio[value="none"]').click()
    await page.locator('a-switch').click()
    await page.locator('a-checkbox').click()
    await page.locator('a-slider').focus()
    await page.keyboard.press('ArrowRight')
    await page.locator('a-calendar').evaluate(el => el.setAttribute('state', '2026-12-24'))
    await page.locator('a-input-time').evaluate(el => { el.value = '14:30' })
    const set = await entries('')
    assert.deepEqual(set, { faults: 'none', day: '2026-12-24', time: '14:30', workers: '5', image: 'registry/shop:v1', email: 'on', setup: 'on' })
    assert.notDeepEqual(set, defaults)
    // The page cannot read what a field saved, so record the state each rename hands the browser.
    const saved = await page.evaluate(() => {
      const original = ElementInternals.prototype.setFormValue
      let last
      ElementInternals.prototype.setFormValue = function (value, state) { last = state; return original.call(this, value, state) }
      const states = {}
      for (const field of document.querySelectorAll('#plain > *')) {
        const name = field.getAttribute('name')
        last = undefined
        field.setAttribute('name', `${name}-2`)
        states[name] = last
      }
      ElementInternals.prototype.setFormValue = original
      return states
    })
    for (const [name, state] of Object.entries(saved)) assert.equal(typeof state, 'string', `${name} saved its state again when it was renamed`)
    // Back to defaults, then hand each field the state it saved, as a reload does.
    await page.evaluate(saved => {
      document.querySelector('a-calendar').removeAttribute('state')
      document.getElementById('plain').reset()
      for (const field of document.querySelectorAll('#plain > *')) {
        field.formStateRestoreCallback(saved[field.getAttribute('name').slice(0, -2)], 'restore')
      }
    }, saved)
    assert.deepEqual(await entries('-2'), set, 'every renamed field takes its state back')
    assert.deepEqual(errors, [])
  })

  test(`${engine.name()}: after a reload every field holds what the user set or its default`, async t => {
    const page = await servedFormPage(t, engine, EVERY_FIELD)
    await upgraded(page)
    const entries = () => page.evaluate(() => Object.fromEntries(
      ['faults', 'day', 'time', 'workers', 'image', 'email', 'setup'].map(name => [name, new FormData(document.getElementById('plain')).get(name)])))
    const defaults = await entries()
    assert.deepEqual(defaults, { faults: 'all', day: '2026-12-10', time: '09:00', workers: '4', image: '', email: null, setup: null })
    await page.locator('a-input input').fill('registry/shop:v1')
    await page.locator('a-radio[value="none"]').click()
    await page.locator('a-switch').click()
    await page.locator('a-checkbox').click()
    await page.locator('a-slider').focus()
    await page.keyboard.press('ArrowRight')
    const set = await entries()
    assert.deepEqual(set, { ...defaults, faults: 'none', workers: '5', image: 'registry/shop:v1', email: 'on', setup: 'on' })
    await page.reload()
    await upgraded(page)
    // Firefox restores form state on reload; Chromium and WebKit start over.
    for (const [name, value] of Object.entries(await entries())) {
      assert.ok(value === set[name] || value === defaults[name], `${name} came back holding ${JSON.stringify(value)}`)
    }
  })
}
