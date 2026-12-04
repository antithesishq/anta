/**
 * The catalog's text contrast check: each tone's titles and text on its own
 * level-5 background (`bg-5` for neutral, `bg-5-{tone}` for the others), with
 * the WCAG level each line reaches. Contrast is lowest on the level-5
 * backgrounds in both modes, so text that passes there passes on every background.
 * Colors are read from the page, so the ratios follow the theme and mode on show.
 */
import { useEffect, useState } from 'preact/hooks'
import { Tag, Text, Title } from '@antadesign/anta'
import { effectiveOver, rgbOf, wcagRatio } from '../color-contrast.ts'
import styles from './ThemeContrast.module.css'

const TONES = ['neutral', 'brand', 'info', 'success', 'warning', 'critical'] as const
type Tone = (typeof TONES)[number]
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
/** `text-5` is left out: it is for disabled content, which WCAG exempts. */
const LEVELS = [1, 2, 3, 4]

const textOf = (tone: Tone, level: number) => (tone === 'neutral' ? `text-${level}` : `text-${level}-${tone}`)
/**
 * A tone's text sits on neutral surfaces and on its own tinted ones. The tile
 * shows the tinted one, the last here; the ratio is the lower of the two.
 */
const backgroundsOf = (tone: Tone) => (tone === 'neutral' ? ['bg-5'] : ['bg-5', `bg-5-${tone}`])

/** The lowest contrast of each tone's text levels, keyed by text token. */
function measure(): Record<string, number> {
  const probe = document.createElement('span')
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const color = (name: string) => {
    probe.style.color = `var(--${name})`
    return getComputedStyle(probe).color
  }
  const ratios: Record<string, number> = {}
  for (const tone of TONES) {
    const backgrounds = backgroundsOf(tone).map(color)
    for (const level of LEVELS) {
      const text = color(textOf(tone, level))
      ratios[textOf(tone, level)] = Math.min(...backgrounds.map((bg) => wcagRatio(effectiveOver(text, bg), rgbOf(bg))))
    }
  }
  probe.remove()
  return ratios
}

/** `rev` changes whenever the theme, mode, or custom CSS does. */
export default function Contrast({ rev }: { rev: number }) {
  const [ratios, setRatios] = useState<Record<string, number>>({})

  useEffect(() => {
    const frame = requestAnimationFrame(() => setRatios(measure()))
    return () => cancelAnimationFrame(frame)
  }, [rev])

  return (
    <div className={styles.contrast}>
      <Text size="small" priority="tertiary">WCAG 2 contrast on each tone's <code>bg-5</code>, its lowest-contrast background.</Text>
      <div className={styles.samples}>
        {TONES.map((tone) => {
          // AAA needs 7:1 and AA 4.5:1. Below AA the badge shows the ratio, rounded
          // down so 4.49 never reads as a passing 4.5.
          // `type` names the line's font tokens, so the badge centers on its last row.
          const line = (level: number, type: 'heading-3' | 'medium' | 'small', content: any) => {
            const value = ratios[textOf(tone, level)]
            const [label, status] = value >= 7 ? ['AAA', 'success'] : value >= 4.5 ? ['AA', 'success'] : [`${(Math.floor(value * 10) / 10).toFixed(1)}:1`, 'critical']
            return (
              <div className={styles.line}>
                {content}
                {value != null && (
                  <span className={styles.badge} style={{ fontSize: `var(--font-size-${type})`, lineHeight: `var(--line-height-${type})` }}>
                    <Tag size="small" tone={status} title={`${value.toFixed(2)}:1`}>{label}</Tag>
                  </span>
                )}
              </div>
            )
          }
          const colored = (level: number) => ({ color: `var(--${textOf(tone, level)})` })
          return (
            <section key={tone} className={styles.sample} style={{ background: `var(--${backgroundsOf(tone).at(-1)})` }}>
              {line(1, 'heading-3', <Title level={3} font="sans-serif" style={colored(1)}>{cap(tone)} title</Title>)}
              {line(2, 'medium', <Text style={colored(2)}>Four runs finished in the last 24 hours. One failed in the ledger replay and is ready to debug.</Text>)}
              {line(3, 'small', <Text size="small" style={colored(3)}>Label or status</Text>)}
              {line(4, 'small', <Text size="small" style={colored(4)}>Placeholder or timestamp</Text>)}
            </section>
          )
        })}
      </div>
    </div>
  )
}
