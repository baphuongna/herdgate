/*
 * Kit TabStrip: NEW. The base has no `tabs` item (`segmented-control` is a mode switch of a few fixed options, not a
 * row of closable tabs that each carry a live state). This is the herdview tab strip: a Herdr tab or a pane tool
 * (Git, Files) with a lane dot, a waiting count (base `badge`) and a close button. WAI-ARIA tabs: one tab stop,
 * Left/Right/Home/End move and select (`nextTabId`), the close button is a sibling of the tab, never inside it.
 * Colour, radius and spacing are Tailwind names over the `--aui-*` tokens; nothing is a literal.
 */
"use client";

import { Badge } from "@tavrix/components/badge";
import { useRef, type KeyboardEvent } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { StatusPill } from "./StatusPill.tsx";
import { TAB_KEYS, nextTabId, type TabItem } from "./model.ts";

export interface TabStripProps {
  tabs: readonly TabItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  /** Called by the close button; the strip never removes a tab itself (the caller owns the list). */
  onClose?: (id: string) => void;
  /** The tablist's accessible name. */
  label: string;
  /** Accessible name of a close button for a tab: the caller translates (`tab.close`) and names the tab. */
  closeLabel: (tab: TabItem) => string;
}

export function TabStrip({ tabs, activeId, onSelect, onClose, label, closeLabel }: TabStripProps) {
  const refs = useRef(new Map<string, HTMLButtonElement>());
  // Roving tabindex: the active tab is the stop; with none active, the first.
  const stopId = tabs.some((tab) => tab.id === activeId) ? activeId : (tabs[0]?.id ?? null);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(TAB_KEYS as readonly string[]).includes(event.key)) return;
    const target = nextTabId(tabs, stopId, event.key);
    if (target === null) return;
    event.preventDefault();
    onSelect(target);
    refs.current.get(target)?.focus();
  };

  return (
    <div role="tablist" aria-label={label} aria-orientation="horizontal" onKeyDown={onKeyDown} className="flex min-w-0 items-stretch gap-1 overflow-x-auto border-b border-line">
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <div key={tab.id} data-active={active || undefined} className="group flex shrink-0 items-center rounded-sm data-[active]:bg-subtle">
            <button
              ref={(node) => {
                if (node) refs.current.set(tab.id, node);
                else refs.current.delete(tab.id);
              }}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={active}
              tabIndex={tab.id === stopId ? 0 : -1}
              data-testid={TESTID.kit.tab}
              data-tab={tab.id}
              onClick={() => onSelect(tab.id)}
              className={`flex min-h-9 items-center gap-2 rounded-sm px-3 text-sm outline-none focus-visible:outline-2 focus-visible:outline-focus ${active ? "text-ink" : "text-muted hover:text-ink"}`}
            >
              {tab.lane ? <StatusPill state={tab.lane} dot /> : null}
              <span className="max-w-40 truncate">{tab.label}</span>
              {tab.count ? <Badge count={tab.count} tone="warning" data-testid={TESTID.kit.tabCount} /> : null}
            </button>
            {tab.closable && onClose ? (
              <button
                type="button"
                aria-label={closeLabel(tab)}
                data-testid={TESTID.kit.tabClose}
                onClick={() => onClose(tab.id)}
                className="mr-1 flex size-6 items-center justify-center rounded-sm text-muted outline-none hover:bg-overlay hover:text-ink focus-visible:outline-2 focus-visible:outline-focus"
              >
                <span aria-hidden="true">×</span>
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
