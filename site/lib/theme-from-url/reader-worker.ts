/** The `anta-theme-reader` Worker: see `reader.ts`. Configured by `wrangler.reader.jsonc`. */
import { launch } from '@cloudflare/playwright'
import { readTheme } from './reader'

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname.replace(/\/$/, '') !== '/api/theme-from-url') {
      return new Response('Not found', { status: 404 })
    }
    return readTheme(request, env, () => launch(env.BROWSER))
  },
} satisfies ExportedHandler<ReaderEnv>
