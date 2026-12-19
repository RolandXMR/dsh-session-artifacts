/**
 * dsh-session-artifacts — browser half: the Artifacts side card.
 *
 * The Session panel shows recent artifacts. The right sidebar tab lists every
 * file the session produced, with grouping by extension, folder, or recency
 * and filters for finding files. Both can open files in the document preview.
 *
 * The data is one session projection — `sessionArtifacts`, computed on the Host
 * from the session log. The card folds nothing and never reads the filesystem:
 * every name, folder, extension, family, and count arrives already worked out,
 * which is why a session compacted mid-conversation, or one whose files predate
 * this plugin, still shows its full history. A Host that cannot hand a slot the
 * projection hook (Better Sidebar's own pane) reads the same view through the
 * card's one route instead, so both transports show one computation.
 *
 * It is built from the same kit as the Memory and Sessions cards, so the three
 * read as one family.
 *
 * Plain React without JSX, so the bundle needs no build step. Surfaces and
 * semantic colours follow DSH; the artwork has its own light/dark identity.
 */
window.__ModuleLoader__.load({
  id: 'dsh-session-artifacts',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useMemo, useCallback, useRef, useId } = React

    /** This card's prefix for class names and custom properties. */
    const P = 'dsa'

    // ==== side-card kit: begin ====================================================
    //
    // Shared by Artifacts (dsh-session-artifacts), Sessions (dsh-session-handoff),
    // and Memory (dsh-session-memory): one type scale, softly tinted blocks, controls,
    // activity timeline, and accessible selected/focus/reduced-motion states.
    //
    // Keep this entire marked block byte-identical in all three plugins. It is
    // copied, not imported, so each ships one browser file without a build step
    // and works independently. kit- names take the local prefix P at runtime.
    //
    // data-tone describes semantic states:
    // accent, done, ok, warn, danger, neutral. Fine print remains compact only
    // where geometry requires it; normal metadata is 12px and body copy 13–14px.

    const KIT_CSS = `
:where(.kit-root,.kit-float){
  --kit-family:var(--dsw-font-family,system-ui,sans-serif);
  --kit-mono:var(--ds-font-family-code,ui-monospace,monospace);
  --kit-font-body:400 14px/22px var(--kit-family);
  --kit-font-strong:600 14px/20px var(--kit-family);
  --kit-font-small:400 13px/20px var(--kit-family);
  --kit-font-meta:400 12px/18px var(--kit-family);
  --kit-font-micro:400 11px/14px var(--kit-family);
  --kit-font-eyebrow:600 12px/18px var(--kit-family);
  --kit-ink:var(--dsw-alias-label-primary,#20242c);
  --kit-ink-2:var(--dsw-alias-label-secondary,#525b68);
  --kit-ink-3:color-mix(in srgb,var(--dsw-alias-label-tertiary,#737b87) 70%,var(--kit-ink-2));
  --kit-accent:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary,#3b82f6));
  --kit-done:var(--dsw-alias-state-done-primary,var(--dsw-alias-button-info-fill,#6b5cff));
  --kit-ok:var(--dsw-alias-state-success-primary,#1f9d55);
  --kit-warn:var(--dsw-alias-state-warn-primary,#d99a06);
  --kit-warn-ink:var(--dsw-alias-state-warn-label,color-mix(in srgb,var(--kit-warn) 65%,var(--kit-ink)));
  --kit-danger:var(--dsw-alias-state-error-primary,#d33);
  --kit-l1:var(--dsw-alias-border-l1,rgba(127,127,127,.12));
  --kit-l2:var(--dsw-alias-border-l2,rgba(127,127,127,.2));
  --kit-base:#fff;
  --kit-layer:var(--kit-base);
  --kit-surface:var(--kit-base);
  --kit-canvas:var(--kit-base);
  --kit-interaction:var(--kit-brand,var(--kit-accent));
  --kit-hover:color-mix(in srgb,var(--kit-interaction) 7%,var(--kit-layer));
  --kit-selected:color-mix(in srgb,var(--kit-interaction) 12%,var(--kit-layer));
  --kit-selected-ink:color-mix(in srgb,var(--kit-interaction) 78%,var(--kit-ink));
  --kit-panel-shadow:none;
  --kit-ease-out:cubic-bezier(.23,1,.32,1);
  --kit-feedback:120ms;
  --kit-radius:10px;--kit-control-radius:8px;--kit-gutter:16px;
  color:var(--kit-ink);font:var(--kit-font-small);-webkit-font-smoothing:antialiased
}
:where(.kit-root,.kit-float) :where(*,*::before,*::after){box-sizing:border-box}
/* Keep resets below the specificity of the individual components. */
:where(.kit-root,.kit-float) :is(button,input,textarea){font:inherit;color:inherit}
:where(.kit-root,.kit-float) :focus-visible{outline:2px solid var(--kit-accent);outline-offset:-2px}
:where(.kit-root,.kit-float) [data-tone="accent"]{--kit-tone:var(--kit-accent);--kit-tone-ink:color-mix(in srgb,var(--kit-accent) 82%,var(--kit-ink))}
:where(.kit-root,.kit-float) [data-tone="done"]{--kit-tone:var(--kit-done);--kit-tone-ink:color-mix(in srgb,var(--kit-done) 82%,var(--kit-ink))}
:where(.kit-root,.kit-float) [data-tone="ok"]{--kit-tone:var(--kit-ok);--kit-tone-ink:color-mix(in srgb,var(--kit-ok) 82%,var(--kit-ink))}
:where(.kit-root,.kit-float) [data-tone="warn"]{--kit-tone:var(--kit-warn);--kit-tone-ink:var(--kit-warn-ink)}
:where(.kit-root,.kit-float) [data-tone="danger"]{--kit-tone:var(--kit-danger);--kit-tone-ink:color-mix(in srgb,var(--kit-danger) 82%,var(--kit-ink))}
:where(.kit-root,.kit-float) [data-tone="neutral"]{--kit-tone:var(--kit-ink-3);--kit-tone-ink:var(--kit-ink-2)}
.kit-root{flex:1;min-width:0;min-height:0;height:100%;display:flex;flex-direction:column;overflow:hidden;background:var(--kit-canvas);container-type:inline-size;container-name:kit-box}
[data-ds-dark-theme] :where(.kit-root,.kit-float){
  --kit-base:var(--dsw-alias-bg-base,#17181c);
  --kit-layer:var(--dsw-alias-bg-layer-1,var(--kit-base));
  --kit-surface:color-mix(in srgb,var(--kit-ink) 4%,var(--kit-layer))
}
.kit-icon{flex:none;display:block}
.kit-mono{font-family:var(--kit-mono);font-size:12px;overflow-wrap:anywhere}
.kit-faint{margin:0;color:var(--kit-ink-3);font:var(--kit-font-meta)}
.kit-eyebrow{font:var(--kit-font-eyebrow);color:var(--kit-ink-2)}
.kit-pulse{flex:none;width:5px;height:5px;border-radius:50%;background:currentColor;animation:kit-pulse 1.4s ease-in-out infinite}

/* A calm, consistent toolbar; identity colour is separate from status colour. */
.kit-header{flex:none;display:flex;align-items:center;gap:8px;height:48px;padding:0 10px 0 var(--kit-gutter);border-bottom:1px solid var(--kit-l1);background:var(--kit-layer)}
.kit-views{flex:none;display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid var(--kit-l1);border-radius:var(--kit-control-radius);background:var(--kit-surface)}
.kit-views button{display:inline-flex;align-items:center;gap:5px;min-height:27px;padding:0 8px;border:0;border-radius:5px;background:transparent;color:var(--kit-ink-2);font:var(--kit-font-small);font-weight:600;white-space:nowrap;cursor:pointer;transition:background-color var(--kit-feedback) ease,color var(--kit-feedback) ease}
@media (hover:hover) and (pointer:fine){
  .kit-views button:not([aria-selected="true"]):hover,.kit-segment button:not([aria-pressed="true"]):hover:not(:disabled){background:var(--kit-hover);color:var(--kit-selected-ink)}
  .kit-icon-button:hover:not(:disabled):not([data-done="true"]){background:var(--kit-hover);color:var(--kit-selected-ink)}
  .kit-button:hover:not(:disabled){background:var(--kit-hover)}
}
.kit-views button[aria-selected="true"]{background:var(--kit-selected);color:var(--kit-selected-ink)}
.kit-views button[aria-selected="true"]:focus-visible{outline-offset:1px}
.kit-badge{min-width:18px;height:18px;padding:0 5px;border-radius:5px;background:var(--kit-hover);color:var(--kit-ink-2);font:var(--kit-font-micro);line-height:18px;text-align:center;font-variant-numeric:tabular-nums}
.kit-views button[aria-selected="true"] .kit-badge{background:color-mix(in srgb,currentColor 16%,transparent);color:inherit}
.kit-new-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--kit-accent)}
.kit-summary{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right;font:var(--kit-font-meta);color:var(--kit-ink-3)}
.kit-summary[data-tone],.kit-summary [data-tone]{color:var(--kit-tone-ink)}
.kit-icon-button{flex:none;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;border:0;border-radius:var(--kit-control-radius);background:transparent;color:var(--kit-ink-2);cursor:pointer}
.kit-icon-button[data-done="true"]{background:color-mix(in srgb,var(--kit-ok) 10%,var(--kit-layer));color:color-mix(in srgb,var(--kit-ok) 75%,var(--kit-ink))}
.kit-icon-button,.kit-button,.kit-segment button{transition:background-color var(--kit-feedback) ease,color var(--kit-feedback) ease,opacity var(--kit-feedback) ease,scale 110ms var(--kit-ease-out)}
@media (prefers-reduced-motion:no-preference){
  :is(.kit-icon-button,.kit-button):not(:disabled):active:not(:focus-visible){scale:.96}
}
.kit-icon-button:disabled{opacity:.4;cursor:default}
.kit-icon-button[data-size="small"]{width:24px;height:24px;border-radius:6px}
.kit-icon-button[data-spin="true"] svg{animation:kit-spin .8s linear infinite}
.kit-icon-button[aria-expanded="true"]{background:var(--kit-hover);color:var(--kit-ink)}

/* Compact controls share one surface and retain explicit selected states. */
.kit-segment{flex:none;display:inline-flex;gap:2px;padding:2px;border:1px solid var(--kit-l1);border-radius:var(--kit-control-radius);background:var(--kit-surface)}
.kit-segment button{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border:0;border-radius:5px;background:transparent;color:var(--kit-ink-2);font:var(--kit-font-meta);font-weight:600;white-space:nowrap;cursor:pointer}
.kit-segment button[aria-pressed="true"]{background:var(--kit-selected);color:var(--kit-selected-ink)}
.kit-segment button:disabled{opacity:.45;cursor:default}
.kit-banner{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px var(--kit-gutter) 0;color:var(--kit-ink-3);font:var(--kit-font-meta)}
.kit-banner[data-tone]{padding:10px 12px;border:1px solid color-mix(in srgb,var(--kit-tone) 20%,var(--kit-l1));border-radius:var(--kit-radius);background:color-mix(in srgb,var(--kit-tone) 6%,transparent);color:var(--kit-tone-ink);font:var(--kit-font-small)}

/* The body scrolls; a view can instead pin its own toolbar and scroll a child. */
.kit-body{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
.kit-body[data-pinned="true"]{overflow:hidden}
.kit-scroll{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;padding-bottom:20px;scrollbar-width:thin}
.kit-scroll>*{flex:none}
.kit-scroll>.kit-empty{flex:1}
.kit-foot{flex:none;display:flex;align-items:center;gap:8px;min-height:42px;padding:8px var(--kit-gutter);border-top:1px solid var(--kit-l1);background:var(--kit-layer);color:var(--kit-ink-3);font:var(--kit-font-meta)}
.kit-foot-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

/* Empty and loading states use the same rhythm as real content. */
.kit-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:32px 24px;text-align:center;color:var(--kit-ink-3)}
.kit-empty p{margin:0;max-width:300px}
.kit-empty-title{color:var(--kit-ink);font:var(--kit-font-strong)}
.kit-empty-hint{font:var(--kit-font-meta)}
.kit-blank{margin:0;padding:12px 14px;border:1px dashed var(--kit-l2);border-radius:var(--kit-radius);background:var(--kit-surface);color:var(--kit-ink-3)}
.kit-skeleton{display:flex;flex-direction:column;gap:10px;padding:16px var(--kit-gutter)}
.kit-skeleton span{height:60px;border-radius:var(--kit-radius);background:linear-gradient(90deg,var(--kit-l1),var(--kit-l2),var(--kit-l1));background-size:200% 100%;animation:kit-shimmer 1.2s ease-in-out infinite}
.kit-button{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 11px;border:1px solid var(--kit-l2);border-radius:var(--kit-control-radius);background:transparent;font-weight:500;white-space:nowrap;cursor:pointer}
.kit-button[aria-expanded="true"]{background:var(--kit-hover)}
.kit-button:disabled{opacity:.45;cursor:default}
.kit-button[data-size="small"]{height:26px;padding:0 8px;font-weight:400}
.kit-button[data-kind="primary"]{border-color:transparent;background:var(--dsw-alias-button-primary-fill,var(--kit-ink));color:var(--kit-base)}
.kit-button[data-kind="danger"]{border-color:transparent;background:var(--kit-danger);color:#fff}
.kit-button[data-kind="primary"]:hover:not(:disabled),.kit-button[data-kind="danger"]:hover:not(:disabled){opacity:.9}
.kit-button[data-kind="primary"]:hover:not(:disabled){background:var(--dsw-alias-button-primary-fill,var(--kit-ink))}
.kit-button[data-kind="danger"]:hover:not(:disabled){background:var(--kit-danger)}
.kit-button[data-kind="warning"]{border-color:color-mix(in srgb,var(--kit-danger) 30%,transparent);color:var(--kit-danger)}

/* Count tiles retain their semantic colour: a pale fill and a stronger edge. */
.kit-tiles{flex:none;display:flex;align-items:stretch;gap:6px;padding:14px var(--kit-gutter);border-bottom:1px solid var(--kit-l1)}
.kit-tile{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:8px;border:1px solid var(--kit-l2);border-radius:var(--kit-radius);background:var(--kit-layer);box-shadow:var(--kit-panel-shadow);text-align:left;cursor:pointer;transition:background-color 140ms var(--kit-ease-out),border-color 140ms var(--kit-ease-out)}
@media (hover:hover) and (pointer:fine){
  .kit-tile:hover{background:color-mix(in srgb,var(--kit-tone,var(--kit-ink-3)) 6%,var(--kit-layer));border-color:color-mix(in srgb,var(--kit-tone,var(--kit-ink-3)) 38%,var(--kit-layer))}
}
.kit-tile:active{background:var(--kit-selected)}
.kit-tile-top{display:flex;align-items:center;gap:6px;min-width:0;max-width:100%}
.kit-tile-top svg{flex:none;box-sizing:content-box;padding:3px;border-radius:5px;background:color-mix(in srgb,var(--kit-tone,var(--kit-ink-3)) 14%,transparent);color:var(--kit-tone-ink,var(--kit-ink-3))}
.kit-tile-count{min-width:0;overflow:hidden;text-overflow:ellipsis;font:600 16px/20px var(--kit-family);font-variant-numeric:tabular-nums;color:var(--kit-ink)}
.kit-tile-label{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:400 11.5px/16px var(--kit-family);color:var(--kit-ink-2)}
.kit-tile[data-off="true"]{border-color:var(--kit-l2);border-style:dashed;background:transparent;box-shadow:none}
.kit-tile[data-off="true"] svg{background:transparent;color:var(--kit-ink-3)}
.kit-tile[data-off="true"] .kit-tile-count{color:var(--kit-ink-3)}
.kit-tile[data-off="true"] .kit-tile-label{color:var(--kit-ink-3);text-decoration:line-through;text-decoration-color:currentColor}
.kit-tile[data-empty="true"] .kit-tile-count{color:var(--kit-ink-3)}

/* Sticky day headings, a quiet rail, readable event text and metadata. */
.kit-day{position:sticky;top:0;z-index:1;display:flex;align-items:baseline;gap:8px;margin:0;padding:14px var(--kit-gutter) 10px;background:var(--kit-canvas);font:var(--kit-font-eyebrow);color:var(--kit-ink-2)}
.kit-day-count{font-weight:400;font-variant-numeric:tabular-nums;color:var(--kit-ink-3)}
.kit-timeline{list-style:none;margin:0;padding:2px var(--kit-gutter) 6px}
.kit-timeline>li{position:relative;display:flex;gap:10px;padding:0 0 20px}
.kit-timeline>li:not(:last-child)::before{content:'';position:absolute;left:12.5px;top:30px;bottom:5px;width:1px;background:var(--kit-l1)}
.kit-timeline>li[data-fresh="true"]{animation:kit-drop 180ms var(--kit-ease-out) backwards}
.kit-tl-icon{flex:none;display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;border:1px solid color-mix(in srgb,var(--kit-tone,var(--kit-ink-3)) 20%,var(--kit-l1));background:color-mix(in srgb,var(--kit-tone,transparent) 6%,var(--kit-base));color:var(--kit-tone-ink,var(--kit-ink-3))}
.kit-tl-main{flex:1;min-width:0;padding-top:2px}
.kit-tl-text{color:var(--kit-ink-2);overflow-wrap:anywhere}
.kit-tl-text::after{content:'';display:table;clear:both}
.kit-tl-time{float:right;margin-left:10px;font:var(--kit-font-meta);line-height:20px;font-variant-numeric:tabular-nums;color:var(--kit-ink-3);white-space:nowrap}
.kit-tl-name{font-weight:600;color:var(--kit-ink)}
.kit-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
.kit-chip{display:inline-flex;align-items:center;gap:4px;max-width:100%;height:22px;padding:0 7px;border:1px solid var(--kit-l1);border-radius:6px;background:var(--kit-surface);color:var(--kit-ink-2);font:var(--kit-font-meta);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kit-chip.kit-mono{font-family:var(--kit-mono);font-size:11.5px}
.kit-chip[data-tone]{border-color:color-mix(in srgb,var(--kit-tone) 25%,var(--kit-l1));color:var(--kit-tone-ink)}
.kit-chip[data-fill="true"]{background:color-mix(in srgb,var(--kit-tone,var(--kit-ink-3)) 7%,transparent)}
.kit-chip[data-dashed="true"]{border-style:dashed}
.kit-quote{margin-top:8px;padding:4px 8px;border:1px solid var(--kit-l1);border-radius:6px;background:var(--kit-surface);color:var(--kit-ink-2);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}

/* Keep labels at ordinary sidebar widths; only the tightest layout drops them. */
@container kit-box (max-width:340px){.kit-tiles{gap:4px}.kit-tile{padding:7px 5px}.kit-tile-top{gap:4px}.kit-tile-label{font-size:11px}}
@container kit-box (max-width:280px){.kit-tile{align-items:center}.kit-tile-top svg{padding:2px}.kit-tile-label{display:none}.kit-header{gap:5px}.kit-views button{padding-inline:6px}}
@container kit-box (max-width:300px){.kit-header .kit-summary{display:none}}
@media (hover:none){.kit-icon-button{min-width:30px;min-height:30px}}
@keyframes kit-spin{to{transform:rotate(360deg)}}
@keyframes kit-pulse{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes kit-shimmer{0%{background-position:100% 0}100%{background-position:-100% 0}}
@keyframes kit-rise{from{opacity:.42;transform:translateY(-4px)}to{opacity:1;transform:none}}
@keyframes kit-drop{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}
/* Motion is decoration: every state is also written in words. */
@media (prefers-reduced-motion: reduce){
  :where(.kit-root,.kit-float),:where(.kit-root,.kit-float) :where(*,*::before,*::after){animation:none!important;transition:none!important}
}
`

    /** A stylesheet written with `kit-` names, under this card's own prefix. */
    const kitCss = text => text.replace(/\bkit-/gu, `${P}-`)

    function readStored(key) {
      try { return window.localStorage.getItem(key) } catch { return null }
    }

    function writeStored(key, value) {
      try { window.localStorage.setItem(key, value) } catch { /* storage is off; the choice lasts this page */ }
    }

    /** The kinds of activity a reader has hidden, kept across reloads: [hidden, toggle]. */
    function useHidden(key, kinds, initial = []) {
      const [hidden, setHidden] = useState(() => {
        try {
          const stored = readStored(key)
          const list = stored === null ? initial : JSON.parse(stored)
          return new Set(Array.isArray(list) ? list.filter(kind => kinds.includes(kind)) : initial)
        } catch { return new Set(initial) }
      })
      const toggle = useCallback(kind => setHidden((previous) => {
        const next = new Set(previous)
        if (next.has(kind)) next.delete(kind)
        else next.add(kind)
        writeStored(key, JSON.stringify([...next]))
        return next
      }), [key])
      return [hidden, toggle]
    }

    function Icon({ size = 14, d, children, className, ...rest }) {
      return h('svg', { className: `${P}-icon${className ? ` ${className}` : ''}`, width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, ...rest },
        d ? h('path', { d }) : null, children)
    }

    /** The header's view switch, as underlined words: `views` is [{ key, label, title?, badge?, dot? }]. */
    function ViewTabs({ views, value, onChange, label }) {
      return h('div', { className: `${P}-views`, role: 'tablist', 'aria-label': label },
        views.map(view => h('button', {
          key: view.key,
          type: 'button',
          role: 'tab',
          'aria-selected': value === view.key ? 'true' : 'false',
          title: view.title,
          onClick: () => onChange(view.key),
        },
        view.label,
        view.badge ? h('span', { className: `${P}-badge` }, view.badge) : null,
        view.dot ? h('span', { className: `${P}-new-dot`, 'aria-hidden': true }) : null)))
    }

    /** An either-or control: `options` is [{ key, label, title?, icon?, disabled? }]. */
    function Segment({ options, value, onChange, label, title }) {
      return h('div', { className: `${P}-segment`, role: 'group', 'aria-label': label, title },
        options.map(option => h('button', {
          key: option.key,
          type: 'button',
          'aria-pressed': value === option.key ? 'true' : 'false',
          'aria-label': option.title,
          disabled: option.disabled === true,
          onClick: () => onChange(option.key),
        }, option.icon ?? null, option.label)))
    }

    /** One kind of activity as a neutral tile: its glyph, its count, its name. A click hides or shows the kind. */
    function Tile({ tone, icon, count, label, title, shown, onToggle }) {
      return h('button', {
        type: 'button',
        className: `${P}-tile`,
        'data-tone': tone,
        'data-off': shown ? undefined : 'true',
        'data-empty': count === 0 ? 'true' : undefined,
        'aria-pressed': shown ? 'true' : 'false',
        title,
        onClick: onToggle,
      },
      h('span', { className: `${P}-tile-top` }, icon, h('span', { className: `${P}-tile-count` }, String(count))),
      h('span', { className: `${P}-tile-label` }, label))
    }

    /** The heading over one day of a timeline, with how many rows it holds. */
    function DayHead({ label, count }) {
      return h('h3', { className: `${P}-day` }, label, h('span', { className: `${P}-day-count` }, String(count)))
    }

    // ==== side-card kit: end ======================================================

    const NS = 'sessionArtifacts'
    const TAB_ID = 'session-artifacts:artifacts'
    /** The Host projection key, and the route that serves the same view to a pane without the slot hook. */
    const VIEW_KEY = 'sessionArtifacts'
    const ROUTE = 'api/session-artifacts/artifacts'
    const POLL_MS = 2000
    const HIDDEN_KEY = 'dsh-session-artifacts:hidden-kinds'
    const GROUP_KEY = 'dsh-session-artifacts:group'
    const MISSING_KEY = 'dsh-session-artifacts:hide-missing'

    /** The extension filter's "no extension" choice; `''` already means "every extension". */
    const NO_EXT = '\u0000'

    /** Whether one row passes the extension filter. */
    function matchesExt(item, ext) {
      if (ext === '') return true
      return item.ext === (ext === NO_EXT ? '' : ext)
    }

    /** The extensions in a list, most common first, with their counts. */
    function extensionCounts(items) {
      const tally = new Map()
      for (const item of items) tally.set(item.ext, (tally.get(item.ext) ?? 0) + 1)
      return [...tally].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    }

    /** The four ways a file enters the card, in the order the tiles list them. */
    const KINDS = ['created', 'edited', 'delivered', 'linked']

    /** Tile tone and glyph per kind. */
    const KIND_TONE = { created: 'accent', edited: 'done', delivered: 'ok', linked: 'warn' }

    const DICT = {
      en: {
        'title': 'Artifacts',
        'description': 'Files this session created, edited, delivered, or linked',
        'panel.more': 'Show {count} more',
        'panel.less': 'Show less',
        'panel.open': '{name}, open in preview',
        'panel.openFailed': 'Could not open {name} in the preview.',
        'panel.noMatches': 'No files in this category.',
        'summary.one': '{count} file',
        'summary.other': '{count} files',
        'summary.delivered': '{count} delivered',
        'summary.dropped': 'Oldest {count} dropped',
        'search': 'Filter by name, folder, or description',
        'missing.hide': 'Hide the {count} files that are gone',
        'missing.show': 'Show the {count} files that are gone',
        'search.clear': 'Clear the filter',
        'filter.all': 'All',
        'filter.noExt': 'No ext',
        'filter.only': 'Show only this extension',
        'filter.allExtensions': 'All extensions',
        'filter.extensions': 'Filter by extension',
        'filter.none': 'No file matches these filters.',
        'filter.noneHint': 'Clear the filter box, or click a count above to bring a kind back.',
        'group.label': 'Group by',
        'group.ext': 'Ext',
        'group.dir': 'Folder',
        'group.flat': 'Recent',
        'copy': 'Copy the path',
        'copied': 'Copied',
        'copyAll': 'Copy the paths shown',
        'clear': 'Clear filters',
        'empty.title': 'No artifacts yet',
        'empty.hint': 'Files the agent writes, patches, delivers, or links in a reply appear here.',
        'empty.delivered': 'A delivered file appears as soon as its turn ends.',
        'noSession': 'Open a conversation to see the files it produced.',
        'kind.created': 'Created',
        'kind.edited': 'Edited',
        'kind.delivered': 'Delivered',
        'kind.linked': 'Linked',
        'kind.created.hint': 'written by the agent',
        'kind.edited.hint': 'changed after it existed',
        'kind.delivered.hint': 'declared with present',
        'kind.linked.hint': 'named in a reply',
        'kind.label': 'Kinds of artifact',
        'kind.show': 'click to show',
        'kind.hide': 'click to hide',
        'mark.delivered': 'delivered',
        'mark.missing': 'missing',
        'mark.linked': 'linked',
        'mark.temporary': 'temporary',
        'row.new': 'new',
        'row.converted': 'converted',
        'row.counts': '{added} added, {deleted} removed',
        'row.openAria': 'Open {name}',
        'foot.one': '{count} artifact in this session',
        'foot.other': '{count} artifacts in this session',
        'foot.hidden': '{count} hidden by kind',
        'foot.of': '{shown} of {total} shown',
        'load.failed': 'Could not read this session’s artifacts.',
        'time.now': 'just now',
        'time.min': '{count} min ago',
        'time.hour': '{count} h ago',
        'time.day': '{count} d ago',
      },
      zh: {
        'title': '产物',
        'description': '本会话创建、修改、交付或链接的文件',
        'panel.more': '再显示 {count} 个',
        'panel.less': '收起',
        'panel.open': '{name}，在预览中打开',
        'panel.openFailed': '无法在预览中打开 {name}。',
        'panel.noMatches': '此类别下没有文件。',
        'summary.one': '{count} 个文件',
        'summary.other': '{count} 个文件',
        'summary.delivered': '{count} 个已交付',
        'summary.dropped': '最早的 {count} 条已移出',
        'search': '按文件名、目录或说明筛选',
        'missing.hide': '隐藏 {count} 个已不存在的文件',
        'missing.show': '显示 {count} 个已不存在的文件',
        'search.clear': '清空筛选',
        'filter.all': '全部',
        'filter.noExt': '无扩展名',
        'filter.only': '只看这个扩展名',
        'filter.allExtensions': '全部扩展名',
        'filter.extensions': '按扩展名筛选',
        'filter.none': '没有文件符合当前筛选。',
        'filter.noneHint': '清空搜索框，或点上面的计数恢复某一类。',
        'group.label': '分组方式',
        'group.ext': '扩展名',
        'group.dir': '目录',
        'group.flat': '最近',
        'copy': '复制路径',
        'copied': '已复制',
        'copyAll': '复制列出的路径',
        'clear': '清除筛选',
        'empty.title': '这个会话还没有产物',
        'empty.hint': 'agent 写入、修改、交付或在回复里链接的文件会出现在这里。',
        'empty.delivered': '用 present 交付的文件在本轮结束后出现。',
        'noSession': '打开一个会话，查看它产出的文件。',
        'kind.created': '新建',
        'kind.edited': '修改',
        'kind.delivered': '交付',
        'kind.linked': '链接',
        'kind.created.hint': 'agent 写入的文件',
        'kind.edited.hint': '已存在后被改动',
        'kind.delivered.hint': '用 present 声明的交付',
        'kind.linked.hint': '回复里点名的文件',
        'kind.label': '产物类别',
        'kind.show': '点击显示',
        'kind.hide': '点击隐藏',
        'mark.delivered': '已交付',
        'mark.missing': '已不存在',
        'mark.linked': '链接',
        'mark.temporary': '临时',
        'row.new': '新建',
        'row.converted': '转换',
        'row.counts': '新增 {added} 行，删除 {deleted} 行',
        'row.openAria': '打开 {name}',
        'foot.one': '本会话 {count} 个产物',
        'foot.other': '本会话 {count} 个产物',
        'foot.hidden': '{count} 个被类别筛选隐藏',
        'foot.of': '显示 {shown} / {total}',
        'load.failed': '读不到本会话的产物清单。',
        'time.now': '刚刚',
        'time.min': '{count} 分钟前',
        'time.hour': '{count} 小时前',
        'time.day': '{count} 天前',
      },
    }

    // ---- glyphs ----------------------------------------------------------------

    /** A copper package; the same silhouette and stroke weight as the bundle icon. */
    function TabGlyph(size) {
      const s = typeof size === 'number' ? size : 16
      return h('svg', {
        className: 'dsa-tab-glyph', width: s, height: s, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      },
      h('path', { d: 'M12 2.8 20.5 7.6v8.8L12 21.2 3.5 16.4V7.6Z', fill: 'currentColor', fillOpacity: .08 }),
      h('path', { d: 'M3.5 7.6 12 12.4l8.5-4.8M12 12.4v8.8' }))
    }

    /** The stroke paths this card draws. */
    const ICON = {
      plus: 'M12 5v14M5 12h14',
      edit: 'M4 20h4L20 8l-4-4L4 16z',
      check: 'M4.5 12.5 9 17l10.5-10.5',
      chevron: 'm6 9 6 6 6-6',
      link: 'M10 13a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7L11 6.3M14 11a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.6-1.6',
      copy: 'M9 9V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-4M5 9h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z',
      search: 'M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16zM21 21l-4.3-4.3',
      clear: 'M6 6l12 12M18 6 6 18',
      page: 'M6 3h8l4 4v14H6zM14 3v4h4',
      eye: 'M2.6 12S6.2 5.9 12 5.9 21.4 12 21.4 12 17.8 18.1 12 18.1 2.6 12 2.6 12zM12 14.7a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4z',
    }

    /** The glyph for one kind of artifact tile. */
    const KIND_ICON = { created: ICON.plus, edited: ICON.edit, delivered: ICON.check, linked: ICON.link }

    // ---- addresses -------------------------------------------------------------

    /** Component-encode one path segment, keeping `:` literal for drive letters. */
    const encodeSegment = segment => encodeURIComponent(segment).replace(/%3A/giu, ':')

    /**
     * The `dsh-resource://file/session/<id>/<path>` address of one artifact —
     * the same grammar the rest of the Sidebar uses. An absolute path passes
     * through, so a file outside the workspace opens as long as the session may
     * read it.
     * @param {string} sessionId - the session whose workspace resolves the path.
     * @param {string} path - the artifact's absolute path.
     * @returns {string} the resource address.
     */
    function fileAddress(sessionId, path) {
      const normalized = path.replace(/\\/gu, '/').replace(/^(?:\.\/)+/u, '')
      return `dsh-resource://file/session/${encodeSegment(sessionId ?? '')}/${normalized.split('/').map(encodeSegment).join('/')}`
    }

    // ---- data ------------------------------------------------------------------

    /** POST one card route and unwrap its `{ ok, value }` envelope. */
    async function call(route, body) {
      const response = await fetch(route, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body ?? {}),
      })
      let parsed
      try { parsed = await response.json() } catch { throw new Error(`HTTP ${response.status}`) }
      if (parsed?.ok !== true) throw new Error(parsed?.error?.message ?? `HTTP ${response.status}`)
      return parsed.value
    }

    /**
     * The artifact view of one session, polled while the pane is visible. This
     * is the path for a pane that is not a slot body and so has no
     * `useProjection` hook; the route serves the same projection view, so the
     * two transports cannot disagree.
     * @param {string|null} sessionId - the session in the pane.
     * @param {boolean} visible - whether the pane is on screen.
     * @returns {{ view: object|null, failed: boolean }} the view, and whether the last read failed.
     */
    function usePolledArtifacts(sessionId, visible) {
      const [result, setResult] = useState(null)
      useEffect(() => {
        if (!visible || typeof sessionId !== 'string' || sessionId === '') return undefined
        let alive = true
        let timer
        const load = async () => {
          try {
            const value = await call(ROUTE, { sessionId })
            if (alive) setResult({ sessionId, view: value, failed: value == null })
          } catch {
            if (alive) setResult(previous => ({
              sessionId, view: previous?.sessionId === sessionId ? previous.view : null, failed: true,
            }))
          } finally {
            if (alive) timer = setTimeout(load, POLL_MS)
          }
        }
        void load()
        return () => {
          alive = false
          clearTimeout(timer)
        }
      }, [sessionId, visible])
      return result && result.sessionId === sessionId ? result : { view: null, failed: false }
    }

    // ---- small helpers ---------------------------------------------------------

    /** A stored one-of choice, kept across reloads: [value, choose]. */
    function useStoredChoice(key, allowed, fallback) {
      const [value, setValue] = useState(() => {
        const stored = readStored(key)
        return stored !== null && allowed.includes(stored) ? stored : fallback
      })
      const choose = useCallback(next => {
        setValue(next)
        writeStored(key, next)
      }, [key])
      return [value, choose]
    }

    /**
     * A relative time in the reader's words.
     * @param {number} time - epoch milliseconds.
     * @param {Function} t - the bound translator.
     * @returns {string} the label.
     */
    function timeAgo(time, t) {
      const elapsed = Date.now() - time
      if (!Number.isFinite(elapsed) || elapsed < 60_000) return t('time.now')
      const minutes = Math.round(elapsed / 60_000)
      if (minutes < 60) return t('time.min', { count: minutes })
      const hours = Math.round(minutes / 60)
      if (hours < 24) return t('time.hour', { count: hours })
      return t('time.day', { count: Math.round(hours / 24) })
    }

    /** How one extension reads in a chip or a heading; an extensionless file is not "All". */
    const extName = (key, t) => (key === '' ? t('filter.noExt') : `.${key}`)

    const EXTENSION_HUES = {
      md: 276, markdown: 295, txt: 220, pdf: 16, docx: 247,
      json: 83, csv: 145, xlsx: 166, pptx: 61,
      png: 192, jpg: 334, jpeg: 355, svg: 308,
      js: 106, mjs: 124, ts: 232, css: 320, html: 41,
    }

    /** Keep an extension's color stable across categories, sessions, and rows. */
    function extensionStyle(ext) {
      if (!ext) return undefined
      let hue = Object.hasOwn(EXTENSION_HUES, ext) ? EXTENSION_HUES[ext] : undefined
      if (hue === undefined) {
        let hash = 2166136261
        for (const char of ext) hash = Math.imul(hash ^ char.codePointAt(0), 16777619)
        hue = (hash >>> 0) * 360 / 4294967296
      }
      return { [`--${P}-extension-hue`]: hue }
    }

    /** The glyph text for one row: the extension, upper-cased and short enough to fit. */
    function extLabel(item) {
      if (item.ext === '') return ''
      const label = item.ext.toUpperCase()
      return label.length > 4 ? label.slice(0, 4) : label
    }

    /**
     * The tone a row's glyph takes from what the file is. Kept to three words
     * so it never collides with the sibling cards' tones, where red means
     * failure and amber means waiting: accent for something to read, ok for
     * something to look at, done for something to run.
     */
    const FAMILY_TONE = {
      page: 'accent', pdf: 'accent', doc: 'accent', slides: 'accent', sheet: 'accent',
      image: 'ok',
      code: 'done', data: 'done',
    }

    /** Copy text through the clipboard API, reporting whether it landed. */
    async function copyText(text) {
      try {
        await navigator.clipboard.writeText(text)
        return true
      } catch {
        return false
      }
    }

    // ---- the card --------------------------------------------------------------

    /**
     * One artifact row: its extension glyph, its name and folder, and what
     * happened to it. Clicking the row opens the file.
     * @param {{ item: object, open: Function, t: Function }} props - row props.
     * @returns {import('react').ReactNode} the row.
     */
    function Row({ item, open, t }) {
      const [copied, setCopied] = useState(false)
      const timer = useRef(0)
      useEffect(() => () => { if (timer.current !== 0) clearTimeout(timer.current) }, [])
      const copy = useCallback(async event => {
        event.stopPropagation()
        if (!await copyText(item.path)) return
        setCopied(true)
        if (timer.current !== 0) clearTimeout(timer.current)
        timer.current = setTimeout(() => setCopied(false), 1400)
      }, [item.path])
      // The file is gone but the session still produced it: mark, never drop.
      const missing = item.exists === false
      const delivered = item.kinds.includes('delivered')
      // Nothing wrote it: every write kind disqualifies the mark, or a file the
      // session edited and later linked would claim a reply was its only trace.
      const linkedOnly = item.kinds.includes('linked')
        && !item.kinds.includes('created')
        && !item.kinds.includes('edited')
        && !delivered
      const label = extLabel(item)
      const tone = FAMILY_TONE[item.family] ?? (item.temporary ? 'warn' : 'neutral')
      return h('li', { className: `${P}-row-wrap` },
        h('button', {
          type: 'button',
          className: `${P}-row`,
          'data-missing': missing ? 'true' : undefined,
          title: item.path,
          'aria-label': t('row.openAria', { name: item.name }),
          'aria-description': [item.dir, missing && t('mark.missing'), delivered && t('mark.delivered')]
            .filter(Boolean).join(', '),
          onClick: () => open(item),
        },
        h('span', { className: `${P}-glyph`, 'data-tone': tone },
          label === '' ? h(Icon, { size: 14, d: ICON.page }) : label),
        h('span', { className: `${P}-row-main` },
          h('span', { className: `${P}-row-top` },
            delivered ? h('span', { className: `${P}-tick`, title: t('mark.delivered') }, h(Icon, { size: 12, d: ICON.check })) : null,
            h('span', { className: `${P}-name` }, item.name),
            item.hunks > 0
              ? h('span', { className: `${P}-metric`, title: t('row.counts', { added: item.added, deleted: item.deleted }) },
                item.added > 0 ? h('span', { className: `${P}-add` }, `+${item.added}`) : null,
                item.deleted > 0 ? h('span', { className: `${P}-del` }, `−${item.deleted}`) : null)
              : item.op === 'create' || item.op === 'convert'
                ? h('span', { className: `${P}-metric`, 'data-fresh': 'true' }, t(item.op === 'create' ? 'row.new' : 'row.converted'))
                : null),
          h('span', { className: `${P}-row-sub` },
            h('span', { className: `${P}-dir`, title: item.path }, item.dir),
            missing ? h('span', { className: `${P}-mark`, 'data-tone': 'quiet' }, t('mark.missing')) : null,
            // What is surprising about a row is a file nothing wrote: a reply
            // merely pointed at it. Say so, so "linked" and "written" differ at
            // a glance.
            linkedOnly ? h('span', { className: `${P}-mark`, 'data-tone': 'warn' }, t('mark.linked')) : null,
            item.temporary ? h('span', { className: `${P}-mark`, 'data-tone': 'warn' }, t('mark.temporary')) : null,
            h('span', { className: `${P}-when` }, timeAgo(item.seen, t))),
          item.description === '' ? null : h('span', { className: `${P}-desc` }, item.description))),
        h('button', {
          type: 'button',
          className: `${P}-copy`,
          'data-done': copied ? 'true' : undefined,
          title: copied ? t('copied') : t('copy'),
          'aria-label': copied ? t('copied') : t('copy'),
          onClick: copy,
        }, h(Icon, { size: 13, d: copied ? ICON.check : ICON.copy })),
        h('span', { className: `${P}-sr-only`, role: 'status' }, copied ? t('copied') : ''))
    }

    /**
     * The card, given a finished view.
     * @param {{ sessionId: string|null, view: object|null, status: string, open: Function, t: Function }} props - the panel.
     * @returns {import('react').ReactNode} the panel.
     */
    function Card({ sessionId, view, status, open, t }) {
      const [hidden, toggleHidden] = useHidden(HIDDEN_KEY, KINDS)
      const [group, setGroup] = useStoredChoice(GROUP_KEY, ['ext', 'dir', 'flat'], 'ext')
      const [query, setQuery] = useState('')
      const [ext, setExt] = useState('')
      const [hideMissing, setHideMissing] = useState(() => readStored(MISSING_KEY) === '1')
      const [copiedAll, setCopiedAll] = useState(false)
      const copyTimer = useRef(0)
      useEffect(() => () => { if (copyTimer.current !== 0) clearTimeout(copyTimer.current) }, [])
      // "3 min ago" is a render, not a subscription: without a slow tick a pane
      // that receives no new artifacts keeps saying "just now" an hour later.
      const [, tick] = useState(0)
      useEffect(() => {
        const timer = setInterval(() => tick(value => value + 1), 60_000)
        return () => clearInterval(timer)
      }, [])

      const items = Array.isArray(view?.items) ? view.items : []
      const counts = view?.counts ?? { files: 0, created: 0, edited: 0, delivered: 0, linked: 0 }

      const extensions = useMemo(() => extensionCounts(items), [items])

      // A chosen extension that no longer exists (a session switch, a row that
      // fell off) falls back to All rather than emptying the list.
      useEffect(() => {
        if (ext !== '' && !extensions.some(([key]) => (key || NO_EXT) === ext)) setExt('')
      }, [ext, extensions])

      const needle = query.trim().toLowerCase()
      const visible = useMemo(() => items
        .filter(item => {
          if (!item.kinds.some(kind => !hidden.has(kind))) return false
          if (hideMissing && item.exists === false) return false
          if (!matchesExt(item, ext)) return false
          if (needle === '') return true
          return item.name.toLowerCase().includes(needle)
            || item.dir.toLowerCase().includes(needle)
            || item.description.toLowerCase().includes(needle)
        })
        .sort((a, b) => b.seq - a.seq), [items, hidden, ext, needle, hideMissing])

      /** The visible rows under their headings, in listing order. */
      const groups = useMemo(() => {
        if (group === 'flat') return [{ key: '', label: '', rows: visible }]
        const tally = new Map()
        for (const item of visible) {
          const key = group === 'ext' ? item.ext : item.dir
          const bucket = tally.get(key)
          if (bucket === undefined) tally.set(key, [item])
          else bucket.push(item)
        }
        const ordered = [...tally].sort((a, b) => group === 'ext'
          ? (b[1].length - a[1].length) || a[0].localeCompare(b[0])
          : a[0].localeCompare(b[0]))
        return ordered.map(([key, rows]) => ({
          key: key === '' ? '\u0000' : key,
          label: group === 'ext' ? extName(key, t) : key,
          rows,
        }))
      }, [visible, group, t])

      const missingCount = items.filter(item => item.exists === false).length
      // Hiding an empty set is not a filter: the footer should not claim one.
      const filterActive = needle !== '' || ext !== '' || hidden.size > 0 || (hideMissing && missingCount > 0)
      const hiddenCount = items.length - items.filter(item => item.kinds.some(kind => !hidden.has(kind))).length
      const dropped = view?.dropped ?? 0
      const openItem = useCallback(item => open(fileAddress(sessionId, item.path), item.path), [open, sessionId])
      const copyAll = useCallback(async () => {
        if (!await copyText(visible.map(item => item.path).join('\n'))) return
        setCopiedAll(true)
        if (copyTimer.current !== 0) clearTimeout(copyTimer.current)
        copyTimer.current = setTimeout(() => setCopiedAll(false), 1600)
      }, [visible])
      const toggleMissing = useCallback(() => {
        setHideMissing(value => {
          writeStored(MISSING_KEY, value ? '0' : '1')
          return !value
        })
      }, [])
      const clearFilters = useCallback(() => {
        setQuery('')
        setExt('')
        setHideMissing(false)
        writeStored(MISSING_KEY, '0')
        for (const kind of KINDS) if (hidden.has(kind)) toggleHidden(kind)
      }, [hidden, toggleHidden])

      if (sessionId === null || sessionId === undefined) {
        return h('div', { className: `${P}-root` },
          h('div', { className: `${P}-empty` }, h('p', { className: `${P}-empty-title` }, t('noSession'))))
      }
      // "Nothing yet" is a claim about the session; until the first value
      // arrives the card has no claim to make.
      if (status === 'loading') {
        return h('div', { className: `${P}-root` },
          h('div', { className: `${P}-loading` }, t('title')),
          h('div', { className: `${P}-skeleton`, 'aria-busy': 'true', 'aria-label': t('title') },
            h('span'), h('span'), h('span')))
      }
      if (status === 'failed' && view == null) {
        return h('div', { className: `${P}-root` },
          h('p', { className: `${P}-empty-hint`, role: 'status' }, t('load.failed')))
      }

      return h('div', { className: `${P}-root` },
        h('div', { className: `${P}-header` },
          h('span', { className: `${P}-count` },
            t(counts.files === 1 ? 'summary.one' : 'summary.other', { count: counts.files }),
            counts.delivered > 0 ? h('span', { className: `${P}-count-sub` }, ` · ${t('summary.delivered', { count: counts.delivered })}`) : null),
          h(Segment, {
            label: t('group.label'),
            title: t('group.label'),
            value: group,
            onChange: setGroup,
            options: [
              { key: 'ext', label: t('group.ext'), title: t('group.ext') },
              { key: 'dir', label: t('group.dir'), title: t('group.dir') },
              { key: 'flat', label: t('group.flat'), title: t('group.flat') },
            ],
          }),
          h('button', {
            type: 'button',
            className: `${P}-icon-button`,
            title: copiedAll ? t('copied') : t('copyAll'),
            'aria-label': copiedAll ? t('copied') : t('copyAll'),
            'data-done': copiedAll ? 'true' : undefined,
            disabled: visible.length === 0,
            onClick: () => { void copyAll() },
          }, h(Icon, { size: 14, d: copiedAll ? ICON.check : ICON.copy }))),

        counts.files === 0 ? null : h('div', { className: `${P}-tiles`, role: 'group', 'aria-label': t('kind.label') },
          KINDS.map(kind => h(Tile, {
            key: kind,
            tone: KIND_TONE[kind],
            icon: h(Icon, { size: 12, d: KIND_ICON[kind] }),
            count: counts[kind] ?? 0,
            label: t(`kind.${kind}`),
            title: `${t(`kind.${kind}.hint`)} — ${hidden.has(kind) ? t('kind.show') : t('kind.hide')}`,
            shown: !hidden.has(kind),
            onToggle: () => toggleHidden(kind),
          }))),

        h('div', { className: `${P}-filters` },
          h('div', { className: `${P}-search` },
            h(Icon, { size: 13, d: ICON.search }),
            h('input', {
              type: 'search',
              value: query,
              placeholder: t('search'),
              'aria-label': t('search'),
              onChange: event => setQuery(event.target.value),
              onKeyDown: event => {
                if (event.key !== 'Escape' || query === '' || event.nativeEvent.isComposing) return
                event.preventDefault()
                setQuery('')
              },
            }),
            missingCount === 0
              ? null
              : h('button', {
                type: 'button',
                className: `${P}-missing`,
                'data-on': hideMissing ? 'true' : 'false',
                'aria-pressed': hideMissing ? 'true' : 'false',
                title: t(hideMissing ? 'missing.show' : 'missing.hide', { count: missingCount }),
                'aria-label': t(hideMissing ? 'missing.show' : 'missing.hide', { count: missingCount }),
                onClick: toggleMissing,
              }, h(Icon, { size: 12, d: ICON.eye }), h('span', null, String(missingCount))),
            query === ''
              ? null
              : h('button', {
                type: 'button',
                className: `${P}-search-clear`,
                title: t('search.clear'),
                'aria-label': t('search.clear'),
                onClick: () => setQuery(''),
              }, h(Icon, { size: 12, d: ICON.clear }))),
          extensions.length === 0 ? null : h('div', { className: `${P}-exts`, role: 'group', 'aria-label': t('filter.extensions') },
            [{ key: '', label: t('filter.all'), count: items.length, all: true },
              ...extensions.map(([key, count]) => ({ key: key === '' ? NO_EXT : key, label: extName(key, t), count, all: false }))]
              .map(chip => h('button', {
                key: chip.all ? '\u0001' : chip.key,
                type: 'button',
                className: `${P}-ext`,
                'data-on': ext === chip.key ? 'true' : 'false',
                'aria-pressed': ext === chip.key ? 'true' : 'false',
                title: chip.all ? t('filter.all') : `${chip.label} · ${chip.count} — ${t('filter.only')}`,
                onClick: () => setExt(chip.all || ext === chip.key ? '' : chip.key),
              }, h('span', { className: `${P}-ext-name` }, chip.label),
              h('span', { className: `${P}-ext-count` }, String(chip.count)),
              chip.all || ext !== chip.key ? null : h(Icon, { size: 10, d: ICON.clear }))))),

        h('div', { className: `${P}-body` },
          visible.length === 0
            ? h('div', { className: `${P}-empty` },
              h('p', { className: `${P}-empty-title` }, filterActive ? t('filter.none') : t('empty.title')),
              h('p', { className: `${P}-empty-hint` }, filterActive ? t('filter.noneHint') : t('empty.hint')),
              filterActive
                ? h('button', { type: 'button', className: `${P}-button`, onClick: clearFilters }, t('clear'))
                : items.length === 0
                  ? h('p', { className: `${P}-empty-hint` }, t('empty.delivered'))
                  : null)
            : h('div', { className: `${P}-scroll` },
              groups.map(section => h('div', { key: section.key, className: `${P}-section` },
                section.label === '' ? null : h(DayHead, { label: section.label, count: section.rows.length }),
                h('ul', { className: `${P}-list` },
                  section.rows.map(item => h(Row, { key: item.path, item, open: openItem, t }))))))),

        h('div', { className: `${P}-foot` },
          h('span', { className: `${P}-foot-text`, role: 'status' },
            filterActive || status === 'failed'
              ? t('foot.of', { shown: visible.length, total: counts.files })
              : t(visible.length === 1 ? 'foot.one' : 'foot.other', { count: visible.length }),
            status === 'failed' ? ` · ${t('load.failed')}` : '',
            hiddenCount > 0 ? ` · ${t('foot.hidden', { count: hiddenCount })}` : '',
            dropped > 0 ? ` · ${t('summary.dropped', { count: dropped })}` : ''),
          filterActive ? h('button', { type: 'button', className: `${P}-link`, onClick: clearFilters }, t('clear')) : null))
    }

    // ---- styles ----------------------------------------------------------------

    /** This card's own rules; every shared part comes from the kit above. */
    const OWN_CSS = `
/* Copper identity; semantic colours still come from the host theme. */
.${P}-root{--${P}-brand:var(--${P}-logo,#a65b3f)}
[data-ds-dark-theme] .${P}-root{--${P}-brand:var(--${P}-logo-dark,#e3ad91)}
.${P}-tab-glyph{display:block;color:var(--${P}-logo,#a65b3f)}
[data-ds-dark-theme] .${P}-tab-glyph{color:var(--${P}-logo-dark,#e3ad91)}
.${P}-float{
  --${P}-filter-wash:8%;--${P}-filter-hover-wash:13%;--${P}-filter-selected-wash:19%;--${P}-filter-edge:38%;
  --${P}-extension-lightness:.66;--${P}-extension-all:#7960ed
}
[data-ds-dark-theme] .${P}-float{
  --${P}-filter-wash:14%;--${P}-filter-hover-wash:20%;--${P}-filter-selected-wash:26%;--${P}-filter-edge:54%;
  --${P}-extension-lightness:.76
}
.${P}-float [data-tone="accent"]{--${P}-tone:#00b7a5}
.${P}-float [data-tone="done"]{--${P}-tone:#3080ff}
.${P}-float [data-tone="ok"]{--${P}-tone:#00b767}
.${P}-float [data-tone="warn"]{--${P}-tone:#f59e0b}
.${P}-float .${P}-extension-tone{
  --${P}-tone:var(--${P}-extension-color,oklch(var(--${P}-extension-lightness) .17 var(--${P}-extension-hue)))
}
.${P}-float [data-tone]{--${P}-tone-ink:color-mix(in srgb,var(--${P}-tone) 42%,var(--${P}-ink))}
.${P}-extension-tone > .${P}-filter-label{color:var(--${P}-tone-ink)}
.${P}-panel-filters{display:flex;align-items:center;gap:5px;margin:2px 6px 6px;min-inline-size:0}
.${P}-filter-picker{min-inline-size:0}
.${P}-filter-trigger,.${P}-filter-choice{
  display:inline-flex;align-items:center;gap:5px;min-width:0;max-inline-size:100%;min-height:26px;
  padding:2px 6px;text-align:start;
  border:1px solid color-mix(in srgb,var(--${P}-tone) var(--${P}-filter-edge),transparent);
  border-radius:var(--dsw-radius-sm);
  background:color-mix(in srgb,var(--${P}-tone) var(--${P}-filter-wash,10%),transparent);
  color:var(--${P}-ink);font:var(--${P}-font-meta);cursor:pointer
}
.${P}-filter-trigger:disabled{opacity:.55;cursor:default}
.${P}-filter-trigger:not(:disabled):hover,.${P}-filter-choice:hover,
.${P}-filter-picker:has(> .${P}-filter-popup:popover-open) > .${P}-filter-trigger{
  border-color:var(--${P}-tone);
  background:color-mix(in srgb,var(--${P}-tone) var(--${P}-filter-hover-wash,17%),transparent)
}
.${P}-filter-trigger > svg,.${P}-filter-choice > svg{flex:none;color:var(--${P}-tone-ink)}
.${P}-filter-trigger > .${P}-filter-chevron{color:var(--${P}-ink-2)}
.${P}-filter-picker:has(> .${P}-filter-popup:popover-open) .${P}-filter-chevron{transform:rotate(180deg)}
.${P}-filter-label{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.${P}-filter-trigger > .${P}-filter-label{font-weight:700}
.${P}-filter-count{flex:none;padding:1px 2px;border-radius:5px;background:color-mix(in srgb,currentColor 6%,transparent);font-weight:600;font-variant-numeric:tabular-nums}
.${P}-filter-choice > .${P}-filter-count{margin-inline-start:auto}
.${P}-filter-popup{
  --${P}-popup-width:min(224px,calc(100vw - 16px));
  inline-size:var(--${P}-popup-width);max-block-size:calc(100dvh - 16px);overflow:auto;
  padding:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);
  background:var(--dsw-alias-bg-layer-1,var(--${P}-layer));color:var(--${P}-ink);
  box-shadow:var(--dsw-elevation-panel);pointer-events:none
}
.${P}-filter-popup:popover-open{pointer-events:auto}
@supports (top:anchor(bottom)){
  .${P}-filter-trigger{anchor-name:var(--${P}-filter-anchor)}
  .${P}-filter-popup{
    inset:auto;margin:0;position-anchor:var(--${P}-filter-anchor);
    inset-block-start:calc(anchor(end) + 4px);
    inset-inline-start:clamp(8px,anchor(start),calc(100% - var(--${P}-popup-width) - 8px));
    position-try-fallbacks:flip-block,--${P}-filter-center;position-visibility:anchors-visible
  }
  @position-try --${P}-filter-center{inset-block:8px;margin-block:auto;align-self:center}
}
@media (prefers-reduced-motion:no-preference){
  .${P}-filter-chevron{transition:transform 150ms ease-out}
  .${P}-filter-popup{
    opacity:0;transform:scale(.98);transform-origin:12px 0;
    transition:opacity 100ms ease-in,transform 100ms ease-in,display 100ms allow-discrete,overlay 100ms allow-discrete
  }
  .${P}-filter-popup:popover-open{
    opacity:1;transform:none;transition-duration:150ms;transition-timing-function:cubic-bezier(.2,.75,.25,1)
  }
  @starting-style{
    .${P}-filter-popup:popover-open{opacity:0;transform:scale(.98)}
  }
}
.${P}-filter-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
.${P}-filter-choice{min-height:32px;padding:3px 6px;border-radius:8px}
.${P}-filter-choice[aria-pressed="true"]{
  border-color:var(--${P}-tone);
  background:color-mix(in srgb,var(--${P}-tone) var(--${P}-filter-selected-wash,23%),transparent);
  box-shadow:inset 2px 0 var(--${P}-tone);font-weight:600
}
.${P}-panel-list{list-style:none;margin:0;padding:0;min-width:0}
.${P}-panel-item{position:relative}
.${P}-panel-open{
  display:flex;align-items:center;gap:6px;width:100%;min-height:32px;box-sizing:border-box;
  padding:3px 6px;border:0;border-radius:var(--dsw-radius-xs);background:transparent;
  color:var(--${P}-ink);font:inherit;text-align:start;cursor:pointer
}
.${P}-panel-open:hover,.${P}-panel-open:focus-visible{background:var(--${P}-hover)}
.${P}-panel-open:focus-visible{outline:2px solid var(--${P}-accent);outline-offset:-2px}
.${P}-panel-name{display:flex;min-width:0;white-space:nowrap;font-weight:600}
.${P}-panel-name > :first-child,.${P}-panel-dir{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.${P}-panel-name > :last-child{flex:none}
/* Clip at the start; the isolated inner path keeps its normal reading order. */
.${P}-panel-dir{
  flex:1 1 0;min-width:0;direction:rtl;text-align:left;
  font:var(--${P}-font-meta);color:var(--${P}-ink-2)
}
.${P}-panel-path{display:none}
.${P}-panel-open:focus-visible + .${P}-panel-path{
  display:block;position:absolute;z-index:2;inset-inline:4px;top:100%;padding:4px 6px;pointer-events:none;
  border:1px solid var(--${P}-l2);border-radius:var(--dsw-radius-xs);
  background:var(--${P}-layer);color:var(--${P}-ink);font:var(--${P}-font-meta);overflow-wrap:anywhere
}
.${P}-panel-item:last-child .${P}-panel-open:focus-visible + .${P}-panel-path{top:auto;bottom:100%}
.${P}-panel-list .${P}-panel-file-type{
  display:grid;flex:none;grid-template-columns:minmax(0,1fr);place-items:center;
  height:18px;max-width:7ch;padding-inline:4px;box-sizing:border-box;
  overflow:hidden;white-space:nowrap;border-radius:var(--dsw-radius-xs);
  border:1px solid color-mix(in srgb,var(--${P}-tone) var(--${P}-filter-edge),transparent);
  background:color-mix(in srgb,var(--${P}-tone) var(--${P}-filter-wash,12%),transparent);
  color:var(--${P}-tone-ink);font-size:10px;font-weight:600;line-height:1
}
.${P}-panel-file-type > span{
   display:block;min-inline-size:0;justify-self:stretch;overflow:hidden;
   text-align:center;text-overflow:ellipsis;white-space:nowrap;overflow-wrap:normal;word-break:normal
}
.${P}-panel-list .${P}-panel-delivered{display:flex;flex:none;margin-inline-start:auto;color:var(--dsw-alias-state-success-primary);pointer-events:none}
.${P}-panel-empty{margin:4px 6px;color:var(--${P}-ink-2);font:var(--${P}-font-meta)}
.${P}-panel-error{margin:4px 6px;color:var(--dsw-alias-state-error-primary);font:var(--dsw-font-xxs-12);overflow-wrap:anywhere}
.${P}-panel-error:empty{margin:0}
.${P}-count{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:var(--${P}-font-meta);color:var(--${P}-ink-2)}
.${P}-count-sub{color:var(--${P}-ink-3)}

.${P}-filters{flex:none;display:flex;flex-direction:column;gap:10px;padding:10px var(--${P}-gutter);border-bottom:1px solid var(--${P}-l1)}
.${P}-loading{margin:12px var(--${P}-gutter) 0;font:var(--${P}-font-eyebrow);color:var(--${P}-ink-3)}
.${P}-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.${P}-search{display:flex;align-items:center;gap:8px;height:34px;padding:0 10px;border:1px solid var(--${P}-l2);border-radius:var(--${P}-control-radius);background:var(--${P}-layer);color:var(--${P}-ink-3)}
.${P}-search:focus-within{border-color:var(--${P}-accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--${P}-accent) 12%,transparent)}
.${P}-search input{flex:1;min-width:0;height:100%;border:0;background:transparent;color:var(--${P}-ink);font:var(--${P}-font-small);outline:none}
.${P}-search input::placeholder{color:var(--${P}-ink-3);opacity:1}
.${P}-search input::-webkit-search-cancel-button{display:none}
.${P}-search-clear{flex:none;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--${P}-ink-3);cursor:pointer}
.${P}-search-clear:hover{background:var(--${P}-hover);color:var(--${P}-ink)}
.${P}-missing{flex:none;display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 6px;border:0;border-radius:6px;background:transparent;color:var(--${P}-ink-2);font:var(--${P}-font-meta);font-variant-numeric:tabular-nums;cursor:pointer}
.${P}-missing:hover{background:var(--${P}-hover);color:var(--${P}-ink)}
.${P}-missing[data-on="true"]{background:color-mix(in srgb,var(--${P}-accent) 10%,transparent);color:var(--${P}-accent)}
.${P}-exts{display:flex;flex-wrap:wrap;gap:5px}
.${P}-ext{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 8px;border:1px solid var(--${P}-l1);border-radius:6px;background:transparent;color:var(--${P}-ink-2);font:var(--${P}-font-meta);font-weight:600;white-space:nowrap;cursor:pointer;transition:background-color var(--${P}-feedback) ease,border-color var(--${P}-feedback) ease,color var(--${P}-feedback) ease}
.${P}-ext[data-on="true"]{border-color:color-mix(in srgb,var(--${P}-brand) 26%,var(--${P}-layer));background:var(--${P}-selected);color:var(--${P}-selected-ink)}
.${P}-ext[data-on="true"] .${P}-ext-count{color:inherit}
.${P}-ext-name{max-width:96px;overflow:hidden;text-overflow:ellipsis}
.${P}-ext-count{font-weight:400;font-variant-numeric:tabular-nums;color:var(--${P}-ink-3)}

.${P}-section{margin:0}
.${P}-section:first-child > .${P}-list:first-child{margin-top:12px}
.${P}-list{list-style:none;margin:0 var(--${P}-gutter) 8px;padding:0;border:1px solid var(--${P}-l2);border-radius:var(--${P}-radius);background:var(--${P}-layer);box-shadow:var(--${P}-panel-shadow)}
.${P}-row-wrap{position:relative;display:block}
.${P}-row-wrap:first-child .${P}-row{border-start-start-radius:var(--${P}-radius);border-start-end-radius:var(--${P}-radius)}
.${P}-row-wrap:last-child .${P}-row{border-end-start-radius:var(--${P}-radius);border-end-end-radius:var(--${P}-radius)}
.${P}-row-wrap+.${P}-row-wrap{border-top:1px solid var(--${P}-l1)}
.${P}-row{display:flex;gap:10px;width:100%;min-height:54px;padding:9px 8px;padding-right:36px;border:0;border-radius:0;background:transparent;text-align:left;color:inherit;font:inherit;cursor:pointer;transition:background-color var(--${P}-feedback) ease}
@media (hover:hover) and (pointer:fine){
  .${P}-row:hover{background:var(--${P}-hover)}
  .${P}-ext:hover:not([data-on="true"]){background:var(--${P}-hover);color:var(--${P}-selected-ink)}
  .${P}-copy:hover:not([data-done="true"]){background:var(--${P}-hover);color:var(--${P}-selected-ink)}
}
.${P}-row:active{background:var(--${P}-selected)}
@media (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference){
  .${P}-row:hover .${P}-glyph{transform:translateY(-1px)}
}
.${P}-glyph{flex:none;display:inline-flex;align-items:center;justify-content:center;width:32px;height:36px;margin-top:1px;border:1px solid color-mix(in srgb,var(--${P}-tone,var(--${P}-ink-3)) 22%,var(--${P}-layer));border-radius:8px;background:color-mix(in srgb,var(--${P}-tone,var(--${P}-ink-3)) 12%,var(--${P}-layer));color:var(--${P}-tone-ink,var(--${P}-ink-3));font-family:var(--${P}-mono);font-size:10px;font-weight:600;letter-spacing:.01em;text-transform:uppercase;transition:transform 150ms var(--${P}-ease-out)}
.${P}-row-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.${P}-row-top{display:flex;align-items:center;gap:6px;min-width:0}
.${P}-tick{flex:none;display:inline-flex;color:var(--${P}-ok)}
.${P}-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:var(--${P}-font-strong);font-weight:650;color:var(--${P}-ink)}
.${P}-metric{flex:none;display:inline-flex;gap:5px;font:var(--${P}-font-meta);font-variant-numeric:tabular-nums;white-space:nowrap}
.${P}-add{color:color-mix(in srgb,var(--${P}-ok) 82%,var(--${P}-ink))}
.${P}-del{color:color-mix(in srgb,var(--${P}-danger) 82%,var(--${P}-ink))}
.${P}-metric[data-fresh="true"]{color:color-mix(in srgb,var(--${P}-accent) 82%,var(--${P}-ink));font-size:12px}
.${P}-row-sub{display:flex;align-items:baseline;gap:5px;flex-wrap:wrap;min-width:0;font:var(--${P}-font-meta);color:var(--${P}-ink-3)}
.${P}-dir{flex:1 1 68px;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--${P}-ink-3);font-family:var(--${P}-mono);font-size:11.5px;line-height:18px}
.${P}-mark{flex:none;padding:0 4px;border-radius:4px;background:color-mix(in srgb,var(--${P}-tone,var(--${P}-ink-3)) 8%,transparent);color:var(--${P}-tone-ink,var(--${P}-ink-3));font-size:11px;line-height:18px}
.${P}-mark[data-tone="quiet"]{background:transparent;color:var(--${P}-ink-3);box-shadow:inset 0 0 0 1px var(--${P}-l2)}
.${P}-row[data-missing="true"] .${P}-name{color:var(--${P}-ink-3)}
.${P}-row[data-missing="true"] .${P}-glyph{opacity:.6}
.${P}-row[data-missing="true"] .${P}-dir{color:var(--${P}-ink-3)}
.${P}-when{flex:none;margin-left:auto;white-space:nowrap;font-size:12px}
.${P}-desc{color:var(--${P}-ink-2);font:var(--${P}-font-small);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
.${P}-copy{position:absolute;right:5px;top:8px;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--${P}-ink-3);cursor:pointer;transition:background-color var(--${P}-feedback) ease,color var(--${P}-feedback) ease}
.${P}-copy[data-done="true"]{background:color-mix(in srgb,var(--${P}-ok) 10%,var(--${P}-layer));color:color-mix(in srgb,var(--${P}-ok) 75%,var(--${P}-ink))}
.${P}-copy[data-done="true"]:not(:focus-visible) svg{animation:${P}-copy-confirm 150ms var(--${P}-ease-out)}
@keyframes ${P}-copy-confirm{from{transform:scale(.78);opacity:.55}to{transform:none;opacity:1}}
.${P}-link{padding:0;border:0;background:transparent;color:var(--${P}-accent);font:inherit;cursor:pointer}
.${P}-link:hover{text-decoration:underline}

@container ${P}-box (max-width:340px){
  .${P}-list{margin-inline:8px}
  .${P}-glyph{width:28px;height:30px;font-size:9px}
  .${P}-count-sub{display:none}
}
/* Let grouping controls retain their labels when the header is very narrow. */
@container ${P}-box (max-width:316px){
  .${P}-count{display:none}
}
`

    const CSS = `${kitCss(KIT_CSS)}${OWN_CSS}`

    // ---- registration ----------------------------------------------------------

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICT), 'session-artifacts: dictionaries')
        ctx.effect(() => {
          const tag = document.createElement('style')
          tag.dataset.sessionArtifacts = ''
          tag.textContent = CSS
          document.head.appendChild(tag)
          return () => { tag.remove() }
        }, 'session-artifacts: styles')
        const t = ctx.locale.bind(NS)

        function PushedTab(props) {
          const view = props.useProjection(VIEW_KEY)
          const info = props.useTabInfo()
          const open = useCallback(address => {
            try {
              info.tab.actions.openResource(address)
            } catch { /* the tab closed, or no renderer claims the file */ }
          }, [info])
          return h(Card, {
            sessionId: typeof props.sessionId === 'string' ? props.sessionId : null,
            view,
            status: view === undefined ? 'loading' : 'ready',
            open,
            t,
          })
        }

        function ArtifactFilterPicker({ options, value, label, onSelect }) {
          const id = useId()
          const trigger = useRef(null)
          const popup = useRef(null)
          const selected = options.find(option => option.key === value)
          const triggerLabel = `${selected.label} (${selected.count}) · ${label}`
          const badge = option => h('span', { className: `${P}-filter-count` }, option.count)
          const glyph = option => option.icon ? h(Icon, { size: 14, d: option.icon }) : null
          const toneProps = option => ({
            'data-tone': option.tone,
            style: option.extensionStyle,
          })
          const close = () => {
            popup.current.hidePopover()
            trigger.current.focus({ preventScroll: true })
          }

          return h('div', {
            className: `${P}-filter-picker`,
            style: { [`--${P}-filter-anchor`]: `--${P}-filter-${id.replace(/[^a-z0-9-]/gi, '')}` },
            onKeyDown: event => {
              if (event.key !== 'Escape' || event.nativeEvent.isComposing || !popup.current.matches(':popover-open')) return
              event.preventDefault()
              event.stopPropagation()
              close()
            },
            onBlur: event => {
              if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && popup.current.matches(':popover-open')) {
                popup.current.hidePopover()
              }
            },
          },
          h('button', {
            ref: trigger, type: 'button', popoverTarget: id,
            className: `${P}-filter-trigger${selected.extensionStyle ? ` ${P}-extension-tone` : ''}`,
            ...toneProps(selected),
            disabled: options.length < 2,
            'aria-label': triggerLabel, title: triggerLabel,
          },
          glyph(selected),
          h('span', { className: `${P}-filter-label` }, selected.label),
          badge(selected),
          h(Icon, { size: 12, className: `${P}-filter-chevron`, d: ICON.chevron })),
          h('div', { id, ref: popup, popover: 'auto', className: `${P}-filter-popup` },
            h('div', { className: `${P}-filter-options`, role: 'group', 'aria-label': label },
              options.map(option => h('button', {
                key: option.key, type: 'button',
                className: `${P}-filter-choice${option.extensionStyle ? ` ${P}-extension-tone` : ''}`,
                ...toneProps(option), 'aria-pressed': value === option.key, title: option.label,
                onClick: () => {
                  if (option.key !== value) onSelect(option.key)
                  close()
                },
              }, glyph(option), h('span', { className: `${P}-filter-label` }, option.label), badge(option))))))
        }

        function ArtifactsSection({ sessionId, useProjection, renderFactorySlot, dismissOverlay, sidebarRight }) {
          const view = useProjection(VIEW_KEY)
          const [kind, setKind] = useState('created')
          const [ext, setExt] = useState('')
          const [expanded, setExpanded] = useState(false)
          const [failedName, setFailedName] = useState('')
          const focusRevealed = useRef(false)
          const items = useMemo(() => (view?.items ?? [])
            .filter(item => item.exists !== false)
            .sort((a, b) => b.seq - a.seq), [view?.items])
          const categoryItems = useMemo(() => items.filter(item => item.kinds.includes(kind)), [items, kind])
          const extensions = useMemo(() => extensionCounts(categoryItems), [categoryItems])
          const activeExt = extensions.some(([key]) => (key === '' ? NO_EXT : key) === ext) ? ext : ''
          useEffect(() => {
            if (ext === activeExt) return
            setExt(activeExt)
            setExpanded(false)
            setFailedName('')
          }, [ext, activeExt])

          const previewSize = 5
          if (items.length === 0) return null
          const matches = categoryItems.filter(item => matchesExt(item, activeExt))
          const kindOptions = KINDS.map(key => ({
            key, label: t(`kind.${key}`), tone: KIND_TONE[key], icon: KIND_ICON[key],
            count: items.filter(item => item.kinds.includes(key)).length,
          }))
          const extensionOptions = [
            {
              key: '', label: t('filter.allExtensions'), tone: 'neutral', count: categoryItems.length,
              extensionStyle: { [`--${P}-extension-color`]: `var(--${P}-extension-all)` },
            },
            ...extensions.map(([key, count]) => ({
              key: key === '' ? NO_EXT : key, label: extName(key, t), tone: 'neutral',
              extensionStyle: extensionStyle(key), count,
            })),
          ]
          const extensionLabel = extensionOptions.find(option => option.key === activeExt).label

          const changeFilter = (setValue, value) => {
            setValue(value)
            focusRevealed.current = false
            setExpanded(false)
            setFailedName('')
          }

          const openFile = item => {
            try {
              sidebarRight.openResource(fileAddress(sessionId, item.path))
            } catch {
              setFailedName(item.name)
              return
            }
            setFailedName('')
            dismissOverlay()
          }

          const hiddenCount = matches.length - previewSize
          const firstRevealed = hiddenCount >= 2 ? matches[previewSize] : undefined
          const foldLabel = t(expanded ? 'panel.less' : 'panel.more', { count: hiddenCount })
          const fold = hiddenCount >= 2 && renderFactorySlot?.('conversation.session.panel.fold', {
            expanded,
            label: foldLabel,
            name: `${foldLabel} · ${t('title')}`,
            onToggle: event => {
              focusRevealed.current = !expanded && event?.detail === 0
              setExpanded(!expanded)
            },
          })

          return h('div', { className: `${P}-float` },
            h('div', { className: `${P}-panel-filters` },
              h(ArtifactFilterPicker, {
                options: kindOptions, value: kind, label: t('kind.label'),
                onSelect: key => changeFilter(setKind, key),
              }),
              h(ArtifactFilterPicker, {
                options: extensionOptions, value: activeExt, label: t('filter.extensions'),
                onSelect: key => changeFilter(setExt, key),
              })),
            h('span', { className: `${P}-sr-only`, role: 'status', 'aria-atomic': true },
              `${t(`kind.${kind}`)} · ${extensionLabel} · ${t(matches.length === 1 ? 'summary.one' : 'summary.other', { count: matches.length })}`),
            matches.length === 0 && h('p', { className: `${P}-panel-empty` }, t('panel.noMatches')),
            matches.length > 0 && h('ul', { className: `${P}-panel-list` },
              (fold && !expanded ? matches.slice(0, previewSize) : matches).map(item => {
                const delivered = item.kinds.includes('delivered')
                const extension = item.ext === 'markdown' ? 'MD' : item.ext.toUpperCase()
                const directory = item.dir.endsWith('/') ? item.dir : `${item.dir}/`
                const letters = Array.from(item.name)
                const tailSize = Math.min(8, Math.ceil(letters.length / 2))
                const body = {
                  type: 'button',
                  'aria-label': t('panel.open', { name: item.name }),
                  'aria-description': delivered ? `${item.dir}, ${t('mark.delivered')}` : item.dir,
                  onClick: () => openFile(item),
                  ref: item === firstRevealed ? node => {
                    if (!node || !focusRevealed.current) return
                    focusRevealed.current = false
                    node.focus()
                  } : undefined,
                }
                return h('li', {
                  key: item.path, className: `${P}-panel-item`,
                },
                  h('button', { ...body, className: `${P}-panel-open`, title: item.path },
                    h('span', {
                      className: `${P}-panel-file-type${item.ext ? ` ${P}-extension-tone` : ''}`,
                      'aria-hidden': true, 'data-tone': 'neutral', style: extensionStyle(item.ext),
                    }, extension ? h('span', null, extension) : h(Icon, { size: 12, d: ICON.page })),
                    h('span', { className: `${P}-panel-name` },
                      h('span', null, letters.slice(0, -tailSize).join('')),
                      h('span', null, letters.slice(-tailSize).join(''))),
                    h('span', { className: `${P}-panel-dir` }, h('bdi', { dir: 'ltr' }, directory)),
                    delivered && h('span', { className: `${P}-panel-delivered`, title: t('mark.delivered') },
                      h(Icon, { size: 12, d: ICON.check }))),
                  h('span', { className: `${P}-panel-path`, 'aria-hidden': true }, item.path))
              })),
            fold,
            h('p', { className: `${P}-panel-error`, role: 'status' },
              failedName ? t('panel.openFailed', { name: failedName }) : null))
        }

        const sectionSlot = 'conversation.session.panel.section'
        ctx.inject(['sidebarRight'], scoped => {
          scoped.slots.inject(sectionSlot, () => scoped.slots.register({
            name: sectionSlot, id: TAB_ID, order: 215, label: () => t('title'), locale: NS,
          }, props => h(ArtifactsSection, { ...props, key: props.sessionId, sidebarRight: scoped.sidebarRight })))
        })

        /** Better Sidebar's own pane: no slot hooks, so the same view is polled. */
        function PolledTab({ scope, host, visible }) {
          const sessionId = scope?.sessionId ?? null
          // Better Sidebar keeps every session's tabs mounted, so an inactive
          // pane must not poll; absent means "assume visible".
          const { view, failed } = usePolledArtifacts(sessionId, visible !== false)
          const open = useCallback((address, path) => {
            try {
              host?.betterSidebar?.openFile?.(scope, path)
            } catch { /* the pane went away mid-click */ }
          }, [host, scope])
          return h(Card, {
            sessionId,
            view,
            status: failed ? 'failed' : view != null ? 'ready' : 'loading',
            open,
            t,
          })
        }

        const descriptor = {
          id: TAB_ID,
          title: () => t('title'),
          description: () => t('description'),
          icon: TabGlyph,
          order: 34,
          single: true,
        }
        // Better Sidebar's side card: a tab beside Files, Tasks, and Side chat.
        let sideCard = false
        let dropNative = () => {}
        ctx.inject(['betterSidebar'], scoped => {
          sideCard = true
          // Better Sidebar mirrors its tabs into the native sidebar itself.
          dropNative()
          scoped.effect(() => scoped.betterSidebar.registerTab({
            ...descriptor,
            component: props => h(PolledTab, { scope: props?.scope, host: scoped, visible: props?.visible }),
          }), 'session-artifacts: side card tab')
          scoped.effect(() => () => { sideCard = false }, 'session-artifacts: side card presence')
        })
        // Without Better Sidebar, the same view is a tab of DSH's own right sidebar.
        // Waiting a moment lets a Better Sidebar that loads later claim the tab first.
        ctx.inject(['sidebarRightTabs'], scoped => {
          let disposeNative
          const timer = setTimeout(() => {
            if (sideCard) return
            const disposeType = scoped.sidebarRightTabs.register({
              id: TAB_ID,
              kind: TAB_ID,
              title: () => t('title'),
              guide: [{ id: TAB_ID, order: 34, title: () => t('title'), description: () => t('description'), icon: () => TabGlyph(16) }],
            })
            const disposeSlot = scoped.slots.inject('sidebar.right.pane.tab', () => scoped.slots.register({ name: 'sidebar.right.pane.tab', key: TAB_ID, locale: NS },
              props => h(PushedTab, props)))
            disposeNative = () => {
              disposeNative = undefined
              try { disposeType?.() } catch { /* already gone */ }
              try { disposeSlot?.() } catch { /* already gone */ }
            }
            dropNative = () => disposeNative?.()
          }, 1500)
          scoped.effect(() => () => {
            clearTimeout(timer)
            disposeNative?.()
          }, 'session-artifacts: native right tab')
        })
      },
    }
  },
})
