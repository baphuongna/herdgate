/*
 * Kit recipe 5 — Picker: the one command menu (blueprint §6.1 #5, §8.6). Free base: `dialog`
 * (modal, Escape and backdrop close, focus to the first control and back to the opener) +
 * `text-field` (the combobox) + `kbd` (the active prefix hint). The engine — the query, fuzzy
 * ranking (`src/lib/client/picker-search.ts`), grouped listbox, arrows/PageUp/PageDown/Home/End,
 * Enter, aria combobox/activedescendant — lives here exactly once; screens pass groups and act on
 * `onSelect`. No domain logic: the caller decides what a selection does and closes through
 * `onOpenChange`; the recipe never talks to a backend. The surface rides the palette's own
 * `.hv-palette-*` rules in `src/styles.css` (26/40 px rows, 44 px hits, 11 px group labels).
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Dialog as FreeDialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { TextField } from "@confluence/components/text-field/index";
import "@confluence/components/text-field/index.css";
import { Kbd } from "@confluence/components/kbd/index";
import "@confluence/components/kbd/index.css";
import { useT } from "@/lib/i18n";
import { applyPrefix, rank } from "@/lib/client/picker-search.ts";

export type PickerItem = {
  /** Stable id: what `onSelect` reports back to the caller */
  id: string;
  label: string;
  /** The quiet breadcrumb before the label, e.g. "sample-app › 1" */
  meta?: string;
  icon?: ReactNode;
  badge?: string;
  /** Extra searchable text that is never displayed (ids, agents, hosts) */
  keywords?: string;
  /** The entry the picker is "on" right now; drawn with aria-current */
  current?: boolean;
  disabled?: boolean;
  danger?: boolean;
  /** Tooltip: the full path or key — never in the label itself */
  title?: string;
  /** A richer name for screen readers when meta and label are not enough */
  accessibleLabel?: string;
};

export type PickerGroup = { id: string; label: string; items: readonly PickerItem[] };

/** Mode prefixes: typing ">" or "#" first narrows the picker. The values are the hints shown while active. */
export type PickerPrefix = { ">": string; "#": string };

export type PickerProps = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: ReactNode;
  /** The dialog's accessible name; the title when it is a plain string */
  ariaLabel?: string;
  groups: readonly PickerGroup[];
  /** Selection: act on `item.id`; close through `onOpenChange` (the recipe stays open otherwise) */
  onSelect: (item: PickerItem) => void;
  prefix?: PickerPrefix;
  placeholder?: string;
  /** The starting query when the parent does not control it */
  initialQuery?: string;
  /** The live query — pass with `onQueryChange` to rebuild the groups as the user types */
  query?: string;
  onQueryChange?: (query: string) => void;
  testId?: string;
  /** Phone density: 40 px rows with 44 px hit areas */
  compact?: boolean;
  className?: string;
  /** The combobox's accessible name */
  fieldLabel?: string;
  /** The listbox's accessible name */
  listLabel?: string;
  /** The empty list's message */
  empty?: ReactNode;
  /** The ✕'s accessible name */
  closeLabel?: string;
  /** Called once the dialog has really left (after its exit animation) — chain the next surface there */
  onExited?: () => void;
};

