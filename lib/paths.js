/**
 * Paths in the Artifacts card: the spelling a row shows, and the key two
 * mentions of one file share.
 *
 * Everything here is textual. This module reads no filesystem — not to
 * resolve a symlink, not to stat a size — because the list is a record of what
 * this session did. The card's one disk call is the existence mark in
 * view.js, and it changes nothing a row is keyed by. Opening a row reads the
 * file itself, in the document preview, which owns its own error states.
 *
 * @module dsh-session-artifacts/paths
 */

import { homedir, tmpdir } from 'node:os'
import { posix } from 'node:path'

/** The home directory display paths shorten to `~`. */
export const HOME = homedir()

/** The OS temporary directory: paths under it are marked temporary. */
export const TEMP_ROOTS = unique([tmpdir(), '/tmp', '/private/tmp', '/var/folders', '/private/var/folders'])

function unique(values) {
  return [...new Set(values.filter(value => typeof value === 'string' && value !== ''))]
}

/**
 * Whether a path is under one of `roots`.
 * @param {string} path - absolute path.
 * @param {readonly string[]} roots - absolute directory paths.
 * @returns {boolean} true when `path` is the root or inside it.
 */
function under(path, roots) {
  for (const root of roots) {
    if (path === root) return true
    if (path.startsWith(root.endsWith('/') ? root : `${root}/`)) return true
  }
  return false
}

/** Whether a resolved path sits in a temporary directory. */
export function isTemporary(path) {
  return under(path, TEMP_ROOTS)
}

/**
 * Collapse the macOS firmlink spelling of a temporary path so `/tmp/x` and
 * `/private/tmp/x` are one artifact rather than two.
 * @param {string} path - an absolute path.
 * @returns {string} the same path with a leading `/private` removed for tmp/var.
 */
function firmlink(path) {
  return path.replace(/^\/private(\/(?:tmp|var)\/)/u, '$1')
}

/**
 * Resolve one path as a tool result or a reply wrote it: relative paths use the
 * session working directory, `~` uses home, `..` and repeated separators are
 * folded, and a trailing separator is dropped. No filesystem call is made, so a
 * path that no longer exists still resolves.
 * @param {string} raw - the path as seen in the log; may carry a `file://` prefix, `#L24`, or `?query`.
 * @param {string} cwd - the session working directory, or `''` when the header has none.
 * @returns {string} an absolute POSIX path, or `''` when there is nothing to resolve.
 */
