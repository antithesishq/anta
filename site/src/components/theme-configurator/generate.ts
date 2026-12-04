/**
 * Turns configurator state into CSS. Pure: no DOM, no Preact, so it runs in
 * `node --test`.
 *
 * Anta derives every color from its seeds, so a theme built on Default sets
 * seeds and little else. The theme file contains only what differs from Anta.
 */
import type { Tone } from '../theming-lab-formulas.ts'
import { FONTS, OWN_CORNERS, defaultState, type ThemeState } from './model.ts'
import { cornerRules } from './corners.ts'
import { hexToOklch, oklchToHex } from './color.ts'
import { rederive } from './rederive.ts'
import type { Templates } from './templates.ts'

const fmt = (n: number) => String(+n.toFixed(4))

export const STATUS_TONES = ['info', 'success', 'warning', 'critical'] as const

/**
 * Effective seed per tone, after the Neutral and Status controls. `own` is the
 * base's own seeds: Anta's for Default.
 */
export function effectiveSeeds(state: ThemeState, own: Record<Tone, string> = defaultState().seeds): Record<Tone, string> {
  const seeds = { ...state.seeds }
  if (state.status === 'brand') for (const tone of STATUS_TONES) seeds[tone] = harmonizedStatus(own[tone], state.seeds.brand, own.brand)
  if (state.neutral === 'tinted') seeds.neutral = tintedNeutral(state.seeds.brand, own)
  else if (state.neutral === 'grey') seeds.neutral = greyNeutral(own.neutral)
  return seeds
}

/** Below this chroma a brand is grey: its hue is rounding noise, so nothing follows it. */
const GREY_BRAND = 0.005

/** How far a status hue leans toward a brand: a quarter of the gap, at most 15°. */
const lean = (statusHue: number, brandHue: number) => {
  const gap = ((brandHue - statusHue + 540) % 360) - 180
  return Math.sign(gap) * Math.min(15, Math.abs(gap) / 4)
}
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/**
 * A status color that follows the brand. Everything is relative to the base's
 * own brand, so that brand gives the base's own status color exactly. The hue
 * moves at most 8° and chroma at most 15%, so each status keeps its meaning:
 * red stays red. Lightness follows half the brand's change.
 */
export function harmonizedStatus(status: string, brand: string, ownBrand: string): string {
  if (brand.toLowerCase() === ownBrand.toLowerCase()) return status
  const s = hexToOklch(status)
  const b = hexToOklch(brand)
  const o = hexToOklch(ownBrand)
  const turn = b.c < GREY_BRAND ? 0 : clamp(lean(s.h, b.h) - lean(s.h, o.h), -8, 8)
  const h = (s.h + turn + 360) % 360
  const c = s.c * clamp(b.c / Math.max(o.c, 1e-4), 0.85, 1.15)
  const l = clamp(s.l + (b.l - o.l) / 2, 0.4, 0.75)
  return oklchToHex({ l, c, h })
}

/**
 * Tinted keeps the base's own neutral, a low-chroma grey whose hue sits a
 * fixed step from the brand's, and turns its hue with the brand. The base's
 * brand therefore gives exactly the base's neutral, and so does a grey brand,
 * which has no hue to turn it by.
 */
export function tintedNeutral(brand: string, own: Record<Tone, string> = defaultState().seeds): string {
  if (brand.toLowerCase() === own.brand || hexToOklch(brand).c < GREY_BRAND) return own.neutral
  const ownBrand = hexToOklch(own.brand)
  const ownNeutral = hexToOklch(own.neutral)
  const h = (hexToOklch(brand).h + ownNeutral.h - ownBrand.h + 360) % 360
  return `oklch(${fmt(ownNeutral.l)} ${fmt(ownNeutral.c)} ${fmt(h)})`
}

/**
 * The base's neutral with no chroma. Every neutral formula caps its chroma at
 * the seed's, so this turns the whole neutral scale grey. The hue is written
 * out, because a grey hex has none and the formulas would read it as 0.
 */
