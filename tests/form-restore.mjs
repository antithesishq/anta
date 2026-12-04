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
    await restore('a-input', 'a-checkbox\u001fsetup\u001fchecked')
    await restore('a-checkbox', 'a-input\u001fimage\u001fregistry/shop:v1')
    assert.deepEqual(await values(page), { image: 'registry/shop:v1', setup: null }, 'state saved by the other field changes nothing')
    await restore('a-input', 'a-input\u001fimage\u001fregistry/shop:v2')
    await restore('a-checkbox', 'a-checkbox\u001fsetup\u001fchecked')
    assert.deepEqual(await values(page), { image: 'registry/shop:v2', setup: 'on' }, 'each field applies the state it saved')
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
