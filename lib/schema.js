/**
 * The projection's two schemas, written by hand.
 *
 * A DSH projection unit declares `stateSchema` and `wire.viewSchema` as zod
 * types, but the registry only ever calls `parse(value)` on them: once when a
 * persisted checkpoint is about to seed a fold, and once on every client view
 * before it leaves the Host. Neither call wants a copy, and neither may
 * rewrite a value: the change feed compares raw views with `Object.is`, so a
 * schema that rebuilt its input would publish on every event.
 *
 * These validators therefore check the shape and return the value itself.
 * They are deliberately flat — every field they check is one the fold always
 * writes — because a schema stricter than its producer is a card that
 * silently disappears one build later.
 *
 * @module dsh-session-artifacts/schema
 */

/** @param {unknown} value - a candidate. @returns {boolean} whether it is a plain record. */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** @param {unknown} value - a candidate. @returns {boolean} whether it is a finite number. */
function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

/** Thrown for a value this module refuses; mirrors the message shape zod produces. */
class ShapeError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ShapeError'
  }
}

/** @param {boolean} condition - the assertion. @param {string} message - what failed. @returns {void} */
function assert(condition, message) {
  if (!condition) throw new ShapeError(message)
}

/**
 * Check one counted field (added lines, hunks, touches…) — a non-negative number.
 * @param {unknown} value - the field.
 * @param {string} field - its name, for the error.
 * @returns {void}
 */
function assertCount(value, field) {
  assert(isNumber(value) && value >= 0, `${field} must be a non-negative number`)
}

/** The kinds an item can carry, in the order the tiles list them. */
export const KINDS = Object.freeze(['created', 'edited', 'delivered', 'linked'])

/** The operations a file-producing tool can report. */
const OPERATIONS = new Set(['create', 'update', 'convert'])

/**
 * Validate one item of the fold state.
 * @param {unknown} item - a candidate item.
 * @param {number} index - its position, for the error.
 * @returns {void}
 */
function assertItem(item, index) {
  assert(isRecord(item), `items[${index}] must be an object`)
  assert(typeof item.path === 'string' && item.path.startsWith('/'), `items[${index}].path must be absolute`)
  assertCount(item.firstSeq, `items[${index}].firstSeq`)
  assertCount(item.lastSeq, `items[${index}].lastSeq`)
  assertCount(item.time, `items[${index}].time`)
  assertCount(item.seen, `items[${index}].seen`)
  assertCount(item.touches, `items[${index}].touches`)
  assertCount(item.added, `items[${index}].added`)
  assertCount(item.deleted, `items[${index}].deleted`)
  assertCount(item.hunks, `items[${index}].hunks`)
  assert(isRecord(item.kinds), `items[${index}].kinds must be an object`)
  for (const kind of KINDS) assert(typeof item.kinds[kind] === 'boolean', `items[${index}].kinds.${kind} must be a boolean`)
  assert(item.op === null || OPERATIONS.has(item.op), `items[${index}].op must be create, update, convert, or null`)
  assert(typeof item.temporary === 'boolean', `items[${index}].temporary must be a boolean`)
  assert(typeof item.description === 'string', `items[${index}].description must be a string`)
}

/** The persisted fold state. */
export const stateSchema = {
  /**
   * @param {unknown} value - a checkpoint row's stored value.
   * @returns {unknown} the same value, once its shape is known to be one this build wrote.
   */
  parse(value) {
    assert(isRecord(value), 'state must be an object')
    assert(typeof value.cwd === 'string', 'state.cwd must be a string')
    assert(Array.isArray(value.items), 'state.items must be an array')
    assertCount(value.dropped, 'state.dropped')
    value.items.forEach(assertItem)
    assert(isRecord(value.pending), 'state.pending must be an object')
    for (const [callId, name] of Object.entries(value.pending)) {
      assert(typeof name === 'string', `state.pending["${callId}"] must be a string`)
    }
    return value
  },
}

/**
 * Validate one wire item: an artifact as the card receives it.
 * @param {unknown} item - a candidate.
 * @param {number} index - its position, for the error.
 * @returns {void}
 */
function assertWireItem(item, index) {
  assert(isRecord(item), `items[${index}] must be an object`)
  for (const field of ['path', 'name', 'dir', 'ext', 'family']) {
    assert(typeof item[field] === 'string', `items[${index}].${field} must be a string`)
  }
  assert(Array.isArray(item.kinds), `items[${index}].kinds must be an array`)
  for (const kind of item.kinds) assert(KINDS.includes(kind), `items[${index}].kinds has an unknown entry`)
  assertCount(item.time, `items[${index}].time`)
  assertCount(item.seen, `items[${index}].seen`)
  assertCount(item.seq, `items[${index}].seq`)
  assertCount(item.touches, `items[${index}].touches`)
  assertCount(item.added, `items[${index}].added`)
  assertCount(item.deleted, `items[${index}].deleted`)
  assertCount(item.hunks, `items[${index}].hunks`)
  assert(typeof item.temporary === 'boolean', `items[${index}].temporary must be a boolean`)
  assert(typeof item.exists === 'boolean', `items[${index}].exists must be a boolean`)
  assert(typeof item.description === 'string', `items[${index}].description must be a string`)
}

/** The client view: what the Artifacts side card renders. */
export const viewSchema = {
  /**
   * @param {unknown} value - the view a unit produced.
   * @returns {unknown} the same value.
   */
  parse(value) {
    assert(isRecord(value), 'view must be an object')
    assert(Array.isArray(value.items), 'view.items must be an array')
    value.items.forEach(assertWireItem)
    assert(isRecord(value.counts), 'view.counts must be an object')
    assertCount(value.counts.files, 'view.counts.files')
    for (const kind of KINDS) assertCount(value.counts[kind], `view.counts.${kind}`)
    assertCount(value.dropped, 'view.dropped')
    assert(typeof value.cwd === 'string', 'view.cwd must be a string')
    return value
  },
}
