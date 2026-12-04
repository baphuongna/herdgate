/* Adapted from Affect UI (components/agent-ledger-clean), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";

/*
 * Agent Ledger (clean style) — an honest audit trail of what an agent changed in real
 * systems, newest first. Undo takes a change and its reversible dependents; Redo puts
 * them back. The header counts the changes, and the panel is a labelled ordered list.
 * Self-contained: the stylesheet is hoisted by React from the <style> tag below (one file, no deps).
 */

export type LedgerEntry = {
  id: string;
  action: string;
  target?: string;
  system: string;
  icon?: ReactNode;
  /** Epoch ms — newest entries show first. */
  at: number;
  /** Before → after, as a two-item tuple. Falls back to `detail` when blank. */
  change?: [string, string];
  detail?: string;
  /** Set false for things that can't be taken back (a sent email, a payout). */
  reversible?: boolean;
  /** Changes this one builds on — undoing one of those undoes this one too, if it can be. */
  dependsOn?: string[];
};

export type AgentLedgerProps = {
  entries: LedgerEntry[];
  agent?: string;
  /** The clock for "2m ago" (epoch ms) — defaults to now, kept fresh. */
  now?: number;
  /** Ids of undone changes, controlled. */
  undone?: string[];
  /** Ids of undone changes, uncontrolled. */
  defaultUndone?: string[];
  /** The change and its reversible dependents — revert or reapply them. */
  onUndo?: (ids: string[]) => void;
  onRedo?: (ids: string[]) => void;
  /** Lights up a change and what builds on it, as if its Undo were pointed at. */
  pointAt?: string | null;
  title?: string;
  className?: string;
};

/** "just now / 42s ago / 3m ago / 2h ago / 4d ago". */
function relative(ms: number) {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

function timeLabel(at: number, now: number) {
  const delta = now - at;
  if (delta > -60000 && delta < 2592000000) return relative(delta);
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
  }).format(at);
}

const systemInitial = (system: string) => (system.match(/[\p{L}\p{N}]/u)?.[0] ?? "·").toUpperCase();

/** system id → the entries that build on it. */
function dependentsMap(entries: LedgerEntry[]) {
  const map = new Map<string, LedgerEntry[]>();
  for (const entry of entries) {
    for (const id of entry.dependsOn ?? []) map.set(id, [...(map.get(id) ?? []), entry]);
  }
  return map;
}

/** The entry's transitive dependents (not the entry itself), breadth first. */
function collect(id: string, map: Map<string, LedgerEntry[]>) {
  const found: LedgerEntry[] = [];
  const seen = new Set([id]);
  const queue = [id];
  for (let index = 0; index < queue.length; index++) {
    for (const dependent of map.get(queue[index]) ?? []) {
      if (!seen.has(dependent.id)) {
        seen.add(dependent.id);
        found.push(dependent);
        queue.push(dependent.id);
      }
    }
  }
  return found;
}

function LedgerIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="1.8" width="12" height="12.4" rx="2.6" stroke="currentColor" strokeWidth="1.3" />
      <path d="M5 5.4h6M5 8h6M5 10.6h3.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/* Undo, redo and lock icons: Hugeicons Free (MIT). */
function UndoIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 7H15C18.3137 7 21 9.68629 21 13C21 16.3137 18.3137 19 15 19H8"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <path d="M8 3L4 7L8 11" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
  );
}

function RedoIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M20 7H9C5.68629 7 3 9.68629 3 13C3 16.3137 5.68629 19 9 19H16"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <path d="M16 3L20 7L16 11" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4.26781 18.8447C4.49269 20.515 5.87613 21.8235 7.55966 21.9009C8.97627 21.966 10.4153 22 12 22C13.5847 22 15.0237 21.966 16.4403 21.9009C18.1239 21.8235 19.5073 20.515 19.7322 18.8447C19.879 17.7547 20 16.6376 20 15.5C20 14.3624 19.879 13.2453 19.7322 12.1553C19.5073 10.485 18.1239 9.17649 16.4403 9.09909C15.0237 9.03397 13.5847 9 12 9C10.4153 9 8.97627 9.03397 7.55966 9.09909C5.87613 9.17649 4.49269 10.485 4.26781 12.1553C4.12104 13.2453 4 14.3624 4 15.5C4 16.6376 4.12104 17.7547 4.26781 18.8447Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M7.5 9V6.5C7.5 4.01472 9.51472 2 12 2C14.4853 2 16.5 4.01472 16.5 6.5V9"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

