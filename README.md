# dsh-session-artifacts

An **Artifacts** side card for [DeepSeek Harness](https://github.com/deepseek-ai): every file this
session produced, in one list that survives compaction and predates nothing.

`write` and `edit` results, `apply_patch` changes, `present` deliveries, and the files a reply links
or shows inline — including pages and images a shell command made *outside* the workspace, which is
the case that has no other record:

```text
Artifacts                                    6 files · 2 delivered   [Ext|Folder|Recent] ⧉
┌───────────┬───────────┬────────────┬──────────┐
│ Created 4 │ Edited 1  │ Delivered 2│ Linked 2 │     ← click a tile to hide or show that kind
└───────────┴───────────┴────────────┴──────────┘
[filter by name, folder, or description]   👁 2   [All] [.html 2] [.md 3] [.png 1]
.html  2
  DOC  ✓ dsh-0-3-20261214-181147.html                3 min ago
       ~/.answer-me-with-html/pages
       12 plugins judged against DSH 0.3.0-rc.1
  DOC    index.html                                  1 min ago
       ~/Desktop/report                             new
.md   3
  MD     audit.mjs  …                            +38 −0
```

Rows group by **extension** (default), **folder**, or **recency**; the extension strip narrows to one
kind of file; the search box filters by name, folder, or the description `present` supplied. Clicking
a row opens the file in the document preview — HTML renders, images render, Markdown and code render,
Office documents render — and a hover button copies the path.

A row whose file is no longer on disk is dimmed and marked **missing**, and the eye button in the
search bar hides or shows those rows (it appears only when there is one). The row stays either way:
the session did produce that file, and the log is what the card reports.

## Install

```bash
# from the profile's plugin directory list, or:
dsh --profile <profile> plugin add /absolute/path/to/dsh-session-artifacts
```

Or **Plugins → Add plugin** and pick this directory. Restart the app once for the Host plugin.
Open **Session panel** in the conversation header to see **Artifacts** when the session has
at least one file that is still on disk. It opens on **Created**.
Click the current category to switch between created, edited, delivered, and linked files.
Use **All extensions** beside the category to narrow the list to a file extension
in that category. The selection carries over when the next category has that extension.
Each row shows the file type, name, and parent folder. Clicking a file opens its preview.
With seven or more matches, the panel shows the five most
recent first, with a control to show the rest. The full Artifacts view with search and grouping is available from
the right sidebar's `+` menu (Better Sidebar: beside Files, Tasks, and Side chat).

Existing sessions work: the card folds the whole log the first time a session is read, so history
from before the plugin was installed appears in full.

## What it captures

| Source in the session log | Captured as | Notes |
|---|---|---|
| `tool/result.meta.path` + `operation` | created / edited | `write`, `edit`, `str_replace_editor` |
| `tool/result.meta.diffs[].path` | edited | `apply_patch`, one row per file |
| `apply_patch` result text (`A`/`M`/`D` lines) | edited | a patch's **creations** leave no other trace |
| `tool/result.meta.file` | created (converted) | `office_convert`, `office_recalculate` — marked temporary |
| `deliverables/presented` | delivered | the `present` tool's own record, with its descriptions |
| `assistant/message` markdown links and images | linked | the only channel for a shell-produced file |
| `read`, `read_image`, `bash` | — | reading a file is not producing one |

A file enters the list because the **session log** says so, never because a directory changed. Only a
row's *existence* mark comes from the disk, and it is the single fact the card takes from outside the
log. Two
mentions of one path are one row; a row records every kind that touched it, its `+N −M` line counts
when a tool reported hunks, and the description `present` gave it.

## What it does not do

- **It reads the filesystem for one thing: whether a row's file is still there.** That check runs in
  the Host when the view is built, never in the fold, and never to resolve, stat a size, or list a
  directory. A file deleted after the turn keeps its row and gains a *missing* mark. The mark is why
  the check is allowed at all: a card that silently dropped rows could not be trusted as a record of
  the session.
- **It does not know what a shell command wrote.** `bash` reports its working directory only. A
  shell-produced file is captured when the reply links it (`answer-me-with-html` requires exactly
  that) or when `present` declares it.
- **It is not workspace-scoped.** The list is the *session's*, so `/tmp/x.png` and
  `~/.answer-me-with-html/pages/x.html` are in it, and a file another session wrote into the same
  workspace is not.
- **It does not audit.** Reads are excluded on purpose; the **Files** tab browses the workspace, and
  the per-turn **Edited N files** card reviews a turn's diff.

## Configuration

`cordis.patch.yml`:

```yaml
- insert:
    - id: session-artifacts
      name: 'dsh-session-artifacts'
      config:
        maxItems: 500        # artifacts kept per session; the oldest fall off
        capturePresent: true # capture the present tool's deliveries
        captureLinks: true   # capture files a reply links or shows
```

## How it works

One session projection unit, `sessionArtifacts`, registered on `ctx.sessionProjections`:

- `lib/fold.js` is a pure fold over committed session events — the four sources above.
- `lib/view.js` turns the state into the card's value (display path, extension, family, counts),
  memoized on the state reference so an event naming no file publishes nothing.
- `index.js` registers the unit with `summary: false` (a session *list* row has no use for one
  conversation's artifacts) and exposes the same view over `POST api/session-artifacts/artifacts`
  for a pane that is not a slot body.
- `client.js` renders the card with `useProjection('sessionArtifacts')` — or, in Better Sidebar's
  own pane where no slot hook exists, polls that route. Both show one computation.

Because the state is derived from the log: compaction hides entries from the conversation but keeps
them in the log, so the list never shortens; and a profile that installs this plugin later folds each
session's whole log on first read, so nothing is missing. The projection checkpoint makes the second
read cheap.

Measured on one real session of 19,316 events (103 artifacts): the whole-log fold takes ~5 ms, the
view ~0.6 ms, and the checkpointed state is ~32 KB. `+N −M` comes from the diff hunks a tool attached,
with the context both sides share trimmed off — so an edit reports changed lines, not the whole file.

## License

MIT.
