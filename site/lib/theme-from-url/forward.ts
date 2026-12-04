/**
 * Pages' side of POST /api/theme-from-url/: forwards the read to the
 * `anta-theme-reader` Worker and caches successful readings for a day per
 * address, so repeated reads of a popular site start no browser and do not
 * count against the visitor's rate limit.
 */
import { hostedUrl } from './reader'

const MAX_BODY_BYTES = 4_096
const CACHE_SECONDS = 86_400

const noStore = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

export async function forwardRead(
  request: Request,
  reader: Fetcher | undefined,
  cache: Cache | undefined,
  waitUntil: (promise: Promise<unknown>) => void,
): Promise<Response> {
  if (!reader) return Response.json({ error: 'Reading websites is not available here.' }, { status: 503, headers: noStore })
  const origin = request.headers.get('Origin')
  const sameOrigin = (!origin || origin === new URL(request.url).origin) && request.headers.get('Sec-Fetch-Site') !== 'cross-site'
  // The reader answers everything it would refuse; only well-formed reads use the cache.
  if (!cache || request.method !== 'POST' || !sameOrigin || !(Number(request.headers.get('Content-Length')) <= MAX_BODY_BYTES)) {
    return reader.fetch(request)
  }
  const body = await request.text()
  let key: Request | undefined
  try {
    const raw: unknown = (JSON.parse(body) as { url?: unknown })?.url
    const checked = typeof raw === 'string' ? hostedUrl(raw.trim()) : undefined
    if (checked && checked.error === undefined) {
      key = new Request(`${new URL(request.url).origin}/api/theme-from-url/cache?url=${encodeURIComponent(checked.url)}`)
    }
  } catch {}
  const forwarded = new Request(request, { body })
  if (!key) return reader.fetch(forwarded)

  const hit = await cache.match(key)
  if (hit) return new Response(hit.body, { headers: { 'Content-Type': 'application/json', ...noStore } })
  const response = await reader.fetch(forwarded)
  if (response.ok) {
    waitUntil(cache.put(key, new Response(response.clone().body, {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${CACHE_SECONDS}` },
    })))
  }
  return response
}
