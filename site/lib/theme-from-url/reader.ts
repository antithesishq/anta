/**
 * The deployed "From website" endpoint, run by the `anta-theme-reader` Worker
 * (`reader-worker.ts`). Pages forwards POST /api/theme-from-url/ to it through
 * the `THEME_READER` service binding. It renders the site with Browser Run and
 * returns the same readings as the dev server's reader.
 *
 * Browser Run starts each browser on Cloudflare's network, so the page cannot
 * reach Anta's machines or the visitor's local network. Each read costs browser
 * time on the account, so every request passes a per-visitor rate limit first.
 */
import { isLocalName, parseUrl, readWith } from './shared.mjs'

const MAX_BODY_BYTES = 4_096

/** The Playwright browser the reader drives. Tests pass a fake one. */
type Browser = Parameters<typeof readWith>[0] & { close(): Promise<void> }
export type Launch = () => Promise<Browser>

export interface ReaderBindings {
  /** Per-visitor limit on reads. Optional so a missing binding reads as unavailable rather than crashing. */
  READ_LIMIT?: RateLimit
}

function json(payload: object, status = 200) {
  return Response.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}

async function readBody(request: Request) {
  if (!request.body) return null
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let body = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_BODY_BYTES) {
        await reader.cancel()
        return null
      }
      body += decoder.decode(value, { stream: true })
    }
    return body + decoder.decode()
  } finally {
    reader.releaseLock()
  }
}

/** The address to read, or an error message for the visitor. */
export function hostedUrl(raw: string): { url: string, error?: undefined } | { error: string } {
  const parsed = parseUrl(raw)
  if (parsed.error || !parsed.url) return { error: parsed.error ?? 'That is not a valid address.' }
  const host = parsed.url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  // Browser Run cannot reach private networks anyway; this answers clearly
  // instead of spending a browser on an address that cannot load.
  if (isLocalName(host) || /^[\d.]+$/.test(host) || host.includes(':')) {
    return { error: 'Enter a public website by its domain name.' }
  }
  return { url: parsed.url.href }
}

export async function readTheme(request: Request, env: ReaderBindings, launch: Launch): Promise<Response> {
  if (request.method !== 'POST') {
    const response = json({ error: 'Use POST.' }, 405)
    response.headers.set('Allow', 'POST')
    return response
  }
  const origin = request.headers.get('Origin')
  if ((origin && origin !== new URL(request.url).origin)
    || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return json({ error: 'Same-origin requests only.' }, 403)
  }
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json({ error: 'Send JSON with a url field.' }, 415)
  }
  let raw: unknown
  try {
    const body = await readBody(request)
    if (body === null) return json({ error: 'Request too large.' }, 413)
    raw = (JSON.parse(body) as { url?: unknown })?.url
  } catch {
    return json({ error: 'Send JSON with a url field.' }, 400)
  }
  if (typeof raw !== 'string' || !raw.trim()) return json({ error: 'Enter a website address.' }, 400)
  const checked = hostedUrl(raw.trim())
  if (checked.error !== undefined) return json({ error: checked.error }, 400)

  if (!env.READ_LIMIT) return json({ error: 'Reading websites is not available here.' }, 503)
  const visitor = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  const { success } = await env.READ_LIMIT.limit({ key: visitor })
  if (!success) return json({ error: 'Too many reads. Try again in a minute.' }, 429)

  let browser: Browser
  try {
    browser = await launch()
  } catch {
    return json({ error: 'No browser is free right now. Try again shortly.' }, 503)
  }
  try {
    return json(await readWith(browser, checked.url, { signal: request.signal }))
  } catch (error) {
    if (request.signal.aborted) return json({ error: 'Read cancelled.' }, 409)
    const message = String((error as Error)?.message ?? error)
    return json({ error: /timeout/i.test(message) ? 'The website took too long to load.' : `Could not read the website: ${message.split('\n')[0]}` }, 502)
  } finally {
    await browser.close().catch(() => {})
  }
}