export function greyNeutral(neutral: string): string {
  const { l, h } = hexToOklch(neutral)
  return `oklch(${fmt(l)} 0 ${fmt(h)})`
}

const TEXT_SIZE = [0.92, 1, 1.08] as const

function typeLines(t: Templates, state: ThemeState): string[] {
  const lines: string[] = []
  const font = FONTS.find((f) => f.id === state.type.font)
  if (font?.stack) lines.push(`--sans-serif: ${font.stack};`)
  const k = TEXT_SIZE[state.type.size]
  if (k !== 1) for (const [name, px] of Object.entries(t.fontSizes)) lines.push(`${name}: ${Math.round(px * k)}px;`)
  return lines
}

const block = (selector: string, lines: string[]) => (lines.length ? `${selector} {\n${lines.map((l) => `  ${l}`).join('\n')}\n}` : '')

/**
 * The theme file for a theme built on Default. Empty when nothing differs.
 *
 * Seeds and type tokens stay unlayered, as in `tokens.css` and
 * both shipped themes: a layered override of an unlayered token loses. The
 * file must load after `tokens.css`. Component rules go in `@layer anta.theme`.
 */
export function renderTheme(t: Templates, state: ThemeState): string {
  const d0 = defaultState().seeds
  const seeds = effectiveSeeds(state)

  const rootLines = (Object.keys(seeds) as Tone[]).filter((k) => seeds[k] !== d0[k]).map((k) => `--anta-seed-${k}: ${seeds[k]};`)
  rootLines.push(...typeLines(t, state))

  const layered: string[] = []
  layered.push(...cornerRules(state.corners, OWN_CORNERS[state.base]).map((b) => b.replace(/^/gm, '  ')))

  const tokens = [block(':root, .light', rootLines)].filter(Boolean)
  const components = layered.filter(Boolean)
  if (!tokens.length && !components.length) return ''
  const parts = ['@layer base, anta, components, utilities;\n@layer anta.reset, anta.components, anta.theme;', ...tokens]
  if (components.length) parts.push(`@layer anta.theme {\n${components.join('\n\n')}\n}`)
  return `${parts.join('\n\n')}\n`
}

const LAYER_HEADER = /^@layer base, anta, components, utilities;\n@layer anta\.reset, anta\.components, anta\.theme;\n\n/

/**
 * A shipped theme (Antune, Antithesis) re-derived for the state's seeds (see
 * `rederive.ts`), followed by the type and corner controls. The theme's own
 * seeds, Anta's type, and the theme's own corners give back the shipped file.
 */
export function renderShipped(t: Templates, state: ThemeState, css: string, own: Record<Tone, string>): string {
  const to = effectiveSeeds(state, own)
  // The neutral seed may be an oklch() string (Tinted); rederive works in hex.
  const toHex = { ...to, neutral: to.neutral.startsWith('#') ? to.neutral : oklchToHex(parseOklch(to.neutral)) }
  let out = rederive(css, own, toHex, { greyNeutral: state.neutral === 'grey' })
  // Seeds the theme does not declare still drive Anta's formula tokens it leaves alone.
  const added = (Object.keys(to) as Tone[]).filter((k) => to[k] !== own[k] && !new RegExp(`--anta-seed-${k}\\s*:`).test(css))
  if (added.length) out = `${out.trimEnd()}\n\n:root, .light {\n${added.map((k) => `  --anta-seed-${k}: ${to[k]};`).join('\n')}\n}\n`
  // Only the type and corner lines: seeds and neutral tokens come from the re-derived file.
  const extras = renderTheme(t, { ...defaultState(), base: state.base, type: state.type, corners: state.corners })
  if (extras) out = `${out.trimEnd()}\n\n/* Type and shape from the theme configurator. */\n${extras.replace(LAYER_HEADER, '')}`
  return out
}

function parseOklch(value: string) {
  const [l, c, h] = value.replace(/^oklch\(|\)$/g, '').trim().split(/\s+/).map(Number)
  return { l, c, h }
}
