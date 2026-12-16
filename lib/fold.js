/**
 * The `sessionArtifacts` fold: the session log → the files this session made.
 *
 * Direct tools record results as `tool/result`. PTC tools record the same
 * metadata and rendered content as `tool/ptc-dispatch`.
 *
 * 1. `tool/result.meta.path` — `write` and `edit` stamp the canonical absolute
 *    path they wrote, with the operation and (for an update) its diff hunks.
 * 2. `tool/result.meta.file` — document conversion and recalculation name
 *    the document they read in `path` and the file they produced in `file`.
 * 3. `tool/result.meta.diffs[].path` — `apply_patch` stamps one diff per file
 *    it updated, and its model-facing text names the files it added, updated,
 *    or removed, which is the only record a creation leaves.
 * 4. `deliverables/presented` — the `present` tool's own durable record: the
 *    files the agent declared as deliverables, with the descriptions it wrote
 *    for them, at their canonical absolute paths.
 * 5. The reply itself — an `assistant/message` that links or shows a file with
 *    `[text](/abs/path)` or `![](/abs/path)` is the only channel for a file a
 *    shell produced. `answer-me-with-html` is exactly this case: its CLI writes
 *    the page under `~/.answer-me-with-html/pages/` and the skill tells the
 *    model to link it, so the link is the artifact's birth certificate.
 *
 * A path is captured once and kept, keyed by its resolved spelling, so two
 * mentions of one file are one row and the row remembers everything that
 * happened to it. Reads are deliberately not captured: opening a file is not
 * producing one, and the Files tab already browses the workspace.
 *
 * Nothing here touches the filesystem. A path recorded and then deleted stays
 * in the list, which is what makes the card a record of the session rather
 * than a directory listing.
 *
 * @module dsh-session-artifacts/fold
 */

import { isTemporary, resolvePath } from './paths.js'

/** Tools whose result text names per-file outcomes. */
const PATCH_TOOLS = new Set(['apply_patch', 'str_replace_editor'])

/** How many unanswered patch calls are remembered for text matching. */
const PENDING_LIMIT = 32

/** Characters of a reply scanned for links; a reply longer than this is not a link. */
const SCAN_LIMIT = 400_000

/** Markdown images then links: `![alt](target)` and `[label](target)`, target possibly `<…>`. */
const MARKDOWN_LINK = /(!?)\[([^\]\n]{0,300})\]\(\s*(<[^>\n]{1,2000}>|[^()\s]{1,2000})\s*\)/gu

/** A fenced code block, dropped before scanning so a sample snippet is not an artifact. */
const FENCE = /```[\s\S]*?```/gu