export function resolvePath(raw, cwd) {
  if (typeof raw !== 'string') return ''
  let text = raw.trim()
  // A markdown link wraps a path with spaces in angle brackets: `[x](</a b/c.md>)`.
  if (text.length > 2 && text.startsWith('<') && text.endsWith('>')) text = text.slice(1, -1).trim()
  if (text === '') return ''
  // A reply may embed a fragment (`#L24`) or a query; neither is part of the path.
  const cut = text.search(/[?#]/u)
  if (cut !== -1) text = text.slice(0, cut)
  if (text.startsWith('file://')) {
    try {
      text = decodeURIComponent(new URL(text).pathname)
    } catch {
      return ''
    }
  } else if (text.includes('%')) {
    try {
      text = decodeURIComponent(text)
    } catch { /* a stray % is part of the name */ }
  }
  if (text === '~') text = HOME
  else if (text.startsWith('~/')) text = `${HOME}/${text.slice(2)}`
  if (text.includes('\0')) return ''
  const absolute = text.startsWith('/')
  if (!absolute && cwd === '') return ''
  const joined = posix.normalize(absolute ? text : posix.join(cwd, text))
  if (!joined.startsWith('/')) return ''
  return firmlink(stripped(joined))
}

/** Drop a trailing separator, keeping `/` itself. */
function stripped(path) {
  return path.length > 1 && path.endsWith('/') ? path.replace(/\/+$/u, '') : path
}

/**
 * The key one artifact is filed under: its resolved path, firmlink-collapsed.
 * Two mentions that resolve to the same spelling share one row.
 * @param {string} path - an absolute path from {@link resolvePath}.
 * @returns {string} the row key.
 */
export function artifactKey(path) {
  return firmlink(stripped(path))
}

/** Compound extensions worth keeping whole, so a row is grouped by what it is. */
const COMPOUND = /\.(?:tar\.(?:gz|bz2|xz|zst)|d\.ts|min\.js|min\.css|tar)$/iu

/**
 * The extension a row is grouped under, lower-cased and without the dot.
 * A dotted name with no extension (`Makefile`, `.gitignore`) has none.
 * @param {string} name - a file name.
 * @returns {string} the extension, or `''`.
 */
export function extensionOf(name) {
  const compound = COMPOUND.exec(name)
  if (compound !== null) return compound[0].slice(1).toLowerCase()
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return ''
  const ext = name.slice(dot + 1)
  return /^[a-z\d]{1,12}$/iu.test(ext) ? ext.toLowerCase() : ''
}

/** Extension → what kind of thing a row is, for its glyph and tone. */
const FAMILIES = new Map([
  ['html', 'page'], ['htm', 'page'], ['xhtml', 'page'], ['svg', 'image'],
  ['png', 'image'], ['jpg', 'image'], ['jpeg', 'image'], ['gif', 'image'], ['webp', 'image'],
  ['avif', 'image'], ['bmp', 'image'], ['ico', 'image'], ['heic', 'image'], ['tiff', 'image'],
  ['pdf', 'pdf'],
  ['docx', 'doc'], ['doc', 'doc'], ['odt', 'doc'], ['rtf', 'doc'], ['pages', 'doc'],
  ['pptx', 'slides'], ['ppt', 'slides'], ['odp', 'slides'], ['key', 'slides'],
  ['xlsx', 'sheet'], ['xls', 'sheet'], ['ods', 'sheet'], ['csv', 'sheet'], ['tsv', 'sheet'],
  ['md', 'text'], ['markdown', 'text'], ['txt', 'text'], ['rst', 'text'], ['log', 'text'],
  ['json', 'data'], ['jsonl', 'data'], ['yaml', 'data'], ['yml', 'data'], ['toml', 'data'],
  ['xml', 'data'], ['ini', 'data'], ['plist', 'data'], ['ipynb', 'data'], ['sql', 'data'],
  ['zip', 'archive'], ['gz', 'archive'], ['tar', 'archive'], ['tar.gz', 'archive'], ['zst', 'archive'],
  ['mjs', 'code'], ['js', 'code'], ['cjs', 'code'], ['jsx', 'code'], ['ts', 'code'], ['tsx', 'code'],
  ['py', 'code'], ['sh', 'code'], ['bash', 'code'], ['zsh', 'code'], ['rb', 'code'], ['go', 'code'],
  ['rs', 'code'], ['java', 'code'], ['kt', 'code'], ['c', 'code'], ['h', 'code'], ['cc', 'code'],
  ['cpp', 'code'], ['hpp', 'code'], ['css', 'code'], ['scss', 'code'], ['vue', 'code'], ['lua', 'code'],
  ['swift', 'code'], ['m', 'code'], ['mm', 'code'], ['php', 'code'], ['pl', 'code'], ['r', 'code'],
])

/**
 * Which family a row belongs to, for the glyph tone.
 * @param {string} ext - the extension from {@link extensionOf}.
 * @returns {string} one of page, image, pdf, doc, slides, sheet, text, data, archive, code, other.
 */
export function familyOf(ext) {
  return FAMILIES.get(ext) ?? 'other'
}

/**
 * How one artifact's location reads in the card: the name on the first line,
 * and the directory under it — relative to the session's working directory
 * while it is inside it, `~`-relative while it is in the home directory, and
 * absolute otherwise. The order matters: a workspace inside home keeps
 * workspace-relative spelling, which is the short one an author expects.
 * @param {string} path - absolute artifact path.
 * @param {string} cwd - the session working directory, or `''`.
 * @returns {{ name: string, dir: string, ext: string, family: string, inWorkspace: boolean }} the display pieces.
 */
export function describePath(path, cwd) {
  const name = posix.basename(path)
  const ext = extensionOf(name)
  const parent = posix.dirname(path)
  const workspace = typeof cwd === 'string' && cwd.startsWith('/') ? stripped(cwd) : ''
  let dir
  let inWorkspace = false
  if (workspace !== '' && (path === workspace || path.startsWith(`${workspace}/`))) {
    const relative = posix.relative(workspace, parent)
    dir = relative === '' ? '.' : relative
    inWorkspace = true
  } else if (path === HOME || path.startsWith(`${HOME}/`)) {
    const relative = posix.relative(HOME, parent)
    dir = relative === '' ? '~' : `~/${relative}`
  } else {
    dir = parent === '/' ? '/' : parent
  }
  return { name, dir, ext, family: familyOf(ext), inWorkspace }
}
