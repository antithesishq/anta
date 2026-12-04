import { nativeStateChange, toneStyle, roundStyle, roundAttr } from "../anta_helpers"
import type { BaseProps, ToneScope } from "../general_types"
import { useNativeEventProps } from '../native-event-props'

type SwitchState = 'checked' | 'unchecked'
type StateDetail = { next: SwitchState; prev: SwitchState }
type StateChangeEvent = CustomEvent<StateDetail>

/** Snapshot passed to `onValueChange` after the switch's value changes. */
export interface SwitchChangeAttrs {
  checked: boolean
  name?: string
  value: string
}

const switchAttrsOf = (element: any): SwitchChangeAttrs => ({
  checked: !!element?.checked,
  name: element?.getAttribute?.('name') ?? undefined,
  value: element?.getAttribute?.('value') ?? 'on',
})

export interface SwitchProps extends BaseProps {
  /** Visible, stable label for the setting. Use `children` for richer label content. */
  label?: string
  /** Secondary text rendered under the label and exposed as the switch's
   * accessible description. It does not become part of the accessible name. */
  hint?: React.ReactNode
  /** Controlled checked value. In controlled mode, update this in `onStateChange`. */
  checked?: boolean
  /** Initial checked value for an uncontrolled switch.
   * @defaultValue false */
  defaultChecked?: boolean
  /** Disables interaction and removes the switch from the tab order. */
  disabled?: boolean
  /** Fully round the thumb and track. Pass a `number` (px) or CSS length string
   * for a custom track radius; the thumb radius is 3px smaller. */
  round?: boolean | number | string
  /** Form field name. A checked switch submits `value` under this name. */
  name?: string
  /** ID of the associated HTML form. Use this when the field sits outside it. */
  form?: string
  /** Value submitted while checked.
   * @defaultValue "on" */
  value?: string
  /** Color of the track and thumb. A tinted tone also colors the unchecked
   * track border and thumb; use `toneScope="selected"` to color only the checked track.
   * @defaultValue 'neutral' */
  tone?: 'brand' | 'neutral' | 'info' | 'success' | 'warning' | 'critical' | (string & {})
  /** Apply `tone` to every state, or only while checked so the unchecked track
   * and thumb stay neutral.
   * @defaultValue 'all' */
  toneScope?: ToneScope
  /** Size variant. small=26×16px, medium=30×18px, large=34×20px.
   * @defaultValue 'medium' */
  size?: 'small' | 'medium' | 'large'
  /** Put the visible label before or after the control. Grid layout changes only
   * the visual order, preserving DOM/source order for assistive technologies.
   * @defaultValue 'end' */
  labelPosition?: 'start' | 'end'
  /** Fired before a user toggle applies. Call `event.preventDefault()` to veto an
   * uncontrolled change; controlled consumers accept by updating `checked`. */
  onStateChange?: (event: StateChangeEvent, detail: { next: boolean; prev: boolean }) => void
  /** Native post-apply `change` event. */
  onChange?: (event: Event) => void
  /** Post-apply callback with the new form-relevant value snapshot. */
  onValueChange?: (event: Event, attrs: SwitchChangeAttrs) => void
}

/**
 * Switch — a binary control for a setting that takes effect immediately. It is
 * form-associated and can be controlled with `checked` or left uncontrolled with
 * `defaultChecked`. Requires `@antadesign/anta/elements` on the client.
 */
export const Switch = ({
  checked,
  defaultChecked,
  disabled,
  tone,
  toneScope,
  size,
  round,
  labelPosition,
  onStateChange,
  onChange,
  onValueChange,
  label,
  hint,
  className,
  style,
  children,
  tabIndex,
  ...rest
}: SwitchProps) => {
  const computedStyle = roundStyle(
    round,
    '--switch-round',
    toneStyle(tone, '--switch-tone-source', toneStyle(tone, '--switch-off-tone-source', style)),
  )
  const explicitAriaLabel = rest['aria-label']
  const ariaLabel =
    (typeof explicitAriaLabel === 'string' ? explicitAriaLabel : undefined) ??
    label ??
    (typeof children === 'string' ? children : undefined)

  const onstatechange = onStateChange
    ? (event: StateChangeEvent) => {
        const { event: nativeEvent, detail } = nativeStateChange<StateDetail>(event)
        if (!detail) return
        onStateChange(nativeEvent, {
          next: detail.next === 'checked',
          prev: detail.prev === 'checked',
        })
      }
    : undefined

  const onchange =
    onChange || onValueChange
      ? (event: Event) => {
          onChange?.(event)
          onValueChange?.(event, switchAttrsOf(event.currentTarget))
        }
      : undefined

  const stateAttr = checked === undefined ? undefined : checked ? 'checked' : 'unchecked'
  const defaultStateAttr =
    checked === undefined && defaultChecked !== undefined
      ? defaultChecked ? 'checked' : 'unchecked'
      : undefined
  const events = useNativeEventProps({ onstatechange, onchange })

  const hasLabel = label != null || children != null

  return (
    <a-switch
      role="switch"
      aria-disabled={disabled ? 'true' : undefined}
      aria-label={ariaLabel}
      {...rest}
      state={stateAttr}
      default-state={defaultStateAttr}
      disabled={disabled ? '' : undefined}
      tone={tone}
      tone-scope={toneScope && toneScope !== 'all' ? toneScope : undefined}
      size={size && size !== 'medium' ? size : undefined}
      round={roundAttr(round)}
      label-position={labelPosition && labelPosition !== 'end' ? labelPosition : undefined}
      tabIndex={disabled ? -1 : (tabIndex ?? 0)}
      {...events}
      class={className}
      style={computedStyle}
    >
      {hasLabel && <a-switch-label>{label}{children}</a-switch-label>}
      {hint != null && <a-switch-hint>{hint}</a-switch-hint>}
    </a-switch>
  )
}