export function Picker(props: PickerProps) {
  const { open, onOpenChange, title, ariaLabel, groups, onSelect, prefix, placeholder, initialQuery = "", query, onQueryChange, testId, compact, className, fieldLabel, listLabel, empty, closeLabel, onExited } = props;
  const { t } = useT();
  const [own, setOwn] = useState(initialQuery);
  const [activeId, setActiveId] = useState<string | null>(null);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const value = query !== undefined ? query : own;

  // Reopening starts a fresh search (a parent that controls `query` resets it itself).
  useEffect(() => {
    if (open && query === undefined) setOwn(initialQuery);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (open) setActiveId(null);
  }, [open]);
  // The Free dialog leaves over an animation; a caller chaining the next surface must wait for
  // the native close so the two dialogs never stack.
  const exited = useRef(onExited);
  exited.current = onExited;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) { wasOpen.current = true; return; }
    if (!wasOpen.current || !exited.current) return;
    const layer = listRef.current?.closest("dialog");
    const action = () => exited.current?.();
    if (!layer || !layer.open) return action();
    layer.addEventListener("close", action, { once: true });
    return () => layer.removeEventListener("close", action);
  }, [open]);

  const { prefix: activePrefix } = applyPrefix(value);
  const hint = activePrefix ? (activePrefix === ">" ? prefix?.[">"] : prefix?.["#"]) : undefined;
  const shown = groups
    .map((group) => ({ ...group, items: rank(group.items, value) }))
    .filter((group) => group.items.length > 0);
  const filtered = shown.flatMap((group) => group.items);
  const activeIndex = Math.max(0, filtered.findIndex((item) => item.id === activeId));
  const active = filtered[activeIndex];
  const rowId = (id: string) => `${listId}-${encodeURIComponent(id)}`;
  const select = (item: PickerItem) => {
    if (item.disabled) return;
    onSelect(item);
  };

  useLayoutEffect(() => {
    if (open) listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active?.id, open, value]);

  const move = (index: number) => {
    const next = filtered[Math.min(filtered.length - 1, Math.max(0, index))];
    if (next) setActiveId(next.id);
  };

  const handleSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229 || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      move(activeIndex + (event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "PageDown" || event.key === "PageUp") {
      event.preventDefault();
      const row = listRef.current?.querySelector('[aria-selected="true"]');
      const page = Math.max(1, Math.floor((listRef.current?.clientHeight ?? 0) / (row?.getBoundingClientRect().height || 1)));
      move(activeIndex + (event.key === "PageDown" ? page : -page));
    } else if (event.key === "Home") {
      event.preventDefault();
      move(0);
    } else if (event.key === "End") {
      event.preventDefault();
      move(filtered.length - 1);
    } else if (event.key === "Enter" && active) {
      event.preventDefault();
      if (!event.repeat) select(active);
    }
  };

  const label = ariaLabel ?? (typeof title === "string" ? title : undefined);
  return (
    <FreeDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      role="dialog"
      aria-label={label}
      width={560}
      className={className}
      data-compact={compact || undefined}
      closeLabel={closeLabel ?? t("kit.dialog.close")}
      initialFocus={inputRef}
      {...(testId != null ? { "data-testid": testId } : {})}
      onKeyDown={(event) => {
        // Tab stays in the modal: it cycles the search and the close button, nothing else.
        if (event.key === "Tab") {
          event.preventDefault();
          const close = event.currentTarget.querySelector<HTMLElement>(".ui-dlgc__close");
          (event.target === inputRef.current ? close : inputRef.current)?.focus();
        }
      }}
    >
      <TextField
        ref={inputRef}
        className="hv-palette-field"
        role="combobox"
        aria-label={fieldLabel ?? label}
        autoComplete="off"
        aria-expanded={open ?? false}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-activedescendant={active ? rowId(active.id) : undefined}
        placeholder={placeholder}
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          if (query === undefined) setOwn(next);
          onQueryChange?.(next);
          setActiveId(null);
        }}
        onKeyDown={handleSearchKey}
      />
      {hint && (
        <p className="hv-palette-group-label" data-testid={testId != null ? `${testId}-prefix` : undefined}>
          <Kbd size="sm">{activePrefix}</Kbd> {hint}
        </p>
      )}
      <div ref={listRef} id={listId} role="listbox" aria-label={listLabel ?? label} className="hv-palette-list">
        {shown.map((group) => (
          <div key={group.id} role="group" aria-label={group.label}>
            <div aria-hidden="true" className="hv-palette-group-label">{group.label}</div>
            {group.items.map((item) => (
              <button
                key={item.id}
                id={rowId(item.id)}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={item.id === active?.id}
                aria-current={item.current || undefined}
                aria-disabled={item.disabled || undefined}
                aria-label={item.accessibleLabel}
                title={item.title}
                data-danger={item.danger || undefined}
                className="hv-palette-option"
                onClick={() => select(item)}
              >
                <span className="hv-palette-row">
                  <span className="hv-palette-icon" aria-hidden="true">{item.icon}</span>
                  <span className="hv-palette-copy">
                    {item.meta && <span className="hv-palette-context">{item.meta} › </span>}
                    {item.label}
                    {item.badge && <> <span className="hv-palette-badge">{item.badge}</span></>}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ))}
      </div>
      {!filtered.length && <p role="status" className="hv-palette-empty">{empty ?? t("kit.picker.noMatches")}</p>}
    </FreeDialog>
  );
}
