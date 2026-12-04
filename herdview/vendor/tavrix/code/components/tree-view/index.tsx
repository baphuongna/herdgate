/* Adapted from Affect UI (components/tree-view-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/*
 * Tree View (Clean) – a nested list of folders and files, or any hierarchy, in a single self-contained file.
 * A chevron opens and closes a branch, which grows and shrinks in height; thin guides show which level a row is on.
 * One row can be selected (onSelect). Follows the WAI-ARIA tree pattern: one tab stop, ↑ ↓ move, → opens or goes to
 * the first child, ← closes or goes to the parent, Home / End, * opens every sibling, and typing a name jumps to it.
 * The open branches can be controlled (expanded + onExpandedChange) or left to the tree (defaultExpanded).
 * Clean style: quiet 28px rows, gray glyphs, a light-gray fill for the selected row.
 */

export type TreeNode = {
  /** Unique in the whole tree */
  id: string;
  /** The name – one line, long ones end in … with the full name on hover; also what typing jumps to */
  label: string;
  /** A glyph before the name, e.g. a folder or file icon (16px) */
  icon?: ReactNode;
  /** A glyph for while the branch is open, e.g. an open folder – falls back to icon */
  openIcon?: ReactNode;
  /** Quiet text at the end of the row, e.g. a count or a size */
  meta?: ReactNode;
  disabled?: boolean;
  /** Its children – any list (even an empty one) makes it a branch that opens and closes */
  children?: TreeNode[];
};

export type TreeViewProps = {
  items: TreeNode[];
  /** Controlled: the ids of the open branches */
  expanded?: string[];
  /** Uncontrolled: the branches open at the start */
  defaultExpanded?: string[];
  onExpandedChange?: (expanded: string[]) => void;
  /** Controlled: the id of the selected row, or null for none */
  selected?: string | null;
  /** Uncontrolled: the row selected at the start */
  defaultSelected?: string | null;
  /** A row was picked – by a click, Enter or Space */
  onSelect?: (id: string, node: TreeNode) => void;
  /** Thin vertical lines that show each level – on by default */
  guides?: boolean;
  /** Shown inside an open branch without children */
  emptyText?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  className?: string;
};

/** A node with what the tree works out about it once: its level, parent, place among its siblings */
type Entry = { node: TreeNode; id: string; n: number; depth: number; parent: string | null; pos: number; size: number; kids: Entry[] | null };

