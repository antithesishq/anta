import { HTMLElementBase, isComposingKey } from '../anta_helpers'
import './a-form.css'

// ─────────────────────────────────────────────────────────────────────────────
// <a-form> — the submit hotkey around a native <form>.
//
// Light DOM, no shadow root: `<a-form><form>…fields…</form></a-form>`. The
// native form stays the form. It owns the fields, validation, `FormData`, and
// the `submit` event, and Button finds it with `closest('form')` as before.
//
// `a-form.css` lays out the fields of `a-form > form` and of a plain
// `form[data-anta]` the same way. A plain `form[data-anta]` gets that layout
// and nothing from this element.
//
//   submit-hotkey    Ctrl+Enter or Cmd+Enter in the form clicks its primary
//                    submit <a-button>. A form without one ignores the key.
//   sticky-actions   CSS only. See a-form.css.
//
// The key listener is on the document, in the bubble phase. A handler
// anywhere in the page that calls `preventDefault()` on the keydown has
// already run by then and keeps the key. That includes React, which runs an
// application's handlers from the root of its tree. A focused radio or Button
// cancels Enter itself, with or without a modifier.
//
// The element decides when to click and nothing more. It finds a Button's form
// and reads `disabled` and `loading` the way Button does on a click, so the
// key and a click always agree.
//
// THE INVARIANT: this element never writes attributes or DOM.
// ─────────────────────────────────────────────────────────────────────────────

/** A Button's form, resolved as `a-button` resolves it on a click. */
function formOf(button: Element): Element | null {
  const id = button.getAttribute('form')
  return id === null ? button.closest('form') : button.ownerDocument.getElementById(id)
}

export class AFormElement extends HTMLElementBase {
  /** The document the listener is on. An adopted element leaves the old one. */
  #listening?: Document

  connectedCallback() {
    this.#listening = this.ownerDocument
    this.#listening.addEventListener('keydown', this.#onKeyDown)
  }

  disconnectedCallback() {
    this.#listening?.removeEventListener('keydown', this.#onKeyDown)
    this.#listening = undefined
  }

  #onKeyDown = (e: KeyboardEvent) => {
    // A held key repeats its keydown. The first one decides.
    if (e.key !== 'Enter' || e.repeat || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return
    if (e.defaultPrevented || isComposingKey(e) || !this.hasAttribute('submit-hotkey')) return
    const form = this.querySelector(':scope > form')
    // The key belongs to the innermost form around it, or to an open menu such
    // as a Select's. The composed path reaches a field inside a shadow root.
    const owner = e.composedPath().find(node => ['form', 'a-menu'].includes((node as Element).localName))
    if (!form || owner !== form) return
    const buttons = (form.getRootNode() as ParentNode).querySelectorAll<HTMLElement>('a-button[type="submit"][priority="primary"]')
    const button = Array.from(buttons).find(el => formOf(el) === form && !el.hasAttribute('disabled') && !el.hasAttribute('loading'))
    if (!button) return
    e.preventDefault()
    button.click()
  }
}

export function register_a_form() {
  if (typeof customElements === 'undefined') return
  if (!customElements.get('a-form')) customElements.define('a-form', AFormElement)
}
register_a_form()
