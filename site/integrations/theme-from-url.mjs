/**
 * Dev-server endpoint for the theme configurator's "From website" flow:
 * POST /api/theme-from-url/ with `{ "url": "…" }` renders the site in
 * headless Chrome and returns its style readings.
 *
 * The hook runs on `astro dev` only. Deployments answer the same path from
 * the `anta-theme-reader` Worker (`lib/theme-from-url/reader.ts`).
 */
const PATH = '/api/theme-from-url/'
const MAX_BODY = 4096

export default function themeFromUrl() {
  return {
    name: 'anta-theme-from-url',
    hooks: {
      'astro:server:setup': ({ server }) => {
        // One read at a time: a new request, or the page giving up on its request, ends the read in progress.
        let current = null
        server.middlewares.use(async (req, res, next) => {
          if (!req.url?.startsWith(PATH.slice(0, -1))) return next()
          const send = (status, body) => {
            res.statusCode = status
            res.setHeader('content-type', 'application/json')
            res.setHeader('cache-control', 'no-store')
            res.end(JSON.stringify(body))
          }
          if (req.method !== 'POST') return send(405, { error: 'Use POST.' })
          // Only the docs page itself may call this: other sites open in the same browser must not use it as a proxy.
          // `Origin: null` (sandboxed frames, data: pages) is not a URL, so parsing can throw.
          let sameOrigin = false
          try {
            sameOrigin = new URL(req.headers.origin ?? '').host === req.headers.host
          } catch {}
          if (!sameOrigin || req.headers['sec-fetch-site'] === 'cross-site') return send(403, { error: 'Same-origin requests only.' })

          let raw = ''
          for await (const chunk of req) {
            raw += chunk
            if (raw.length > MAX_BODY) return send(413, { error: 'Request too large.' })
          }
          let url
          try {
            url = JSON.parse(raw).url
          } catch {
            return send(400, { error: 'Send JSON with a url field.' })
          }
          if (typeof url !== 'string' || !url.trim()) return send(400, { error: 'Enter a website address.' })

          current?.abort()
          const mine = new AbortController()
          current = mine
          res.on('close', () => mine.abort())
          try {
            const { checkUrl, readPage } = await import('../lib/theme-from-url/read-page.mjs')
            const checked = await checkUrl(url.trim())
            if (checked.error) return send(400, { error: checked.error })
            send(200, await readPage(checked.url, { signal: mine.signal }))
          } catch (error) {
            if (mine.signal.aborted) return res.writableEnded || send(409, { error: 'Replaced by a newer request.' })
            const message = String(error?.message ?? error)
            if (/Executable doesn't exist|browserType\.launch/i.test(message)) {
              return send(500, { error: 'No headless browser found. Run `pnpm --filter anta-site exec playwright install chromium`, or install Google Chrome.' })
            }
            send(502, { error: /timeout/i.test(message) ? 'The website took too long to load.' : `Could not read the website: ${message.split('\n')[0]}` })
          } finally {
            if (current === mine) current = null
          }
        })
      },
    },
  }
}
