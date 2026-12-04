import { HTMLElementBase, SYNC_POPUP_ARIA, type PopupAriaRelations, SYNC_TEXT_TOGGLE, type TextToggleAria } from "../anta_helpers";
import { installKeyActivation } from "./key-activation";
import "./a-button.css";

declare global {
  interface Document {
    hasKeyListenerForAButton?: boolean;
  }
}

function disabledByFieldset(el: HTMLElement) {
  for (let fieldset = el.parentElement?.closest("fieldset[disabled]"); fieldset; fieldset = fieldset.parentElement?.closest("fieldset[disabled]")) {
    if (fieldset.namespaceURI !== "http://www.w3.org/1999/xhtml") continue;
    const legend = Array.from(fieldset.children).find(child =>
      child.localName === "legend" && child.namespaceURI === fieldset.namespaceURI);
    if (!legend?.contains(el)) return true;
  }
  return false;
}

/** Install the one-per-document delegated key/click handlers that power Enter/
 *  Space activation, form submit/reset, and `data-custom-event`. Idempotent
 *  per document (the guard flag lives on the document object). Bind to the
 *  element's OWN document (`this.doc`) rather than the module-global `document`:
 *  the class may be defined in the parent page while the element lives in an
 *  iframe (the docs playground), so a parent-frame listener would never see the
 *  iframe's events. Called from connectedCallback with `this.doc` (the button's
 *  real frame) and eagerly at registration with the registering frame's
 *  `document` (best-effort, before the first connect). */
function installDocumentHandlers(doc: Document | undefined) {
  if (!doc || doc.hasKeyListenerForAButton) return;
  // Enter/Space activate on keyup (shared with a-menu-item) — keydown arms the
  // release, keyup clicks. See key-activation. (Copy — including the lazy
  // pointerdown pre-request — now lives on a slotted `<a-copy>`, which runs its
  // own delegation; the button no longer knows about it.)
  installKeyActivation(doc, {
    keys: ["Enter", " "],
    resolve: (t) =>
      (t as HTMLElement)?.closest?.("a-button") as AButtonElement | null,
    blocked: isActivationBlocked,
    activate: (el) => el.click(),
  });
  doc.addEventListener("click", handleClick, true);
  doc.hasKeyListenerForAButton = true;
}

/**
 * `<a-button>` — button element (also styles `a[role="button"]`).
 *
 * Styling notes (`a-button.css` ships comment-free):
 * - **Token architecture.** The base rule carries shared constants plus the
 *   neutral tone tokens (neutral is the implicit default; its chip uses a
 *   softer 5% rest alpha vs 10% for named tones). Named tones override via
 *   `[tone="X"]`; critical/warning tertiary active steps heavier (20% vs
 *   15%). Final colors are wired through `--button-fg`/`--button-bg`:
 *   secondary is declared unscoped so a bare `a-button` consumer selector
 *   can override it without bumping specificity; primary/tertiary/quaternary
 *   match an explicit `[priority]` and win on specificity. Secondary's rest
 *   label is darkened by 0.05 oklch lightness in light mode at the
 *   `--button-fg` wiring, while `light-dark()` keeps the dark label unchanged, so it
 *   covers named and custom tones alike; secondary also carries a 1px
 *   hairline box-shadow in the current fg tone at 50% alpha, which the
 *   other priorities cancel in their own blocks. `[selected]` adds a 1px
 *   inset ring at 50% `currentColor`, declared after the priority blocks so it
 *   survives their `box-shadow: none` cancels. Paddingless uses an outside ring
 *   so the selection mark stays clear of the label.
 * - **Dark mode** re-tunes with heavier alphas (30/40% vs 10/15%) and flips
 *   neutral's anchor to a lilac — mixing dark gray into a dark bg yields no
 *   contrast.
 * - **Custom tones** (any non-named `tone` value): primary uses the literal
 *   color; other priorities derive from the source HUE via oklch relative
 *   color with lightness/chroma/alpha pinned near Brand. `light-dark()` selects
 *   the matching output ramp from the nearest inherited color scheme.
 *   The JSX wrapper writes `--button-tone-source` inline; a typed `attr()`
 *   fallback picks up raw `<a-button tone="…">` on Chrome 133+/Safari 18.2+.
 * - **Hover is gated** to `(hover: hover) and (pointer: fine)` so it doesn't
 *   stick after a tap; `:active`/`[selected]` stay ungated (correct press
 *   feedback on touch). Quaternary rests at 90% fg alpha with a slightly
 *   heavier `font-weight: 415` (quieter than tertiary but legible), restores
 *   full opacity on hover, lightens by 0.05 oklch L on press (dark mode
 *   returns to rest instead — it's already light), and has instant
 *   transitions in every direction.
 * - **Layout gotchas:** `flex-shrink: 0` (shrinking + `overflow: hidden`
 *   would clip the label silently); the label uses a 17px line box + 1px
 *   bottom padding for optical vertical centering at an unchanged 18px box.
 * - **Icon-only** is purely structural: one direct icon, with optional
 *   tooltip or copy helpers, gets equal font-relative padding on both axes
 *   and no size floor. The default icons produce 24/28/32px square boxes.
 *   A non-only edge icon trims 2px off its side's padding; `max(0px, …)`
 *   keeps paddingless at 0.
 * - **Underline** renders only on tertiary/quaternary: 0.5px hairline at 75%
 *   alpha at rest, 1px at full alpha on hover/`[selected]`, mirroring the
 *   prose-link rule in `<Text>`.
 * - **Loading** paints a blurred diagonal stripe overlay; the x-period is
 *   the diagonal period projected onto x so the slide loops seamlessly
 *   (overshooting left by one period). The overlay translates by exactly that
 *   period while its clip insets trade sides, keeping the rounded clipping
 *   window fixed without clipping the button host. A large negative
 *   `animation-delay` starts concurrently created instances at the same advanced
 *   phase so their waves stay in sync.
 * - **Disabled** sets `background-color`/`color` directly (not the vars) so
 *   an inline `--button-bg` override can't keep a disabled button alive, and
 *   skips transitions — a color-mode toggle would flash the tone hue
 *   mid-resolve.
 */
