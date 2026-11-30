import { useEffect, useState } from 'preact/hooks'
import { Button, Menu, MenuItem, Tooltip } from '@antadesign/anta'

/**
 * Palette switcher. Switching a theme swaps the href of the stable
 * palette <link> that DocsLayout.astro renders on every page (persisted across
 * ClientRouter swaps). The choice lives in localStorage under `anta-palette`;
 * DocsLayout's inline head script applies it before paint on cold loads, so
 * this island only reflects the value and handles changes.
 */
const KEY = 'anta-palette'
const LINK_ID = 'palette-link'
const DEFAULT_PALETTE = {
  value: 'antithesis',
  label: 'Antithesis',
  href: '/themes/antithesis.css',
  fonts: '/themes/fonts-antithesis.css',
  tooltip: 'Warm colors, pill buttons, and square text fields',
} as const
const PALETTES = [
  { value: 'none', label: 'None', href: '/themes/default.css', fonts: '/themes/default.css' },
  { value: 'antune', label: 'Antune', href: '/themes/antune.css', fonts: '/themes/fonts-antune.css', tooltip: 'Hand-tuned reference colors' },
  DEFAULT_PALETTE,
] as const
type Palette = typeof PALETTES[number]

// Announce a palette change so live token readouts (e.g. the Colors page
// swatches) can re-read their computed values — CSS repaints on its own, but
// JS that snapshotted a value needs the nudge.
const notify = () => window.dispatchEvent(new Event('anta-palette-change'))

function applyPalette({ href, fonts: fontsHref }: Palette) {
  const link = document.getElementById(LINK_ID) as HTMLLinkElement | null
  const fonts = document.getElementById('palette-fonts-link') as HTMLLinkElement | null
  if (fonts) fonts.href = fontsHref
  if (!link || link.getAttribute('href') === href) {
    notify()
    return
  }
  // Wait for the stylesheet to apply before re-reading computed values.
  link.addEventListener('load', notify, { once: true })
  link.href = href
}

export default function ThemeSwitcher() {
  const [selected, setSelected] = useState<Palette>(DEFAULT_PALETTE)
  const [open, setOpen] = useState(false)

  // Reflect the stored choice once mounted (the inline head script already
  // applied the stylesheet before paint).
  useEffect(() => {
    const href = document.getElementById(LINK_ID)?.getAttribute('href')
    setSelected(PALETTES.find(palette => palette.href === href) ?? DEFAULT_PALETTE)
  }, [])

  function select(palette: Palette) {
    if (palette === selected) return
    setSelected(palette)
    try {
      localStorage.setItem(KEY, palette.value)
    } catch {}
    applyPalette(palette)
    ;(window as any).posthog?.capture('theme_switched', { theme: palette.value })
  }

  return (
    <>
      <Button
        className="palette-trigger"
        priority="tertiary"
        tone="neutral"
        icon="theme"
        iconTrailing="chevron-down"
        aria-label={`Theme: ${selected.label}`}
        aria-haspopup="menu"
        aria-expanded={open ? 'true' : 'false'}
        aria-controls="palette-menu"
      >
        <a-button-label><span className="palette-prefix">Theme:</span>{' '}{selected.label}</a-button-label>
      </Button>
      <Menu id="palette-menu" placement="bottom-end" aria-label="Theme" onStateChange={(_, { next }) => setOpen(next)}>
        {PALETTES.map(palette => (
          <MenuItem
            key={palette.value}
            label={palette.label}
            selectionIndicator="check"
            selected={palette === selected}
            onSelect={() => select(palette)}
          >
            {'tooltip' in palette && <Tooltip>{palette.tooltip}</Tooltip>}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
