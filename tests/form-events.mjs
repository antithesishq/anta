import assert from 'node:assert/strict'
import { after, before } from 'node:test'
import { componentTest as test } from './component-tier.mjs'
import { engines, startForm, stopForm, formPage } from './form-harness.mjs'

before(startForm)
after(stopForm)

/** Focuses the control, proves it has focus, then sends real keys. A key sent
 *  to the wrong element would make every "does nothing" check pass. */
async function press(page, selector, ...chords) {
  const target = page.locator(selector).first()
  await target.focus()
  assert.ok(await target.evaluate(el => el.getRootNode().activeElement === el && el.ownerDocument.hasFocus()), `${selector} did not take focus`)
  for (const chord of chords) await page.keyboard.press(chord)
  assert.ok(await target.evaluate(el => el.getRootNode().activeElement === el), `${selector} lost focus`)
}

const rendered = (page, id) => page.waitForFunction(id => {
  const inputs = [...document.querySelectorAll(`#${id} a-input`)]
  return inputs.length > 0 && inputs.every(el => el.shadowRoot)
}, id)

for (const engine of engines) {
  test.fast(`${engine.name()}: Enter, Ctrl+Enter, and Cmd+Enter in an Input submit nothing, and a click on the submit Button submits`, async t => {
    const { page, errors } = await formPage(t, engine, '')
    await page.evaluate(() => window.renderForm({}))
    await rendered(page, 'jsx')
    const submits = () => page.evaluate(() => window.formLog.splice(0).length)
    await press(page, '#jsx a-input >> nth=0 >> input', 'Enter', 'Control+Enter', 'Meta+Enter')
    await press(page, '#jsx a-input >> nth=1 >> textarea', 'Control+Enter', 'Meta+Enter')
    assert.equal(await submits(), 0, 'Enter, Ctrl+Enter, and Cmd+Enter in a field submit nothing')
    await page.locator('#jsx-save').click()
    assert.equal(await submits(), 1, 'a click on the submit Button submits once')
    assert.deepEqual(errors, [])
  })

  test(`${engine.name()}: onChange on Form hears a change in an Input and a Checkbox`, async t => {
    const { page, errors } = await formPage(t, engine, '')
    await page.evaluate(() => window.renderForm({}))
    await rendered(page, 'jsx')
    await page.locator('#jsx a-input >> nth=0 >> input').fill('ci-runner')
    await page.keyboard.press('Tab')
    await page.locator('#jsx a-checkbox').click()
    assert.deepEqual(await page.evaluate(() => window.changeLog), ['name', 'remind'], 'one handler on the form, a text field and a checkbox')
    assert.deepEqual(errors, [])
  })

  test(`${engine.name()}: a Form submits the values a Select, an InputAutocomplete, and an InputDate show`, async t => {
    const { page, errors } = await formPage(t, engine, '')
    await page.evaluate(() => window.renderControls())
    await page.waitForFunction(() => document.querySelectorAll('#controls > a-input').length === 3 && [...document.querySelectorAll('#controls a-input')].every(el => el.shadowRoot))
    const submitted = () => page.evaluate(() => window.formLog.splice(0))
    const select = page.locator('#controls > a-input[button]')
    const auto = page.locator('#controls > a-input[data-menu-search] input')
    const date = page.locator('#controls > a-input[inputmode] input')

    await page.locator('#controls-save').click()
    assert.deepEqual(await submitted(), [{ framework: '', date: '' }], 'an empty Select submits no entry, and the text fields submit empty strings')

    await select.click()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    assert.equal(await select.evaluate(el => el.value), 'alpha', 'Enter picked the option')
    assert.deepEqual(await submitted(), [], 'picking an option does not submit')
    await page.keyboard.press('Escape')

    await auto.click()
    await page.keyboard.type('Re')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    assert.equal(await auto.inputValue(), 'React', 'Enter took the suggestion')
    assert.deepEqual(await submitted(), [], 'taking a suggestion does not submit')

    await date.click()
    await page.keyboard.type('2026-11-18')
    await page.keyboard.press('Enter')
    assert.deepEqual(await submitted(), [], 'committing a date does not submit')

    await page.locator('#controls-save').click()
    assert.deepEqual(await submitted(), [{ field: 'alpha', framework: 'React', date: '2026-11-18' }])
    assert.deepEqual(errors, [])
  })
}
