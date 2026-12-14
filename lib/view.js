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
 * @module dsh-session-status/view
 */

import { describePath } from './paths.js'
import { KINDS } from './schema.js'

/**
 * Turn one fold state into the wire value.
 * @param {object} state - the artifact fold state.
 * @returns {object} the client view.
 */
function build(state) {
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
    })
  }
  return { items, counts, dropped: state.dropped, cwd: state.cwd }
}

/**
 * A view function that returns the same object while the state does not move.
 * @returns {(state: object) => object} the memoized view.
 */
export function createView() {
  let lastState
  let lastView
  return state => {
    if (state === lastState) return lastView
    lastState = state
    lastView = build(state)
    return lastView
  }
}