export function AgentLedger({
  entries,
  agent,
  now,
  undone,
  defaultUndone = [],
  onUndo,
  onRedo,
  pointAt = null,
  title = "Ledger",
  className,
}: AgentLedgerProps) {
  const headingId = useId();

  // The first render's ids keep their "initial" marker even when the list grows.
  const [initialIds] = useState(() => new Set(entries.map((entry) => entry.id)));
  const [internalUndone, setInternalUndone] = useState<string[]>(defaultUndone);
  const effectiveUndone = new Set(undone ?? internalUndone);
  const [pointed, setPointed] = useState<string | null>(null);
  const [stagger, setStagger] = useState<Record<string, number>>({});
  const previousUndone = useRef<string[]>(undone ?? []);

  // Stagger the newly undone rows when undo comes from outside (a walkthrough, say).
  useEffect(() => {
    if (!undone) return;
    const added = undone.filter((id) => !previousUndone.current.includes(id));
    previousUndone.current = undone;
    if (added.length) setStagger(Object.fromEntries(added.map((id, index) => [id, index])));
  }, [undone]);

  // Without a controlled clock, the relative times refresh every fifteen seconds.
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (now !== undefined) return;
    const id = window.setInterval(() => setClock(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, [now]);

  const current = now ?? clock;
  const sorted = [...entries].sort((a, b) => b.at - a.at);
  const map = useMemo(() => dependentsMap(entries), [entries]);
  const chainOf = (id: string) => collect(id, map).filter((entry) => !effectiveUndone.has(entry.id));
  const preview = pointed ?? pointAt;
  const previewChain = preview ? chainOf(preview) : [];
  const chainKinds = new Map(previewChain.map((entry) => [entry.id, entry.reversible === false ? "kept" : "also"] as const));

  const undo = (entry: LedgerEntry) => {
    const ids = [entry.id, ...chainOf(entry.id).filter((item) => item.reversible !== false).map((item) => item.id)];
    setStagger(Object.fromEntries(ids.map((id, index) => [id, index])));
    setInternalUndone((list) => [...list, ...ids.filter((id) => !list.includes(id))]);
    setPointed(null);
    onUndo?.(ids);
  };

  const redo = (entry: LedgerEntry) => {
    const ids = [entry.id, ...collect(entry.id, map).filter((item) => effectiveUndone.has(item.id)).map((item) => item.id)];
    setStagger({});
    setInternalUndone((list) => list.filter((id) => !ids.includes(id)));
    onRedo?.(ids);
  };

  const total = entries.length;
  const undoneCount = entries.filter((entry) => effectiveUndone.has(entry.id)).length;

  return (
    <div className={["ui-ldgc", className].filter(Boolean).join(" ")}>
      <style href="ui-agent-ledger-clean" precedence="default">{css}</style>

      <header className="ui-ldgc__bar">
        <span className="ui-ldgc__mark"><LedgerIcon /></span>
        <span className="ui-ldgc__title" id={headingId}>{title}</span>
        {agent && <span className="ui-ldgc__agent">{agent}</span>}
        <span className="ui-ldgc__sum">
          <span><b>{total.toLocaleString("en-US")}</b> {total === 1 ? "change" : "changes"}</span>
          {undoneCount > 0 && (
            <span className="ui-ldgc__sum-undone"><b>{undoneCount.toLocaleString("en-US")}</b> undone</span>
          )}
        </span>
      </header>

      <ol className="ui-ldgc__panel" aria-labelledby={headingId}>
        {sorted.map((entry) => {
          const isUndone = effectiveUndone.has(entry.id);
          const kind = chainKinds.get(entry.id);
          const irreversible = entry.reversible === false;
          const dependents = isUndone || irreversible ? 0 : chainOf(entry.id).length;
          const change = entry.change && (entry.change[0].trim() || entry.change[1].trim()) ? entry.change : undefined;
          return (
            <li
              key={entry.id}
              className="ui-ldgc__row"
              data-undone={isUndone ? "" : undefined}
              data-initial={initialIds.has(entry.id) ? "" : undefined}
              data-preview={preview === entry.id ? "" : undefined}
              data-chain={kind}
              style={{ "--o": stagger[entry.id] ?? 0 } as CSSProperties}
            >
              <span className="ui-ldgc__icon" aria-hidden="true">{entry.icon ?? systemInitial(entry.system)}</span>
              <div className="ui-ldgc__main">
                <span className="ui-ldgc__what" title={entry.target ? `${entry.action} ${entry.target}` : entry.action}>
                  <span className="ui-ldgc__action" dir="auto">{entry.action}</span>
                  {entry.target && <span className="ui-ldgc__target" dir="auto">{entry.target}</span>}
                  <span className="ui-ldgc__strike" aria-hidden="true" />
                </span>
                <span className="ui-ldgc__change" title={change ? `${change[0]} → ${change[1]}` : entry.detail}>
                  {change ? (
                    <>
                      <span className="ui-ldgc__before" dir="auto">{change[0]}</span>
                      <span className="ui-ldgc__arrow" aria-label="to">→</span>
                      <span className="ui-ldgc__after" dir="auto">{change[1]}</span>
                    </>
                  ) : (
                    <span className="ui-ldgc__detail" dir="auto">{entry.detail}</span>
                  )}
                </span>
              </div>
              <div className="ui-ldgc__end">
                {kind ? (
                  <span className="ui-ldgc__flag" data-kind={kind}>
                    {kind === "also" ? "Also undone" : <><LockIcon />Can&apos;t undo</>}
                  </span>
                ) : (
                  <>
                    <span className="ui-ldgc__time" data-hide={isUndone || !irreversible ? "" : undefined}>
                      {isUndone ? "Undone" : (
                        <>
                          {timeLabel(entry.at, current)}
                          <span className="ui-ldgc__sys"> · {entry.system}</span>
                        </>
                      )}
                    </span>
                    {isUndone ? (
                      <button
                        type="button"
                        className="ui-ldgc__act"
                        onClick={() => redo(entry)}
                        aria-label={`Redo: ${entry.action}${entry.target ? ` ${entry.target}` : ""}`}
                      >
                        <RedoIcon />
                        <span className="ui-ldgc__act-label">Redo</span>
                      </button>
                    ) : irreversible ? null : (
                      <button
                        type="button"
                        className="ui-ldgc__act"
                        onMouseEnter={() => setPointed(entry.id)}
                        onMouseLeave={() => setPointed((value) => (value === entry.id ? null : value))}
                        onFocus={() => setPointed(entry.id)}
                        onBlur={() => setPointed((value) => (value === entry.id ? null : value))}
                        onClick={() => undo(entry)}
                        aria-label={`Undo: ${entry.action}${entry.target ? ` ${entry.target}` : ""}${dependents ? ` – and ${dependents} that build on it` : ""}`}
                      >
                        <UndoIcon />
                        <span className="ui-ldgc__act-label">Undo</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default AgentLedger;

/* The original stylesheet, inlined so the component stays a single file. */
const css = `.ui-ldgc{--ui-ldgc-panel: var(--aui-surface, #ffffff);--ui-ldgc-card: #ffffff;--ui-ldgc-strong: var(--aui-ink, #000000);--ui-ldgc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88));--ui-ldgc-text: var(--aui-muted, rgba(0, 0, 0, 0.61));--ui-ldgc-muted: var(--aui-muted, rgba(0, 0, 0, 0.45));--ui-ldgc-faint: var(--aui-placeholder, rgba(0, 0, 0, 0.27));--ui-ldgc-line: var(--aui-border, rgba(0, 0, 0, 0.06));--ui-ldgc-fill: var(--aui-subtle, rgba(0, 0, 0, 0.06));--ui-ldgc-accent: rgba(0, 96, 226, 0.765);--ui-ldgc-focus: var(--aui-focus, rgba(0, 96, 226, 0.7));--ui-ldgc-undo-bg: rgba(0, 96, 226, 0.06);--ui-ldgc-also-bg: rgba(0, 96, 226, 0.045);--ui-ldgc-also-fg: var(--aui-info, #0070d6);--ui-ldgc-kept-bg: #ff9c0014;--ui-ldgc-kept-fg: var(--aui-warning, #b25e00);--ui-ldgc-ok-fg: #007d2ee0;--ui-ldgc-strike: rgba(0, 0, 0, 0.45);--ui-ldgc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);--ui-ldgc-ease: cubic-bezier(0.32, 0.72, 0.24, 1);--ui-ldgc-row: 56px;position: relative;box-sizing: border-box;width: 100%;min-width: 0;container: ui-ldgc / inline-size;font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);font-size: 13px;font-weight: 400;line-height: 20px;color: var(--ui-ldgc-text);text-align: left;-webkit-font-smoothing: antialiased}.ui-ldgc *, .ui-ldgc *::before, .ui-ldgc *::after{box-sizing: border-box}:where(.ui-ldgc) button{margin: 0;padding: 0;border: 0;background: none;font: inherit;color: inherit;text-align: inherit;cursor: pointer;-webkit-tap-highlight-color: transparent}.ui-ldgc button:focus-visible{outline: 2px solid var(--ui-ldgc-focus);outline-offset: 2px}.ui-ldgc svg{display: block;flex: none}.ui-ldgc__bar{display: flex;flex-wrap: wrap;align-items: center;gap: 4px 8px;min-width: 0;margin-bottom: 16px}.ui-ldgc__mark{display: grid;flex: none;place-items: center;width: 16px;color: var(--ui-ldgc-accent)}.ui-ldgc__title{min-width: 0;overflow: hidden;white-space: nowrap;text-overflow: ellipsis;font-weight: 500;color: var(--ui-ldgc-strong)}.ui-ldgc__agent{min-width: 0;overflow: hidden;color: var(--ui-ldgc-muted);white-space: nowrap;text-overflow: ellipsis}.ui-ldgc__sum{display: flex;align-items: center;gap: 14px;margin-left: auto;font-size: 12px;line-height: 16px;color: var(--ui-ldgc-muted);font-variant-numeric: tabular-nums;white-space: nowrap}.ui-ldgc__sum b{font-weight: 500;color: var(--ui-ldgc-ink)}.ui-ldgc__sum-undone{animation: ui-ldgc-fade 240ms ease both}.ui-ldgc__panel{display: grid;margin: 0;padding: 4px;overflow: hidden;border-radius: var(--aui-radius-lg, 10px);background: var(--ui-ldgc-panel);box-shadow: var(--aui-shadow-card, var(--ui-ldgc-shadow));list-style: none}.ui-ldgc__row{position: relative;display: grid;grid-template-columns: 28px minmax(0, 1fr) auto;align-items: center;column-gap: 12px;height: var(--ui-ldgc-row);padding: 9px 12px 9px 10px;border-radius: calc(var(--aui-radius-sm, 5px) + 2px);transition: background-color 200ms ease;animation: ui-ldgc-grow 520ms var(--ui-ldgc-ease) backwards}.ui-ldgc__row > *{animation: ui-ldgc-in 420ms var(--ui-ldgc-ease) 140ms backwards}.ui-ldgc__row[data-initial], .ui-ldgc__row[data-initial] > *{animation: none}.ui-ldgc__row + .ui-ldgc__row::before{content: "";position: absolute;top: -0.25px;right: 12px;left: 50px;height: 0.5px;background: var(--ui-ldgc-line)}.ui-ldgc__row:hover{background: var(--aui-subtle, rgba(0, 0, 0, 0.015))}.ui-ldgc__row[data-preview]{background: var(--ui-ldgc-undo-bg)}.ui-ldgc__row[data-chain="also"]{background: var(--ui-ldgc-also-bg)}.ui-ldgc__row[data-chain="kept"]{background: var(--ui-ldgc-kept-bg)}.ui-ldgc__row:is([data-preview], [data-chain]) + .ui-ldgc__row::before, .ui-ldgc__row:is([data-preview], [data-chain])::before{opacity: 0}.ui-ldgc__icon{display: grid;place-items: center;width: 28px;height: 28px;border-radius: 7px;background: var(--ui-ldgc-card);box-shadow: var(--ui-ldgc-shadow);font-size: 12px;font-weight: 500;color: var(--ui-ldgc-text);transition: opacity 300ms ease, filter 300ms ease}.ui-ldgc__icon > svg{width: 14px;height: 14px}.ui-ldgc__main{position: relative;display: grid;min-width: 0}.ui-ldgc__what{position: relative;display: flex;align-items: baseline;gap: 6px;justify-self: start;min-width: 0;max-width: 100%;white-space: nowrap}.ui-ldgc__action{flex: 0 1 auto;min-width: 0;overflow: hidden;text-overflow: ellipsis;font-weight: 500;color: var(--ui-ldgc-ink);transition: color 300ms ease}.ui-ldgc__target{flex: 0 100 auto;min-width: 0;overflow: hidden;color: var(--ui-ldgc-text);text-overflow: ellipsis;transition: color 300ms ease}.ui-ldgc__change{display: flex;align-items: baseline;gap: 6px;min-width: 0;overflow: hidden;font-size: 12px;line-height: 17px;color: var(--ui-ldgc-muted);white-space: nowrap;text-overflow: ellipsis}.ui-ldgc__before{flex: 0 100 auto;min-width: 0;overflow: hidden;text-overflow: ellipsis;text-decoration: line-through;text-decoration-color: var(--ui-ldgc-faint)}.ui-ldgc__arrow{flex: none;color: var(--ui-ldgc-faint)}.ui-ldgc__detail{min-width: 0;overflow: hidden;text-overflow: ellipsis}.ui-ldgc__after{flex: 0 1 auto;min-width: 0;overflow: hidden;color: var(--ui-ldgc-text);text-overflow: ellipsis}.ui-ldgc__strike{position: absolute;top: 50%;left: -2px;width: calc(100% + 4px);height: 1px;border-radius: 1px;background: var(--ui-ldgc-strike);transform: scaleX(0);transform-origin: left;pointer-events: none;transition: transform 380ms var(--ui-ldgc-ease) calc(var(--o, 0) * 110ms)}.ui-ldgc__row[data-undone] .ui-ldgc__strike{transform: scaleX(1)}.ui-ldgc__row[data-undone] :is(.ui-ldgc__action, .ui-ldgc__target, .ui-ldgc__after){color: var(--ui-ldgc-muted);transition-delay: calc(var(--o, 0) * 110ms)}.ui-ldgc__row[data-undone] .ui-ldgc__icon{opacity: 0.5;filter: grayscale(1);transition-delay: calc(var(--o, 0) * 110ms)}.ui-ldgc__end{position: relative;display: grid;justify-items: end;align-items: center;min-width: 108px;height: 24px}.ui-ldgc__time{grid-area: 1 / 1;pointer-events: none;font-size: 12px;line-height: 16px;color: var(--ui-ldgc-muted);white-space: nowrap;font-variant-numeric: tabular-nums;transition: opacity 140ms ease}.ui-ldgc__row[data-undone] .ui-ldgc__time{color: var(--ui-ldgc-faint)}.ui-ldgc__act{position: relative;z-index: 1;grid-area: 1 / 1;display: inline-flex;align-items: center;gap: 5px;height: 24px;margin-right: -6px;padding: 0 7px;border-radius: calc(var(--aui-radius-sm, 5px) + 1px);font-size: 12px;font-weight: 500;color: var(--ui-ldgc-ink);white-space: nowrap;opacity: 0;transition: opacity 140ms ease, background-color 140ms ease}.ui-ldgc__row:is(:hover, :focus-within) .ui-ldgc__time[data-hide]{opacity: 0}.ui-ldgc__row:is(:hover, :focus-within, [data-preview]) .ui-ldgc__act{opacity: 1}.ui-ldgc__row[data-preview] .ui-ldgc__time[data-hide]{opacity: 0}.ui-ldgc__row[data-preview] .ui-ldgc__act{background: rgba(0, 96, 226, 0.09);color: var(--ui-ldgc-also-fg)}.ui-ldgc__act:hover{background: var(--ui-ldgc-fill)}.ui-ldgc__flag{grid-area: 1 / 1;display: inline-flex;align-items: center;gap: 4px;height: 20px;padding: 0 7px;border-radius: var(--aui-radius-sm, 5px);font-size: 11.5px;font-weight: 500;line-height: 20px;white-space: nowrap;animation: ui-ldgc-fade 160ms ease both}.ui-ldgc__flag[data-kind="also"]{background: rgba(0, 96, 226, 0.09);color: var(--ui-ldgc-also-fg)}.ui-ldgc__flag[data-kind="kept"]{background: #ff9c0026;color: var(--ui-ldgc-kept-fg)}@container ui-ldgc (max-width: 480px){.ui-ldgc__sum{flex-basis: 100%;justify-content: space-between;margin-left: 0}.ui-ldgc__row{column-gap: 10px;padding: 9px 8px 9px 8px}.ui-ldgc__row + .ui-ldgc__row::before{left: 46px;right: 8px}.ui-ldgc__end{min-width: 64px}.ui-ldgc__sys{display: none}.ui-ldgc__act{width: 28px;justify-content: center;padding: 0}.ui-ldgc__act-label{position: absolute;width: 1px;height: 1px;overflow: hidden;clip-path: inset(50%);white-space: nowrap}}@media (hover: none){.ui-ldgc__act{opacity: 1}.ui-ldgc__time[data-hide]{opacity: 0}}@keyframes ui-ldgc-grow{from{height: 0;padding-top: 0;padding-bottom: 0}}@keyframes ui-ldgc-in{from{opacity: 0;transform: translateY(-4px)}}@keyframes ui-ldgc-fade{from{opacity: 0}}@media (prefers-reduced-motion: reduce){.ui-ldgc *, .ui-ldgc *::before, .ui-ldgc *::after{animation: none !important;transition: none !important}}:where(.dark, [data-theme="dark"]) .ui-ldgc{--ui-ldgc-panel: var(--aui-surface, #1c1c1f);--ui-ldgc-card: #232326;--ui-ldgc-strong: var(--aui-ink, #ffffff);--ui-ldgc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9));--ui-ldgc-text: var(--aui-muted, rgba(255, 255, 255, 0.62));--ui-ldgc-muted: var(--aui-muted, rgba(255, 255, 255, 0.45));--ui-ldgc-faint: var(--aui-placeholder, rgba(255, 255, 255, 0.28));--ui-ldgc-line: var(--aui-border, rgba(255, 255, 255, 0.08));--ui-ldgc-fill: var(--aui-subtle, rgba(255, 255, 255, 0.08));--ui-ldgc-accent: var(--aui-blue, #4fb0fe);--ui-ldgc-focus: var(--aui-focus, rgba(77, 141, 255, 0.8));--ui-ldgc-undo-bg: color-mix(in srgb, var(--aui-blue, #4fb0fe) 10%, transparent);--ui-ldgc-also-bg: color-mix(in srgb, var(--aui-blue, #4fb0fe) 7%, transparent);--ui-ldgc-also-fg: #8bcbfe;--ui-ldgc-kept-bg: color-mix(in srgb, var(--aui-orange, #f2a15c) 9%, transparent);--ui-ldgc-kept-fg: var(--aui-warning, #ffb35c);--ui-ldgc-ok-fg: var(--aui-green, #5fc88a);--ui-ldgc-strike: rgba(255, 255, 255, 0.5);--ui-ldgc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4)}`;
