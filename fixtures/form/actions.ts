import { actions, extract, registerCustomAction } from '@antithesishq/bombadil/browser'
import type {} from './Form'

const target = extract(state => {
  const record = state.window.__antaForm
  if (!record || state.document.querySelector('a-dialog[state="open"]')) return null
  if (Array.from(state.document.querySelectorAll<HTMLElement & { isOpen?: boolean }>('a-menu')).some(menu => menu.isOpen)) return null
  const name = state.document.getElementById(`${record.id}-name`)
  if (!name?.shadowRoot) return null
  const active = state.document.activeElement
  return {
    focus: active === name ? 'name' as const
      : active?.id === `${record.id}-submit` ? 'submit' as const
      : active?.id === `${record.id}-reset` ? 'reset' as const
      : null,
    submitBlocked: record.requestedDisabled || record.requestedLoading,
  }
})

const focusFormName = registerCustomAction('focusFormName', async (document, window) => {
  document.getElementById(`${window.__antaForm!.id}-name`)!.focus()
})
const focusFormSubmit = registerCustomAction('focusFormSubmit', async (document, window) => {
  document.getElementById(`${window.__antaForm!.id}-submit`)!.focus()
})
const focusFormReset = registerCustomAction('focusFormReset', async (document, window) => {
  document.getElementById(`${window.__antaForm!.id}-reset`)!.focus()
})

/** Types in the required field and presses Enter or Space on the form's Buttons. */
export const formKeyboard = actions(() => {
  const current = target.current
  if (!current) return []
  const moves = [
    ...(current.focus === 'name' ? [] : [focusFormName()]),
    ...(current.focus === 'submit' || current.submitBlocked ? [] : [focusFormSubmit()]),
    ...(current.focus === 'reset' ? [] : [focusFormReset()]),
  ]
  if (current.focus === 'name') return [
    { TypeText: { text: { Regexp: '[a-z0-9]{1,6}' } } },
    { PressKey: { code: 8 } },
    { PressKey: { code: 13 } },
    ...moves,
  ]
  if (current.focus) return [{ PressKey: { code: 13 } }, { PressKey: { code: 32 } }, ...moves]
  return moves
})
