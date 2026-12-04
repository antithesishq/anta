import { forwardRead } from '../theme-from-url/forward'

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname.replace(/\/$/, '')
    if (path === '/api/theme-from-url') {
      return forwardRead(request, env.THEME_READER, caches.default, (promise) => ctx.waitUntil(promise))
    }
    if (path !== '/api/search-answer') {
      return new Response('Not found', { status: 404 })
    }
    if (!env.SEARCH_CHAT) {
      return Response.json({ error: 'AI answer unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    }
    return env.SEARCH_CHAT.fetch(request)
  },
} satisfies ExportedHandler<Env>
