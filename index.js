/**
 * dsh-session-artifacts — the Artifacts side card: every file this session
 * created, edited, delivered, or linked.
 *
 * The plugin is one session projection unit. It folds the session log into a
 * list of artifacts (`lib/fold.js`) and publishes it to the browser as the
 * `sessionArtifacts` view (`lib/view.js`), which the card in `client.js` reads
 * with `useProjection('sessionArtifacts')`.
 *
 * Why a projection rather than a store of its own:
 *
 * - The log is the record. Compaction hides entries from the conversation but
 *   keeps them in the log, and a projection folds committed events, so a
 *   session compacted mid-flight keeps its artifacts.
 * - Installing this plugin into a profile that already has sessions works: a
 *   projection cell for a session that is not at `seq === 0` is built lazily by
 *   folding that session's whole log the first time it is read, so history
 *   that predates the plugin is complete.
 * - The framework drives the fold, caches it per session against the
 *   projection checkpoint, and pushes finished values to the client. The
 *   plugin owns only the computation.
 *
 * @module dsh-session-artifacts
 */

import { apply as fold, init } from './lib/fold.js'
import { registerRoutes } from './lib/route.js'
import { stateSchema, viewSchema } from './lib/schema.js'
import { createView } from './lib/view.js'

export const name = 'dsh-session-artifacts'

/** Without the projection registry the card has nothing to read. */
export const inject = ['sessionProjections']

/** Defaults for every tunable value; the profile patch row may override each. */
export const DEFAULTS = Object.freeze({
  /** Artifacts kept per session; the oldest fall off a longer list. */
  maxItems: 500,
  /** Capture the `present` tool's declared deliverables. */
  capturePresent: true,
  /** Capture the files a reply links or shows inline. */
  captureLinks: true,
})

/**
 * Merge the row config onto the defaults, keeping only known, well-typed keys.
 * @param {unknown} raw - the row config from the profile patch.
 * @returns {Readonly<typeof DEFAULTS>} the effective config.
 */
export function readConfig(raw) {
  const config = { ...DEFAULTS }
  if (raw !== null && typeof raw === 'object') {
    const maxItems = raw.maxItems
    if (typeof maxItems === 'number' && Number.isSafeInteger(maxItems) && maxItems > 0) config.maxItems = maxItems
    for (const key of ['capturePresent', 'captureLinks']) {
      if (typeof raw[key] === 'boolean') config[key] = raw[key]
    }
  }
  return Object.freeze(config)
}

/**
 * The projection key the card reads and this plugin owns.
 * @type {string}
 */
export const KEY = 'sessionArtifacts'

/** Bumped when the fold's fields or their meaning change. */
export const STATE_VERSION = 1

/**
 * Register the `sessionArtifacts` unit. The registration is an effect on this
 * plugin's fiber, so unloading the plugin removes the key and the tab's data
 * goes with it; the card then shows its empty state instead of stale rows.
 * @param {import('@deepseek-ai/cordis').Context} ctx - the plugin's context.
 * @param {unknown} rawConfig - the row config.
 * @returns {Promise<void>} resolves when the unit is registered.
 */
export async function apply(ctx, rawConfig) {
  const config = readConfig(rawConfig)
  const view = createView()
  const handle = await ctx.sessionProjections.register({
    key: KEY,
    stateVersion: STATE_VERSION,
    stateSchema,
    /**
     * @param {{ cwd?: string }} header - the session's immutable metadata.
     * @returns {object} the empty artifact list, with the workspace it will describe paths against.
     */
    init: header => init(header),
    /**
     * @param {object} state - the state covering every earlier event.
     * @param {object} event - one committed session event.
     * @returns {object} the next state.
     */
    apply: (state, event) => fold(state, event, config),
    wire: {
      viewSchema,
      view,
      // The list belongs to one session's panel; a session row in the list
      // would carry every artifact of every conversation for nothing.
      summary: false,
    },
  })

  // The pane that is not a slot body reads the same view through this route.
  registerRoutes(ctx, {
    /**
     * @param {{ sessionId?: unknown }} body - the session the pane is showing.
     * @returns {Promise<object|null>} its artifact view, or null when that session is not live here.
     */
    artifacts: async body => {
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
      if (sessionId === '') throw new Error('sessionId is required')
      const session = ctx.get('sessions')?.get?.(sessionId)
      if (session === undefined || session === null) return null
      return view(handle.stateOf(session))
    },
  })
}
