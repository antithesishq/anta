/**
 * Renders a website in headless Chrome and reads the styles the theme
 * configurator can turn into suggestions. This is the dev server's reader; the
 * deployed docs use the `anta-theme-reader` Worker (`reader.ts`), which shares
 * `shared.mjs` (see site/AGENTS.md).
 *
 * The browser reads computed styles from real elements, which finds colors
 * that utility classes and bundled CSS hide from a plain HTML fetch.
 */
import { lookup } from 'node:dns/promises'
import { createServer, request as httpRequest } from 'node:http'
import { connect, isIP } from 'node:net'
import { isLocalName, parseUrl, readWith } from './shared.mjs'

/** Private, loopback and link-local addresses: the dev server must not proxy into the local network. */
function isPrivateAddress(address) {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number)
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
  }
  const v6 = address.toLowerCase()
  // An IPv4 address written as IPv6 is checked as IPv4: ::ffff:10.0.0.1, or
  // ::ffff:a00:1 as the URL parser writes it.
  const dotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v6)
  if (dotted) return isPrivateAddress(dotted[1])
  const hexed = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(v6)
  if (hexed) {
    const [hi, lo] = [parseInt(hexed[1], 16), parseInt(hexed[2], 16)]
    return isPrivateAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`)
  }
  return v6 === '::1' || v6 === '::' || v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe80')
}

/**
 * The public address to connect to for a hostname, or null when it reaches the
 * local network: `localhost` and its subdomains, a private IP written out (IPv6
 * without its brackets), a name that resolves to one, or a name that does not
 * resolve.
 */
async function publicAddress(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (isLocalName(host)) return null
  if (isIP(host)) return isPrivateAddress(host) ? null : host
  try {
    const addresses = await lookup(host, { all: true })
    if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) return null
    return addresses[0].address
  } catch {
    return null
  }
}

/**
 * A proxy on 127.0.0.1 that carries all of the headless browser's traffic. It
 * resolves each host once and connects only to that public address, so the
 * page, its redirects, its scripts' requests, and WebSockets cannot reach the
 * local network, and a DNS answer cannot change between the check and the
 * connection. Request interception cannot do this: Chrome follows redirects
 * without showing them to Playwright's routes.
 */
let proxyPromise = null
/** Starts the proxy once and returns its port. Exported for tests. */
export function guardProxy() {
  proxyPromise ??= new Promise((resolve, reject) => {
    const server = createServer(async (req, res) => {
      // Plain http: the request line carries the full URL.
      let url
      try {
        url = new URL(req.url)
      } catch {
        return res.writeHead(400).end()
      }
      const address = url.protocol === 'http:' ? await publicAddress(url.hostname) : null
      if (!address) return res.writeHead(403).end()
      const headers = { ...req.headers }
      delete headers['proxy-connection']
      delete headers['proxy-authorization']
      const upstream = httpRequest({ host: address, port: url.port || 80, method: req.method, path: `${url.pathname}${url.search}`, headers, setHost: false }, (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers)
        up.pipe(res)
      })
      upstream.on('error', () => res.destroy())
      req.pipe(upstream)
    })
    // https and WebSockets: a tunnel to host:port.
    server.on('connect', async (req, socket, head) => {
      socket.on('error', () => {})
      let target
      try {
        target = new URL(`http://${req.url}`)
      } catch {
        return socket.end('HTTP/1.1 400 Bad Request\r\n\r\n')
      }
      const address = await publicAddress(target.hostname)
      if (!address) return socket.end('HTTP/1.1 403 Forbidden\r\n\r\n')
      const upstream = connect(Number(target.port) || 443, address, () => {
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        if (head.length) upstream.write(head)
        upstream.pipe(socket)
        socket.pipe(upstream)
      })
      upstream.on('error', () => socket.destroy())
      socket.on('close', () => upstream.destroy())
    })
    server.on('error', (error) => {
      proxyPromise = null
      reject(error)
    })
    // The proxy never keeps a command-line run alive.
    server.unref()
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
  return proxyPromise
}

/** A public http(s) URL, or an error message. */
export async function checkUrl(raw) {
  const { url, error } = parseUrl(raw)
  if (error) return { error }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (!isIP(host) && !isLocalName(host)) {
    // Tell an unknown name apart from a private one before the shared check.
    try {
      await lookup(host)
    } catch {
      return { error: `Could not find ${url.hostname}.` }
    }
  }
  // An early, clear answer. The proxy enforces the same rule on every connection.
  if (!(await publicAddress(url.hostname))) return { error: 'Only public websites can be read.' }
  return { url: url.href }
}

let browserPromise = null
async function browser() {
  if (!browserPromise) {
    const { chromium } = await import('playwright')
    const options = async () => ({
      headless: true,
      // Everything through the guard proxy; `<-loopback>` stops Chrome sending
      // localhost and 127.0.0.1 around the proxy, as it does by default.
      proxy: { server: `http://127.0.0.1:${await guardProxy()}`, bypass: '<-loopback>' },
      // WebRTC's UDP would otherwise skip the proxy.
      args: ['--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
    })
    // Playwright's own Chromium when installed, otherwise the system Chrome the tests use.
    const launching = options().then((o) => chromium.launch(o).catch(() => chromium.launch({ ...o, channel: 'chrome' })))
    browserPromise = launching
    // A failed launch, or a browser that later crashes or closes, is launched again on the next read.
    launching.then((b) => b.on('disconnected', () => { if (browserPromise === launching) browserPromise = null }), () => { if (browserPromise === launching) browserPromise = null })
  }
  return browserPromise
}

/** Renders `url` and returns the raw readings. Aborting `signal` closes the page, which rejects the read. */
export async function readPage(url, { signal } = {}) {
  return readWith(await browser(), url, { signal })
}
