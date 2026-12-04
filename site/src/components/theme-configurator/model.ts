/**
 * Theme configurator state. The configurator only generates CSS: this state
 * records the control positions, and `generate.ts` turns it into the theme file.
 */
import { SEED, TONES, type Tone } from '../theming-lab-formulas.ts'

/** Index into a three-way control: 0 = first option, 1 = Anta's default, 2 = last option. */
export type Level = 0 | 1 | 2
export type Mode = 'light' | 'dark'
export type NeutralMode = 'grey' | 'tinted' | 'custom'
/** `brand`: status colors follow the brand (Anta's brand gives Anta's); `custom`: `seeds` holds them. */
export type StatusMode = 'brand' | 'custom'
export type Base = 'default' | 'antune' | 'antithesis'

/** System font stacks only: themes must not load hosted fonts. */
export const FONTS = [
  { id: 'default', label: 'Default', stack: '' },
  { id: 'system', label: 'System UI', stack: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  { id: 'neo-grotesque', label: 'Neo-grotesque', stack: 'Inter, Roboto, "Helvetica Neue", "Arial Nova", "Nimbus Sans", Arial, sans-serif' },
  { id: 'humanist', label: 'Humanist', stack: 'Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", source-sans-pro, sans-serif' },
  { id: 'geometric', label: 'Geometric', stack: 'Avenir, Montserrat, Corbel, "URW Gothic", source-sans-pro, sans-serif' },
] as const
export type FontId = (typeof FONTS)[number]['id']

export interface TypeSettings {
  font: FontId
  size: Level
}

export interface ThemeState {
  base: Base
  seeds: Record<Tone, string>
  /** `tinted` turns the base's neutral with the brand hue (the base's brand gives its own neutral); `custom` uses `seeds.neutral`; `grey` drops neutral chroma. */
  neutral: NeutralMode
  status: StatusMode
  type: TypeSettings
  /** Corner style: Square, Soft, Round. A base starts at its own; see `OWN_CORNERS`. */
  corners: Level
}

/** Each base's own corner style: Anta's and Antune's are Soft; Antithesis has pill buttons and tabs. */
export const OWN_CORNERS: Record<Base, Level> = { default: 1, antune: 1, antithesis: 2 }

/** Anta's own values, so the default state generates an empty theme. */
export const defaultState = (): ThemeState => ({
  base: 'default',
  seeds: { ...SEED },
  neutral: 'tinted',
  status: 'brand',
  type: { font: 'default', size: 1 },
  corners: 1,
})

/**
 * A fresh state for a base: the theme as it is. It starts from the base's own
 * seeds (Antithesis declares some of its own; Anta's when none are given) and
 * its own corner style, so the controls show the theme's values.
 */
export const stateFor = (base: Base, seeds: Record<Tone, string> = SEED): ThemeState => ({ ...defaultState(), base, seeds: { ...seeds }, corners: OWN_CORNERS[base] })

/** Looks up a base's own seeds. */
export type SeedsFor = (base: Base) => Record<Tone, string>
const antaSeeds: SeedsFor = () => SEED

const HEX = /^#[0-9a-f]{6}$/i
const isLevel = (v: unknown): v is Level => v === 0 || v === 1 || v === 2

/** Serialise the state as JSON for the URL's `theme` parameter, leaving out whatever matches the base's defaults. */
export function encodeState(state: ThemeState, seedsFor: SeedsFor = antaSeeds): string {
  const d = defaultState()
  const own = seedsFor(state.base)
  const seeds = Object.fromEntries(TONES.filter((t) => state.seeds[t] !== own[t]).map((t) => [t, state.seeds[t]]))
  const out: Record<string, unknown> = { v: 3 }
  if (state.base !== d.base) out.base = state.base
  if (Object.keys(seeds).length) out.seeds = seeds
  if (state.neutral !== d.neutral) out.neutral = state.neutral
  if (state.status !== d.status) out.status = state.status
  if (JSON.stringify(state.type) !== JSON.stringify(d.type)) out.type = state.type
  if (state.corners !== OWN_CORNERS[state.base]) out.corners = state.corners
  return JSON.stringify(out)
}

/** Parse `encodeState` output. Unknown or malformed fields fall back to defaults. */
export function decodeState(json: string, seedsFor: SeedsFor = antaSeeds): ThemeState {
  const state = defaultState()
  let raw: any
  try {
    raw = JSON.parse(json)
  } catch {
    return state
  }
  if (!raw || typeof raw !== 'object') return state
  if (raw.base === 'antune' || raw.base === 'antithesis' || raw.base === 'default') state.base = raw.base
  // Seeds in the link are changes from the base's own seeds.
  state.seeds = { ...seedsFor(state.base) }
  for (const t of TONES) if (typeof raw.seeds?.[t] === 'string' && HEX.test(raw.seeds[t])) state.seeds[t] = raw.seeds[t].toLowerCase()
  if (raw.neutral === 'grey' || raw.neutral === 'tinted' || raw.neutral === 'custom') state.neutral = raw.neutral
  if (raw.status === 'brand' || raw.status === 'custom') state.status = raw.status
  if (raw.type && typeof raw.type === 'object') {
    const font = FONTS.find((f) => f.id === raw.type.font)
    if (font) state.type.font = font.id
    if (isLevel(raw.type.size)) state.type.size = raw.type.size
  }
  state.corners = isLevel(raw.corners) ? raw.corners : OWN_CORNERS[state.base]
  return state
}
