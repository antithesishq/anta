/** The theme controls. */
import { useState } from 'preact/hooks'
import { Button, Select } from '@antadesign/anta'
import ColorPicker from '../ColorPicker'
import FromWebsite from './FromWebsite.tsx'
import { FONTS, type FontId, type Level, type ThemeState } from './model.ts'
import { Field, Seg, type Update } from './controls.tsx'
import { seedsFor } from './sources.ts'
import { effectiveSeeds, harmonizedStatus } from './generate.ts'
import styles from './ThemeConfigurator.module.css'

const STATUS = ['info', 'success', 'warning', 'critical'] as const

function Section({ title, children }: { title: string; children: any }) {
  const id = `theme-section-${title.toLowerCase()}`
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h3 id={id} className={styles.sectionHeader}>{title}</h3>
      <div className={styles.form}>{children}</div>
    </section>
  )
}

export default function RailTheme({ state, update, onWebsite, pickerRev, dark, onDark }: {
  state: ThemeState
  update: Update
  /** Applies suggestions read from a website. */
  onWebsite: (change: (s: ThemeState) => ThemeState) => void
  /** Changes when seeds change from outside the pickers, so they remount with the new value. */
  pickerRev: number
  /** The preview's color mode. It is not part of the theme. */
  dark: boolean
  onDark: (dark: boolean) => void
}) {
  const [statusRev, setStatusRev] = useState(0)
  const [websiteOpen, setWebsiteOpen] = useState(false)
  const own = seedsFor(state.base)
  const inUse = effectiveSeeds(state, own)
  const isStatus = (tone: string): tone is (typeof STATUS)[number] => (STATUS as readonly string[]).includes(tone)
  /** A status color following the brand. */
  const following = (tone: (typeof STATUS)[number], brand: string) => harmonizedStatus(own[tone], brand, own.brand)
  /** Pickers show the color in use: a status color may be following the brand. */
  const pickerValue = (tone: keyof ThemeState['seeds']) => (tone === 'neutral' ? state.seeds.neutral : inUse[tone])
  /**
   * Pickers read their value at mount: status pickers remount when the brand
   * changes (they may follow it) or after Reset. The key ignores the status
   * mode, so the first edit, which switches to custom, does not remount mid-drag.
   */
  const pickerKey = (tone: keyof ThemeState['seeds']) =>
    isStatus(tone) ? `${tone}:${pickerRev}:${statusRev}:${state.seeds.brand}` : `${tone}:${pickerRev}`

  const setSeed = (tone: keyof ThemeState['seeds'], hex: string) => update((s) => {
    // The first status edit overrides all four, starting from the colors following the brand.
    if (isStatus(tone) && s.status === 'brand') {
      const seeds = { ...s.seeds, ...Object.fromEntries(STATUS.map((x) => [x, following(x, s.seeds.brand)])) }
      return { ...s, status: 'custom', seeds: { ...seeds, [tone]: hex } }
    }
    return { ...s, seeds: { ...s.seeds, [tone]: hex } }
  })
  /** Custom status colors that differ from the ones following the brand. */
  const statusOverridden = state.status === 'custom' && STATUS.some((tone) => state.seeds[tone] !== following(tone, state.seeds.brand))
  /** Drops the status overrides: back to following the brand. */
  const resetStatus = () => {
    update((s) => ({ ...s, status: 'brand', seeds: { ...s.seeds, ...Object.fromEntries(STATUS.map((tone) => [tone, own[tone]])) } }))
    setStatusRev((r) => r + 1)
  }

  /**
   * The site's shared color picker: a field that opens
   * the pad and HEX/RGB/HSL/OKLCH entry. It reads `value` only at mount, so
   * `pickerRev` remounts it after outside changes such as Reset.
   */
  const colorField = (tone: keyof ThemeState['seeds'], label: string) => (
    <ColorPicker key={pickerKey(tone)} size="medium" layout="bare" label={label} value={pickerValue(tone)} onChange={(hex: string) => setSeed(tone, hex.slice(0, 7))} />
  )
  const picker = (tone: keyof ThemeState['seeds'], label: string, action?: any) => (
    <Field key={tone} label={label} action={action}>{colorField(tone, label)}</Field>
  )

  return (
    <div className={styles.panelBody}>
      <Section title="Colors">
        {/* The brand is the seed the colors below follow, so it comes first. */}
        {picker('brand', 'Brand color', (
          <Button priority="quaternary" size="small" paddingless onClick={() => setWebsiteOpen(true)}>Pick from website</Button>
        ))}
        <FromWebsite state={state} open={websiteOpen} onOpenChange={setWebsiteOpen} onApply={onWebsite} />
        <Seg label="Neutral" options={['Grey', 'Tinted', 'Custom']}
          value={['grey', 'tinted', 'custom'].indexOf(state.neutral)}
          onChange={(i) => update((s) => ({ ...s, neutral: (['grey', 'tinted', 'custom'] as const)[i] }))} />
        {state.neutral === 'custom' && picker('neutral', 'Custom neutral')}
        {/* The four status colors, two by two. They follow the brand until one is
            changed; Reset then returns them to following it. */}
        <div className={styles.statusGrid}>
          {STATUS.map((tone) => picker(tone, tone[0].toUpperCase() + tone.slice(1)))}
        </div>
        {statusOverridden && (
          <Button priority="quaternary" size="small" paddingless className={styles.textAction} onClick={resetStatus}>Reset status colors</Button>
        )}
      </Section>

      <Section title="Type">
        <Field label="Font">
          <Select aria-label="Font" value={state.type.font}
            options={FONTS.map((f) => ({ value: f.id, label: f.label }))}
            onValueChange={(v: FontId | null) => v && update((s) => ({ ...s, type: { ...s.type, font: v } }))} />
        </Field>
        <Seg label="Text size" options={['Small', 'Regular', 'Large']} value={state.type.size}
          onChange={(i) => update((s) => ({ ...s, type: { ...s.type, size: i as Level } }))} />
      </Section>

      <Section title="Shape">
        <Seg label="Corners" options={['Square', 'Soft', 'Round']} value={state.corners}
          onChange={(i) => update((s) => ({ ...s, corners: i as Level }))} />
      </Section>

      <Section title="Preview">
        <Seg label="Color mode" options={['Light', 'Dark']} value={dark ? 1 : 0} onChange={(i) => onDark(i === 1)} />
      </Section>

    </div>
  )
}