export class AButtonElement extends HTMLElementBase {
  static observedAttributes = ["tabindex"];

  #fieldsetObserver?: MutationObserver;
  #fieldsetDisabled = false;
  #authoredTabIndex: string | null = null;
  #syncingTabIndex = false;

  private internals?: ElementInternals;
  private popupAriaSource?: Element;
  #textToggleSource?: Element;

  constructor() {
    super();
    try {
      this.internals = this.attachInternals?.();
      if (this.internals) this.internals.role = "button";
    } catch {}
    this.addEventListener("click", (event) => {
      if (!disabledByFieldset(this)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }

  connectedCallback() {
    // Install on the button's OWN document so activation works in whatever
    // frame the element actually lives in (parent page or playground iframe).
    installDocumentHandlers(this.doc);
    for (let fieldset = this.parentElement?.closest("fieldset"); fieldset; fieldset = fieldset.parentElement?.closest("fieldset")) {
      this.#fieldsetObserver ??= new this.view.MutationObserver(() => this.#syncFieldsetDisabled());
      this.#fieldsetObserver.observe(fieldset, {
        attributes: true,
        attributeFilter: ["disabled"],
        childList: true,
      });
    }
    this.#syncFieldsetDisabled();
    // Text can connect before this child upgrades or reconnects.
    if (this.parentElement?.localName === "a-text")
      this.dispatchEvent(new Event("anta-text-control-ready", { bubbles: true }));
  }

  attributeChangedCallback(_name: string, _oldValue: string | null, value: string | null) {
    if (this.#syncingTabIndex) return;
    this.#authoredTabIndex = value;
    if (this.#fieldsetDisabled) this.#applyTabIndex();
  }

  #applyTabIndex() {
    this.#syncingTabIndex = true;
    // An empty tabindex leaves this custom element unfocusable while allowing
    // authors to remove the attribute and clear their stored tab order.
    const value = this.#fieldsetDisabled && this.#authoredTabIndex !== null ? "" : this.#authoredTabIndex;
    if (value === null) this.removeAttribute("tabindex");
    else this.setAttribute("tabindex", value);
    this.#syncingTabIndex = false;
  }

  #syncFieldsetDisabled() {
    const disabled = disabledByFieldset(this);
    if (disabled === this.#fieldsetDisabled) return;
    this.#fieldsetDisabled = disabled;
    if (disabled) this.internals?.states?.add("fieldset-disabled");
    else this.internals?.states?.delete("fieldset-disabled");
    if (this.internals) this.internals.ariaDisabled = disabled ? "true" : null;
    this.#applyTabIndex();
    if (disabled && this.matches(":focus")) this.blur();
  }

  disconnectedCallback() {
    this.#fieldsetObserver?.disconnect();
    if (this.#textToggleSource) this[SYNC_TEXT_TOGGLE]({ source: this.#textToggleSource, clear: true });
  }

  [SYNC_TEXT_TOGGLE](state: TextToggleAria) {
    if (!this.internals) return;
    if (state.clear) {
      if (this.#textToggleSource !== state.source) return;
      this.#textToggleSource = undefined;
      this.internals.ariaExpanded = null;
      this.internals.ariaLabel = null;
      return;
    }
    this.#textToggleSource = state.source;
    this.internals.ariaExpanded = state.expanded ? "true" : "false";
    this.internals.ariaLabel = state.expanded ? "Show less" : "Show more";
  }

  [SYNC_POPUP_ARIA](relations: PopupAriaRelations) {
    if (!this.internals || !("ariaControlsElements" in this.internals)) return;
    if (relations.clear) {
      if (this.popupAriaSource !== relations.source) return;
      this.popupAriaSource = undefined;
      try { this.internals.ariaControlsElements = null; } catch {}
      return;
    }
    if (!("controls" in relations)) return;
    this.popupAriaSource = relations.source;
    try {
      this.internals.ariaControlsElements = relations.controls ? [relations.controls] : null;
    } catch {}
  }
}

function findForm(el: HTMLElement): HTMLFormElement | null {
  const formId = el.getAttribute("form");
  const candidate = formId === null
    ? el.closest("form")
    : el.ownerDocument.getElementById(formId);
  if (!candidate) return null;

  // A form exposes controls by name and ID, which can shadow its DOM properties.
  const namespace = Reflect.get(Element.prototype, "namespaceURI", candidate);
  const localName = Reflect.get(Element.prototype, "localName", candidate);
  return namespace === "http://www.w3.org/1999/xhtml" && localName === "form"
    ? candidate as HTMLFormElement
    : null;
}

function isActivationBlocked(el: HTMLElement) {
  return el.hasAttribute("disabled") || el.hasAttribute("loading") || disabledByFieldset(el);
}

function handleClick(e: MouseEvent) {
  const el = (e.target as HTMLElement).closest(
    "a-button",
  ) as AButtonElement | null;
  if (!el) return;
  // Block activation while disabled / loading — also covers a programmatic
  // `el.click()` that bypasses the CSS pointer-events guard.
  if (isActivationBlocked(el)) return;

  // Optional bubbling event for analytics / workflow handlers.
  const customEvent = el.getAttribute("data-custom-event");
  if (customEvent) {
    el.dispatchEvent(
      new CustomEvent(customEvent, { bubbles: true, cancelable: true }),
    );
  }


  const type = el.getAttribute("type") || "button";
  const form = findForm(el);
  if (!form) return;

  // Use native methods and getters directly to bypass named form controls.
  const formPrototype = HTMLFormElement.prototype;
  if (type === "submit") {
    // Detailed submission must obey the same constraints as the native submit.
    const noValidate = Reflect.get(formPrototype, "noValidate", form);
    if (!noValidate && !formPrototype.reportValidity.call(form)) return;
    // requestSubmit() (not submit()) so the form fires its `submit` event and
    // runs constraint validation. Baseline-available on every engine anta
    // targets (it relies on the Popover API elsewhere), so no fallback.
    formPrototype.requestSubmit.call(form);
    // Richer event so listeners can inspect which button submitted.
    const formData = new FormData(form);
    const values = new Map<string, FormDataEntryValue | FormDataEntryValue[]>();
    for (const [name, value] of formData) {
      const previous = values.get(name);
      if (Array.isArray(previous)) previous.push(value);
      else values.set(name, previous === undefined ? value : [previous, value]);
    }
    const fields: HTMLFormControlsCollection = Reflect.get(formPrototype, "elements", form);
    for (const field of Array.from(fields)) {
      const name = field.getAttribute("name");
      if (!name || field.matches(":disabled")) continue;
      const arrayValue = Array.isArray((field as Element & { formValue?: unknown }).formValue);
      const multipleSelect = field.localName === "select" && field.hasAttribute("multiple");
      if (arrayValue || multipleSelect) {
        const value = values.get(name);
        values.set(name, value === undefined ? [] : Array.isArray(value) ? value : [value]);
      }
    }
    EventTarget.prototype.dispatchEvent.call(
      form,
      new CustomEvent("submitdetailed", {
        bubbles: true,
        cancelable: true,
        detail: {
          formData: Object.fromEntries(values),
          submitter: {
            tag: el.tagName.toLowerCase(),
            attrs: Object.fromEntries(
              Array.from(el.attributes).map((a) => [a.name, a.value]),
            ),
          },
        },
      }),
    );
  } else if (type === "reset") {
    formPrototype.reset.call(form);
  }
}

export function register_a_button() {
  if (typeof customElements === "undefined") return;
  // Eager install on the registering frame's document so the delegated
  // handlers exist as soon as a-button is defined — before any button (incl. a
  // wrapper-rendered clear button) is first clicked. connectedCallback then
  // installs on each element's own document (covers cross-frame / iframe).
  installDocumentHandlers(typeof document !== "undefined" ? document : undefined);
  if (!customElements.get("a-button")) {
    customElements.define("a-button", AButtonElement);
  }
}

// Importing this module registers the element (granular entry point). The
// barrel re-exports it, so importing the barrel registers it too. Idempotent.
register_a_button();
