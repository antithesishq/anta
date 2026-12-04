import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { decodeState, defaultState, encodeState, stateFor } from '../site/src/components/theme-configurator/model.ts'
import { readTemplates } from '../site/src/components/theme-configurator/templates.ts'
import { MIN_WIDTH, layout } from '../site/src/components/theme-configurator/layout.ts'
import { harmonizedStatus, renderShipped, renderTheme, tintedNeutral } from '../site/src/components/theme-configurator/generate.ts'
import { shippedSeeds } from '../site/src/components/theme-configurator/rederive.ts'
import { hexToOklch } from '../site/src/components/theme-configurator/color.ts'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')
const tokens = await read('../src/tokens.css')
const t = readTemplates(tokens)

test('font sizes come from the shipped tokens.css, and reading fails loudly when they move', () => {
  assert.equal(t.fontSizes['--font-size-medium'], 15)
  assert.throws(() => readTemplates(tokens.replaceAll('--font-size-', '--type-size-')), /font sizes not found/)
})

test('the default state generates no theme', () => {
  assert.equal(renderTheme(t, defaultState()), '')
})

test('a brand change emits only seeds, unlayered like tokens.css', () => {
  const state = defaultState()
  state.seeds.brand = '#0f766e'
  const css = renderTheme(t, state)
  assert.match(css, /^@layer base, anta, components, utilities;/)
  // The brand seed, the default Tinted neutral turning with it, and the status colors following it.
  assert.match(css, /\n:root, \.light \{\n  --anta-seed-neutral: oklch\([^)]+\);\n  --anta-seed-brand: #0f766e;\n  --anta-seed-info: #[0-9a-f]{6};/)
  assert.doesNotMatch(css, /--button-|--bg-|--text-|@layer anta\.theme \{/)
  // With a custom neutral and custom status colors, only the brand seed changes.
  const fixed = { ...state, neutral: 'custom', status: 'custom' }
  assert.match(renderTheme(t, fixed), /\n:root, \.light \{\n  --anta-seed-brand: #0f766e;\n\}/)
})

test('the Neutral control tints or greys the neutral tokens', () => {
  // Tinted is the default: Anta's brand gives Anta's own neutral, so nothing is written.
  assert.equal(defaultState().neutral, 'tinted')
  // A new brand turns Anta's neutral grey by the same hue step (teal 186.39° + 33.87° = 220.26°).
  const tinted = { ...defaultState(), seeds: { ...defaultState().seeds, brand: '#0f766e' } }
  assert.match(renderTheme(t, tinted), /--anta-seed-neutral: oklch\(0\.4822 0\.0187 220\.26\d*\);/)
  const custom = { ...defaultState(), neutral: 'custom', seeds: { ...defaultState().seeds, neutral: '#777777' } }
  assert.match(renderTheme(t, custom), /--anta-seed-neutral: #777777;/)
  // Grey writes the neutral seed with no chroma. Every neutral formula caps its chroma at
  // the seed's, so the whole scale turns grey; the hue is kept so nothing reads it as 0.
  const css = renderTheme(t, { ...defaultState(), neutral: 'grey' })
  assert.match(css, /^:root, \.light \{\n  --anta-seed-neutral: oklch\(0\.4822 0 319\.4\d*\);\n\}$/m)
  assert.doesNotMatch(css, /--bg-|--text-|--border-|\.dark \{/)
  // tokens.css caps every neutral formula at the seed's chroma, which this relies on.
  for (const m of tokens.matchAll(/oklch\(from var\(--anta-seed-neutral\) [\d.]+ ([^ ]+(?: [^ ]+)?) h\)/g)) assert.match(m[1], /^(0|min\(c, [\d.]+\))$/, m[0])
})

test('status colors follow the brand by default, relative to the base brand', () => {
  // Anta's brand gives Anta's status colors: the default theme is still empty.
  assert.equal(defaultState().status, 'brand')
  // A teal brand moves them, but each keeps its meaning: the hue turns at most 8°,
  // give or take the rounding to a hex color.
  const teal = { ...defaultState(), seeds: { ...defaultState().seeds, brand: '#0f766e' } }
  const css = renderTheme(t, teal)
  for (const tone of ['info', 'success', 'warning', 'critical']) {
    const m = new RegExp(`--anta-seed-${tone}: (#[0-9a-f]{6});`).exec(css)
    assert.ok(m, tone)
    const dh = Math.abs(((hexToOklch(m[1]).h - hexToOklch(defaultState().seeds[tone]).h + 540) % 360) - 180)
    assert.ok(dh <= 9, `${tone} hue moved ${dh}`)
  }
  assert.equal(harmonizedStatus('#c9302c', '#5f4bc3', '#5f4bc3'), '#c9302c')
  // A grey brand has no hue: status hues stay put and the tinted neutral stays the base's.
  for (const grey of ['#000000', '#333333', '#808080']) {
    for (const tone of ['info', 'success', 'warning', 'critical']) {
      const seed = defaultState().seeds[tone]
      const dh = Math.abs(((hexToOklch(harmonizedStatus(seed, grey, '#5f4bc3')).h - hexToOklch(seed).h + 540) % 360) - 180)
      assert.ok(dh < 1, `${grey} ${tone} hue moved ${dh}`)
    }
    assert.equal(tintedNeutral(grey), defaultState().seeds.neutral)
  }
  // Custom status colors are used as picked.
  const custom = { ...teal, status: 'custom', seeds: { ...teal.seeds, critical: '#ff0000' } }
  assert.match(renderTheme(t, custom), /--anta-seed-critical: #ff0000;/)
})

test('type controls write font tokens', () => {
  const state = { ...defaultState(), type: { font: 'system', size: 2 } }
  const css = renderTheme(t, state)
  assert.match(css, /--sans-serif: system-ui,/)
  assert.match(css, /--font-size-medium: 16px;/)
  assert.doesNotMatch(css, /@layer anta\.theme \{/)
})

test('corners write component rules in the theme layer', () => {
  assert.equal(renderTheme(t, { ...defaultState(), corners: 1 }), '')
  for (const corners of [0, 2]) {
    const css = renderTheme(t, { ...defaultState(), corners })
    assert.match(css, /@layer anta\.theme \{/)
    assert.match(css, /a-input-time:not\(\[round\]\)::part\(field\)/)
    assert.doesNotMatch(css, /:root, \.light \{/)
  }
})

test('a base starts at its own corners, and Soft undoes a theme\'s own', async () => {
  // Default and Antune are Soft; Antithesis has pill buttons and tabs, so it starts at Round.
  assert.deepEqual(['default', 'antune', 'antithesis'].map((base) => stateFor(base).corners), [1, 1, 2])
  const css = await read('../src/theme-antithesis.css')
  const own = shippedSeeds(css)
  const state = stateFor('antithesis', own)
  // Its own level writes nothing; the link leaves it out.
  assert.equal(renderShipped(t, state, css, own), css)
  assert.equal(encodeState(state, () => own), '{"v":3,"base":"antithesis"}')
  assert.equal(decodeState(encodeState(state, () => own), () => own).corners, 2)
  // Soft sends each radius back to Anta's, including the pill tab track.
  const soft = renderShipped(t, { ...state, corners: 1 }, css, own)
  assert.match(soft, /--_radius: revert-layer;/)
  assert.match(soft, /a-tabs:not\(\[round\], \[data-steps\], \[priority="secondary"\], \[priority="tertiary"\]\) \{\s*border-radius: revert-layer;/)
  assert.equal(decodeState(encodeState({ ...state, corners: 1 }, () => own), () => own).corners, 1)
  // On Default, Soft is Anta's own and never writes revert-layer.
  assert.doesNotMatch(renderTheme(t, { ...defaultState(), corners: 0 }), /revert-layer/)
})

test('the preview fills its space and zooms out only below a screen\'s minimum width', () => {
  for (let available = 200; available <= 3000; available += 7) {
    const { zoom, width } = layout(available)
    assert.equal(width, available)
    assert.ok(zoom > 0 && zoom <= 1)
    // The catalog at its minimum width, zoomed, never exceeds the space.
    if (zoom < 1) assert.ok(MIN_WIDTH * zoom <= available + 0.01, `${available}`)
  }
  assert.equal(layout(MIN_WIDTH).zoom, 1)
  assert.equal(layout(2400).zoom, 1)
  // A 360px phone: the catalog zooms out to fit.
  assert.deepEqual(layout(358), { zoom: 0.5593, width: 358 })
})

test('the link round-trips and rejects junk', () => {
  const state = defaultState()
  state.seeds.brand = '#0f766e'
  state.neutral = 'grey'
  state.status = 'custom'
  state.type = { font: 'humanist', size: 0 }
  state.corners = 2
  assert.deepEqual(decodeState(encodeState(state)), state)
  assert.equal(encodeState(defaultState()), '{"v":3}')
  assert.equal(decodeState(JSON.stringify({ type: { font: 'x; } body {' } })).type.font, 'default')
  assert.deepEqual(decodeState(JSON.stringify({ seeds: { brand: 'javascript:' } })).seeds, defaultState().seeds)
  assert.equal(decodeState(JSON.stringify({ base: 'other', corners: 7 })).base, 'default')
  assert.deepEqual(decodeState('not json'), defaultState())
})

test('links store seeds as changes from the base theme', () => {
  const own = { ...defaultState().seeds, brand: '#cc4636' }
  const seedsFor = (base) => (base === 'antithesis' ? own : defaultState().seeds)
  const state = stateFor('antithesis', own)
  assert.equal(encodeState(state, seedsFor), '{"v":3,"base":"antithesis"}')
  assert.deepEqual(decodeState(encodeState(state, seedsFor), seedsFor), state)
})

test('shipped themes re-derive for new seeds and reproduce themselves at their own', async () => {
  for (const name of ['antune', 'antithesis']) {
    const css = await read(`../src/theme-${name}.css`)
    const own = shippedSeeds(css)
    const state = stateFor(name, own)
    // Unchanged: the file as shipped, byte for byte.
    assert.equal(renderShipped(t, state, css, own), css)
    // A new brand moves brand lines only; lines and comments stay in place.
    const teal = renderShipped(t, { ...state, neutral: 'custom', status: 'custom', seeds: { ...own, brand: '#0f766e' } }, css, own)
    const before = css.split('\n')
    const after = teal.split('\n')
    const changed = before.filter((line, i) => line !== after[i])
    assert.ok(changed.length > 20, `${name}: brand lines change`)
    assert.ok(changed.every((line) => /brand|focus|seed/i.test(line) || !/(success|warning|critical|info)\b/.test(line)), `${name}: status lines stay`)
    assert.ok(before.filter((l) => l.includes('/*')).every((l) => after.includes(l)), `${name}: comments stay`)
    // Every color format the theme uses moves, including Antune's hsl() dark borders.
    const greyed = renderShipped(t, { ...state, neutral: 'grey' }, css, own)
    for (const m of css.matchAll(/^\s*(--border-[1-5]):\s*(hsl\([^)]*\));/gm)) {
      assert.doesNotMatch(greyed, new RegExp(`${m[1]}: ${m[2].replace(/[()]/g, '\\$&')};`), `${name}: ${m[1]} ${m[2]} stays`)
    }
    // Type and shape controls append after the theme.
    const large = renderShipped(t, { ...state, type: { ...state.type, size: 2 } }, css, own)
    assert.ok(large.startsWith(css.trimEnd()))
    assert.match(large, /--font-size-medium: 16px;/)
  }
})

test('website readings give three ranked brand colors and control suggestions', async () => {
  const { rankBrands, suggest } = await import('../site/src/components/theme-configurator/suggest.ts')
  const readings = {
    themeColor: '#635bff',
    background: '#ffffff',
    text: '#1a1a1a',
    fontFamily: '"Inter", sans-serif',
    fontSize: 15,
    buttons: [
      { bg: '#635bff', fg: '#ffffff', border: null, borderWidth: 0, radius: 6, height: 36, area: 4000, top: 200 },
      { bg: '#5851ea', fg: '#ffffff', border: null, borderWidth: 0, radius: 6, height: 36, area: 4000, top: 300 },
      { bg: '#ffffff', fg: '#1a1a1a', border: '#e0e0e0', borderWidth: 1, radius: 6, height: 36, area: 4000, top: 300 },
    ],
    surfaces: [{ color: '#0a2540', area: 400000 }, { color: '#ffb000', area: 20000 }],
    logo: ['#635bff'],
    links: ['#0a7cff', '#0a7cff'],
    inputRadii: [6],
    vars: { '--color-success': '#1ea672', '--color-danger': '#df1b41', '--spacing': '#000000' },
  }
  const brands = rankBrands(readings)
  assert.equal(brands.length, 3)
  // The button fill and its near shade merge, and win.
  assert.equal(brands[0].hex, '#635bff')
  assert.match(brands[0].source, /^Primary buttons/)
  assert.ok(brands[0].share > brands[1].share && brands[1].share >= brands[2].share)
  assert.ok(brands.every((b) => b.hex !== '#5851ea'))
  // Greys never count as brand colors.
  assert.ok(brands.every((b) => b.hex !== '#ffffff' && b.hex !== '#e0e0e0'))

  const s = suggest(readings)
  assert.equal(s.neutral.mode, 'grey')
  assert.deepEqual(s.status.seeds, { success: '#1ea672', critical: '#df1b41' })
  assert.equal(s.font.id, 'neo-grotesque')
  assert.equal(s.size.level, 1)
  assert.equal(s.corners.level, 1)
  // Pills read as Round.
  const pills = suggest({ ...readings, buttons: [{ ...readings.buttons[0], radius: 18 }] })
  assert.equal(pills.corners.level, 2)
})

test('unstyled links and status-named variables are not brand evidence', async () => {
  const { rankBrands } = await import('../site/src/components/theme-configurator/suggest.ts')
  const empty = { themeColor: null, background: '#ffffff', text: '#000000', fontFamily: 'Arial', fontSize: 16, buttons: [], surfaces: [], logo: [], links: [], inputRadii: [], vars: {} }
  // The browser's default link colors say nothing about the brand.
  assert.deepEqual(rankBrands({ ...empty, links: ['#0000ee', '#0000ee', '#551a8b', '#0b6bcb'] }).map((b) => b.hex), ['#0b6bcb'])
  // A "primary" error color is a status color.
  const vars = { '--text-primary-error-hover': '#a3150f', '--bg-primary-core': '#ff385c' }
  assert.deepEqual(rankBrands({ ...empty, vars }).map((b) => b.hex), ['#ff385c'])
})

test('status colors take the variable nearest in lightness to the seed', async () => {
  const { suggest } = await import('../site/src/components/theme-configurator/suggest.ts')
  const r = { themeColor: null, background: '#ffffff', text: '#000000', fontFamily: 'Arial', fontSize: 16, buttons: [], surfaces: [], logo: [], links: [], inputRadii: [], vars: { '--warning-bg': '#ffe9a8', '--warning': '#c97a00', '--warning-text': '#5c3b00' } }
  // Not the pale background, and not the dark text shade.
  assert.equal(suggest(r).status.seeds.warning, '#c97a00')
})

test('the website reader refuses local addresses in any spelling', async () => {
  const { checkUrl } = await import('../site/lib/theme-from-url/read-page.mjs')
  for (const url of ['http://localhost:4321/', 'http://foo.localhost/', 'http://[::1]:4321/', 'http://127.0.0.1/', 'http://[::ffff:127.0.0.1]/', 'http://[::ffff:10.0.0.1]/', 'http://192.168.1.1/']) {
    assert.deepEqual(await checkUrl(url), { error: 'Only public websites can be read.' }, url)
  }
  assert.deepEqual(await checkUrl('ftp://example.com/'), { error: 'Use an http or https address.' })
})

test("the reader's proxy refuses local connections, for http and for tunnels", async () => {
  const { request } = await import('node:http')
  const { guardProxy } = await import('../site/lib/theme-from-url/read-page.mjs')
  const port = await guardProxy()
  const status = (options) => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, ...options })
    req.on('response', (res) => { res.resume(); resolve(res.statusCode) })
    req.on('connect', (res, socket) => { socket.destroy(); resolve(res.statusCode) })
    req.on('error', reject)
    req.end()
  })
  for (const target of ['http://127.0.0.1:9/', 'http://localhost:9/', 'http://foo.localhost:9/', 'http://[::1]:9/', 'http://10.0.0.1/']) {
    assert.equal(await status({ path: target, headers: { host: new URL(target).host } }), 403, target)
  }
  for (const target of ['127.0.0.1:443', 'localhost:443', '[::1]:443', '192.168.1.1:443']) {
    assert.equal(await status({ method: 'CONNECT', path: target }), 403, target)
  }
})
