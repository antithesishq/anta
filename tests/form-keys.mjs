import assert from 'node:assert/strict'
import { after, before } from 'node:test'
import { componentTest as test } from './component-tier.mjs'
import { engines, startForm, stopForm, formPage, input, submit } from './form-harness.mjs'

before(startForm)
after(stopForm)

const hotkey = 'submit-hotkey'
const notes = (name = 'notes') => `<a-input name="${name}" multiline><span slot="label">Notes</span></a-input>`

async function fixture(t, engine, html) {
  const { page, errors } = await formPage(t, engine, html)
  // One record per event, in order: [type, target id or name, submitter id].
  // Anta's Button acts on a click in the capture phase, so its submit is
  // recorded before its click. A native button's click comes first.
  await page.evaluate(() => {
    window.log = []
    const name = el => el?.id || el?.getAttribute?.('name') || el?.localName || null
    window.watch = root => {
      for (const type of ['submit', 'submitdetailed', 'click', 'invalid']) {
        root.addEventListener(type, event => {
          if (type === 'submit') event.preventDefault()
          if (type === 'click' && !event.target.closest?.('a-button, button')) return
          window.log.push([type, name(event.target), type === 'submit' ? name(event.submitter) : null].join(':'))
        }, true)
      }
    }
    window.watch(document)
  })
  return { page, errors }
}

/** The text control inside an Input, or the element itself. */
const control = (page, selector) => page.locator(selector).first()

/** Focuses the control, proves it has focus, then sends real keys. A key sent
 *  to the wrong element would make every "does nothing" check pass. */
async function press(page, selector, ...chords) {
  const target = control(page, selector)
  await target.focus()
  assert.ok(await target.evaluate(el => el.getRootNode().activeElement === el && el.ownerDocument.hasFocus()), `${selector} did not take focus`)
  for (const chord of chords) await page.keyboard.press(chord)
  assert.ok(await target.evaluate(el => el.getRootNode().activeElement === el), `${selector} lost focus`)
}

const log = page => page.evaluate(() => window.log.splice(0))
const count = (entries, prefix) => entries.filter(entry => entry.startsWith(prefix)).length
const field = name => `a-input[name="${name}"] :is(input, textarea)`

