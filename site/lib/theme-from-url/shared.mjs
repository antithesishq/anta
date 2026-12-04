/**
 * The parts of the "From website" reader that run anywhere: address parsing,
 * the in-page style collector, and one read with a Playwright browser. The dev
 * server's reader (`read-page.mjs`) and the deployed Worker (`reader.ts`) both
 * use them, so the two return the same readings.
 *
 * Keep this file free of Node imports: the Worker bundles it.
 */

export const NAV_TIMEOUT = 20_000

/** A parsed http(s) URL, or an error message. A bare host gets https. */
export function parseUrl(raw) {
  let url
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`)
  } catch {
    return { error: 'That is not a valid address.' }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { error: 'Use an http or https address.' }
  if (url.username || url.password) return { error: 'Addresses with credentials are not supported.' }
  return { url }
}

export const isLocalName = (host) => host === 'localhost' || host.endsWith('.localhost')

/** Runs in the page: computed styles of representative elements, colors as hex. */
export function collect() {
  // Normalize any CSS color (rgb, oklch, lab, display-p3, named) to sRGB #rrggbb by
  // painting it on a one-pixel canvas: computed styles keep a color's own format,
  // so reading its text would miss every color not written in rgb().
  // Colors under 50% opacity are null; others are blended over white.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const paint = canvas.getContext('2d', { willReadFrequently: true })
  const seen = new Map()
  const hex = (value) => {
    if (!value || value === 'none' || value === 'transparent') return null
    if (seen.has(value)) return seen.get(value)
    let out = null
    if (CSS.supports('color', value)) {
      paint.clearRect(0, 0, 1, 1)
      paint.fillStyle = value
      paint.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data
      if (a >= 128) {
        const k = a / 255
        out = `#${[r, g, b].map((v) => Math.round(v * k + 255 * (1 - k)).toString(16).padStart(2, '0')).join('')}`
      }
    }
    seen.set(value, out)
    return out
  }
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    return r.width > 8 && r.height > 8 && r.top < innerHeight * 3 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.5
  }
  const backgroundOf = (el) => {
    for (let node = el; node; node = node.parentElement) {
      const c = hex(getComputedStyle(node).backgroundColor)
      if (c) return c
    }
    return '#ffffff'
  }
  const sample = (selector, limit) => [...document.querySelectorAll(selector)].filter(visible).slice(0, limit)

  const body = document.body
  const bodyStyle = getComputedStyle(body)
  // A button's fill can sit on the element, on its ::before or ::after (Duolingo),
  // or on a child that covers most of it (Spotify). Returns the fill and its corner radius.
  const fillOf = (el, r) => {
    const own = getComputedStyle(el)
    const color = hex(own.backgroundColor)
    if (color) return { color, radius: parseFloat(own.borderTopLeftRadius) || 0 }
    for (const pseudo of ['::before', '::after']) {
      const ps = getComputedStyle(el, pseudo)
      const c = ps.content !== 'none' && ps.display !== 'none' ? hex(ps.backgroundColor) : null
      if (c) return { color: c, radius: parseFloat(ps.borderTopLeftRadius) || 0 }
    }
    for (const child of [...el.querySelectorAll('*')].slice(0, 20)) {
      const cr = child.getBoundingClientRect()
      if (cr.width * cr.height < r.width * r.height * 0.6) continue
      const cs = getComputedStyle(child)
      const c = hex(cs.backgroundColor)
      if (c) return { color: c, radius: parseFloat(cs.borderTopLeftRadius) || 0 }
    }
    return null
  }
  // Anything clickable of button size with a fill or a border counts, whatever its
  // class names: many sites style plain links as their main buttons (Notion).
  // Clickables with neither are links, read below.
  const buttonEls = new Set()
  const buttons = sample('button, [role="button"], input[type="submit"], input[type="button"], a', 400).flatMap((el) => {
    const r = el.getBoundingClientRect()
    if (r.height < 20 || r.height > 88 || r.width < 40 || r.width > 480) return []
    const cs = getComputedStyle(el)
    const fill = fillOf(el, r)
    const borderWidth = parseFloat(cs.borderTopWidth) || 0
    const border = borderWidth >= 1 ? hex(cs.borderTopColor) : null
    if (!fill && !border) return []
    buttonEls.add(el)
    return [{ bg: fill?.color ?? null, fg: hex(cs.color), border, borderWidth, radius: fill ? fill.radius : parseFloat(cs.borderTopLeftRadius) || 0, height: r.height, area: r.width * r.height, top: r.top }]
  }).slice(0, 40)
  // Text links, in page order; links styled as buttons were counted above.
  const links = sample('a', 400).filter((el) => !buttonEls.has(el)).slice(0, 60).map((el) => hex(getComputedStyle(el).color)).filter(Boolean)
  const inputs = sample('input[type="text"], input[type="email"], input[type="search"], input:not([type]), textarea, select', 10).map((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0)

  // Large colored areas in the first screens: hero, header, banners, cards.
  const surfaces = []
  for (const el of [...document.querySelectorAll('body *')].slice(0, 4000)) {
    const c = hex(getComputedStyle(el).backgroundColor)
    if (!c || !visible(el)) continue
    const r = el.getBoundingClientRect()
    if (r.top > innerHeight * 2) continue
    surfaces.push({ color: c, area: r.width * r.height })
  }
  // Logo and header icon colors: fills and strokes of visible SVGs in the page's
  // top band. Lower down, a `nav` is often part of a product screenshot drawn in
  // HTML (Linear), whose icons are not the brand. Each SVG gives each of its
  // colors once, so an icon of many shapes counts no more than a simple one.
  const logo = []
  const svgs = new Set([...document.querySelectorAll('header svg, nav svg, [class*="logo" i] svg, svg[class*="logo" i], a[href="/"] svg')])
  for (const svg of svgs) {
    if (logo.length >= 60) break
    const r = svg.getBoundingClientRect()
    if (r.width < 8 || r.height < 8 || r.top > 160) continue
    const colors = new Set()
    for (const el of [svg, ...svg.querySelectorAll('*')]) {
      const cs = getComputedStyle(el)
      for (const value of [cs.fill, cs.stroke]) {
        const c = value && value !== 'none' ? hex(value) : null
        if (c) colors.add(c)
      }
    }
    logo.push(...colors)
  }

  // Custom properties declared on :root in readable stylesheets, with brand-like or status-like names.
  const vars = {}
  const rootStyle = getComputedStyle(document.documentElement)
  const NAME = /(brand|primary|accent|success|danger|error|critical|warning|info)/i
  // Tokens often sit inside @layer (Tailwind v4), @media, or @supports, or in an
  // @import. Values come from the root's computed style, so they are light mode's.
  const readRules = (rules, depth) => {
    for (const rule of rules ?? []) {
      if (rule.styleSheet && depth < 4) {
        let imported
        try { imported = rule.styleSheet.cssRules } catch { continue }
        readRules(imported, depth + 1)
        continue
      }
      if (!rule.selectorText) {
        if (rule.cssRules && depth < 4) readRules(rule.cssRules, depth + 1)
        continue
      }
      if (!rule.style || !/(^|,)\s*(:root|html)\b/.test(rule.selectorText)) continue
      for (const name of rule.style) {
        if (!name.startsWith('--') || !NAME.test(name) || name in vars || Object.keys(vars).length >= 80) continue
        const c = hex(rootStyle.getPropertyValue(name).trim())
        if (c) vars[name] = c
      }
    }
  }
  for (const sheet of document.styleSheets) {
    let rules
    try { rules = sheet.cssRules } catch { continue }
    readRules(rules, 0)
  }

  return {
    themeColor: hex(document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? ''),
    background: backgroundOf(body),
    text: hex(bodyStyle.color),
    fontFamily: bodyStyle.fontFamily,
    fontSize: parseFloat(bodyStyle.fontSize) || 16,
    surfaces,
    logo,
    buttons,
    links,
    inputRadii: inputs,
    vars,
  }
}

/**
 * Renders `url` in a fresh context of `browser` and returns the raw readings.
 * Aborting `signal` closes the context, which rejects the read.
 */
export async function readWith(browser, url, { signal } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light', javaScriptEnabled: true })
  const stop = () => context.close().catch(() => {})
  signal?.addEventListener('abort', stop, { once: true })
  try {
    if (signal?.aborted) throw new Error('Read aborted.')
    const page = await context.newPage()
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT })
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
    const readings = await page.evaluate(collect)
    return { url: page.url(), title: await page.title(), readings }
  } finally {
    signal?.removeEventListener('abort', stop)
    await stop()
  }
}
