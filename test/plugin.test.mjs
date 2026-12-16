/**
 * Wiring tests: `apply()` against a stand-in Host context.
 *
 * The point is not to mock DSH but to pin the contract between this plugin and
 * the two seams it touches — `ctx.sessionProjections.register` and the Host's
 * `connection.fetch` route table — including the config merge and the route's
 * refusal of an unknown session. The fold itself is covered by
 * `fold.test.mjs`.
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULTS, KEY, STATE_VERSION, apply, readConfig } from '../index.js'

/** A stand-in context that records what the plugin registers. */
function hostContext({ live = new Map() } = {}) {
  const registrations = []
  const routes = new Map()
  const effects = []
  const scoped = {
    connection: {
      fetch: {
        register(spec) {
          routes.set(spec.path, spec)
          return () => { routes.delete(spec.path) }
        },
      },
    },
    logger: { warn() {} },
    effect(factory, label) {
      effects.push(label)
      const dispose = factory()
      return dispose ?? (() => {})
    },
    get: name => (name === 'sessions' ? { get: id => live.get(id) } : undefined),
  }
  const ctx = {
    effect(factory, label) {
      effects.push(label)
      return factory() ?? (() => {})
    },
    get: scoped.get,
    inject(deps, callback) {
      // The real registrar waits for the service; here every dependency is present.
      callback(scoped)
      return () => {}
    },
    sessionProjections: {
      async register(definition) {
        registrations.push(definition)
        return {
          stateOf: session => {
            let state = definition.init(session.header)
            for (const event of session.events) state = definition.apply(state, event)
            return state
          },
          readerFor: () => () => undefined,
          dispose: async () => {},
        }
      },
    },
  }
  return { ctx, registrations, routes, effects }
}

/** One committed event envelope. */
function event(type, data, seq) {
  return { type, seq, time: 1_000 + seq, data }
}

test('apply registers one client-visible unit under the documented key', async () => {
  const { ctx, registrations } = hostContext()
  await apply(ctx, { maxItems: 12 })
  assert.equal(registrations.length, 1)
  const [definition] = registrations
  assert.equal(definition.key, KEY)
  assert.equal(definition.stateVersion, STATE_VERSION)
  assert.equal(definition.wire.summary, false)
  assert.equal(typeof definition.wire.view, 'function')
  assert.equal(typeof definition.wire.viewSchema.parse, 'function')
})

test('the wire view reports the artifacts the fold captured', async () => {
  const { ctx, registrations } = hostContext()
  await apply(ctx, {})
  const [definition] = registrations
  const header = { cwd: '/Users/me/work' }
  let state = definition.init(header)
  const events = [
    event('tool/call', { callId: 'c1', name: 'write', arguments: '{}' }, 0),
    event('tool/result', { turn: 1, step: 1, message: { toolCallId: 'c1', isError: false, content: [] }, meta: { operation: 'create', path: '/Users/me/work/a.md', diffs: [] } }, 1),
    event('deliverables/presented', { turn: 1, callId: 'q1', files: [{ path: '/Users/me/work/a.md', description: 'The note' }] }, 2),
  ]
  for (const each of events) state = definition.apply(state, each)
  const view = definition.wire.view(state)
  assert.equal(view.items.length, 1)
  assert.deepEqual(view.items[0].kinds, ['created', 'delivered'])
  assert.equal(view.items[0].description, 'The note')
  assert.equal(view.items[0].dir, '.')
  // The view is stable across a read of unchanged state, so the change feed
  // publishes nothing on an event the fold ignored.
  assert.equal(definition.wire.view(state), view)
  assert.doesNotThrow(() => definition.wire.viewSchema.parse(view))
})

test('the route serves the same view for a live session and null otherwise', async () => {
  const session = {
    header: { cwd: '/Users/me/work' },
    events: [
      event('tool/call', { callId: 'c1', name: 'write', arguments: '{}' }, 0),
      event('tool/result', { turn: 1, step: 1, message: { toolCallId: 'c1', isError: false, content: [] }, meta: { operation: 'create', path: '/Users/me/work/a.md', diffs: [] } }, 1),
    ],
  }
  const { ctx, routes } = hostContext({ live: new Map([['s1', session]]) })
  await apply(ctx, {})
  const route = routes.get('/api/session-artifacts/artifacts')
  assert.equal(route.methods[0], 'POST')
  assert.equal(route.requestBody, 'buffered')
  const answer = async body => {
    const response = await route.fetch({ text: async () => JSON.stringify(body) })
    return { status: response.status, body: await response.json() }
  }
  const ok = await answer({ sessionId: 's1' })
  assert.equal(ok.status, 200)
  assert.equal(ok.body.ok, true)
  assert.equal(ok.body.value.items.length, 1)
  assert.equal(ok.body.value.cwd, '/Users/me/work')
  const missing = await answer({ sessionId: 'nope' })
  assert.equal(missing.body.ok, true)
  assert.equal(missing.body.value, null)
  const bad = await answer({})
  assert.equal(bad.body.ok, false)
  assert.match(bad.body.error.message, /sessionId/)
  const broken = await route.fetch({ text: async () => 'not json' })
  assert.equal(broken.status, 400)
})

test('readConfig keeps the documented defaults and rejects junk', () => {
  assert.deepEqual(readConfig(undefined), DEFAULTS)
  assert.equal(readConfig({ maxItems: 7 }).maxItems, 7)
  assert.equal(readConfig({ maxItems: 0 }).maxItems, DEFAULTS.maxItems)
  assert.equal(readConfig({ maxItems: 2.5 }).maxItems, DEFAULTS.maxItems)
  assert.equal(readConfig({ captureLinks: false }).captureLinks, false)
  assert.equal(readConfig({ captureLinks: 'no' }).captureLinks, true)
  assert.equal(Object.isFrozen(readConfig({})), true)
})
