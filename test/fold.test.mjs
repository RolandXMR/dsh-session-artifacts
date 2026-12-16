/**
 * Fold tests: a synthetic session log through `lib/fold.js`, one case per way
 * a file can enter the card, plus the cases that must stay out.
 *
 * Run with `node test/fold.test.mjs` (`npm run check` runs it last).
 */

import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { apply, init, linkedPaths, measure, patchPaths } from '../lib/fold.js'
import { stateSchema, viewSchema } from '../lib/schema.js'
import { describePath, extensionOf, resolvePath } from '../lib/paths.js'
import { createView } from '../lib/view.js'

const CWD = '/Users/me/work'
const CONFIG = Object.freeze({ maxItems: 500, capturePresent: true, captureLinks: true })

/** One event envelope. */
function event(type, data, seq, time = 1_000 + seq) {
  return { type, seq, time, data }
}

/** Fold a list of `[type, data]` pairs the way the registry would. */
function foldAll(pairs, config = CONFIG, header = { cwd: CWD }) {
  let state = init(header)
  for (const [index, [type, data]] of pairs.entries()) state = apply(state, event(type, data, index), config)
  return state
}

/** A tool result envelope with a tool call id. */
function result(callId, meta, text = '', isError = false) {
  return {
    turn: 1,
    step: 1,
    message: {
      role: 'tool',
      toolCallId: callId,
      isError,
      content: text === '' ? [] : [{ type: 'text', text }],
    },
    ...(meta === undefined ? {} : { meta }),
  }
}

/** One text block of an assistant message. */
function reply(text) {
  return { turn: 1, step: 1, message: { role: 'assistant', content: [{ type: 'text', text }] } }
}

test('a write that creates a file is one artifact, marked created', () => {
  const state = foldAll([
    ['tool/call', { callId: 'c1', name: 'write', arguments: '{}' }],
    ['tool/result', result('c1', { operation: 'create', path: `${CWD}/notes/tcp.md`, diffs: [] })],
  ])
  assert.equal(state.items.length, 1)
  const [item] = state.items
  assert.equal(item.path, `${CWD}/notes/tcp.md`)
  assert.equal(item.kinds.created, true)
  assert.equal(item.kinds.edited, false)
  assert.equal(item.op, 'create')
  assert.equal(item.touches, 1)
})

test('a write that overwrites is an edit, and its hunks are counted without context', () => {
  const diffs = [{ path: 'notes/tcp.md', oldText: 'a\nb\nc\nd', newText: 'a\nb\nX\nd' }]
  const state = foldAll([
    ['tool/call', { callId: 'c1', name: 'write', arguments: '{}' }],
    ['tool/result', result('c1', { operation: 'update', path: `${CWD}/notes/tcp.md`, diffs })],
  ])
  const [item] = state.items
  assert.equal(item.kinds.edited, true)
  assert.equal(item.op, 'update')
  assert.equal(item.added, 1)
  assert.equal(item.deleted, 1)
  assert.equal(item.hunks, 1)
})

test('one path touched twice is one row that remembers both', () => {
  const state = foldAll([
    ['tool/call', { callId: 'c1', name: 'write', arguments: '{}' }],
    ['tool/result', result('c1', { operation: 'create', path: `${CWD}/a.md`, diffs: [] })],
    ['tool/call', { callId: 'c2', name: 'edit', arguments: '{}' }],
    ['tool/result', result('c2', { path: `${CWD}/a.md`, diffs: [{ path: `${CWD}/a.md`, oldText: 'x', newText: 'y' }] })],
  ])
  assert.equal(state.items.length, 1)
  const [item] = state.items
  assert.equal(item.touches, 2)
  assert.deepEqual(item.kinds, { created: true, edited: true, delivered: false, linked: false })
  assert.equal(item.op, 'update')
})

test('apply_patch stamps one row per updated file and reads its creations from the result text', () => {
  const diffs = [{ path: `${CWD}/src/a.ts`, oldText: 'one', newText: 'two' }]
  const text = 'Success. Updated the following files:\nA src/new.ts\nM src/a.ts'
  const state = foldAll([
    ['tool/call', { callId: 'p1', name: 'apply_patch', arguments: '{}' }],
    ['tool/result', result('p1', { diffs, stopped: false }, text)],
  ])
  const paths = state.items.map(item => item.path).sort()
  assert.deepEqual(paths, [`${CWD}/src/a.ts`, `${CWD}/src/new.ts`])
  const created = state.items.find(item => item.path === `${CWD}/src/new.ts`)
  assert.equal(created.kinds.edited, true)
})

