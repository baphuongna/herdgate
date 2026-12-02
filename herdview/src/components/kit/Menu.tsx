import { useEffect, useId, useState, type ReactElement, type ReactNode } from "react";
import { DropdownMenu, type DropdownMenuTriggerProps } from "@confluence/components/dropdown-menu/index";
import "@confluence/components/dropdown-menu/index.css";
import { ContextMenu as FreeContextMenu } from "@confluence/components/context-menu/index";
import "@confluence/components/context-menu/index.css";
import { orderMenuItems, type MenuItem, type MenuEntry, type MenuGroup, type MenuSeparator } from "./menu-items.ts";

export type { MenuItem, MenuSeparator, MenuEntry, MenuGroup };
export { orderMenuItems };

export type MenuProps = {
  /** Accessible name of the menu */
  label: string;
  groups: readonly MenuGroup[];
  /** The caller draws its own trigger and receives the wired props */
  trigger: (props: { open: boolean; toggle: (event?: { detail?: number }) => void; triggerProps: DropdownMenuTriggerProps }) => ReactNode;
  align?: "start" | "end";
  side?: "bottom" | "top";
  width?: number | string;
};

export function Menu({ label, groups, trigger, align = "end", side = "bottom", width }: MenuProps) {
  return (
    <DropdownMenu
      aria-label={label}
      items={orderMenuItems(groups)}
      trigger={({ toggle, triggerProps, open }) => trigger({ open, toggle: () => toggle(), triggerProps: { ...triggerProps, onClick: () => toggle() } })}
      align={align}
      side={side}
      width={width}
      menuClassName="hv-menu"
    />
  );
}

export type ContextMenuProps = {
  label: string;
  /** Static groups, or built for the element under the pointer */
  groups: readonly MenuGroup[] | ((target: HTMLElement) => readonly MenuGroup[]);
  children: ReactElement;
  width?: number | string;
};

export function ContextMenu({ label, groups, children, width }: ContextMenuProps) {
  const panelClass = `hv-context-${useId()}`;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    // The Free context menu focuses the list after a pointer open; move on to the
    // first enabled item. Keyboard opens already focus an item, so leave them alone.
    const panel = document.getElementsByClassName(panelClass)[0];
    const menu = panel?.querySelector<HTMLElement>('[role="menu"]');
    if (menu && document.activeElement === menu) {
      menu.querySelector<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])')?.focus({ preventScroll: true });
    }
  }, [open, panelClass]);
  const items = typeof groups === "function" ? (target: HTMLElement) => orderMenuItems(groups(target)) : orderMenuItems(groups);
  return (
    <FreeContextMenu aria-label={label} items={items} menuClassName={`hv-menu ${panelClass}`} width={width} onOpenChange={setOpen}>
      {children}
    </FreeContextMenu>
  );
}
