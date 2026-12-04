/**
 * Preview sizing. The preview is one column that fills the space it has. A
 * screen needs `MIN_WIDTH` to lay out properly; in a narrower space (a phone)
 * it keeps that width and is zoomed out to fit.
 */

/** The narrowest a screen lays out at. */
export const MIN_WIDTH = 640
/** The preview's smallest useful width beside the controls panel. */
export const SIDE_BY_SIDE = 560

export interface Layout {
  /** 1 while screens fit at their own size; below 1 on narrow spaces. */
  zoom: number
  /** Width of the preview, padding included. */
  width: number
}

export function layout(available: number): Layout {
  // Floor so rounding never makes a screen a fraction wider than its space.
  const zoom = Math.floor(Math.max(0.1, Math.min(1, available / MIN_WIDTH)) * 10000) / 10000
  return { zoom, width: Math.max(0, Math.floor(available)) }
}