test('present declares a delivery, keeps the description, and can upgrade a row a write made', () => {
  const path = `${CWD}/report.html`
  const state = foldAll([
    ['tool/call', { callId: 'w1', name: 'write', arguments: '{}' }],
    ['tool/result', result('w1', { operation: 'create', path, diffs: [] })],
    ['deliverables/presented', { turn: 1, callId: 'q1', files: [{ path, description: 'The report' }] }],
  ])
  assert.equal(state.items.length, 1)
  const [item] = state.items
  assert.equal(item.kinds.created, true)
  assert.equal(item.kinds.delivered, true)
  assert.equal(item.description, 'The report')
})

test('a reply link captures a file no tool named, outside the workspace', () => {
  const state = foldAll([
    ['assistant/message', reply('Page: [tcp.html](</Users/me/.answer-me-with-html/pages/tcp.html>)')],
  ])
  assert.equal(state.items.length, 1)
  assert.equal(state.items[0].path, '/Users/me/.answer-me-with-html/pages/tcp.html')
  assert.equal(state.items[0].kinds.linked, true)
})

test('reads, shell calls, web links, and code samples are not artifacts', () => {
  const state = foldAll([
    ['tool/call', { callId: 'r1', name: 'read', arguments: '{}' }],
    ['tool/result', result('r1', { path: `${CWD}/read-only.md` }, 'contents')],
    ['tool/call', { callId: 'b1', name: 'bash', arguments: '{}' }],
    ['tool/result', result('b1', { cwd: CWD }, 'made /tmp/x.png')],
    ['assistant/message', reply('See [docs](https://example.com/a.md) and `[x](</tmp/y.png>)`\n```\n[z](</tmp/z.png>)\n```')],
  ])
  assert.equal(state.items.length, 0)
})

test('an image shown inline is captured, and a repeated mention does not add a row', () => {
  const state = foldAll([
    ['assistant/message', reply('![w](/tmp/w.png)')],
    ['assistant/message', reply('again ![w](/tmp/w.png)')],
  ])
  assert.equal(state.items.length, 1)
  assert.equal(state.items[0].touches, 2)
})

test('office_convert captures the produced file, not the document it read', () => {
  const state = foldAll([
    ['tool/call', { callId: 'o1', name: 'office_convert', arguments: '{}' }],
    ['tool/result', result('o1', { path: `${CWD}/deck.pptx`, file: '/private/var/folders/t/out.pdf' })],
  ])
  assert.equal(state.items.length, 1)
  assert.equal(state.items[0].path, '/var/folders/t/out.pdf')
  assert.equal(state.items[0].op, 'convert')
  assert.equal(state.items[0].temporary, true)
})

test('PTC dispatch records file writes, document conversions and patch additions', () => {
  const state = foldAll([
    ['tool/ptc-dispatch', { name: 'write', meta: { operation: 'create', path: `${CWD}/ptc.md` } }],
    ['tool/ptc-dispatch', { name: 'document_convert', meta: { path: `${CWD}/input.docx`, file: `${CWD}/out.pdf` } }],
    ['tool/ptc-dispatch', {
      name: 'apply_patch',
      meta: { diffs: [] },
      content: [{ type: 'text', text: 'Success. Updated the following files:\nA added.md' }],
    }],
    ['tool/ptc-dispatch', { name: 'read', meta: { path: `${CWD}/input.docx` } }],
  ])
  assert.deepEqual(state.items.map(item => item.path).sort(), ['added.md', 'out.pdf', 'ptc.md'].map(name => `${CWD}/${name}`))
})

test('the list keeps the newest rows and counts what fell off', () => {
  const pairs = []
  for (let index = 0; index < 5; index += 1) {
    pairs.push(['tool/call', { callId: `c${index}`, name: 'write', arguments: '{}' }])
    pairs.push(['tool/result', result(`c${index}`, { operation: 'create', path: `${CWD}/f${index}.md`, diffs: [] })])
  }
  const state = foldAll(pairs, { ...CONFIG, maxItems: 2 })
  assert.deepEqual(state.items.map(item => item.path), [`${CWD}/f3.md`, `${CWD}/f4.md`])
  assert.equal(state.dropped, 3)
})

test('an uninteresting event leaves the state reference alone', () => {
  const state = foldAll([['tool/call', { callId: 'w1', name: 'write', arguments: '{}' }]])
  const after = apply(state, event('turn/end', { turn: 1 }, 99), CONFIG)
  assert.equal(after, state)
  const call = apply(state, event('tool/call', { callId: 'r1', name: 'read', arguments: '{}' }, 99), CONFIG)
  assert.equal(call, state)
})

test('the view is stable while the state is', () => {
  const view = createView()
  const state = foldAll([['tool/call', { callId: 'w1', name: 'write', arguments: '{}' }]])
  assert.equal(view(state), view(state))
  assert.notEqual(view(state), view(foldAll([['tool/call', { callId: 'w2', name: 'write', arguments: '{}' }]])))
})

