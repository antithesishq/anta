import { useEffect, useRef, useState } from 'preact/hooks'
import chroma from 'chroma-js'
import { Button, Checkbox, Icon, RadioGroup, Slider, Switch } from '@antadesign/anta'
import ColorPicker from './ColorPicker'
import styles from './FillFgThresholdPreview.module.css'
import { useElements } from './useElements'

const INITIAL_THRESHOLD = 0.64
const format = (value: number) => String(Math.round(value * 1000) / 1000)

/** Replaces `from` with `to` in a code block's text and in its copy button.
 *  Expressive Code keeps a number in one text node, which this relies on. */
function rewriteCode(block: Element, from: string, to: string) {
  const walker = document.createTreeWalker(block.querySelector('pre') ?? block, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeValue?.includes(from)) node.nodeValue = node.nodeValue.replaceAll(from, to)
  }
  const copy = block.querySelector<HTMLButtonElement>('.copy button[data-code]')
  if (copy) copy.dataset.code = copy.dataset.code!.replaceAll(from, to)
}

const RAMP_STOPS = Array.from({ length: 21 }, (_, i) => i / 20)
const SAMPLES = Array.from({ length: 9 }, (_, i) => (i + 1) / 10)

/**
 * Shows `--anta-fill-fg-threshold` on a lightness ramp of the picked fill.
 * Sample labels are white left of the threshold and dark right of it.
 * The slider thumb is the threshold, filled with the ramp color there, and
 * a tick below marks the lightness the components paint: the picked color's,
 * kept within the limits Anta applies to fills.
 * The value also updates the CSS block that follows the demo inside the
 * `data-fill-fg-threshold` container.
 */
export function FillFgThresholdPreview() {
  useElements()
  const root = useRef<HTMLDivElement>(null)
  const shown = useRef(format(INITIAL_THRESHOLD))
  const [color, setColor] = useState('#099da2')
  const [value, setValue] = useState(INITIAL_THRESHOLD)
  const [field, setField] = useState<{ radius: string, border: string, label: string }>()
  const [dark, setDark] = useState(false)
  const [l, c, h] = chroma(color).oklch()
  // Anta keeps a primary fill at or below 0.85 in light mode and at or above
  // 0.38 in dark mode (a-button.css and the other fills); the demo's
  // components do the same.
  const lightness = Math.round((dark ? Math.max(l, 0.38) : Math.min(l, 0.85)) * 1000) / 1000
  const limited = lightness !== Math.round(l * 1000) / 1000
  const hue = Number.isNaN(h) ? 0 : h
  const ramp = `linear-gradient(to right, ${RAMP_STOPS.map(stop => `oklch(${stop} ${c} ${hue}) ${stop * 100}%`).join(', ')})`

  useEffect(() => {
    const block = root.current?.closest('[data-fill-fg-threshold]')?.querySelector('.expressive-code')
    const next = format(value)
    if (!block || next === shown.current) return
    rewriteCode(block, shown.current, next)
    shown.current = next
  }, [value])

  // Themes set the field's radius, border, and label color in their own rules,
  // so read them from the Fill input, and again whenever the theme changes.
  useEffect(() => {
    const read = () => {
      const shadow = root.current?.querySelector('a-input')?.shadowRoot
      const part = shadow?.querySelector('[part~="field"]')
      const label = shadow?.querySelector('[part~="label"]')
      if (!part || !label) return
      const style = getComputedStyle(part)
      setField({ radius: style.borderTopLeftRadius, border: style.boxShadow, label: getComputedStyle(label).color })
    }
    read()
    customElements.whenDefined('a-input').then(read)
    // The field animates its border, so wait for the change to finish.
    let timer: ReturnType<typeof setTimeout> | undefined
    const reread = () => { clearTimeout(timer); timer = setTimeout(read, 200) }
    const palette = document.getElementById('palette-link')
    palette?.addEventListener('load', reread)
    return () => { clearTimeout(timer); palette?.removeEventListener('load', reread) }
  }, [])

  // light-dark() follows the used color scheme, so ask the page which one
  // applies here, and again when the site switches between light and dark.
  useEffect(() => {
    const probe = root.current
    if (!probe) return
    // The stylesheet sets an unused outline color with light-dark().
    const read = () => setDark(getComputedStyle(probe).outlineColor === 'rgb(255, 255, 255)')
    read()
    const observer = new MutationObserver(read)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] })
    const system = matchMedia('(prefers-color-scheme: dark)')
    system.addEventListener('change', read)
    return () => { observer.disconnect(); system.removeEventListener('change', read) }
  }, [])

  return (
    <div ref={root} className={styles.preview} style={{ '--anta-fill-fg-threshold': value }}>
      <div className={styles.controls}>
        <ColorPicker size="small" layout="stacked" label="Fill" value={color} onChange={(hex: string) => setColor(hex.slice(0, 7))} />
        <div className={styles.scale}>
          <div className={styles.captions} aria-hidden="true">
            <span>White foreground</span>
            <span>Dark foreground</span>
          </div>
          <div className={styles.rampArea} style={field && { '--ramp-radius': field.radius, '--ramp-border': field.border }}>
            <div className={styles.ramp} style={{ background: ramp }} aria-hidden="true">
              {[styles.white, styles.dark].map(layer => (
                <div key={layer} className={layer}>
                  {SAMPLES.map(sample => <span key={sample} style={{ left: `${sample * 100}%` }}>Aa</span>)}
                </div>
              ))}
            </div>
            <Slider
              className={styles.slider}
              style={{ '--thumb-color': `oklch(${value} ${c} ${hue})` }}
              aria-label="Threshold"
              valueDisplay="none"
              value={value}
              min={0}
              max={1}
              step={0.001}
              onValueChange={(_, { value }) => setValue(value)}
            />
          </div>
          <div className={styles.pointerTrack} aria-hidden="true">
            <span className={styles.tick} style={{ left: `${lightness * 100}%` }} />
            <span className={styles.pointer} style={{ '--at': lightness }}>Current fill</span>
          </div>
          <p className={styles.note} aria-live="polite">
            {limited && <><Icon shape="info" size={14} />{dark ? 'Dark mode keeps fills at 0.38 or above.' : 'Light mode keeps fills at 0.85 or below.'}</>}
          </p>
        </div>
      </div>
      <div className={styles.result}>
        <span className={styles.columnLabel} style={field && { color: field.label }}>Preview</span>
        <div className={styles.components}>
          <Button className={styles.button} priority="primary" tone={color} label="Button" />
          <Checkbox className={styles.checkbox} tone={color} label="Checkbox" defaultChecked />
          <RadioGroup className={styles.radio} tone={color} options={[{ value: 'radio', label: 'Radio' }]} defaultValue="radio" />
          <Switch className={styles.switch} tone={color} label="Switch" defaultChecked />
        </div>
      </div>
    </div>
  )
}
