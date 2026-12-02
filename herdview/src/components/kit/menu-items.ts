/*
 * The menu data model + the pure ordering helper for kit recipe 5 (blueprint §9.2). Plain
 * TypeScript on purpose: `node --test` can strip `.ts` but not `.tsx`, so the unit test in
 * test/kit-menu.test.ts imports this file, and Menu.tsx keeps only the wrappers.
 */

import type { DropdownMenuItem } from "@confluence/components/dropdown-menu/index";

export type MenuItem = {
  /** Verb-first label from t(), e.g. "Split right" / "Chia phải" */
  label: string;
  onSelect?: () => void;
  /** Red, last, and only with a confirmation when data can be lost (§9.2) */
  danger?: boolean;
  checked?: boolean;
  disabled?: boolean;
  /** Shown only — the caller wires the keys */
  shortcut?: string;
  icon?: DropdownMenuItem["icon"];
  keepOpen?: boolean;
};

/** An explicit extra break inside a group. */
export type MenuSeparator = { separator: true };

export type MenuEntry = MenuItem | MenuSeparator;

export type MenuGroup = {
  entries: readonly (MenuEntry | null | undefined | false)[];
};

function isSeparator(entry: MenuEntry): entry is MenuSeparator {
  return "separator" in entry;
}

function toItem(entry: MenuItem, divider: boolean): DropdownMenuItem {
  return {
    label: entry.label,
    onSelect: entry.onSelect,
    danger: entry.danger,
    checked: entry.checked,
    disabled: entry.disabled,
    shortcut: entry.shortcut,
    icon: entry.icon,
    keepOpen: entry.keepOpen,
    divider: divider || undefined,
  };
}

/**
 * Pure: groups stay in order, a divider lands before the first entry of every later non-empty
 * group and after an explicit separator, dangerous items move to the end in their own order,
 * empty groups and edge separators disappear. The whole menu's last item is the danger item.
 */
export function orderMenuItems(groups: readonly MenuGroup[]): DropdownMenuItem[] {
  const rows: DropdownMenuItem[] = [];
  const danger: DropdownMenuItem[] = [];
  for (const { entries } of groups) {
    let divider = true;
    for (const entry of entries) {
      if (!entry) continue;
      if (isSeparator(entry)) {
        divider = true;
      } else if (entry.label.trim()) {
        if (entry.danger) danger.push(toItem(entry, false));
        else {
          rows.push(toItem(entry, divider && rows.length > 0));
          divider = false;
        }
      }
    }
  }
  if (rows.length && danger.length) danger[0].divider = true;
  return [...rows, ...danger];
}
