"use client";

/* Memory Panel – rebuilt from the upstream Clean preview DOM/CSS. */

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";

export type PanelMemory = {
  id: string;
  text: string;
  category: string;
  source?: string;
  date?: string;
  paused?: boolean;
};

export type MemoryPanelProps = {
  memories?: PanelMemory[];
  onChange?: (memories: PanelMemory[]) => void;
  onAdd?: (memory: PanelMemory) => void;
  onEdit?: (id: string, text: string) => void;
  onPause?: (id: string, paused: boolean) => void;
  onForget?: (id: string) => void;
  onRestore?: (memory: PanelMemory) => void;
  enabled?: boolean;
  defaultEnabled?: boolean;
  onEnabledChange?: (enabled: boolean) => void;
  categories?: string[];
  defaultCategory?: string;
  title?: string;
  maxHeight?: number;
  undoFor?: number;
  addedSource?: string;
  action?: { label: string; onClick: () => void };
  className?: string;
};

const DEFAULT_MEMORIES: PanelMemory[] = [
  { id: "ts", text: "Prefers TypeScript examples over plain JavaScript", category: "Preferences", source: "From chat", date: "Oct 12" },
  { id: "short", text: "Likes short answers first, details only when asked", category: "Preferences", source: "You added", date: "Oct 2", paused: true },
  { id: "inter", text: "Designs with Inter and a 4px spacing grid", category: "Preferences", source: "From Figma", date: "Oct 7" },
  { id: "role", text: "Product designer and front-end developer at a small studio", category: "Work", source: "From chat", date: "Sep 28" },
  { id: "stack", text: "Ships with React, Vite and Tailwind; deploys on Vercel", category: "Work", source: "From chat", date: "Oct 3" },
  { id: "notes", text: "Sends release notes to clients every Friday", category: "Work", source: "From chat", date: "Oct 9" },
  { id: "fintech", text: "Redesigning the onboarding flow for a fintech client, due Oct 24", category: "Projects", source: "From chat", date: "Oct 11" },
  { id: "tokens", text: "Keeps design tokens in one tokens.json shared with the code", category: "Projects", source: "From chat", date: "Oct 5" },
];

type GlyphProps = { d: string; solid?: boolean; className?: string };
function Glyph({ d, solid, className }: GlyphProps) {
  return (
    <svg viewBox="0 0 16 16" className={className ?? "ui-mpc__glyph"} data-solid={solid || undefined} aria-hidden="true">
      <path d={d} fillRule="evenodd" />
    </svg>
  );
}

const G = {
  note: "M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm0 5.4a.6.6 0 0 0-.6.6v3.6a.6.6 0 0 0 1.2 0V7.5a.6.6 0 0 0-.6-.6Zm0-2.3a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6Z",
  search: "M7.2 11.9a4.7 4.7 0 1 0 0-9.4 4.7 4.7 0 0 0 0 9.4ZM10.6 10.6l2.9 2.9",
  close: "m4.5 4.5 7 7m0-7-7 7",
  edit: "M9.8 3.7l2.5 2.5M3 13l.6-3 6.9-6.9a1.4 1.4 0 0 1 2 0l.4.4a1.4 1.4 0 0 1 0 2L6 12.4 3 13Z",
  pause: "M4.5 3.5a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-9Zm4 0a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-9Z",
  play: "M4.5 3.4v9.2a.9.9 0 0 0 1.37.77l7.4-4.6a.9.9 0 0 0 0-1.54l-7.4-4.6a.9.9 0 0 0-1.37.77Z",
  forget: "M2.5 4.5h11M6.5 4.5V3.2a.7.7 0 0 1 .7-.7h1.6a.7.7 0 0 1 .7.7v1.3M4 4.5l.6 8a1.1 1.1 0 0 0 1.1 1h4.6a1.1 1.1 0 0 0 1.1-1l.6-8M6.8 7.2v3.6M9.2 7.2v3.6",
  add: "M8 3.5v9M3.5 8h9",
  undo: "M6 5 3 8l3 3M3.4 8H10a3 3 0 0 1 0 6H8",
};

