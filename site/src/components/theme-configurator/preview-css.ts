/** The CSS a theme state exports, and what the `/theme-preview/` iframe needs to show it. */
import type { ThemeState } from './model.ts'
import { renderShipped, renderTheme } from './generate.ts'
import { templates as t, SHIPPED_THEMES, seedsFor } from './sources.ts'

/** The shipped file a base starts from; empty for Default. */
export const shippedCss = (state: ThemeState) => (state.base === 'default' ? '' : SHIPPED_THEMES[state.base])

/**
 * Default writes only what differs from Anta. A shipped base writes its whole
 * theme file, re-derived for the controls; unchanged, that is the file as shipped.
 */
export function exportedCss(state: ThemeState): string {
  return state.base === 'default' ? renderTheme(t, state) : renderShipped(t, state, shippedCss(state), seedsFor(state.base))
}

/** The preview loads the shipped theme itself; the custom CSS replaces it when edited. */
export function previewCss(state: ThemeState, exported = exportedCss(state)): string {
  return exported !== shippedCss(state) ? exported : ''
}

export const previewTheme = (state: ThemeState) => (state.base === 'default' ? 'none' : state.base)
