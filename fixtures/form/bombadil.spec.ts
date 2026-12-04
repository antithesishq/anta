import { actions, extract, registerCustomAction, weighted } from '@antithesishq/bombadil/browser'
import { clicks, scroll } from '@antithesishq/bombadil/browser/defaults/actions'
import { formKeyboard } from './actions.ts'

export * from './properties.ts'

const revision = extract(state => state.document.querySelector('[data-app-fixture]')?.getAttribute('data-app-revision') ?? null)
const advanceApp = registerCustomAction('advanceFormOnlyFixture', async (_document, window) => {
  window.dispatchEvent(new Event('fixture:advance'))
})
const choices = weighted([
  [6, clicks],
  [6, formKeyboard],
  [1, scroll],
  [3, actions(() => [advanceApp()])],
])

export const interactions = actions(() => revision.current !== null ? choices.generate() : ['Wait'])
