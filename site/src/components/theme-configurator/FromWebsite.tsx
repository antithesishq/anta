/**
 * "From website": reads a site in a headless browser and suggests a brand
 * color (three candidates) and values for the other controls. The dev server
 * reads with local Playwright; deployments forward to the `anta-theme-reader`
 * Worker. Both answer POST /api/theme-from-url/ (see site/AGENTS.md).
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Banner, Button, Dialog, Input, Text } from '@antadesign/anta'
import { FONTS, type ThemeState } from './model.ts'
import { suggest, type Readings, type Suggestions } from './suggest.ts'
import { STATUS_TONES, harmonizedStatus } from './generate.ts'
import { seedsFor } from './sources.ts'
import { previewCss, previewTheme } from './preview-css.ts'
import styles from './ThemeConfigurator.module.css'

const ENDPOINT = '/api/theme-from-url/'
const LEVELS = { size: ['Small', 'Regular', 'Large'], corners: ['Square', 'Soft', 'Round'] } as const

type Optional = 'neutral' | 'status' | 'font' | 'size' | 'corners'

interface Result { url: string; title: string; suggestions: Suggestions }

/** Applies the chosen suggestions to a state. Exported for the parent, which also owns the preview mode. */
export function applySuggestions(state: ThemeState, s: Suggestions, brand: string | null, picked: Set<Optional>): ThemeState {
  const next: ThemeState = { ...state, seeds: { ...state.seeds }, type: { ...state.type } }
  if (brand) next.seeds.brand = brand
  if (picked.has('neutral') && s.neutral) {
    next.neutral = s.neutral.mode
    if (s.neutral.hex) next.seeds.neutral = s.neutral.hex
  }
  // The site's status colors replace the ones following the brand.
  if (picked.has('status') && s.status) {
    // Tones the site does not name keep the colors that follow the (new) brand.
    if (next.status === 'brand') {
      const own = seedsFor(next.base)
      for (const tone of STATUS_TONES) next.seeds[tone] = harmonizedStatus(own[tone], next.seeds.brand, own.brand)
    }
    next.status = 'custom'
    Object.assign(next.seeds, s.status.seeds)
  }
  if (picked.has('font') && s.font) next.type.font = s.font.id
  if (picked.has('size') && s.size) next.type.size = s.size.level
  if (picked.has('corners') && s.corners) next.corners = s.corners.level
  return next
}

/**
 * Whether the text is a web address the reader accepts: http or https, a
 * scheme-less address counts as https, and the host needs a dot (`example.com`).
 */