export function TreeView({
  items,
  expanded: expandedProp,
  defaultExpanded,
  onExpandedChange,
  selected: selectedProp,
  defaultSelected = null,
  onSelect,
  guides = true,
  emptyText = "Empty",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  className,
}: TreeViewProps) {
  const uid = useId();
  const root = useRef<HTMLUListElement>(null);
  const els = useRef(new Map<string, HTMLLIElement>());

  // Gaps and repeated ids drop out – one id, one row (and no endless loop if a node holds itself)
  const { roots, byId } = useMemo(() => normalize(items), [items]);

  const [innerOpen, setInnerOpen] = useState<string[]>(() => (Array.isArray(defaultExpanded) ? defaultExpanded : []));
  const openList = expandedProp !== undefined ? (Array.isArray(expandedProp) ? expandedProp : []) : innerOpen;
  const open = useMemo(() => new Set(openList.map(String)), [openList]);

  const [innerSel, setInnerSel] = useState<string | null>(defaultSelected);
  const selected = selectedProp !== undefined ? selectedProp : innerSel;

  const [focused, setFocused] = useState<string | null>(null);
  // Branches that were open once keep their rows, so closing (and opening again) can animate
  const seen = useRef(new Set<string>());

  // The rows you can see, top to bottom
  const visible = useMemo(() => {
    const out: Entry[] = [];
    const walk = (list: Entry[]) => {
      for (const e of list) {
        out.push(e);
        if (e.kids && open.has(e.id)) walk(e.kids);
      }
    };
    walk(roots);
    return out;
  }, [roots, open]);
  const nav = visible.filter((e) => !e.node.disabled);

  const setOpen = (id: string, to: boolean) => {
    if (open.has(id) === to) return;
    const next = to ? [...openList, id] : openList.filter((x) => String(x) !== id);
    if (expandedProp === undefined) setInnerOpen(next);
    onExpandedChange?.(next);
  };
  const openMany = (ids: string[]) => {
    const add = ids.filter((id) => !open.has(id));
    if (!add.length) return;
    const next = [...openList, ...add];
    if (expandedProp === undefined) setInnerOpen(next);
    onExpandedChange?.(next);
  };
  const select = (e: Entry) => {
    if (e.node.disabled) return;
    if (selectedProp === undefined) setInnerSel(e.id);
    onSelect?.(e.id, e.node);
  };
  const focusId = (id: string | undefined) => {
    if (id) els.current.get(id)?.focus();
  };

  // One tab stop: the row last focused, else the selected one, else the first
  const stop = (nav.find((e) => e.id === focused) ?? nav.find((e) => e.id === selected) ?? nav[0])?.id;

  // A branch closed around the focused row (e.g. from outside): the focus moves up to the nearest row still shown
  useEffect(() => {
    const active = document.activeElement as HTMLElement | null;
    if (!active || !root.current?.contains(active) || active.getAttribute("role") !== "treeitem") return;
    let id: string | null | undefined = active.dataset.id;
    const shown = new Set(visible.map((e) => e.id));
    if (id && shown.has(id)) return;
    while (id && !shown.has(id)) id = byId.get(id)?.parent;
    if (id) focusId(id);
  }, [visible, byId]);

  // Typing a name jumps to the next row that starts with it
  const typed = useRef({ text: "", at: 0 });
  const typeAhead = (key: string, from: number) => {
    const now = Date.now();
    const t = typed.current;
    t.text = now - t.at > 700 ? key : t.text + key;
    t.at = now;
    const q = t.text.toLocaleLowerCase();
    // The same letter again and again steps through the rows with that letter
    const same = [...q].every((c) => c === q[0]);
    const needle = same ? q[0] : q;
    const start = same ? from + 1 : from;
    for (let k = 0; k < nav.length; k++) {
      const e = nav[(start + k + nav.length) % nav.length];
      if (String(e.node.label ?? "").trimStart().toLocaleLowerCase().startsWith(needle)) return focusId(e.id);
    }
  };

  const onKeyDown = (ev: KeyboardEvent<HTMLUListElement>) => {
    const el = ev.target as HTMLElement;
    if (el.getAttribute("role") !== "treeitem" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const e = byId.get(el.dataset.id ?? "");
    if (!e) return;
    const at = nav.indexOf(e);
    // In right-to-left pages → closes and ← opens
    const rtl = root.current ? getComputedStyle(root.current).direction === "rtl" : false;
    const inward = rtl ? "ArrowLeft" : "ArrowRight";
    const outward = rtl ? "ArrowRight" : "ArrowLeft";
    const isOpen = e.kids !== null && open.has(e.id);
    let done = true;
    switch (ev.key) {
      case "ArrowDown":
        focusId(nav[at + 1]?.id);
        break;
      case "ArrowUp":
        focusId(at > 0 ? nav[at - 1].id : undefined);
        break;
      case "Home":
        focusId(nav[0]?.id);
        break;
      case "End":
        focusId(nav[nav.length - 1]?.id);
        break;
      case inward:
        if (e.kids && !e.node.disabled) {
          if (!isOpen) setOpen(e.id, true);
          else focusId(e.kids.find((k) => !k.node.disabled)?.id);
        }
        break;
      case outward:
        if (isOpen) setOpen(e.id, false);
        else focusId(e.parent ?? undefined);
        break;
      case "Enter":
        select(e);
        if (e.kids && !e.node.disabled) setOpen(e.id, !isOpen);
        break;
      case " ":
        select(e);
        break;
      case "*": {
        const siblings = e.parent ? byId.get(e.parent)?.kids ?? [] : roots;
        openMany(siblings.filter((s) => s.kids && !s.node.disabled).map((s) => s.id));
        break;
      }
      default:
        if (ev.key.length === 1 && /\S/.test(ev.key)) typeAhead(ev.key, at);
        else done = false;
    }
    if (done) ev.preventDefault();
  };

  const level = (list: Entry[]): ReactNode =>
    list.map((e) => {
      const branch = e.kids !== null;
      const isOpen = branch && open.has(e.id);
      if (isOpen) seen.current.add(e.id);
      const disabled = !!e.node.disabled;
      const labelId = `${uid}-l${e.n}`;
      const metaId = `${uid}-m${e.n}`;
      const icon = isOpen && e.node.openIcon != null ? e.node.openIcon : e.node.icon;
      return (
        <li
          key={e.id}
          ref={(el) => {
            if (el) els.current.set(e.id, el);
            else els.current.delete(e.id);
          }}
          role="treeitem"
          className="ui-tvc__item"
          data-id={e.id}
          aria-level={e.depth + 1}
          aria-posinset={e.pos}
          aria-setsize={e.size}
          aria-expanded={branch ? isOpen : undefined}
          aria-selected={e.id === selected}
          aria-disabled={disabled || undefined}
          aria-labelledby={labelId}
          aria-describedby={e.node.meta != null ? metaId : undefined}
          tabIndex={e.id === stop ? 0 : -1}
          onFocus={(ev) => {
            if (ev.target === ev.currentTarget) setFocused(e.id);
          }}
        >
          <div
            className="ui-tvc__row"
            style={{ ["--ui-tvc-d" as string]: e.depth }}
            // A disabled row takes no focus from a press – the focus stays where it was
            onMouseDown={disabled ? (ev) => ev.preventDefault() : undefined}
            onClick={() => {
              if (disabled) return;
              select(e);
              if (branch) setOpen(e.id, !isOpen);
            }}
          >
            <span
              className="ui-tvc__chev"
              aria-hidden="true"
              onClick={
                branch
                  ? (ev) => {
                      // The chevron only opens and closes – it doesn't select
                      ev.stopPropagation();
                      if (!disabled) setOpen(e.id, !isOpen);
                    }
                  : undefined
              }
            >
              {branch && <Chevron />}
            </span>
            {icon != null && (
              <span className="ui-tvc__icon" aria-hidden="true">
                {icon}
              </span>
            )}
            <span className="ui-tvc__label" id={labelId} dir="auto" title={e.node.label}>
              {e.node.label}
            </span>
            {e.node.meta != null && (
              <span className="ui-tvc__meta" id={metaId} dir="auto">
                {e.node.meta}
              </span>
            )}
          </div>
          {branch && (
            <div className="ui-tvc__fold" data-open={isOpen || undefined}>
              <ul role="group" className="ui-tvc__group" style={{ ["--ui-tvc-d" as string]: e.depth + 1 }}>
                {(isOpen || seen.current.has(e.id)) &&
                  (e.kids!.length ? (
                    level(e.kids!)
                  ) : (
                    <li role="none" className="ui-tvc__empty" style={{ ["--ui-tvc-d" as string]: e.depth + 1 }}>
                      {emptyText}
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </li>
      );
    });

  return (
    <ul
      ref={root}
      role="tree"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      className={["ui-tvc", className].filter(Boolean).join(" ")}
      data-guides={guides || undefined}
      onKeyDown={onKeyDown}
    >
      {level(roots)}
    </ul>
  );
}

function normalize(items: TreeNode[]) {
  const byId = new Map<string, Entry>();
  let n = 0;
  const walk = (list: unknown, depth: number, parent: string | null): Entry[] => {
    const out: Entry[] = [];
    for (const node of Array.isArray(list) ? (list as TreeNode[]) : []) {
      if (!node || node.id == null) continue;
      const id = String(node.id);
      if (byId.has(id)) continue;
      const e: Entry = { node, id, n: n++, depth, parent, pos: 0, size: 0, kids: null };
      byId.set(id, e);
      out.push(e);
    }
    out.forEach((e, i) => {
      e.pos = i + 1;
      e.size = out.length;
      e.kids = Array.isArray(e.node.children) ? walk(e.node.children, depth + 1, e.id) : null;
    });
    return out;
  };
  return { roots: walk(items, 0, null), byId };
}

/* Chevron – Hugeicons Free (MIT, © Hugeicons, hugeicons.com), ArrowRight01 */
const Chevron = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M9 6c0 0 6 4.42 6 6s-6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
