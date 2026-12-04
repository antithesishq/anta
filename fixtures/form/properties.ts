import { always, next } from '@antithesishq/bombadil'
import { extract } from '@antithesishq/bombadil/browser'
import { lastAction } from '@antithesishq/bombadil/browser/defaults/actions'
import type {} from './Form'

const form = extract(state => {
  const record = state.window.__antaForm
  if (!record) return null
  const element = state.document.getElementById(record.id) as HTMLFormElement | null
  if (!element) return null
  const submit = state.document.getElementById(`${record.id}-submit`)!
  const reset = state.document.getElementById(`${record.id}-reset`)!
  const fields = Array.from(element.querySelectorAll<HTMLElement & { checked?: boolean }>(
    ':scope > :is(a-input, a-slider, a-checkbox)',
  ))
  const box = element.getBoundingClientRect()
  return {
    id: record.id,
    submits: record.submits,
    resets: record.resets,
    submitted: record.submitted ? [...record.submitted].sort() : null,
    blocked: record.requestedDisabled || record.requestedLoading,
    invalid: element.matches(':invalid'),
    // An unchecked Checkbox sends no entry. Every other field always sends one.
    expectedNames: fields.filter(field => field.localName !== 'a-checkbox' || field.checked)
      .map(field => field.getAttribute('name')!).sort(),
    data: Array.from(new FormData(element), ([name, value]) => [name, String(value)] as [string, string])
      .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0),
    submitFocused: state.document.activeElement === submit,
    resetFocused: state.document.activeElement === reset,
    modalOpen: !!state.document.querySelector('a-dialog[state="open"]'),
    // An open Menu takes key presses from the whole document, and a click outside it closes it.
    menuOpen: Array.from(state.document.querySelectorAll<HTMLElement & { isOpen?: boolean }>('a-menu')).some(menu => menu.isOpen),
    left: box.left,
    right: box.right,
    edges: fields.map(field => {
      const rect = field.getBoundingClientRect()
      return { left: rect.left, right: rect.right }
    }),
  }
})

type Form = NonNullable<typeof form.current>

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((name, index) => name === b[index])

/** Whether the last action pressed the form's submit or reset Button: a click on it, or Enter or Space with focus on it. */
function pressed(before: Form, button: 'submit' | 'reset') {
  const action = lastAction.current
  if (!action || typeof action !== 'object' || before.modalOpen) return false
  if ('Click' in action) return action.Click.fingerprint.id === `${before.id}-${button}`
  const focused = button === 'submit' ? before.submitFocused : before.resetFocused
  return 'PressKey' in action && focused && (action.PressKey.code === 13 || action.PressKey.code === 32)
}

export const formSubmitButtonSubmitsOnce = always(() => {
  const before = form.current
  if (!before || before.blocked || before.invalid || before.menuOpen) return true
  return next(() => {
    const after = form.current
    if (after?.id !== before.id || !pressed(before, 'submit')) return true
    return after.submits === before.submits + 1
  })
})

export const formSubmitsOnlyFromItsSubmitButton = always(() => {
  const before = form.current
  if (!before || before.menuOpen) return true
  return next(() => {
    const after = form.current
    if (after?.id !== before.id) return true
    const submits = pressed(before, 'submit') && !before.blocked && !before.invalid
    return submits || after.submits === before.submits
  })
})

export const formDataMatchesItsFields = always(() => {
  const before = form.current
  if (!before) return true
  if (!same(before.data.map(([name]) => name), before.expectedNames)) return false
  return next(() => {
    const after = form.current
    if (after?.id !== before.id || after.submits === before.submits) return true
    return !!after.submitted && same(after.submitted, before.expectedNames)
  })
})

export const formResetRestoresDefaults = always(() => {
  const before = form.current
  if (!before || before.menuOpen) return true
  return next(() => {
    const after = form.current
    if (after?.id !== before.id || !pressed(before, 'reset')) return true
    return after.resets === before.resets + 1
      && after.data.every(([name, value]) => name === 'workers' ? value === '4' : name !== 'notify' && value === '')
  })
})

export const formFieldsStayInsideTheForm = always(() => {
  const current = form.current
  return !current || current.edges.every(edge => edge.left >= current.left - 0.5 && edge.right <= current.right + 0.5)
})