export function isWebAddress(text: string): boolean {
  const raw = text.trim()
  if (!raw || /\s/.test(raw)) return false
  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`)
  } catch {
    return false
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  return /^[^.]+(\.[^.]+)*\.[a-z0-9-]{2,}$/i.test(url.hostname)
}

/** A plain pencil (Lucide's `pencil`); Anta's `edit` icon has a square around it. */
function Pencil() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
      <path d="m15 5 4 4" />
    </svg>
  )
}

function Swatch({ hex }: { hex: string }) {
  return <span className={styles.swatchSmall} style={{ background: hex }} />
}

/**
 * A few components drawn with the picked suggestions, in light mode. It is the
 * configurator's preview document showing its sample view.
 */
function Sample({ state }: { state: ThemeState }) {
  const frame = useRef<HTMLIFrameElement>(null)
  // The document starts on its catalog view; until it reports the sample's
  // size the frame holds the sample's usual height and stays hidden, so the
  // dialog neither jumps nor shows the wrong content.
  const [height, setHeight] = useState(150)
  const [ready, setReady] = useState(false)
  const css = useMemo(() => previewCss(state), [state])
  const post = () => frame.current?.contentWindow?.postMessage(
    { type: 'anta-theme-preview', theme: previewTheme(state), dark: false, css, view: 'sample' },
    location.origin,
  )
  useEffect(post, [css, state.base])
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === 'anta-theme-preview-ready') post()
      if (event.data?.type === 'anta-theme-preview-size' && event.data.view === 'sample' && Number.isFinite(event.data.height)) {
        setHeight(Math.max(80, event.data.height))
        setReady(true)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  })
  return <iframe ref={frame} src="/theme-preview/" title="Sample with the picked suggestions" className={styles.fromWebsiteSample} style={{ height: `${height}px`, opacity: ready ? 1 : 0 }} />
}

export default function FromWebsite({ state, open, onOpenChange, onApply }: {
  /** The theme being edited: the sample shows it with the picked suggestions applied. */
  state: ThemeState
  open: boolean
  onOpenChange: (open: boolean) => void
  onApply: (change: (s: ThemeState) => ThemeState) => void
}) {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [brand, setBrand] = useState<string | null>(null)
  const [picked, setPicked] = useState<Set<Optional>>(new Set())
  // The address is flagged only once the user leaves the field or presses Enter.
  const [checked, setChecked] = useState(false)
  const valid = isWebAddress(url)
  const invalid = checked && !valid && url.trim() !== ''

  // Every opening starts empty. Resetting on open, not on close, keeps the
  // previous content visible while the dialog animates out.
  // Bumped on every opening, so a read still running from a previous opening is dropped.
  const row = useRef<HTMLDivElement>(null)
  const session = useRef(0)
  // The request in flight, so closing the dialog or reading another address ends it on the server too.
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    // Opening and closing both drop the read in flight.
    session.current++
    request.current?.abort()
    if (!open) return
    setUrl('')
    setChecked(false)
    setLoading(false)
    setError(null)
    setResult(null)
    setBrand(null)
    setPicked(new Set())
    // The dialog moves focus to itself as it opens; the address field takes it right after.
    const focus = setTimeout(() => row.current?.querySelector('a-input')?.shadowRoot?.querySelector('input')?.focus(), 60)
    return () => clearTimeout(focus)
  }, [open])

  // The address field takes focus with its text selected: after "Change", and after a failed read.
  const [reselect, setReselect] = useState(false)

  const read = async () => {
    setChecked(true)
    if (!valid || loading) return
    const mine = session.current
    request.current?.abort()
    const controller = request.current = new AbortController()
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(ENDPOINT, { signal: controller.signal, method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) })
      const body = await res.json().catch(() => ({ error: res.status === 404 ? 'Reading websites is not available here.' : 'Unexpected response.' }))
      if (mine !== session.current) return
      if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status}).`)
      const suggestions = suggest(body.readings as Readings)
      setResult({ url: body.url, title: body.title, suggestions })
      setBrand(suggestions.brands[0]?.hex ?? null)
      // Everything found starts picked; status only when the site names its status colors.
      setPicked(new Set((['neutral', 'status', 'font', 'size', 'corners'] as Optional[]).filter((k) => suggestions[k])))
    } catch (e) {
      if (mine !== session.current) return
      setResult(null)
      setError(e instanceof Error ? e.message : String(e))
      // The address is the likely fix: select it, ready to retype.
      setReselect(true)
    } finally {
      if (mine === session.current) setLoading(false)
    }
  }

  const change = () => {
    setResult(null)
    setChecked(false)
    setReselect(true)
  }
  useEffect(() => {
    if (!reselect) return
    setReselect(false)
    const field = row.current?.querySelector('a-input')?.shadowRoot?.querySelector('input')
    field?.focus()
    field?.select()
  }, [reselect])

  const toggle = (key: Optional, on: boolean) => setPicked((p) => {
    const next = new Set(p)
    if (on) next.add(key)
    else next.delete(key)
    return next
  })

  const s = result?.suggestions
  const sampled = useMemo(() => (s ? applySuggestions(state, s, brand, picked) : state), [state, s, brand, picked])
  const rows: { key: Optional; label: string; value: any; source: string }[] = s ? [
    s.neutral && { key: 'neutral' as const, label: 'Neutral', value: s.neutral.hex ? <><Swatch hex={s.neutral.hex} /> Custom</> : 'Grey', source: s.neutral.source },
    s.status && { key: 'status' as const, label: 'Status', value: <span className={styles.candidate}>{Object.values(s.status.seeds).map((hex) => <Swatch key={hex} hex={hex!} />)}</span>, source: s.status.source },
    s.font && { key: 'font' as const, label: 'Font', value: FONTS.find((f) => f.id === s.font!.id)!.label, source: s.font.source },
    s.size && { key: 'size' as const, label: 'Text size', value: LEVELS.size[s.size.level], source: s.size.source },
    s.corners && { key: 'corners' as const, label: 'Corners', value: LEVELS.corners[s.corners.level], source: s.corners.source },
  ].filter(Boolean) as any : []

  const current = s?.brands.find((b) => b.hex === brand)
  const apply = () => {
    if (!s) return
    const sug = s
    onApply((state) => applySuggestions(state, sug, brand, picked))
    onOpenChange(false)
  }

  return (
    <Dialog
      className={`${styles.websiteDialog} ${result ? styles.websiteDialogWide : ''}`}
      open={open}
      onStateChange={(_e: unknown, d: { next: boolean }) => onOpenChange(d.next)}
      header="Import theme from website"
      footer={
        <div className={styles.dialogFooter}>
          <span />
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          {/* One main action per step: analyze the address first, then apply what was found. */}
          {s
            ? <Button tone="brand" priority="primary" onClick={apply}>Apply</Button>
            : <Button tone="brand" priority="primary" loading={loading} disabled={!valid} onClick={read}>Analyze</Button>}
        </div>
      }
    >
      <div className={styles.fromWebsite}>
        <Text priority="secondary" className={styles.dialogIntro}>
          {s && result ? (
            <>
              Choose what to apply from <span className={styles.address}>{result.url}</span>{' '}
              <Button className={styles.inlineAction} aria-label="Edit address" priority="quaternary" size="small" paddingless onClick={change}><Pencil /></Button>
            </>
          ) : 'Enter a website’s address to get suggestions from its brand color, font, text size, and corners.'}
        </Text>
        {!(s && result) && (
          <div ref={row} className={styles.fromWebsiteRow}>
            <Input size="medium" aria-label="Website address" placeholder="example.com" value={url} disabled={loading}
              status={invalid ? 'critical' : undefined} hint={invalid ? 'Enter a web address, such as example.com.' : undefined}
              onInput={(e: any) => { setUrl(e.target.value); setChecked(false) }}
              onBlur={() => setChecked(true)}
              onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter') read() }} />
          </div>
        )}
        {error && <Banner tone="critical" message={error} />}
        {result && s && (
            <div className={styles.fromWebsiteList}>
              {s.brands.length ? (
                <>
                  <Text>Brand color</Text>
                  <div className={styles.brandRow}>
                  <div role="radiogroup" aria-label="Brand color" className={styles.brandDots}>
                    {s.brands.map((b) => (
                      <button key={b.hex} type="button" role="radio" aria-checked={b.hex === brand} aria-label={`${b.hex}, ${Math.round(b.share * 100)}% of the site's color`}
                        title={b.source} className={styles.brandDot} style={{ '--_dot': b.hex } as any} onClick={() => setBrand(b.hex)} />
                    ))}
                  </div>
                  {current && <Text size="small" priority="tertiary">{current.hex} · {Math.round(current.share * 100)}%</Text>}
                  </div>
                </>
              ) : <Text size="small" priority="tertiary" className={styles.fromWebsiteWide}>No colorful brand color found; Brand stays as it is.</Text>}
              {rows.length > 0 && <Text className={styles.chipsLabel}>Other features</Text>}
              <div className={styles.chips}>
                {rows.map((row) => {
                  const on = picked.has(row.key)
                  const label = <span className={styles.candidate}><span className={styles.chipLabel}>{row.label}:</span>{row.value}</span>
                  return (
                    <Button key={row.key} className={styles.chip} size="small" priority="tertiary" selected={on} icon={on ? 'check' : 'plus'}
                      title={row.source} onClick={() => toggle(row.key, !on)}>{label}</Button>
                  )
                })}
              </div>
              <div className={styles.fromWebsitePreview}>
                <Text>Preview</Text>
                <Sample state={sampled} />
              </div>
            </div>
        )}
      </div>
    </Dialog>
  )
}
