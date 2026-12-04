import { HTMLElementBase } from '../anta_helpers'
import type { PanelState } from '../general_types'
import { activeFocus, PanelFocusScope } from './panel-focus'
import './a-panel.css'

const parseState = (value: string | null): PanelState => value === 'maximized' ? 'maximized' : 'normal'

const bodyScrollLocks = new WeakMap<HTMLElement, { count: number; restore: () => void }>()

function lockBodyScroll(body: HTMLElement): () => void {
  let lock = bodyScrollLocks.get(body)
  if (!lock) {
    const { style } = body
    // The shorthand can be absent when only one axis is set or priorities differ.
    const properties = style.getPropertyValue('overflow') ? ['overflow'] : ['overflow-x', 'overflow-y']
    const previous = properties.map(property => ({
      property,
      value: style.getPropertyValue(property),
      priority: style.getPropertyPriority(property),
    }))
    style.setProperty('overflow', 'hidden', 'important')
    lock = {
      count: 0,
      restore() {
        for (const { property, value, priority } of previous) style.setProperty(property, value, priority)
      },
    }
    bodyScrollLocks.set(body, lock)
  }
  lock.count++
  return () => {
    if (--lock.count > 0) return
    lock.restore()
    bodyScrollLocks.delete(body)
  }
}

/** A persistent container whose slotted surface can occupy the viewport. */
export class APanelElement extends HTMLElementBase {
  static observedAttributes = ['state', 'no-body-scroll']

  #surface: HTMLSlotElement
  #placeholder: HTMLDivElement
  #internals: ElementInternals
  #wanted: PanelState = 'normal'
  #seeded = false
  #ready = false
  #focus: PanelFocusScope
  #unlockBodyScroll?: () => void

