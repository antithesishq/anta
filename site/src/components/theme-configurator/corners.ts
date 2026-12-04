/**
 * The Corners control. It sets the radius hooks components expose, as the
 * Antithesis theme does, and skips any component with an explicit `round`
 * attribute. A base's own level writes nothing: Soft for Default and Antune,
 * Round for Antithesis, whose buttons and tabs are pills. On Antithesis, Soft
 * and Square set only these hooks; its other 1–2px corners (Expander, Slider,
 * the Checkbox box) stay as the theme sets them.
 *
 * Components without a hook or part for their radius (Tag, Checkbox, Radio,
 * Switch, Banner, Progress) keep their own corners.
 */
import type { Level } from './model.ts'

const BUTTONS = ':is(a-button, a[role="button"][data-anta], button[data-anta], input[data-anta]:is([type="reset"], [type="submit"])):not([round])'

interface Radii { button: string; field: string; card: string; dialog: string; menu: string; tab: string; expander: string }

/** `revert-layer` drops what the theme layer set, which leaves Anta's own radius. */
const ANTA = 'revert-layer'

const PRESETS: Record<Level, Radii> = {
  0: { button: '2px', field: '2px', card: '2px', dialog: '2px', menu: '2px', tab: '2px', expander: '2px' },
  1: { button: ANTA, field: ANTA, card: ANTA, dialog: ANTA, menu: ANTA, tab: ANTA, expander: ANTA },
  2: { button: '999px', field: '10px', card: '14px', dialog: '18px', menu: '12px', tab: 'calc(var(--tab-height) / 2)', expander: '10px' },
}

/** Layered rule blocks for a Corners level; empty for `own`, the base's own level. */
export function cornerRules(level: Level, own: Level = 1): string[] {
  if (level === own) return []
  const r = PRESETS[level]
  const rules = [
    `${BUTTONS} {\n  --_radius: ${r.button};\n}`,
    `a-input:not([round])::part(field),\na-input:not([round]):not(:defined)::after,\na-input-time:not([round])::part(field) {\n  border-radius: ${r.field};\n}`,
    `a-card:not([round]) {\n  --card-radius: ${r.card};\n}`,
    `a-dialog:not([round]) {\n  --dialog-radius: ${r.dialog};\n}`,
    `a-menu:not([round], a-menu[round] a-menu) {\n  --menu-radius: ${r.menu};\n}`,
    `a-tabs:not([round], [data-steps]) {\n  --tab-radius: ${r.tab};\n}`,
    `a-expander:not([round])::part(summary) {\n  border-radius: ${r.expander};\n}`,
  ]
  // A pill tab strip needs the track itself rounded, as in the Antithesis theme; other levels undo that.
  const track = 'a-tabs:not([round], [data-steps], [priority="secondary"], [priority="tertiary"])'
  if (level === 2) rules.push(`${track} {\n  border-radius: var(--tab-radius);\n}`)
  else if (own === 2) rules.push(`${track} {\n  border-radius: ${ANTA};\n}`)
  return rules
}