test('the view marks a path that is no longer on disk, and only that', () => {
  // A real file next to this test, and a sibling name nothing ever wrote.
  const here = fileURLToPath(new URL('./fold.test.mjs', import.meta.url))
  const gone = fileURLToPath(new URL('./never-written-anywhere.html', import.meta.url))
  const state = foldAll([
    ['tool/call', { callId: 'c1', name: 'write', arguments: '{}' }],
    ['tool/result', result('c1', { operation: 'create', path: here, diffs: [] })],
    ['tool/call', { callId: 'c2', name: 'write', arguments: '{}' }],
    ['tool/result', result('c2', { operation: 'create', path: gone, diffs: [] })],
  ])
  const view = createView()(state)
  assert.equal(view.items.find(item => item.path === here).exists, true)
  assert.equal(view.items.find(item => item.path === gone).exists, false)
})

test('the view re-probes existence on its timer, not only on a new event', () => {
  let present = true
  const view = createView({ probe: () => present, ttl: 0 })
  const state = foldAll([
    ['tool/call', { callId: 'c1', name: 'write', arguments: '{}' }],
    ['tool/result', result('c1', { operation: 'create', path: `${CWD}/a.md`, diffs: [] })],
  ])
  assert.equal(view(state).items[0].exists, true)
  present = false
  assert.equal(view(state).items[0].exists, false)
})

test('the view describes paths against the workspace, home, or nothing', () => {
  const state = foldAll([
    ['tool/call', { callId: 'c1', name: 'write', arguments: '{}' }],
    ['tool/result', result('c1', { operation: 'create', path: `${CWD}/deep/a.md`, diffs: [] })],
    ['tool/call', { callId: 'c2', name: 'write', arguments: '{}' }],
    ['tool/result', result('c2', { operation: 'create', path: '/etc/hosts', diffs: [] })],
  ])
  const view = createView()(state)
  const inWorkspace = view.items.find(item => item.name === 'a.md')
  assert.equal(inWorkspace.dir, 'deep')
  assert.equal(inWorkspace.ext, 'md')
  assert.equal(inWorkspace.workspace, true)
  const outside = view.items.find(item => item.name === 'hosts')
  assert.equal(outside.dir, '/etc')
  assert.equal(outside.ext, '')
  assert.deepEqual(view.counts, { files: 2, created: 2, edited: 0, delivered: 0, linked: 0 })
})

test('both schemas accept what the fold and the view produce', () => {
  const state = foldAll([
    ['tool/call', { callId: 'c1', name: 'write', arguments: '{}' }],
    ['tool/result', result('c1', { operation: 'create', path: `${CWD}/a.md`, diffs: [] })],
    ['deliverables/presented', { turn: 1, callId: 'q1', files: [{ path: `${CWD}/a.md`, description: 'A' }] }],
    ['assistant/message', reply('![i](/tmp/i.png)')],
  ])
  const snapshot = JSON.parse(JSON.stringify(state))
  assert.equal(stateSchema.parse(snapshot), snapshot)
  const view = createView()(state)
  assert.equal(viewSchema.parse(view), view)
  assert.throws(() => stateSchema.parse({ ...snapshot, items: [{ ...snapshot.items[0], path: 'relative.md' }] }))
})

test('path helpers keep the spellings a card shows short and stable', () => {
  assert.equal(resolvePath('./a/../b/c.md', CWD), `${CWD}/b/c.md`)
  assert.equal(resolvePath('/tmp/x.png', CWD), '/tmp/x.png')
  assert.equal(resolvePath('/private/tmp/x.png', CWD), '/tmp/x.png')
  assert.equal(resolvePath('</tmp/x.png>', CWD), '/tmp/x.png')
  assert.equal(resolvePath('/a/b.html#L24', CWD), '/a/b.html')
  assert.equal(extensionOf('.gitignore'), '')
  assert.equal(extensionOf('archive.tar.gz'), 'tar.gz')
  assert.equal(extensionOf('Makefile'), '')
  assert.equal(describePath('/etc/hosts', CWD).family, 'other')
  assert.equal(describePath(`${CWD}/a.html`, CWD).family, 'page')
})

test('measures and patches read the shapes the tools write', () => {
  assert.deepEqual(measure([{ path: '/a', oldText: 'x\ny', newText: 'x\nz' }]), { added: 1, deleted: 1, hunks: 1 })
  assert.deepEqual(measure(undefined), { added: 0, deleted: 0, hunks: 0 })
  assert.deepEqual(patchPaths('Done:\nA /a\nM /b\nD /c\n- operation 1 (update /d'), ['/a', '/b', '/c'])
  assert.deepEqual(linkedPaths('nothing here', CWD), [])
})
