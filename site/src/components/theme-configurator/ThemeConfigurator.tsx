/**
 * The theme configurator on `/theming/`. It builds a theme on Anta's default
 * styles. Controls on the left, every component on
 * the right (an iframe of `/theme-preview/`), and View CSS for the generated
 * file. The configurator only generates CSS; see the "Theme configurator"
 * section of `site/AGENTS.md`.
 *
 * The control positions live in the URL's `theme` parameter, so a link
 * reopens the same theme.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Button } from '@antadesign/anta'
import { decodeState, encodeState, stateFor, type ThemeState } from './model.ts'
import { exportedCss, previewCss, previewTheme, shippedCss } from './preview-css.ts'
import { seedsFor } from './sources.ts'
import RailTheme from './RailTheme.tsx'
import ViewCssDialog from './ViewCssDialog.tsx'
import { SIDE_BY_SIDE, layout } from './layout.ts'
import styles from './ThemeConfigurator.module.css'

const PARAM = 'theme'
/** The controls panel's fixed width. */
const PANEL_WIDTH = 300
/** The widest the configurator gets: the panel plus screens about 1,100px wide. */
const MAX_WIDTH = 1400

export default function ThemeConfigurator() {
  const [state, setState] = useState<ThemeState>(() => stateFor('default'))
  const [restored, setRestored] = useState(false)
  // Bumped when seeds change from outside the color pickers, which read their value only at mount.
  const [pickerRev, setPickerRev] = useState(0)
  const [dark, setDark] = useState(false)
  const [cssOpen, setCssOpen] = useState(false)
  const [available, setAvailable] = useState(0)
  const [frameHeight, setFrameHeight] = useState(800)
  const frame = useRef<HTMLIFrameElement>(null)
  const outer = useRef<HTMLDivElement>(null)
  const sticky = useRef<HTMLDivElement>(null)

  // The sticky offset depends on the controls' height (see .panelSticky).
  useEffect(() => {
    const el = sticky.current
    if (!el) return
    const observer = new ResizeObserver(() => el.style.setProperty('--_panel-height', `${el.offsetHeight}px`))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // The configurator fills the space it has. Measure that space.
  useEffect(() => {
    const el = outer.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setAvailable(Math.floor(entry.contentRect.width)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Restore in an effect, never in the useState initializer: Preact skips
  // attribute patching during hydration (see site/AGENTS.md).
  useEffect(() => {
    const raw = new URLSearchParams(location.search).get(PARAM)
    // Links made when Antune and Antithesis were bases open as the default theme,
    // and links with a neutral choice open tinted: neither has a control now.
    const saved = raw ? decodeState(raw, seedsFor) : stateFor('default')
    setState(saved.base === 'default' ? { ...saved, neutral: 'tinted' } : stateFor('default'))
    setRestored(true)
    setPickerRev((r) => r + 1)
  }, [])

  // Follow the site's light/dark switch; the panel's control can still override it.
  useEffect(() => {
    const root = document.documentElement
    const read = () => setDark(root.classList.contains('dark'))
    read()
    const observer = new MutationObserver(read)
    observer.observe(root, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  // A picker drag changes the state on every step, and Safari limits how often
  // the URL may change, so the link is written once the state settles.
  useEffect(() => {
    if (!restored) return
    const timer = setTimeout(() => {
      const url = new URL(location.href)
      const encoded = encodeState(state, seedsFor)
      if (encoded === encodeState(stateFor('default'), seedsFor)) url.searchParams.delete(PARAM)
      else url.searchParams.set(PARAM, encoded)
      history.replaceState(history.state, '', url)
    }, 300)
    return () => clearTimeout(timer)
  }, [state, restored])

  const update = (fn: (s: ThemeState) => ThemeState) => setState(fn)
  const shipped = shippedCss(state)
  const exported = useMemo(() => exportedCss(state), [state])
  const custom = exported !== shipped
  const generated = previewCss(state, exported)
  /** Every control returns to Anta's own value. */
  const reset = () => {
    setState(stateFor('default'))
    setPickerRev((r) => r + 1)
  }

  const post = () => frame.current?.contentWindow?.postMessage(
    { type: 'anta-theme-preview', theme: previewTheme(state), dark, css: generated, view: 'list' },
    location.origin,
  )
  useEffect(post, [generated, dark, state.base])
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === 'anta-theme-preview-ready') post()
      // The preview never scrolls: the iframe takes its content's height.
      if (event.data?.type === 'anta-theme-preview-size' && Number.isFinite(event.data.height)) setFrameHeight(Math.max(200, event.data.height))
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  })

  // Side by side while the preview keeps a useful width; stacked below that.
  // The configurator fills the page up to MAX_WIDTH, then centers.
  const total = Math.min(available, MAX_WIDTH)
  const sideBySide = total >= PANEL_WIDTH + SIDE_BY_SIDE + 1
  const preview = layout(sideBySide ? total - PANEL_WIDTH - 1 : total - 2)
  const width = total || undefined

  return (
    <div ref={outer} className={styles.outer}>
    <div className={sideBySide ? styles.configurator : `${styles.configurator} ${styles.stacked}`} style={width ? { width: `${width}px` } : undefined}>
      <aside className={styles.panel} aria-label="Theme controls">
        {/* Stays in view while the page scrolls the preview. It never scrolls
            inside itself: taller than the window, it sticks by its bottom edge. */}
        <div ref={sticky} className={styles.panelSticky}>
        <RailTheme state={state} update={update} pickerRev={pickerRev} dark={dark} onDark={setDark}
          onWebsite={(change) => {
            setState(change)
            setPickerRev((r) => r + 1)
          }} />
        {/* One stack of buttons 8px apart. */}
        <div className={styles.footer}>
          <div className={styles.footerActions}>
            <Button tone="brand" priority="primary" className={styles.footerButton} onClick={() => setCssOpen(true)}>View CSS</Button>
            {custom && <Button priority="quaternary" size="small" className={styles.footerButton} onClick={reset}>Reset theme</Button>}
          </div>
        </div>
        </div>
      </aside>
      <section className={styles.preview} aria-label="Theme preview">
        <iframe ref={frame} src="/theme-preview/" title={`Theme preview: all components${custom ? ', custom theme' : ''}`}
          className={styles.frame} style={{ height: `${frameHeight}px`, ...(available ? { width: `${preview.width}px` } : {}) }} />
      </section>
      <ViewCssDialog open={cssOpen} onOpenChange={setCssOpen} css={exported} base={state.base} custom={custom}
        previewFont={state.base !== 'default' && state.type.font === 'default'} />
    </div>
    </div>
  )
}
