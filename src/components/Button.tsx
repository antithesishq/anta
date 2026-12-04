import { hasButtonContent } from "../button-content"
import type { BaseProps } from "../general_types"
import type { IconShape } from '../elements/a-icon.shapes'
import { neutralToneAttr, toneStyle, roundStyle, roundAttr, wrapLabel } from "../anta_helpers"

/** Always-allowed props, independent of content/submit/priority mode. */
export type BaseButtonProps = {
  /** Semantic tone, or any literal CSS color (`'#ff1493'`, `'rebeccapurple'`)
   *  for a one-off custom tone. Primary uses the color as-is; secondary,
   *  tertiary, and quaternary take its hue and pin lightness/chroma to the
   *  brand curve so any input stays legible.
   *  @defaultValue neutral */
  tone?:
    | 'neutral'
    | 'brand'
    | 'info'
    | 'success'
    | 'warning'
    | 'critical'
    | (string & {})
  /** Size variant. small=24px, medium=28px, large=32px. Omit the
   *  attribute or pass `'medium'` for the default — both render
   *  identically and emit no DOM attribute.
   *  @defaultValue medium */
  size?: 'small' | 'medium' | 'large'
  /** Show a rotating loading indicator. Blocks clicks and keyboard
   *  activation, and removes the button from the tab order while active. */
  loading?: boolean
  /** Disable the button. */
  disabled?: boolean
  /** Toggled-on / pressed state, e.g. for filter chips. */
  selected?: boolean
  /** Fully-round corners — a pill for text buttons, a circle for icon-only ones
   *  (`border-radius: 999px`, clamped to the element's height). Pass a `number`
   *  (px) or a CSS length string (`'1rem'`) for a custom radius instead. */
  round?: boolean | number | string
  /** Click handler. */
  onClick?: (e: any) => void
  /** Tab order. The button is keyboard-focusable by default (`0`) and
   *  becomes `-1` automatically while `disabled` or `loading` — `<a-button>`
   *  and `<a role="button">` aren't focusable without an explicit tabindex,
   *  and a loading button must stay out of the tab order so Enter/Space can't
   *  fire it mid-flight.
   *  @defaultValue 0 */
  tabIndex?: number
  /** ARIA role override (e.g. `'gridcell'` when a button is a cell in a grid).
   *  Forwarded to the underlying element.
   *  @defaultValue button */
  role?: string
}

/** Content axis — slots render in this order inside the button:
 *  `icon` → `label` → `children` → `iconTrailing`. Pass `icon` alone
 *  for an icon-only button (the CSS detects a lone icon, allowing tooltip
 *  and copy helpers, and gives the host equal padding on both axes). */
export type ContentMode = {
  /** Label text. Renders between the leading icon and `children`. */
  label?: string
  /** Leading icon shape. When set alone (no `label`, no `iconTrailing`, no
   *  visible `children`), the button renders as a square icon-only control and
   *  the wrapper auto-supplies `aria-label={icon}` (override by passing
   *  your own `aria-label`). Tooltip and copy helpers do not count as visible
   *  content. Set an explicit name for custom child components. */
  icon?: IconShape
  /** Trailing icon shape. Renders after `children`, last in the slot order. */
  iconTrailing?: IconShape
}

/** Submit axis — anchors (href) don't carry form-submission props; buttons
 *  don't carry anchor props. (Copy is no longer a Button concern — `ButtonCopy`
 *  composes a `<a-copy>` child; see `copy-props.ts`.)
 *
 *  `href` is **optional**, so you can pass a conditional URL: `href={maybeUrl}`
 *  (`string | undefined`) type-checks, and a falsy href degrades to a plain
 *  button — a definite string renders `<a role="button">`, an absent / `undefined`
 *  href renders `<a-button>`, mirroring the `href != null` runtime check. Keeping
 *  it required forced a two-render (`href ? … : …`) or a conditional spread, and
 *  made TypeScript blame the wrong prop: with `href: string | undefined` matching
 *  neither branch, the intersection fell through to `PriorityMode` and reported a
 *  spurious "`priority` is missing". The anchor props (`href` / `target` / `rel` /
 *  `download` / `ping`) still can't combine with the button props (`type` /
 *  `form`). */