/** An inline code span, dropped for the same reason. */
const INLINE_CODE = /`[^`\n]{0,200}`/gu

/** One line of `apply_patch`'s rendered result: `A path`, `M path`, `D path`. */
const PATCH_LINE = /^([AMD]) (.+)$/u

/** @param {unknown} value - a candidate. @returns {boolean} whether it is a plain record. */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * The state an empty log projects to.
 * @param {{ cwd?: string }} header - the session's immutable metadata.
 * @returns {{ cwd: string, items: object[], pending: Record<string, string>, dropped: number }} empty state.
 */
export function init(header) {
  return {
    cwd: typeof header?.cwd === 'string' ? header.cwd : '',
    items: [],
    pending: {},
    dropped: 0,
  }
}

/**
 * Line counts of one diff hunk, ignoring the context both sides share.
 * @param {readonly string[]} before - the hunk's old side.
 * @param {readonly string[]} after - the hunk's new side.
 * @returns {[number, number]} added and deleted line counts.
 */
function trimCommon(before, after) {
  let start = 0
  while (start < before.length && start < after.length && before[start] === after[start]) start += 1
  let endBefore = before.length
  let endAfter = after.length
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
    endBefore -= 1
    endAfter -= 1
  }
  return [endAfter - start, endBefore - start]
}

/**
 * Sum the hunks a file-producing tool attached: how many places changed, and
 * how many lines were added and removed. A creation carries no hunks — the
 * whole file is new, and the tool does not send its own content back.
 * @param {unknown} diffs - `meta.diffs` as the tool wrote it.
 * @returns {{ added: number, deleted: number, hunks: number }} the counts.
 */
export function measure(diffs) {
  if (!Array.isArray(diffs)) return { added: 0, deleted: 0, hunks: 0 }
  let added = 0
  let deleted = 0
  let hunks = 0
  for (const diff of diffs) {
    if (!isRecord(diff) || typeof diff.path !== 'string') continue
    const oldText = typeof diff.oldText === 'string' ? diff.oldText : ''
    const newText = typeof diff.newText === 'string' ? diff.newText : ''
    const [more, fewer] = trimCommon(oldText === '' ? [] : oldText.split('\n'), newText === '' ? [] : newText.split('\n'))
    added += more
    deleted += fewer
    hunks += 1
  }
  return { added, deleted, hunks }
}

/**
 * Record one touch of one artifact, folding it into the row that already
 * holds that path or appending a new one.
 * @param {object} state - the current fold state.
 * @param {object} touch - what happened: path, seq, time, kind, and optional counts.
 * @param {number} cap - how many rows to keep.
 * @returns {object} the next state, or `state` itself when nothing changed.
 */
function touched(state, touch, cap) {
  const { path, seq, time, kind } = touch
  if (path === '') return state
  const { items } = state
  let at = -1
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (items[index].path === path) {
      at = index
      break
    }
  }
  const merge = item => {
    item.lastSeq = seq
    item.seen = time
    item.kinds[kind] = true
    item.touches += 1
    if (touch.op !== undefined) item.op = touch.op
    if (typeof touch.added === 'number') item.added += touch.added
    if (typeof touch.deleted === 'number') item.deleted += touch.deleted
    if (typeof touch.hunks === 'number') item.hunks += touch.hunks
    if (typeof touch.description === 'string' && touch.description !== '') item.description = touch.description
    return item
  }
  if (at !== -1) {
    const item = merge({ ...items[at], kinds: { ...items[at].kinds } })
    const next = items.slice()
    next[at] = item
    return { ...state, items: next }
  }
  const item = merge({
    path,
    firstSeq: seq,
    lastSeq: seq,
    time,
    seen: time,
    kinds: { created: false, edited: false, delivered: false, linked: false },
    op: null,
    added: 0,
    deleted: 0,
    hunks: 0,
    touches: 0,
    description: '',
    temporary: isTemporary(path),
  })
  let next = [...items, item]
  let { dropped } = state
  if (next.length > cap) {
    const over = next.length - cap
    next = next.slice(over)
    dropped += over
  }
  return { ...state, items: next, dropped }
}

/**
 * Capture the metadata and patch output a file-producing tool attached.
 * @param {object} state - the fold state.
 * @param {object} event - a direct or PTC tool result.
 * @param {{ maxItems: number, captureLinks: boolean, capturePresent: boolean }} config - the row's tunables.
 * @returns {object} the next state.
 */
function fromToolResult(state, event, config) {
  const { data, seq, time } = event
  const ptc = event.type === 'tool/ptc-dispatch'
  const meta = data.meta
  let next = state
  if (!isRecord(meta)) return next
  const path = resolvePath(typeof meta.path === 'string' ? meta.path : '', state.cwd)
  const produced = resolvePath(typeof meta.file === 'string' ? meta.file : '', state.cwd)
  const operation = meta.operation
  if (path !== '' && (operation === 'create' || operation === 'update' || Array.isArray(meta.diffs))) {
    const counts = measure(meta.diffs)
    next = touched(next, {
      path,
      seq,
      time,
      kind: operation === 'create' ? 'created' : 'edited',
      op: operation === 'create' ? 'create' : 'update',
      ...counts,
    }, config.maxItems)
  }
  // Document conversion and recalculation read `path` and produce `file`.
  if (produced !== '' && produced !== path && operation === undefined) {
    next = touched(next, { path: produced, seq, time, kind: 'created', op: 'convert' }, config.maxItems)
  }
  // `apply_patch` stamps one diff per updated file and names no path itself.
  if (Array.isArray(meta.diffs)) {
    for (const diff of meta.diffs) {
      if (!isRecord(diff) || typeof diff.path !== 'string') continue
      const file = resolvePath(diff.path, state.cwd)
      if (file === '' || file === path) continue
      const counts = measure([diff])
      next = touched(next, { path: file, seq, time, kind: 'edited', op: 'update', ...counts }, config.maxItems)
    }
  }
  // A patch's creations and removals exist only in its rendered result text.
  const callId = data.message?.toolCallId
  const pending = typeof callId === 'string' && state.pending[callId] !== undefined
  if (pending) {
    next = { ...next, pending: withoutKey(next.pending, callId) }
  }
  if (pending || (ptc && PATCH_TOOLS.has(data.name))) {
    for (const name of patchPaths(textOf(ptc ? data : data.message))) {
      const file = resolvePath(name, state.cwd)
      if (file === '') continue
      next = touched(next, { path: file, seq, time, kind: 'edited', op: 'update' }, config.maxItems)
    }
  }
  return next
}

/** A tool result's model-facing text: `''` when it carries none. */
function textOf(message) {
  const content = message?.content
  if (!Array.isArray(content)) return ''
  let text = ''
  for (const part of content) {
    if (isRecord(part) && part.type === 'text' && typeof part.text === 'string') text += `${part.text}\n`
  }
  return text
}

/**
 * The paths `apply_patch` reports as completed: one `A`/`M`/`D` line each.
 * A creation is reported here and nowhere else, so this is what keeps a
 * patch-only session's new files on the card.
 * @param {string} text - the rendered tool result.
 * @returns {string[]} the reported paths, in result order.
 */
export function patchPaths(text) {
  if (text === '') return []
  const paths = []
  for (const line of text.split('\n')) {
    const match = PATCH_LINE.exec(line.trim())
    if (match !== null) paths.push(match[2])
  }
  return paths
}

/** A copy of `record` without one key. */
function withoutKey(record, key) {
  const next = { ...record }
  delete next[key]
  return next
}

/**
 * Remember a patch call's id so its result text can be matched, keeping the
 * map small enough that abandoned calls cannot grow it.
 * @param {object} state - the fold state.
 * @param {{ callId: string, name: string }} data - the `tool/call` payload.
 * @returns {object} the next state.
 */
function rememberCall(state, data) {
  if (typeof data.callId !== 'string' || !PATCH_TOOLS.has(data.name)) return state
  const pending = { ...state.pending, [data.callId]: data.name }
  const keys = Object.keys(pending)
  if (keys.length <= PENDING_LIMIT) return { ...state, pending }
  for (const key of keys.slice(0, keys.length - PENDING_LIMIT)) delete pending[key]
  return { ...state, pending }
}

/**
 * Capture `present`'s deliveries: the agent's own declaration of what the user
 * should open, with the description it wrote for each file.
 * @param {object} state - the fold state.
 * @param {object} event - a `deliverables/presented` event.
 * @param {{ maxItems: number }} config - the row's tunables.
 * @returns {object} the next state.
 */
function fromPresented(state, event, config) {
  const files = event.data?.files
  if (!Array.isArray(files)) return state
  let next = state
  for (const file of files) {
    if (!isRecord(file)) continue
    const path = resolvePath(typeof file.path === 'string' ? file.path : '', state.cwd)
    next = touched(next, {
      path,
      seq: event.seq,
      time: event.time,
      kind: 'delivered',
      description: typeof file.description === 'string' ? file.description : '',
    }, config.maxItems)
  }
  return next
}

/**
 * The absolute paths one reply links or shows.
 * @param {string} text - one text block of an assistant message.
 * @param {string} cwd - the session working directory, for a relative target.
 * @returns {{ path: string, image: boolean }[]} what the reply pointed at.
 */
export function linkedPaths(text, cwd) {
  if (typeof text !== 'string' || text === '') return []
  const scoped = text.length > SCAN_LIMIT ? text.slice(0, SCAN_LIMIT) : text
  const prose = scoped.replace(FENCE, ' ').replace(INLINE_CODE, ' ')
  const found = []
  for (const match of prose.matchAll(MARKDOWN_LINK)) {
    const raw = match[3].startsWith('<') ? match[3].slice(1, -1) : match[3]
    const target = raw.trim()
    // A reply links web pages, addresses, and other resources too; only an
    // absolute or home-anchored filesystem path is an artifact.
    if (target === '' || !(target.startsWith('/') || target.startsWith('~/'))) continue
    if (target.startsWith('//')) continue
    const path = resolvePath(target, cwd)
    if (path === '') continue
    if (!looksLikeFile(path)) continue
    found.push({ path, image: match[1] === '!' })
  }
  return found
}

/**
 * Whether a path's last segment reads like a file rather than a directory:
 * it carries an extension, or a leading dot for a dotfile.
 * @param {string} path - an absolute path.
 * @returns {boolean} whether it should be captured.
 */
function looksLikeFile(path) {
  const name = path.slice(path.lastIndexOf('/') + 1)
  if (name === '' || name === '.' || name === '..') return false
  return /\.[a-z\d]{1,12}$/iu.test(name) || /^\.[a-z]/iu.test(name)
}

/**
 * Capture the files a reply pointed at. This is the only channel for a file a
 * shell command produced: `answer-me-with-html`'s page, a screenshot, a chart.
 * @param {object} state - the fold state.
 * @param {object} event - an `assistant/message` event.
 * @param {{ maxItems: number }} config - the row's tunables.
 * @returns {object} the next state.
 */
function fromReply(state, event, config) {
  const content = event.data?.message?.content
  if (!Array.isArray(content)) return state
  let next = state
  for (const part of content) {
    if (!isRecord(part) || part.type !== 'text') continue
    for (const link of linkedPaths(part.text, state.cwd)) {
      next = touched(next, { path: link.path, seq: event.seq, time: event.time, kind: 'linked' }, config.maxItems)
    }
  }
  return next
}

/**
 * Fold one committed session event into the artifact list.
 * @param {object} state - the state covering every earlier event.
 * @param {object} event - one committed session event.
 * @param {{ maxItems: number, captureLinks: boolean, capturePresent: boolean }} config - the row's tunables.
 * @returns {object} the next state — the same reference when this event names no file.
 */
export function apply(state, event, config) {
  switch (event.type) {
    case 'tool/call':
      return rememberCall(state, event.data)
    case 'tool/result':
    case 'tool/ptc-dispatch':
      return fromToolResult(state, event, config)
    case 'deliverables/presented':
      return config.capturePresent ? fromPresented(state, event, config) : state
    case 'assistant/message':
      return config.captureLinks ? fromReply(state, event, config) : state
    default:
      return state
  }
}