export function MemoryPanel({
  memories = DEFAULT_MEMORIES,
  onChange,
  onAdd,
  onEdit,
  onPause,
  onForget,
  onRestore,
  enabled,
  defaultEnabled = true,
  onEnabledChange,
  categories,
  defaultCategory = "All",
  title = "Memory",
  maxHeight = 330,
  undoFor = 5000,
  addedSource = "You added",
  action,
  className,
}: MemoryPanelProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_]/g, "");
  const titleId = `_r_${uid}_title`;
  const noteId = `_r_${uid}_note`;
  const newId = `_r_${uid}_new`;

  const [own, setOwn] = useState<PanelMemory[]>(() => memories.map((m) => ({ ...m })));
  const [ownEnabled, setOwnEnabled] = useState(defaultEnabled);
  const [category, setCategory] = useState(defaultCategory);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [newCategory, setNewCategory] = useState("Projects");
  const [forgotten, setForgotten] = useState<{ memory: PanelMemory; index: number } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const list = onChange ? memories : own;
  const isEnabled = enabled ?? ownEnabled;
  const groups = categories ?? Array.from(new Set(list.map((m) => m.category)));
  const counts = (name: string) => (name === "All" ? list.length : list.filter((m) => m.category === name).length);
  const visible = list.filter(
    (m) => (category === "All" || m.category === category) && (!query || m.text.toLowerCase().includes(query.toLowerCase())),
  );
  const paused = list.filter((m) => m.paused).length;

  const commit = (next: PanelMemory[]) => {
    if (!onChange) setOwn(next);
    onChange?.(next);
  };
  const toggleEnabled = () => {
    if (enabled === undefined) setOwnEnabled(!isEnabled);
    onEnabledChange?.(!isEnabled);
  };

  useEffect(() => {
    if (!forgotten) return;
    const t = window.setTimeout(() => setForgotten(null), undoFor);
    return () => window.clearTimeout(t);
  }, [forgotten, undoFor]);

  useEffect(() => {
    if (searching) requestAnimationFrame(() => searchRef.current?.focus());
  }, [searching]);

  const forget = (memory: PanelMemory) => {
    const index = list.findIndex((m) => m.id === memory.id);
    commit(list.filter((m) => m.id !== memory.id));
    setForgotten({ memory, index });
    onForget?.(memory.id);
  };
  const restore = () => {
    if (!forgotten) return;
    const next = [...list];
    next.splice(Math.min(forgotten.index, next.length), 0, forgotten.memory);
    commit(next);
    onRestore?.(forgotten.memory);
    setForgotten(null);
  };
  const saveEdit = () => {
    if (!editing) return;
    const text = draft.trim();
    if (text) {
      commit(list.map((m) => (m.id === editing ? { ...m, text } : m)));
      onEdit?.(editing, text);
    }
    setEditing(null);
  };
  const saveNew = () => {
    const text = draft.trim();
    if (!text) return;
    const memory: PanelMemory = {
      id: `m-${Date.now()}`,
      text,
      category: newCategory,
      source: addedSource,
      date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    };
    commit([...list, memory]);
    onAdd?.(memory);
    setAdding(false);
    setDraft("");
  };

  const onChipKey = (event: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const names = ["All", ...groups];
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const next = (i + (event.key === "ArrowRight" ? 1 : names.length - 1)) % names.length;
      setCategory(names[next]);
      (event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
    }
  };
  const onEditorKey = (event: KeyboardEvent<HTMLTextAreaElement>, save: () => void) => {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); save(); }
    else if (event.key === "Escape") { setEditing(null); setAdding(false); }
  };

  const row = (memory: PanelMemory) => {
    const isEditing = editing === memory.id;
    return (
      <li className="ui-mpc__fold ui-mpc__fold--row" data-open="" key={memory.id}>
        <div className="ui-mpc__clip">
          <div className="ui-mpc__item" data-memory={memory.id} data-paused={memory.paused || undefined} data-editing={isEditing || undefined}>
            {isEditing ? (
              <>
                <textarea
                  className="ui-mpc__edit"
                  rows={1}
                  value={draft}
                  autoFocus
                  aria-label={`Edit ${memory.text}`}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => onEditorKey(e, saveEdit)}
                />
                <span className="ui-mpc__acts ui-mpc__acts--edit">
                  <button type="button" className="ui-mpc__text-btn" onClick={() => setEditing(null)}>Cancel</button>
                  <button type="button" className="ui-mpc__text-btn ui-mpc__text-btn--main" onClick={saveEdit}>Save</button>
                </span>
              </>
            ) : (
              <>
                <p className="ui-mpc__text" dir="auto">{memory.text}</p>
                <div className="ui-mpc__meta">
                  <span className="ui-mpc__source">
                    <span className="ui-mpc__source-name" dir="auto" title={memory.source}>{memory.source}</span>
                    <span className="ui-mpc__dot"> · </span>
                    <span className="ui-mpc__date">{memory.date}</span>
                  </span>
                  <span className="ui-mpc__tag" aria-hidden={!memory.paused} data-on={memory.paused || undefined}>Paused</span>
                  <span className="ui-mpc__acts">
                    <button type="button" className="ui-mpc__icon" data-act="edit" aria-label={`Edit “${memory.text}”`} title="Edit" onClick={() => { setEditing(memory.id); setDraft(memory.text); }}>
                      <Glyph d={G.edit} />
                    </button>
                    <button
                      type="button"
                      className="ui-mpc__icon"
                      data-act="pause"
                      aria-label={`${memory.paused ? "Resume" : "Pause"} “${memory.text}”`}
                      title={memory.paused ? "Resume" : "Pause"}
                      onClick={() => {
                        commit(list.map((m) => (m.id === memory.id ? { ...m, paused: !m.paused } : m)));
                        onPause?.(memory.id, !memory.paused);
                      }}
                    >
                      <span className="ui-mpc__icon-swap"><Glyph d={memory.paused ? G.play : G.pause} solid /></span>
                    </button>
                    <button type="button" className="ui-mpc__icon ui-mpc__icon--forget" data-act="forget" aria-label={`Forget “${memory.text}”`} title="Forget" onClick={() => forget(memory)}>
                      <Glyph d={G.forget} />
                    </button>
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      </li>
    );
  };

  return (
    <div
      className={["ui-mpc", className].filter(Boolean).join(" ")}
      role="group"
      aria-labelledby={titleId}
      data-off={!isEnabled || undefined}
      style={{ "--ui-mpc-max": `${maxHeight}px` } as CSSProperties}
    >
      <style href="ui-memory-panel-clean" precedence="default">{CSS}</style>
      <div className="ui-mpc__card">
        <div className="ui-mpc__head">
          <span id={titleId} className="ui-mpc__title" title={title}>{title}</span>
          <span className="ui-mpc__count" aria-hidden="true">{list.length}</span>
          <button type="button" role="switch" aria-checked={isEnabled} aria-controls={noteId} className="ui-mpc__switch" onClick={toggleEnabled}>
            <span className="ui-mpc__switch-label">Use memory</span>
            <span className="ui-mpc__track" aria-hidden="true"><span className="ui-mpc__knob" /></span>
          </button>
        </div>

        <div id={noteId} className="ui-mpc__fold" data-open={!isEnabled || undefined} inert={isEnabled}>
          <div className="ui-mpc__clip">
            <p className="ui-mpc__note">
              <Glyph d={G.note} solid />
              <span>The assistant won't use or save memories in new chats. Nothing here is deleted.</span>
            </p>
          </div>
        </div>

        <div className="ui-mpc__filters" data-searching={searching || undefined}>
          <div className="ui-mpc__chips" role="radiogroup" aria-label="Category">
            {["All", ...groups].map((name, i) => (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={category === name}
                tabIndex={category === name ? 0 : -1}
                className="ui-mpc__chip"
                onClick={() => setCategory(name)}
                onKeyDown={(e) => onChipKey(e, i)}
              >
                {name}<span className="ui-mpc__chip-count">{counts(name)}</span>
              </button>
            ))}
          </div>
          <div className="ui-mpc__search" inert={!searching}>
            <Glyph d={G.search} />
            <input
              ref={searchRef}
              className="ui-mpc__input"
              type="text"
              placeholder="Search memories"
              aria-label="Search memories"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") { setSearching(false); setQuery(""); } }}
            />
            <button type="button" className="ui-mpc__icon" aria-label="Close search" onClick={() => { setSearching(false); setQuery(""); }}>
              <Glyph d={G.close} />
            </button>
          </div>
          <button type="button" className="ui-mpc__icon ui-mpc__search-open" aria-label="Search memories" aria-expanded={searching} onClick={() => setSearching(true)}>
            <Glyph d={G.search} />
          </button>
        </div>

        <div className="ui-mpc__list">
          {groups.map((group) => {
            const rows = visible.filter((m) => m.category === group);
            if (!rows.length) return null;
            return (
              <section key={group} className="ui-mpc__fold" data-open={category === "All" || category === group || undefined} aria-label={group} inert={category !== "All" && category !== group}>
                <div className="ui-mpc__clip">
                  <h3 className="ui-mpc__group" dir="auto">{group}</h3>
                  <ul className="ui-mpc__items">{rows.map(row)}</ul>
                </div>
              </section>
            );
          })}
          <div className="ui-mpc__fold" inert={visible.length > 0}>
            <div className="ui-mpc__clip"><p className="ui-mpc__empty" dir="auto">No memories here</p></div>
          </div>
        </div>

        <div className="ui-mpc__bottom">
          <div className="ui-mpc__fold" data-open={!adding || undefined} inert={adding}>
            <div className="ui-mpc__clip">
              <button type="button" className="ui-mpc__add" aria-expanded={adding} aria-controls={newId} onClick={() => { setAdding(true); setDraft(""); }}>
                <Glyph d={G.add} />New memory
              </button>
            </div>
          </div>
          <div id={newId} className="ui-mpc__fold" data-open={adding || undefined} inert={!adding}>
            <div className="ui-mpc__clip">
              <div className="ui-mpc__new">
                <textarea
                  className="ui-mpc__edit ui-mpc__edit--new"
                  rows={1}
                  placeholder="Something the assistant should remember…"
                  dir="auto"
                  aria-label="New memory"
                  value={draft}
                  style={{ height: 20 }}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => onEditorKey(e, saveNew)}
                />
                <div className="ui-mpc__new-row">
                  <div className="ui-mpc__cats" role="radiogroup" aria-label="Category of the new memory">
                    {groups.map((name) => (
                      <button
                        key={name}
                        type="button"
                        role="radio"
                        aria-checked={newCategory === name}
                        tabIndex={newCategory === name ? 0 : -1}
                        className="ui-mpc__cat"
                        title={name}
                        onClick={() => setNewCategory(name)}
                      >
                        <span className="ui-mpc__cat-label" dir="auto">{name}</span>
                      </button>
                    ))}
                  </div>
                  <span className="ui-mpc__acts ui-mpc__acts--edit">
                    <button type="button" className="ui-mpc__text-btn" onClick={() => { setAdding(false); setDraft(""); }}>Cancel</button>
                    <button type="button" className="ui-mpc__text-btn ui-mpc__text-btn--main" disabled={!draft.trim()} onClick={saveNew}>Save</button>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="ui-mpc__foot">
          <span className="ui-mpc__caption" aria-live="polite">
            {forgotten ? (
              <span className="ui-mpc__forgot">
                Forgot “{forgotten.memory.text}”
                <button type="button" className="ui-mpc__action ui-mpc__action--undo" onClick={restore}>
                  <Glyph d={G.undo} />Undo
                </button>
              </span>
            ) : (
              <span className="ui-mpc__swap">
                <span className="ui-mpc__swap-item"><b>{list.length}</b> memories · {paused} paused</span>
              </span>
            )}
          </span>
          {action && !forgotten && (
            <button type="button" className="ui-mpc__action" onClick={action.onClick}>
              <span className="ui-mpc__action-label">{action.label}</span><Glyph d="M6.5 4 10.5 8l-4 4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Alias kept for the catalog. */
export const MemoryPanelDemo = MemoryPanel;
export default MemoryPanel;

const CSS = `
.ui-mpc { --ui-mpc-card: #ffffff; --ui-mpc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88)); --ui-mpc-strong: var(--aui-ink, #000000); --ui-mpc-text: var(--aui-muted, rgba(0, 0, 0, 0.61)); --ui-mpc-muted: var(--aui-muted, rgba(0, 0, 0, 0.45)); --ui-mpc-faint: var(--aui-placeholder, rgba(0, 0, 0, 0.27)); --ui-mpc-icon: var(--aui-muted, rgba(0, 0, 0, 0.447)); --ui-mpc-line: var(--aui-border, rgba(0, 0, 0, 0.06)); --ui-mpc-wash: var(--aui-subtle, rgba(0, 0, 0, 0.03)); --ui-mpc-fill: rgba(0, 0, 0, 0.06); --ui-mpc-fill-strong: rgba(0, 0, 0, 0.1); --ui-mpc-accent: rgba(0, 96, 226, 0.765); --ui-mpc-focus: var(--aui-focus, rgba(0, 96, 226, 0.7)); --ui-mpc-red: var(--aui-red, #f04438); --ui-mpc-red-soft: color-mix(in srgb, var(--aui-red, #f04438) 8%, transparent); --ui-mpc-amber: #8f6c00; --ui-mpc-amber-soft: color-mix(in srgb, var(--aui-amber, #e8b000) 12%, transparent); --ui-mpc-solid: var(--aui-primary, rgba(0, 0, 0, 0.88)); --ui-mpc-on-solid: var(--aui-on-primary, #fcfcfc); --ui-mpc-knob: #ffffff; --ui-mpc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05); --ui-mpc-ease: var(--aui-ease, cubic-bezier(0.22, 1, 0.36, 1)); box-sizing: border-box; width: 100%; max-width: 400px; min-width: 0; container-type: inline-size; font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif); font-size: 13px; line-height: 20px; font-weight: 400; color: var(--ui-mpc-ink); text-align: left; -webkit-font-smoothing: antialiased; }
.ui-mpc *, .ui-mpc ::before, .ui-mpc ::after { box-sizing: border-box; }
:where(.ui-mpc) button { margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; text-align: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
:where(.ui-mpc) :is(p, h3, ul) { margin: 0; padding: 0; list-style: none; font: inherit; }
.ui-mpc button:focus-visible { outline: 2px solid var(--ui-mpc-focus); outline-offset: 2px; }
.ui-mpc :is(input, textarea):focus-visible { outline: none; }
:where(.ui-mpc) svg { display: block; flex: 0 0 auto; }
.ui-mpc b { font-weight: 500; color: var(--ui-mpc-ink); }
.ui-mpc__glyph { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; }
.ui-mpc__glyph[data-solid] { fill: currentColor; stroke: none; }
.ui-mpc__card { border-radius: var(--aui-radius-lg, 10px); background: var(--aui-surface, var(--ui-mpc-card)); box-shadow: var(--aui-shadow-card, var(--ui-mpc-shadow)); }
.ui-mpc__fold { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 420ms var(--ui-mpc-ease), opacity 220ms ease; }
.ui-mpc__fold[data-open] { grid-template-rows: 1fr; opacity: 1; transition: grid-template-rows 420ms var(--ui-mpc-ease), opacity 320ms ease 80ms; }
.ui-mpc__fold--row[data-leaving] { transition: grid-template-rows 320ms var(--ui-mpc-ease), opacity 200ms ease, filter 200ms ease; filter: blur(2px); }
.ui-mpc__clip { min-height: 0; overflow: hidden; }
.ui-mpc__head { display: flex; align-items: center; gap: 8px; padding: 12px 10px 0 16px; }
.ui-mpc__title { min-width: 0; overflow: hidden; font-size: 15px; font-weight: 500; line-height: 24px; color: var(--ui-mpc-strong); white-space: nowrap; text-overflow: ellipsis; }
.ui-mpc__count { flex: 0 0 auto; min-width: 20px; height: 18px; padding: 0 5px; border-radius: var(--aui-radius-sm, 5px); background: var(--ui-mpc-fill); font-size: 11px; font-weight: 500; line-height: 18px; text-align: center; color: var(--ui-mpc-text); font-variant-numeric: tabular-nums; }
.ui-mpc__switch { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 8px; height: 28px; margin-left: auto; padding: 0 6px 0 8px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); color: var(--ui-mpc-text); transition: background-color 90ms, color 90ms; }
.ui-mpc__switch:hover { background: var(--ui-mpc-wash); color: var(--ui-mpc-ink); }
.ui-mpc__track { position: relative; width: 26px; height: 16px; border-radius: 5px; background: var(--ui-mpc-fill-strong); transition: background-color 220ms; }
.ui-mpc__knob { position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 3.5px; background: var(--ui-mpc-knob); box-shadow: rgba(0, 0, 0, 0.06) 0 0 0 0.5px, rgba(0, 0, 0, 0.16) 0 1px 2px; transition: transform 260ms var(--ui-mpc-ease); }
.ui-mpc__switch[aria-checked="true"] .ui-mpc__track { background: var(--ui-mpc-accent); }
.ui-mpc__switch[aria-checked="true"] .ui-mpc__knob { transform: translateX(10px); }
.ui-mpc__note { display: flex; gap: 8px; padding: 8px 10px; border-radius: calc(var(--aui-radius-lg, 10px) - 2px); background: var(--ui-mpc-wash); color: var(--ui-mpc-text); margin: 10px 12px 0 16px !important; font-size: 12px !important; line-height: 16px !important; }
.ui-mpc__note .ui-mpc__glyph { color: var(--ui-mpc-icon); }
.ui-mpc__filters { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 12px 10px 12px 16px; border-bottom: 0.5px solid var(--ui-mpc-line); transition: opacity 300ms; }
.ui-mpc__chips, .ui-mpc__search { grid-area: 1 / 1; transition: opacity 220ms, filter 220ms; }
.ui-mpc__chips { display: flex; gap: 4px; min-width: 0; margin: -3px; padding: 3px; overflow-x: auto; scrollbar-width: none; }
.ui-mpc__chips[data-more], .ui-mpc__cats[data-more] { mask-image: linear-gradient(90deg, #000 calc(100% - 24px), transparent); }
.ui-mpc__chips::-webkit-scrollbar { display: none; }
.ui-mpc__chip { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 6px; padding: 4px 10px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); box-shadow: inset 0 0 0 0.5px var(--ui-mpc-line); font-size: 13px; font-weight: 500; line-height: 20px; color: var(--ui-mpc-text); white-space: nowrap; transition: background-color 90ms, color 90ms; }
.ui-mpc__chip:hover { background: var(--ui-mpc-wash); }
.ui-mpc__chip[data-linked] { color: var(--ui-mpc-ink); }
.ui-mpc__chip[aria-checked="true"] { background: var(--ui-mpc-fill); color: var(--ui-mpc-ink); }
.ui-mpc__chip-count { font-size: 12px; font-weight: 400; color: var(--ui-mpc-muted); font-variant-numeric: tabular-nums; }
.ui-mpc__chip[aria-checked="true"] .ui-mpc__chip-count { color: var(--ui-mpc-text); }
.ui-mpc__search { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 2px 0 8px; border-radius: calc(var(--aui-radius, 7px) - 1px); box-shadow: inset 0 0 0 0.5px var(--ui-mpc-line); background: var(--ui-mpc-wash); color: var(--ui-mpc-icon); opacity: 0; visibility: hidden; }
.ui-mpc__input { flex: 1 1 0%; min-width: 0; height: 28px; margin: 0; padding: 0; border: 0; background: none; font-style: inherit; font-variant: inherit; font-weight: inherit; font-stretch: inherit; line-height: inherit; font-family: inherit; font-optical-sizing: inherit; font-size-adjust: inherit; font-kerning: inherit; font-feature-settings: inherit; font-variation-settings: inherit; font-language-override: inherit; font-size: 13px; color: var(--ui-mpc-strong); caret-color: var(--ui-mpc-accent); outline: none; }
.ui-mpc__input::placeholder { color: var(--ui-mpc-faint); opacity: 1; }
.ui-mpc__search .ui-mpc__icon { width: 24px; height: 24px; }
.ui-mpc__filters[data-searching] .ui-mpc__chips { opacity: 0; filter: blur(2px); }
.ui-mpc__filters[data-searching] .ui-mpc__search { grid-area: 1 / 1 / 2 / 3; opacity: 1; visibility: visible; }
.ui-mpc__filters[data-searching] .ui-mpc__search-open { opacity: 0; visibility: hidden; }
.ui-mpc__search-open { grid-area: 1 / 2; transition: opacity 200ms, background-color 90ms, color 90ms; }
.ui-mpc__list { max-height: var(--ui-mpc-max); padding: 2px 6px 6px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--ui-mpc-fill-strong) transparent; transition: opacity 300ms; }
.ui-mpc[data-off] .ui-mpc__list, .ui-mpc[data-off] .ui-mpc__filters { opacity: 0.5; }
.ui-mpc[data-off] .ui-mpc__list:hover, .ui-mpc[data-off] .ui-mpc__list:focus-within { opacity: 0.85; }
.ui-mpc__group { padding: 12px 10px 4px; letter-spacing: 0.5px; text-transform: uppercase; color: var(--ui-mpc-muted); font-size: 10px !important; font-weight: 500 !important; line-height: 16px !important; }
.ui-mpc__item { padding: 8px 10px 7px; border-radius: calc(var(--aui-radius-sm, 5px) + 3px); transition: background-color 90ms ease-out, opacity 220ms; }
.ui-mpc__item[data-hot], .ui-mpc__item[data-editing] { background: var(--ui-mpc-wash); }
.ui-mpc__text { color: var(--ui-mpc-ink); overflow-wrap: anywhere; transition: color 240ms; }
.ui-mpc__item[data-paused] .ui-mpc__text { color: var(--ui-mpc-muted); }
.ui-mpc__meta { display: flex; align-items: center; gap: 6px; min-height: 20px; margin-top: 2px; font-size: 12px; line-height: 16px; color: var(--ui-mpc-muted); }
.ui-mpc__source { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ui-mpc__dot { color: var(--ui-mpc-faint); }
.ui-mpc__tag { display: inline-flex; flex: 0 0 auto; align-items: center; height: 18px; padding: 0 6px; border-radius: var(--aui-radius-sm, 5px); background: var(--ui-mpc-amber-soft); font-size: 11px; font-weight: 500; line-height: 16px; color: var(--ui-mpc-amber); opacity: 0; transform: scale(0.9); transition: opacity 220ms ease, transform 280ms var(--ui-mpc-ease); }
.ui-mpc__tag:not([data-on]) { position: absolute; visibility: hidden; }
.ui-mpc__tag[data-on] { opacity: 1; transform: none; animation: ui-mpc-in 280ms var(--ui-mpc-ease) both; }
.ui-mpc__acts { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 2px; margin: -4px -6px -4px auto; opacity: 0; transition: opacity 120ms; }
.ui-mpc__item:is([data-hot], :focus-within) .ui-mpc__acts, .ui-mpc__acts--edit { opacity: 1; }
.ui-mpc__acts--edit { gap: 4px; margin-top: 4px; margin-right: -2px; margin-bottom: 0; }
.ui-mpc__item[data-editing] { padding-bottom: 8px; }
.ui-mpc__icon { display: grid; flex: 0 0 auto; place-items: center; width: 28px; height: 28px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); color: var(--ui-mpc-icon); transition: background-color 90ms, color 90ms, opacity 200ms; }
.ui-mpc__icon:hover { background: var(--ui-mpc-wash); color: var(--ui-mpc-ink); }
.ui-mpc__item .ui-mpc__icon:hover { background: var(--ui-mpc-fill); }
.ui-mpc__item .ui-mpc__icon--forget:hover { background: var(--ui-mpc-red-soft); color: var(--ui-mpc-red); }
.ui-mpc__icon-swap { display: grid; animation: 260ms ease 0s 1 normal both running ui-mpc-in; }
.ui-mpc__text-btn { display: inline-flex; flex: 0 0 auto; align-items: center; height: 28px; padding: 0 10px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); font-size: 13px; font-weight: 500; line-height: 20px; color: var(--ui-mpc-text); white-space: nowrap; transition: background-color 90ms, color 90ms, opacity 160ms; }
.ui-mpc__text-btn:hover { background: var(--ui-mpc-fill); color: var(--ui-mpc-ink); }
.ui-mpc__text-btn--main, .ui-mpc__text-btn--main:hover { background: var(--ui-mpc-solid); color: var(--ui-mpc-on-solid); }
.ui-mpc__text-btn--main:hover { opacity: 0.88; }
.ui-mpc__text-btn:disabled { cursor: default; opacity: 0.3; }
.ui-mpc__edit { display: block; width: 100%; min-height: 20px; margin: 0; padding: 0; border: 0; background: none; font: inherit; color: var(--ui-mpc-strong); caret-color: var(--ui-mpc-accent); resize: none; overflow: hidden; outline: none; }
.ui-mpc__edit::placeholder { color: var(--ui-mpc-faint); opacity: 1; }
.ui-mpc__empty { padding: 20px 8px 14px; font-size: 13px; text-align: center; color: var(--ui-mpc-muted); }
.ui-mpc__bottom { padding: 6px; border-top: 0.5px solid var(--ui-mpc-line); }
.ui-mpc__add { display: flex; align-items: center; gap: 8px; width: 100%; height: 32px; padding: 0 10px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); color: var(--ui-mpc-text); transition: background-color 90ms, color 90ms; }
.ui-mpc__add .ui-mpc__glyph { color: var(--ui-mpc-icon); transition: color 90ms; }
.ui-mpc__add:hover { background: var(--ui-mpc-wash); color: var(--ui-mpc-ink); }
.ui-mpc__add:hover .ui-mpc__glyph { color: var(--ui-mpc-ink); }
.ui-mpc__new { padding: 6px 4px 2px 10px; }
.ui-mpc__new-row { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
.ui-mpc__cats { display: flex; flex: 1 1 auto; gap: 4px; min-width: 0; margin: -3px; padding: 3px; overflow-x: auto; scrollbar-width: none; }
.ui-mpc__cats::-webkit-scrollbar { display: none; }
.ui-mpc__cat { display: inline-flex; flex: 0 0 auto; align-items: center; padding: 4px 8px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); box-shadow: inset 0 0 0 0.5px var(--ui-mpc-line); font-size: 12px; font-weight: 500; line-height: 20px; color: var(--ui-mpc-text); white-space: nowrap; transition: background-color 90ms, color 90ms; }
.ui-mpc__cat:hover { background: var(--ui-mpc-wash); }
.ui-mpc__cat[aria-checked="true"] { background: var(--ui-mpc-fill); color: var(--ui-mpc-ink); }
.ui-mpc__new .ui-mpc__acts--edit { margin: 0; }
.ui-mpc__foot { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 8px 0 16px; border-top: 0.5px solid var(--ui-mpc-line); }
.ui-mpc__caption { flex: 1 1 0%; min-width: 0; overflow: hidden; font-size: 12px; line-height: 16px; color: var(--ui-mpc-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.ui-mpc__swap { display: grid; min-width: 0; }
.ui-mpc__swap-item { grid-area: 1 / 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; animation: 320ms ease 0s 1 normal both running ui-mpc-swap-in; }
.ui-mpc__swap-item[data-out] { animation: 220ms ease 0s 1 normal both running ui-mpc-swap-out; }
.ui-mpc__forgot { display: flex; min-width: 0; }
.ui-mpc__flat { flex: 0 0 auto; white-space: pre; }
.ui-mpc__quote { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.ui-mpc__action { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 4px; height: 28px; padding: 0 6px 0 10px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); font-size: 13px; font-weight: 500; line-height: 20px; color: var(--ui-mpc-text); white-space: nowrap; animation: 300ms ease 0s 1 normal both running ui-mpc-swap-in; transition: background-color 90ms, color 90ms; }
.ui-mpc__action .ui-mpc__glyph { color: var(--ui-mpc-icon); transition: transform 220ms var(--ui-mpc-ease), color 90ms ease; }
.ui-mpc__action:hover { background: var(--ui-mpc-wash); color: var(--ui-mpc-ink); }
.ui-mpc__action:not(.ui-mpc__action--undo):hover .ui-mpc__glyph { transform: translateX(2px); color: var(--ui-mpc-ink); }
.ui-mpc__action--undo { gap: 6px; padding: 0 10px 0 8px; background: var(--ui-mpc-card); box-shadow: var(--ui-mpc-shadow); color: var(--ui-mpc-strong); }
.ui-mpc__action--undo:hover { background: #fafafa; color: var(--ui-mpc-strong); }
.ui-mpc__source { display: flex; }
.ui-mpc__source-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.ui-mpc__dot, .ui-mpc__date { flex: 0 0 auto; white-space: pre; }
.ui-mpc__text { white-space: pre-line; text-align: start; }
.ui-mpc__group, .ui-mpc__empty { overflow-wrap: anywhere; }
.ui-mpc__group { text-align: start; }
.ui-mpc__action:not(.ui-mpc__action--undo) { flex: 0 1 auto; min-width: 0; max-width: 60%; }
.ui-mpc__action-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.ui-mpc__cat { max-width: 100%; white-space: nowrap; }
.ui-mpc__cat-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
@container (max-width: 360px) {
  .ui-mpc__chip-count { display: none; }
  .ui-mpc__head { padding-left: 14px; }
  .ui-mpc__filters { padding-left: 14px; }
  .ui-mpc__foot { padding-left: 14px; }
  .ui-mpc__note { margin-left: 14px !important; }
}
@container (max-width: 320px) {
  .ui-mpc__switch-label { display: none; }
  .ui-mpc__switch { padding: 0 6px; }
  .ui-mpc__chip { padding: 4px 8px; }
}
@media (pointer: coarse) {
  .ui-mpc__acts { opacity: 1; }
  .ui-mpc__icon { width: 34px; height: 34px; }
  .ui-mpc__acts { margin-top: -7px; margin-bottom: -7px; }
  .ui-mpc__acts--edit { margin-top: 4px; margin-bottom: 0; }
  .ui-mpc__chip { padding: 6px 12px; }
  .ui-mpc__cat { padding: 5px 10px; }
  .ui-mpc__text-btn, .ui-mpc__action { height: 34px; }
  .ui-mpc__switch, .ui-mpc__add { height: 36px; }
  .ui-mpc__search, .ui-mpc__input { height: 34px; }
  .ui-mpc__foot { min-height: 52px; }
}
@media (prefers-reduced-motion: reduce) {
  .ui-mpc *, .ui-mpc ::before, .ui-mpc ::after { animation: auto ease 0s 1 normal none running none !important; transition: none !important; }
}
:where(.dark, [data-theme="dark"]) .ui-mpc { --ui-mpc-card: #1c1c1e; --ui-mpc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9)); --ui-mpc-strong: var(--aui-ink, #ffffff); --ui-mpc-text: var(--aui-muted, rgba(255, 255, 255, 0.62)); --ui-mpc-muted: var(--aui-muted, rgba(255, 255, 255, 0.46)); --ui-mpc-faint: var(--aui-placeholder, rgba(255, 255, 255, 0.3)); --ui-mpc-icon: var(--aui-muted, rgba(255, 255, 255, 0.5)); --ui-mpc-line: var(--aui-border, rgba(255, 255, 255, 0.08)); --ui-mpc-wash: var(--aui-subtle, rgba(255, 255, 255, 0.04)); --ui-mpc-fill: rgba(255, 255, 255, 0.08); --ui-mpc-fill-strong: rgba(255, 255, 255, 0.14); --ui-mpc-accent: var(--aui-blue, #4fb0fe); --ui-mpc-focus: var(--aui-focus, rgba(77, 141, 255, 0.8)); --ui-mpc-red: var(--aui-danger, #ff8a7a); --ui-mpc-red-soft: color-mix(in srgb, var(--aui-red, #ff6b5f) 14%, transparent); --ui-mpc-amber: var(--aui-amber, #e6c24d); --ui-mpc-amber-soft: color-mix(in srgb, var(--aui-amber, #e6c24d) 14%, transparent); --ui-mpc-solid: var(--aui-primary, rgba(255, 255, 255, 0.9)); --ui-mpc-on-solid: var(--aui-on-primary, #1c1c1e); --ui-mpc-knob: #ffffff; --ui-mpc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4); }
:where(.dark, [data-theme="dark"]) .ui-mpc__action--undo:hover { background: #232326; }
:where(.dark, [data-theme="dark"]) .ui-mpc__switch[aria-checked="false"] .ui-mpc__knob { background: rgba(255, 255, 255, 0.55); }
@keyframes ui-mpc-in { 0% { opacity: 0; transform: scale(0.9); } }
@keyframes ui-mpc-swap-in { 0% { opacity: 0; filter: blur(2px); } }
@keyframes ui-mpc-swap-out { 0% { opacity: 1; } 100% { opacity: 0; filter: blur(2px); } }
`;
