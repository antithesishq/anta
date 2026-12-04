import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { build } from 'esbuild'

let readTheme, hostedUrl, forwardRead
before(async () => {
  const result = await build({
    stdin: { contents: `
      export { readTheme, hostedUrl } from './site/lib/theme-from-url/reader'
      export { forwardRead } from './site/lib/theme-from-url/forward'
    `, resolveDir: process.cwd() }, bundle: true, write: false,
    platform: 'node', format: 'esm', target: 'es2022',
  })
  ;({ readTheme, hostedUrl, forwardRead } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`))
})

const ORIGIN = 'https://anta.design'
function request(body = { url: 'example.com' }, options = {}) {
  return new Request(`${ORIGIN}/api/theme-from-url/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': '203.0.113.7' },
    body: JSON.stringify(body), ...options,
  })
}

const readings = { background: '#ffffff', text: '#111111', buttons: [], links: [], surfaces: [], logo: [], inputRadii: [], vars: {} }
/** A Playwright-shaped browser that records what it was asked to load. */
function fakeBrowser({ fail } = {}) {
  const browser = { visited: [], closed: false, contextsClosed: 0 }
  browser.newContext = async () => ({
    newPage: async () => {
      let current = ''
      return {
        goto: async (url) => { if (fail) throw new Error(fail); current = url; browser.visited.push(url) },
        waitForLoadState: async () => {},
        evaluate: async (fn) => { assert.equal(typeof fn, 'function'); return readings },
        url: () => current,
        title: async () => 'Example',
      }
    },
    close: async () => { browser.contextsClosed++ },
  })
  browser.close = async () => { browser.closed = true }
  return browser
}
const allow = { limit: async () => ({ success: true }) }

test('the hosted reader refuses local names and IP addresses before starting a browser', () => {
  for (const url of ['http://localhost:4321/', 'http://foo.localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'http://8.8.8.8/']) {
    assert.deepEqual(hostedUrl(url), { error: 'Enter a public website by its domain name.' }, url)
  }
  assert.deepEqual(hostedUrl('ftp://example.com/'), { error: 'Use an http or https address.' })
  assert.deepEqual(hostedUrl('https://user:pw@example.com/'), { error: 'Addresses with credentials are not supported.' })
  assert.deepEqual(hostedUrl('example.com'), { url: 'https://example.com/' })
})

test('the reader returns readings and always closes its browser', async () => {
  const browser = fakeBrowser()
  const response = await readTheme(request(), { READ_LIMIT: allow }, async () => browser)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(await response.json(), { url: 'https://example.com/', title: 'Example', readings })
  assert.deepEqual(browser.visited, ['https://example.com/'])
  assert.ok(browser.closed)
  assert.equal(browser.contextsClosed, 1)

  const failing = fakeBrowser({ fail: 'Timeout 20000ms exceeded.' })
  const slow = await readTheme(request(), { READ_LIMIT: allow }, async () => failing)
  assert.equal(slow.status, 502)
  assert.deepEqual(await slow.json(), { error: 'The website took too long to load.' })
  assert.ok(failing.closed)
})

test('the reader rejects bad requests without using the rate limit or a browser', async () => {
  let limited = 0
  let launched = 0
  const env = { READ_LIMIT: { limit: async () => { limited++; return { success: true } } } }
  const launch = async () => { launched++; return fakeBrowser() }
  for (const [req, status] of [
    [new Request(`${ORIGIN}/api/theme-from-url/`), 405],
    [request(undefined, { headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' } }), 403],
    [request(undefined, { headers: { 'Content-Type': 'text/plain', Origin: ORIGIN } }), 415],
    [request({ url: 'x'.repeat(5000) }), 413],
    [request({ url: '' }), 400],
    [request({ url: 'http://192.168.1.1/' }), 400],
  ]) {
    assert.equal((await readTheme(req, env, launch)).status, status)
  }
  assert.equal(limited, 0)
  assert.equal(launched, 0)
})

test('the reader answers 429 over the visitor limit and 503 without its bindings', async () => {
  let key
  const deny = { limit: async (options) => { key = options.key; return { success: false } } }
  const limited = await readTheme(request(), { READ_LIMIT: deny }, async () => assert.fail('no browser over the limit'))
  assert.equal(limited.status, 429)
  assert.equal(key, '203.0.113.7')

  assert.equal((await readTheme(request(), {}, async () => fakeBrowser())).status, 503)
  const busy = await readTheme(request(), { READ_LIMIT: allow }, async () => { throw new Error('Browser limit reached') })
  assert.equal(busy.status, 503)
})

function memoryCache() {
  const entries = new Map()
  return {
    entries,
    match: async (key) => entries.get(key.url)?.clone(),
    put: async (key, response) => { entries.set(key.url, response) },
  }
}

test('Pages caches successful reads per address and forwards everything else', async () => {
  const cache = memoryCache()
  const pending = []
  const waitUntil = (promise) => pending.push(promise)
  let calls = 0
  const reader = { fetch: async (req) => {
    calls++
    const { url } = await req.json()
    return url.includes('broken') ? Response.json({ error: 'Could not read the website.' }, { status: 502 }) : Response.json({ url, readings })
  } }
  // Content-Length is set by real clients; Node's Request omits it for string bodies.
  const sized = (body) => {
    const text = JSON.stringify(body)
    return request(body, { headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'Content-Length': String(text.length) } })
  }

  const first = await forwardRead(sized({ url: 'example.com' }), reader, cache, waitUntil)
  await Promise.all(pending)
  assert.equal(first.status, 200)
  assert.equal(cache.entries.size, 1)
  assert.ok([...cache.entries.keys()][0].startsWith(`${ORIGIN}/api/theme-from-url/cache?url=`))

  // The same site written differently is the same address: no second read.
  const again = await forwardRead(sized({ url: 'https://example.com/' }), reader, cache, waitUntil)
  assert.equal(calls, 1)
  assert.equal(again.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(await again.json(), { url: 'example.com', readings })

  // Failures are not cached, and requests the reader refuses skip the cache.
  await forwardRead(sized({ url: 'broken.example' }), reader, cache, waitUntil)
  await Promise.all(pending)
  assert.equal(cache.entries.size, 1)
  const refused = { fetch: async () => Response.json({ error: 'Forbidden' }, { status: 403 }) }
  const crossSite = request(undefined, { headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example', 'Content-Length': '23' } })
  cache.entries.set(`${ORIGIN}/api/theme-from-url/cache?url=${encodeURIComponent('https://example.com/')}`, Response.json({ leaked: true }))
  assert.equal((await forwardRead(crossSite, refused, cache, waitUntil)).status, 403)

  const missing = await forwardRead(sized({ url: 'example.com' }), undefined, cache, waitUntil)
  assert.equal(missing.status, 503)
})
