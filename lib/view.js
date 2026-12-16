/**
 * The Artifacts card's client view: fold state → what the card renders.
 *
 * The Host computes everything the card would otherwise have to derive —
 * every artifact's display spelling, its extension, its family, and the counts
 * the filter tiles show — so the browser never folds session events and the
 * panel needs no request of its own.
 *
 * The view is memoized on the state reference: a fold that returns the same
 * state (every event naming no file) produces the same view object, and the
 * projection's change feed stays quiet. That identity is the whole point of
 * the projection seam, so the memo lives here rather than in the unit.
 *
 * Existence is the one fact here that does not come from the log, and it is
 * the reason this module stats the filesystem. It belongs to the view, never
 * to the state: the fold has to stay a pure replay of events, while whether a
 * file is still on disk is true only of this moment. A row whose file is gone
 * stays in the list — the session did produce it — and the card marks it. The
 * memo re-probes on a timer so a deletion shows up without a new event.
 *
 * @module dsh-session-artifacts/view
 */

import { existsSync } from 'node:fs'

import { describePath } from './paths.js'
import { KINDS } from './schema.js'

/** How long a memoized view keeps its existence answers before re-probing. */
const PROBE_TTL_MS = 15_000

/**
 * Turn one fold state into the wire value.
 * @param {object} state - the artifact fold state.
 * @param {(path: string) => boolean} probe - whether a path is still on disk.
 * @returns {object} the client view.
 */
function build(state, probe) {
  const items = []
  const counts = { files: 0, created: 0, edited: 0, delivered: 0, linked: 0 }
  for (const item of state.items) {
    const where = describePath(item.path, state.cwd)
    const kinds = []
    for (const kind of KINDS) {
      if (item.kinds[kind] !== true) continue
      kinds.push(kind)
      counts[kind] += 1
    }
    counts.files += 1
    items.push({
      path: item.path,
      name: where.name,
      dir: where.dir,
      ext: where.ext,
      family: where.family,
      workspace: where.inWorkspace,
      kinds,
      op: item.op,
      added: item.added,
      deleted: item.deleted,
      hunks: item.hunks,
      touches: item.touches,
      description: item.description,
      time: item.time,
      seen: item.seen,
      seq: item.lastSeq,
      temporary: item.temporary,
      exists: probe(item.path),
    })
  }
  return { items, counts, dropped: state.dropped, cwd: state.cwd }
}

/**
 * A view function that returns the same object while the state does not move.
 * @param {{ probe?: (path: string) => boolean, ttl?: number }} [options] - the
 *   existence check and how long its answer is reused.
 * @returns {(state: object) => object} the memoized view.
 */
export function createView(options = {}) {
  const probe = typeof options.probe === 'function' ? options.probe : existsSync
  const ttl = Number.isFinite(options.ttl) ? options.ttl : PROBE_TTL_MS
  let lastState
  let lastView
  let lastAt = 0
  return state => {
    const now = Date.now()
    if (state === lastState && now - lastAt < ttl) return lastView
    lastState = state
    lastAt = now
    lastView = build(state, probe)
    return lastView
  }
}
