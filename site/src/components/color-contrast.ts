/**
 * Color resolution and WCAG contrast, shared by the accessibility matrix and
 * the theme configurator's contrast view.
 */

// ─── Color resolution ─────────────────────────────────────────────────────
// One shared canvas resolves any CSS color (hex, hex+alpha, color-mix)
// to its sRGB pixel value. Compositing text-over-bg is a 2-step paint:
// fill bg, then fill text on top, then read back the final pixel — alpha is
// handled natively by the canvas, which is exactly what we want for
// transparent text colors.

let _canvas: HTMLCanvasElement | null = null
function ctx() {
  if (!_canvas) {
    _canvas = document.createElement('canvas')
    _canvas.width = 1
    _canvas.height = 1
  }
  return _canvas.getContext('2d', { willReadFrequently: true })!
}

export function rgbOf(color: string): [number, number, number] {
  const c = ctx()
  c.clearRect(0, 0, 1, 1)
  c.fillStyle = color
  c.fillRect(0, 0, 1, 1)
  const d = c.getImageData(0, 0, 1, 1).data
  return [d[0], d[1], d[2]]
}
export function effectiveOver(textColor: string, bgColor: string): [number, number, number] {
  const c = ctx()
  c.clearRect(0, 0, 1, 1)
  c.fillStyle = bgColor
  c.fillRect(0, 0, 1, 1)
  c.fillStyle = textColor
  c.fillRect(0, 0, 1, 1)
  const d = c.getImageData(0, 0, 1, 1).data
  return [d[0], d[1], d[2]]
}

// ─── WCAG (relative-luminance ratio) ──────────────────────────────────────
function relLuminance(rgb: [number, number, number]): number {
  const lin = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])
}
export function wcagRatio(a: [number, number, number], b: [number, number, number]): number {
  const La = relLuminance(a), Lb = relLuminance(b)
  const hi = Math.max(La, Lb), lo = Math.min(La, Lb)
  return (hi + 0.05) / (lo + 0.05)
}