  constructor() {
    super()
    this.#internals = this.attachInternals()
    const shadow = this.attachShadow({ mode: 'open' })
    const doc = this.ownerDocument
    this.#surface = doc.createElement('slot')
    this.#surface.setAttribute('part', 'content')
    this.#focus = new PanelFocusScope(this.#surface)
    this.#placeholder = doc.createElement('div')
    this.#placeholder.setAttribute('part', 'placeholder')
    this.#placeholder.setAttribute('aria-hidden', 'true')
    shadow.append(this.#placeholder, this.#surface)

    // Native toggle events are queued. Reconcile against the latest intent,
    // including a controlled surface hidden directly through the browser API.
    this.#surface.addEventListener('toggle', () => {
      if (this.#ready && this.isConnected) this.#apply()
    })
    this.addEventListener('panelmaximizerequest', this.#onRequest)
    this.addEventListener('panelrestorerequest', this.#onRequest)
    this.addEventListener('paneltoggle', this.#onRequest)
  }

  get #current(): PanelState {
    return typeof this.#surface.showPopover === 'function' && this.#surface.matches(':popover-open') ? 'maximized' : 'normal'
  }

  connectedCallback() {
    if (this.hasAttribute('state')) this.#wanted = parseState(this.getAttribute('state'))
    else if (!this.#seeded) this.#wanted = parseState(this.getAttribute('default-state'))
    this.#seeded = true
    // Let slotted custom elements upgrade before measuring the normal layout.
    queueMicrotask(() => {
      if (!this.isConnected) return
      this.#ready = true
      this.#apply()
    })
  }

  disconnectedCallback() {
    this.#ready = false
    this.#restoreSurface(false)
  }

  attributeChangedCallback(name: string) {
    if (name === 'no-body-scroll') {
      if (this.#ready && this.isConnected) this.#syncBodyScroll(this.#current === 'maximized')
      return
    }
    if (!this.hasAttribute('state')) return
    this.#wanted = parseState(this.getAttribute('state'))
    if (this.#ready && this.isConnected) this.#apply()
  }

  /** Request viewport maximization. Controlled panels wait for `state`. */
  requestMaximize() { this.#request('maximized') }

  /** Request a return to normal layout, keeping the content mounted. */
  requestRestore() { this.#request('normal') }

  #onRequest = (event: Event) => {
    const owner = event.composedPath().find(node => node instanceof Element && node.localName === 'a-panel')
    if (owner !== this || event.defaultPrevented) return
    this.#request(event.type === 'paneltoggle'
      ? this.#current === 'maximized' ? 'normal' : 'maximized'
      : event.type === 'panelmaximizerequest' ? 'maximized' : 'normal')
  }

  #request(next: PanelState) {
    const prev = this.#current
    if (next === prev) return
    const accepted = this.dispatchEvent(new CustomEvent('statechange', {
      cancelable: true,
      detail: { next, prev },
    }))
    if (!accepted || this.hasAttribute('state')) return
    this.#wanted = next
    if (this.#ready && this.isConnected) this.#apply()
  }

  #apply() {
    if (this.#current === this.#wanted && (this.#wanted === 'maximized' || !this.#surface.hasAttribute('popover'))) return
    if (this.#wanted === 'maximized') {
      if (typeof this.#surface.showPopover !== 'function') return
      const focused = activeFocus(this.ownerDocument)
      const styles = this.ownerDocument.defaultView!.getComputedStyle(this)
      const borderBox = styles.boxSizing === 'border-box'
      const borderWidth = parseFloat(styles.borderLeftWidth) + parseFloat(styles.borderRightWidth)
      const borderHeight = parseFloat(styles.borderTopWidth) + parseFloat(styles.borderBottomWidth)
      // Classic scrollbars occupy space outside the placeholder's content box.
      const scrollbarWidth = Math.max(0, this.offsetWidth - this.clientWidth - Math.round(borderWidth))
      const scrollbarHeight = Math.max(0, this.offsetHeight - this.clientHeight - Math.round(borderHeight))
      const width = parseFloat(styles.width) - (borderBox
        ? parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight) + borderWidth : 0) - scrollbarWidth
      const height = parseFloat(styles.height) - (borderBox
        ? parseFloat(styles.paddingTop) + parseFloat(styles.paddingBottom) + borderHeight : 0) - scrollbarHeight
      this.#placeholder.style.width = `${Math.max(0, width || 0)}px`
      this.#placeholder.style.height = `${Math.max(0, height || 0)}px`
      this.#surface.tabIndex = -1
      this.#surface.setAttribute('popover', 'manual')
      this.#focus.activate(focused)
      try {
        this.#surface.showPopover()
      } catch (error) {
        this.#abandonOpening()
        throw error
      }
      // Canceling native beforetoggle leaves the surface closed.
      if (this.#current !== 'maximized') {
        this.#abandonOpening()
        return
      }
      this.#internals.states.add('maximized')
      this.#syncBodyScroll(true)
      this.#focus.focusInside(focused)
    } else {
      this.#restoreSurface()
    }
  }

  // An uncontrolled Panel must not retry a failed opening on reconnect.
  #abandonOpening() {
    if (!this.hasAttribute('state')) this.#wanted = 'normal'
    this.#restoreSurface()
  }

  #restoreSurface(restoreFocus = true) {
    const returnFocus = this.#focus.deactivate()
    if (this.#current === 'maximized') this.#surface.hidePopover()
    this.#syncBodyScroll(false)
    this.#surface.removeAttribute('popover')
    this.#surface.removeAttribute('tabindex')
    this.#internals.states.delete('maximized')
    if (restoreFocus) returnFocus()
  }

  #syncBodyScroll(maximized: boolean) {
    const { body } = this.ownerDocument
    if (maximized && body && this.hasAttribute('no-body-scroll')) {
      this.#unlockBodyScroll ??= lockBodyScroll(body)
      return
    }
    this.#unlockBodyScroll?.()
    this.#unlockBodyScroll = undefined
  }
}

export function register_a_panel() {
  if (typeof customElements === 'undefined') return
  if (!customElements.get('a-panel')) customElements.define('a-panel', APanelElement)
}

register_a_panel()