export type SubmitMode =
  | {
      /** URL to link to. A definite string renders `<a role="button">`; omit it
       *  (or pass `undefined`) to render `<a-button>`, so `href={maybeUrl}`
       *  degrades to a plain button when the URL is absent. */
      href?: string
      /** Anchor target. */
      target?: string
      /** Anchor rel. */
      rel?: string
      /** Anchor download attribute. Empty string / `true` triggers a download with the resource's default name; a string overrides the filename. */
      download?: string | boolean
      /** Space-separated URLs the browser pings on navigation. */
      ping?: string
      type?: never
      form?: never
      native?: false
    }
  | {
      href?: never
      target?: never
      rel?: never
      download?: never
      ping?: never
      /** Form submission type. */
      type?: 'button' | 'submit' | 'reset'
      /** Form id when the button isn't a descendant of its form. */
      form?: string
    } & ({
      native?: boolean
    } | {
      /** Render a native HTML button for the browser's keyboard and form behavior.
       * Native buttons default to `type="button"` and report themselves as
       * `SubmitEvent.submitter` when used to submit a form.
       * @defaultValue false */
      native: true
    } & Pick<React.ButtonHTMLAttributes<HTMLButtonElement>,
      'name' | 'value' | 'formAction' | 'formEncType' | 'formMethod' | 'formNoValidate' | 'formTarget'>)

/** Underline options shared by tertiary and quaternary buttons. */
export type UnderlineMode =
  | {
      underline?: never
      underlineOnHover?: never
    }
  | {
      /** Underline style. */
      underline: 'solid' | 'dashed' | 'dotted'
      /** Hide the underline at rest and reveal it on hover. */
      underlineOnHover?: boolean
    }

/** Priority axis — `underline` only on `tertiary` / `quaternary`,
 *  `paddingless` only on `quaternary`. */
export type PriorityMode =
  | {
      /** Visual emphasis.
       *  @defaultValue secondary */
      priority?: 'primary' | 'secondary'
      underline?: never
      underlineOnHover?: never
      paddingless?: never
    }
  | UnderlineMode & {
      priority: 'tertiary'
      paddingless?: never
    }
  | UnderlineMode & {
      priority: 'quaternary'
      /** Drops outer padding to zero. */
      paddingless?: boolean
    }

export type ButtonProps = BaseButtonProps & PriorityMode & ContentMode & SubmitMode & BaseProps

/**
 * Action button.
 *
 * Renders an `<a-button>` web component by default. Pass `native` for a
 * native `<button>` or `href` for an `<a role="button">`. All three
 * render with Anta's tone and priority styles.
 *
 * Requires `@antadesign/anta/elements` to be imported (client-side only)
 * to register the underlying custom element.
 *
 * @example Basic usage
 * ```tsx
 * <Button label="Save" onClick={save} />
 * ```
 *
 * @example Anchor styled as a button
 * ```tsx
 * <Button href="/docs" target="_blank" label="Read the docs" />
 * ```
 */
