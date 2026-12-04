/**
 * The theme configurator's preview, rendered inside `/theme-preview/`: a
 * catalog of every component, with a text contrast check.
 * The parent page drives it with `anta-theme-preview` messages.
 */
import { useEffect, useState } from 'preact/hooks'
import { Button, Card, Checkbox, Icon, Input, Select, Tag, Text, Title } from '@antadesign/anta'
import { MIN_WIDTH, layout } from './layout.ts'
import Catalog from './ThemeCatalog.tsx'
import styles from './ThemeScreens.module.css'

type View = 'list' | 'sample'
const THEMES: Record<string, string> = { none: '/themes/default.css', antune: '/themes/antune.css', antithesis: '/themes/antithesis.css' }

/** The From website dialog's sample: stats, filters, and a row for every status tone. */
function Dashboard() {
  const stats = [
    ['Passing runs', '1,284', 'success', '+12%'],
    ['Failures', '37', 'critical', '−4%'],
    ['Core hours', '324.6', 'neutral', 'This week'],
  ] as const
  const recent = [
    ['Checkout resilience', '#1842 · main', '1h 22m', 'info', 'Running'],
    ['Payment recovery', '#1841 · main', '2h 04m', 'success', 'Passed'],
    ['Inventory consistency', '#1840 · release', '48m', 'critical', 'Failed'],
    ['Ledger replay', '#1839 · main', '36m', 'warning', 'Flaky'],
  ] as const
  return (
    <main className={styles.main}>
      <div className={styles.header}>
        <div><Title level={3}>Overview</Title><Text size="small" priority="tertiary">Checkout service · Last 30 days</Text></div>
        <div className={styles.row}>
          <Button priority="secondary">Compare</Button>
          <Button tone="brand" priority="primary" icon="plus">New run</Button>
        </div>
      </div>
      <div className={styles.stats}>
        {stats.map(([label, value, tone, delta]) => (
          <Card key={label} header={label}>
            <div className={styles.stat}><span className={styles.statValue}>{value}</span><Tag tone={tone}>{delta}</Tag></div>
          </Card>
        ))}
      </div>
      <div className={styles.filters}>
        <Input size="small" aria-label="Search runs" placeholder="Search runs…" leading={<Icon shape="search" />} />
        <Select size="small" aria-label="Scope" defaultValue="network" options={[{ value: 'network', label: 'Scope: Network' }, { value: 'storage', label: 'Scope: Storage' }]} />
        <Checkbox tone="brand" defaultChecked>Only mine</Checkbox>
      </div>
      <table className={styles.table} aria-label="Recent runs">
        <thead>
          <tr><th>Run</th><th>Ref</th><th>Duration</th><th>Status</th></tr>
        </thead>
        <tbody>
          {recent.map(([name, ref, time, tone, status]) => (
            <tr key={name}>
              <td><Text>{name}</Text></td>
              <td><Text size="small" priority="tertiary">{ref}</Text></td>
              <td><Text size="small" priority="tertiary">{time}</Text></td>
              <td><Tag tone={tone}>{status}</Tag></td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  )
}

export default function ThemeScreens() {
  const [view, setView] = useState<View>('list')
  const [width, setWidth] = useState(MIN_WIDTH)
  // Counts changes to the mode or CSS, so the catalog measures text contrast again.
  const [rev, setRev] = useState(0)

  useEffect(() => {
    const custom = document.createElement('style')
    custom.id = 'preview-custom'
    document.head.appendChild(custom)
    const onMessage = (event: MessageEvent) => {
      if (event.source !== parent || event.origin !== location.origin || event.data?.type !== 'anta-theme-preview') return
      const { theme, dark, css, view: v } = event.data
      const href = THEMES[theme]
      if (href) {
        const link = document.querySelector<HTMLLinkElement>('#preview-theme')!
        if (link.getAttribute('href') !== href) link.href = href
        const fonts = document.querySelector<HTMLLinkElement>('#preview-fonts')!
        const fontsHref = theme === 'none' ? THEMES.none : `/themes/fonts-${theme}.css`
        if (fonts.getAttribute('href') !== fontsHref) fonts.href = fontsHref
      }
      const root = document.documentElement
      let changed = root.classList.contains('dark') !== (dark === true)
      root.classList.toggle('dark', dark === true)
      if (typeof css === 'string' && custom.textContent !== css) {
        custom.textContent = css
        changed = true
      }
      if (v === 'list' || v === 'sample') setView(v)
      if (changed) setRev((r) => r + 1)
    }
    // The parent sizes the iframe to one layout's exact width. innerWidth
    // includes any scrollbar, so a scrollbar cannot drop the layout a step.
    const onResize = () => setWidth(window.innerWidth)
    onResize()
    window.addEventListener('message', onMessage)
    window.addEventListener('resize', onResize)
    parent.postMessage({ type: 'anta-theme-preview-ready' }, location.origin)
    return () => {
      window.removeEventListener('message', onMessage)
      window.removeEventListener('resize', onResize)
      custom.remove()
    }
  }, [])

  // The sample view swaps the page element, and each report names the view, so the observer follows it.
  useEffect(() => {
    // Report the content height so the parent sizes the iframe and nothing scrolls inside it.
    // Measure the page element: the document's scrollHeight never drops below the
    // iframe's current height, so it could only ever grow.
    const page = document.querySelector<HTMLElement>('[data-preview-page]')!
    const sizer = new ResizeObserver(() => {
      parent.postMessage({ type: 'anta-theme-preview-size', view, height: Math.ceil(page.getBoundingClientRect().height) }, location.origin)
    })
    sizer.observe(page)
    return () => sizer.disconnect()
  }, [view])

  const { zoom } = layout(width)
  // Below its minimum width the catalog keeps that width and is zoomed out to fit.
  const sized = zoom < 1 ? { zoom, width: `${MIN_WIDTH}px` } : undefined

  // The dialog sample: one compact screen, zoomed out to the width it is given.
  if (view === 'sample') {
    const fit = Math.min(1, width / MIN_WIDTH)
    return (
      <div className={styles.samplePage} data-preview-page>
        <div style={fit < 1 ? { zoom: fit, width: `${MIN_WIDTH}px` } : undefined}><Dashboard /></div>
      </div>
    )
  }

  return (
    <div className={styles.page} data-preview-page>
      {/* The catalog: every component in its variations. */}
      <div style={sized}><Catalog rev={rev} /></div>
    </div>
  )
}