for (const engine of engines) {
  test.fast(`${engine.name()}: without submit-hotkey no key submits, in an a-form or a native form`, async t => {
    const { page, errors } = await fixture(t, engine, `
      <a-form id="host"><form id="layout">${input('a', 'A')}${notes('a-notes')}${submit('layout-save', 'priority="primary"')}</form></a-form>
      <form data-anta id="plain" submit-hotkey>${input('b', 'B')}<textarea id="native-notes"></textarea>${submit('plain-save', 'priority="primary"')}</form>
    `)
    await press(page, field('a'), 'Enter', 'Control+Enter', 'Meta+Enter')
    await press(page, field('a-notes'), 'Control+Enter', 'Meta+Enter')
    await press(page, field('b'), 'Enter', 'Control+Enter')
    await press(page, '#native-notes', 'Control+Enter', 'Meta+Enter')
    assert.deepEqual(await log(page), [], 'no button was activated and nothing submitted')

    // The same key in the same field submits once the a-form asks for it.
    await page.locator('#host').evaluate(host => host.setAttribute('submit-hotkey', ''))
    await press(page, field('a'), 'Control+Enter')
    assert.deepEqual(await log(page), ['submit:layout:', 'submitdetailed:layout:', 'click:layout-save:'])
    assert.deepEqual(errors, [])
  })

  test.fast(`${engine.name()}: Ctrl+Enter and Cmd+Enter click the primary submit Button and nothing else`, async t => {
    const { page } = await fixture(t, engine, `
      <a-form ${hotkey}><form id="post">${input('title', 'Title')}${notes('body')}<textarea id="native-body"></textarea>
        ${submit('draft')}${submit('publish', 'priority="primary"')}</form></a-form>
      <a-form ${hotkey}><form id="secondary">${notes('secondary-notes')}${submit('secondary-save')}<button id="secondary-native">Save</button></form></a-form>
    `)
    await press(page, field('title'), 'Enter')
    assert.deepEqual(await log(page), [], 'Enter alone does not submit')
    await press(page, field('body'), 'Enter')
    assert.equal(await page.locator(field('body')).inputValue(), '\n', 'in a multiline Input it adds a line')
    await press(page, field('title'), 'Shift+Control+Enter', 'Alt+Control+Enter')
    assert.deepEqual(await log(page), [], 'a third modifier makes it another key')

    await press(page, field('body'), 'Control+Enter')
    assert.deepEqual(await log(page), ['submit:post:', 'submitdetailed:post:', 'click:publish:'], 'the primary Button, not the first')
    await press(page, field('body'), 'Meta+Enter')
    assert.equal(count(await log(page), 'click:publish'), 1)
    await press(page, field('title'), 'Control+Enter')
    assert.equal(count(await log(page), 'click:publish'), 1, 'from a single-line Input')
    await press(page, '#native-body', 'Control+Enter')
    assert.equal(count(await log(page), 'click:publish'), 1, 'from a native field in the form')

    await press(page, field('secondary-notes'), 'Control+Enter', 'Meta+Enter')
    assert.deepEqual(await log(page), [], 'a form without a primary submit Button ignores the key')
  })

  test(`${engine.name()}: the key uses the first primary submit Button that a click would work on`, async t => {
    const { page } = await fixture(t, engine, `
      <a-form ${hotkey}><form id="two">${input('two-name', 'Name')}${submit('two-first', 'priority="primary" disabled')}${submit('two-second', 'priority="primary"')}</form></a-form>
      <a-form ${hotkey}><form id="busy">${input('busy-name', 'Name')}${submit('busy-save', 'priority="primary" loading')}</form></a-form>
      <a-form ${hotkey}><form id="set">${input('set-name', 'Name')}<fieldset disabled>${submit('set-save', 'priority="primary"')}</fieldset></form></a-form>
    `)
    await press(page, field('two-name'), 'Control+Enter')
    assert.deepEqual(await log(page), ['submit:two:', 'submitdetailed:two:', 'click:two-second:'], 'a disabled primary Button gives way to the next one')
    await press(page, field('busy-name'), 'Control+Enter')
    assert.deepEqual(await log(page), [], 'a loading Button is left alone')

    // Button itself does not follow a disabled fieldset. The key agrees with a click.
    await page.locator('#set-save').click({ force: true })
    const clicked = await log(page)
    await press(page, field('set-name'), 'Control+Enter')
    assert.deepEqual(await log(page), clicked, 'the key does what a click does')
  })

  test(`${engine.name()}: Ctrl+Enter submits from a Checkbox or Switch, and a focused radio or Button uses Enter itself`, async t => {
    const { page, errors } = await fixture(t, engine, `
      <a-form ${hotkey}><form id="f">
        <a-checkbox id="check" role="checkbox" tabindex="0" name="check"><a-checkbox-label>Check</a-checkbox-label></a-checkbox>
        <a-switch id="switch" role="switch" tabindex="0" name="switch"><a-switch-label>Switch</a-switch-label></a-switch>
        <a-radio-group id="group" name="pick" role="radiogroup"><a-radio id="radio" value="a" role="radio" tabindex="0">A</a-radio><a-radio value="b" role="radio" tabindex="-1">B</a-radio></a-radio-group>
        <a-button id="other" role="button" tabindex="0" type="button"><a-button-label>Other</a-button-label></a-button>
        ${submit('save', 'priority="primary"')}
      </form></a-form>
    `)
    await press(page, '#check', 'Control+Enter')
    assert.equal(count(await log(page), 'submit:f'), 1, 'from a Checkbox')
    await press(page, '#switch', 'Control+Enter')
    assert.equal(count(await log(page), 'submit:f'), 1, 'from a Switch')
    await press(page, '#radio', 'Control+Enter')
    assert.equal(count(await log(page), 'submit:f'), 0, 'a radio selects itself')
    assert.equal(await page.locator('#group').evaluate(el => new FormData(el.closest('form')).get('pick')), 'a')
    await press(page, '#other', 'Control+Enter')
    assert.deepEqual(await log(page), ['click:other:'], 'a Button activates itself')
    assert.deepEqual(errors, [])
  })

  test.fast(`${engine.name()}: a handler anywhere in the page keeps the key by cancelling it`, async t => {
    const { page } = await fixture(t, engine, `
      <div id="app">
        <a-form ${hotkey}><form id="on-field">${input('field-tag', 'Tag')}${submit('field-save', 'priority="primary"')}</form></a-form>
        <a-form ${hotkey}><form id="on-form">${input('form-tag', 'Tag')}${submit('form-save', 'priority="primary"')}</form></a-form>
        <a-form ${hotkey}><form id="on-root">${input('root-tag', 'Tag')}${submit('root-save', 'priority="primary"')}</form></a-form>
        <a-form ${hotkey}><form id="free">${input('free-tag', 'Tag')}${submit('free-save', 'priority="primary"')}</form></a-form>
      </div>
    `)
    // React runs every handler of an application from one listener on the
    // application's root, above the form. The third case stands in for it.
    await page.evaluate(() => {
      window.ran = []
      const cancel = (el, name) => el.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || !event.composedPath().some(node => node.getAttribute?.('name') === name)) return
        window.ran.push(name)
        event.preventDefault()
      })
      cancel(document.querySelector('[name="field-tag"]'), 'field-tag')
      cancel(document.getElementById('on-form'), 'form-tag')
      cancel(document.getElementById('app'), 'root-tag')
    })
    await press(page, field('field-tag'), 'Control+Enter')
    await press(page, field('form-tag'), 'Control+Enter')
    await press(page, field('root-tag'), 'Control+Enter')
    assert.deepEqual(await log(page), [], 'a cancelled key is left alone')
    assert.deepEqual(await page.evaluate(() => window.ran), ['field-tag', 'form-tag', 'root-tag'], 'each handler ran once')
    await press(page, field('free-tag'), 'Control+Enter')
    assert.equal(count(await log(page), 'submit:free'), 1, 'an uncancelled key submits')
  })

  test(`${engine.name()}: each form keeps its own Button, and a Button outside a form names it`, async t => {
    const { page, errors } = await fixture(t, engine, `
      <a-form id="host" ${hotkey}><form id="b">${input('b-name', 'B')}${submit('b-save', 'priority="primary"')}</form></a-form>
      ${submit('a-save', 'form="a" priority="primary"')}
      <a-form ${hotkey}><form id="a">${input('a-name', 'A')}</form></a-form>
      <a-form ${hotkey}><form id="outer">${input('outer-name', 'Outer')}<div id="inner"></div>${submit('outer-save', 'priority="primary"')}</form></a-form>
      <div id="elsewhere"></div>
    `)
    await press(page, field('a-name'), 'Control+Enter')
    assert.deepEqual(await log(page), ['submit:a:', 'submitdetailed:a:', 'click:a-save:'])
    await press(page, field('b-name'), 'Control+Enter')
    assert.deepEqual(await log(page), ['submit:b:', 'submitdetailed:b:', 'click:b-save:'])

    // A form in an application's shadow root, with its host inside another
    // form. Built with the DOM: the parser drops a form tag in markup parsed
    // under a host that is inside another form.
    await page.evaluate(() => {
      const root = document.getElementById('inner').attachShadow({ mode: 'open' })
      const form = document.createElement('form')
      form.innerHTML = '<a-input name="inner-name"></a-input>'
      root.append(form)
      window.watch(root)
    })
    await page.waitForFunction(() => document.getElementById('inner').shadowRoot.querySelector('a-input').shadowRoot)
    await press(page, field('inner-name'), 'Control+Enter')
    assert.deepEqual(await log(page), [], 'a form inside the form does not borrow the outer hotkey')
    await press(page, field('outer-name'), 'Control+Enter')
    assert.deepEqual(await log(page), ['submit:outer:', 'submitdetailed:outer:', 'click:outer-save:'], 'the outer form still has its own')

    await page.evaluate(() => {
      const host = document.getElementById('host')
      host.remove()
      document.getElementById('elsewhere').append(host)
    })
    await press(page, field('b-name'), 'Control+Enter')
    assert.equal(count(await log(page), 'submit:b'), 1, 'one listener after a move, not two')
    await page.evaluate(() => document.getElementById('host').replaceWith(document.getElementById('b')))
    await press(page, field('b-name'), 'Control+Enter')
    assert.deepEqual(await log(page), [], 'a form taken out of its a-form has no hotkey')
    assert.deepEqual(errors, [])
  })

  test(`${engine.name()}: a composing key and a held key do not submit`, async t => {
    const { page } = await fixture(t, engine, `<a-form ${hotkey}><form id="form">${input('text', 'Text')}${submit('save', 'priority="primary"')}</form></a-form>`)
    const send = init => page.locator(field('text')).evaluate((el, init) => {
      const event = new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, composed: true, cancelable: true, ...init })
      el.dispatchEvent(event)
      return event.defaultPrevented
    }, init)
    // Browsers that report the key confirming a candidate only as code 229.
    assert.equal(await send({ keyCode: 229 }), false)
    assert.equal(await send({ isComposing: true }), false)
    assert.equal(await send({ keyCode: 13, repeat: true }), false)
    assert.deepEqual(await log(page), [], 'none of them is cancelled or submits')
    assert.equal(await send({ keyCode: 13 }), true, 'the same dispatch as a first press is taken')
    assert.equal(count(await log(page), 'submit:form'), 1)
  })

  test.fast(`${engine.name()}: Form submits on no key by default and on Ctrl+Enter or Cmd+Enter with submitHotkey`, async t => {
    const { page, errors } = await fixture(t, engine, '')
    const name = '#jsx a-input >> nth=0 >> input'
    const body = '#jsx a-input >> nth=1 >> textarea'
    const submits = () => page.evaluate(() => window.formLog.splice(0).length)
    const render = async props => {
      await page.evaluate(props => window.renderForm(props), props)
      await page.waitForFunction(() => [...document.querySelectorAll('#jsx a-input')].every(el => el.shadowRoot))
    }
    await render({})
    assert.equal(await page.locator('a-form > form#jsx').count(), 1, 'Form renders a-form around a native form')
    await press(page, name, 'Enter', 'Control+Enter', 'Meta+Enter')
    await press(page, body, 'Control+Enter', 'Meta+Enter')
    assert.equal(await submits(), 0, 'no key submits without submitHotkey')

    await render({ submitHotkey: true })
    await press(page, name, 'Enter')
    assert.equal(await submits(), 0, 'Enter alone does not submit')
    await press(page, body, 'Control+Enter')
    await press(page, name, 'Meta+Enter')
    assert.equal(await submits(), 2, 'the hotkey from either field')

    await render({ submitHotkey: true, primary: false })
    await press(page, body, 'Control+Enter')
    assert.equal(await submits(), 0, 'no primary Button, no hotkey')
    assert.deepEqual(errors, [])
  })

  test(`${engine.name()}: onChange on Form hears a change in any field`, async t => {
    const { page, errors } = await fixture(t, engine, '')
    await page.evaluate(() => window.renderForm({}))
    await page.waitForFunction(() => [...document.querySelectorAll('#jsx a-input')].every(el => el.shadowRoot))
    await page.locator('#jsx a-input >> nth=0 >> input').fill('ci-runner')
    await page.keyboard.press('Tab')
    await page.locator('#jsx a-checkbox').click()
    assert.deepEqual(await page.evaluate(() => window.changeLog), ['name', 'remind'], 'one handler on the form, a text field and a checkbox')
    assert.deepEqual(errors, [])
  })

  test(`${engine.name()}: an open menu or an InputDate keeps the key, and a closed control submits what it shows`, async t => {
    const { page, errors } = await fixture(t, engine, '')
    await page.evaluate(() => window.renderControls())
    await page.waitForFunction(() => document.querySelectorAll('#controls > a-input').length === 3 && [...document.querySelectorAll('#controls a-input')].every(el => el.shadowRoot))
    const submitted = () => page.evaluate(() => window.formLog.splice(0))
    /** Where focus is: inside a menu, and which control. */
    const focus = () => page.evaluate(() => {
      let active = document.activeElement
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement
      const host = active?.getRootNode().host
      return { tag: host?.localName ?? active?.localName, inMenu: !!host?.closest('a-menu'), value: active?.value ?? null }
    })
    const select = page.locator('#controls > a-input[button]')
    const auto = page.locator('#controls > a-input[data-menu-search] input')
    const date = page.locator('#controls > a-input[inputmode] input')

    // Select: its filter field is an Input inside the menu.
    await select.click()
    assert.deepEqual(await focus(), { tag: 'a-input', inMenu: true, value: '' }, 'the open Select has focus in its filter')
    await page.keyboard.press('Control+Enter')
    assert.deepEqual(await submitted(), [], 'the hotkey does not submit from an open Select')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    assert.equal(await select.evaluate(el => el.value), 'alpha', 'Enter picked the option')
    await page.keyboard.press('Escape')
    await select.focus()
    assert.equal((await focus()).inMenu, false, 'focus is on the closed Select')
    await page.keyboard.press('Control+Enter')
    assert.deepEqual(await submitted(), [{ field: 'alpha', framework: '', date: '' }], 'the closed Select submits its value')

    // InputAutocomplete: the hotkey takes a highlighted suggestion first.
    await auto.click()
    await page.keyboard.type('Re')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Control+Enter')
    assert.deepEqual(await focus(), { tag: 'a-input', inMenu: false, value: 'React' }, 'the key took the suggestion')
    assert.deepEqual(await submitted(), [], 'taking a suggestion does not submit')
    await page.keyboard.press('Control+Enter')
    assert.deepEqual(await submitted(), [{ field: 'alpha', framework: 'React', date: '' }], 'with no suggestion active it submits')

    // InputDate: it commits a typed date on Enter, with or without a modifier.
    await date.click()
    await page.keyboard.type('2026-11-18')
    await page.keyboard.press('Control+Enter')
    assert.deepEqual(await focus(), { tag: 'a-input', inMenu: false, value: '11/18/2026' }, 'the key committed the date')
    await page.keyboard.press('Control+Enter')
    assert.deepEqual(await submitted(), [], 'an InputDate keeps the key')
    await auto.focus()
    await page.keyboard.press('Control+Enter')
    assert.deepEqual(await submitted(), [{ field: 'alpha', framework: 'React', date: '2026-11-18' }], 'the date is in the next submission')
    assert.deepEqual(errors, [])
  })
}