export const Button = ({
  priority,
  tone,
  underline,
  underlineOnHover,
  icon,
  iconTrailing,
  paddingless,
  label,
  size,
  loading,
  disabled,
  selected,
  round,
  onClick,
  href,
  target,
  rel,
  download,
  ping,
  type,
  native,
  form,
  className,
  style,
  children,
  ...rest
}: ButtonProps) => {
  const toneAttr = neutralToneAttr(tone)
  const unavailable = disabled || loading
  // A non-named tone is a literal CSS color: feed it to the element's oklch
  // derivation via the inline custom property (shared helper — see anta_helpers).
  const computedStyle = roundStyle(round, '--button-round', toneStyle(toneAttr, '--button-tone-source', style))

  // Button draws an icon only when one is passed — it stays agnostic to the copy
  // feature. `ButtonCopy` is the preset that supplies the `copy` glyph, places it
  // (leading / trailing), and swaps it to check / ✕ on the result.
  // Icon-only: a leading icon and no text content.
  const isIconOnly =
    icon != null && label == null && !hasButtonContent(children) && iconTrailing == null

  const sharedAttrs = {
    // DOM-based role queries do not read ElementInternals defaults.
    role: 'button',
    priority,
    tone: toneAttr,
    underline,
    'underline-on-hover': underlineOnHover ? '' : undefined,
    // 'medium' (and unset) is the implicit default — emit no DOM attr.
    size: size && size !== 'medium' ? size : undefined,
    // Boolean attributes: emit a presence attribute (empty string) when on,
    // omit when off — `attr=""` is the canonical boolean-attribute form and
    // renders consistently across React / Preact. The CSS matches these by
    // presence (`[disabled]`, not `[disabled="true"]`), so any present form
    // works. (ARIA attributes below stay string-valued — ARIA needs "true".)
    paddingless: paddingless ? '' : undefined,
    round: roundAttr(round),
    loading: loading ? '' : undefined,
    disabled: disabled ? '' : undefined,
    selected: selected ? '' : undefined,
    // Disabled AND loading both leave the keyboard tab order — a loading
    // button blocks the mouse (pointer-events), so it must block Enter/Space
    // activation too, else the loading guard would be mouse-only.
    tabIndex: unavailable ? -1 : 0,
    'aria-disabled': unavailable ? 'true' : undefined,
    'aria-busy': loading ? 'true' : undefined,
    'aria-pressed': selected ? 'true' : undefined,
    // Icon-only buttons get an accessible name from the icon shape. Consumer's
    // own `aria-label` (via ...rest) wins by spread order — that's the channel
    // ButtonCopy uses to name an icon-only copy button "Copy".
    'aria-label': isIconOnly ? icon : undefined,
    style: computedStyle,
    onClick: unavailable ? undefined : onClick,
  } as const

  const inner = (
    <>
      {icon && <a-icon shape={icon} aria-hidden="true" />}
      {label != null && <a-button-label>{label}</a-button-label>}
      {wrapLabel(children, 'a-button-label')}
      {iconTrailing && <a-icon shape={iconTrailing} aria-hidden="true" />}
    </>
  )

  if (href != null) {
    const anchorAttrs = {
      ...sharedAttrs,
      class: className,
      disabled: unavailable || undefined,
    }
    // type / form intentionally omitted — anchors don't submit forms.
    // `data-anta` opts this anchor into Anta's `a[role="button"]` styling.
    // The role is generic (any widget emits `role="button"`), so the CSS
    // only styles anchors carrying this marker — the wrapper adds it here so
    // the button look is automatic, while foreign `<a role="button">` (e.g.
    // Monaco's) stays untouched. A consumer's own `data-anta` in `...rest`
    // still passes through. The `<a-button>` branch below needs no marker —
    // Anta owns that tag and styles it unconditionally.
    return (
      <a
        href={unavailable ? undefined : href}
        data-anta=""
        target={target}
        rel={rel}
        download={download}
        ping={ping}
        {...anchorAttrs as any}
        {...rest}
      >
        {inner}
      </a>
    )
  }

  if (native) {
    // React treats size and selected as native DOM props. Use data attributes
    // for Anta's visual variants on a native button.
    const { size: buttonSize, selected: buttonSelected, ...nativeAttrs } = sharedAttrs
    return (
      <button
        data-anta=""
        type={type ?? 'button'}
        form={form}
        {...nativeAttrs}
        data-size={buttonSize}
        data-selected={buttonSelected}
        className={className}
        disabled={unavailable || undefined}
        {...rest}
      >
        {inner}
      </button>
    )
  }

  return (
    <a-button
      class={className}
      type={type}
      form={form}
      {...sharedAttrs}
      {...rest}
    >
      {inner}
    </a-button>
  )
}
