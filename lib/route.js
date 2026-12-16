/**
 * The card's one Host route, mounted on the Host web server under
 * `/api/session-artifacts/*`, behind the host's own `/api` access check.
 *
 * The projection is the source of truth and the slot body reads it directly
 * through `useProjection`. A pane that is not a slot body — Better Sidebar's
 * own side card — has no such hook, so this route serves the same view of the
 * same unit for that pane. Both transports call one `view()` function, so they
 * cannot disagree, and the route never becomes a second implementation.
 *
 * @module dsh-session-artifacts/route
 */

export const API_PREFIX = '/api/session-artifacts'

/** @param {unknown} body - the JSON response body. @param {number} status - HTTP status. @returns {Response} a no-store JSON response. */
function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
}

/** @param {unknown} error - a thrown value. @returns {string} its message. */
function errorText(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Register the routes once the web server's `connection` service exists. A
 * Host without it (a terminal-only profile) keeps the projection and simply
 * has no pane to serve.
 * @param {any} ctx - the plugin context.
 * @param {Record<string, (body: any) => Promise<unknown> | unknown>} routes - name → handler.
 * @returns {void}
 */
export function registerRoutes(ctx, routes) {
  if (typeof ctx.inject !== 'function') return
  ctx.inject(['connection'], scoped => {
    const fetchRoutes = scoped.connection?.fetch
    if (typeof fetchRoutes?.register !== 'function') {
      scoped.logger?.warn?.('session-artifacts: this host cannot serve plugin routes; the Artifacts card falls back to the projection only')
      return
    }
    for (const [name, handler] of Object.entries(routes)) {
      scoped.effect(() => fetchRoutes.register({
        path: `${API_PREFIX}/${name}`,
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: async request => {
          let body
          try {
            const text = await request.text()
            body = text.trim() === '' ? {} : JSON.parse(text)
          } catch {
            return json({ ok: false, error: { message: 'Request body is not JSON.' } }, 400)
          }
          try {
            return json({ ok: true, value: await handler(body ?? {}) })
          } catch (error) {
            return json({ ok: false, error: { message: errorText(error) } })
          }
        },
      }), `session-artifacts: route ${name}`)
    }
  })
}
