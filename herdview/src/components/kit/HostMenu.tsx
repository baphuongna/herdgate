/*
 * Kit recipe 21 — HostMenu: the header's "who am I connected to" card (blueprint §13.3 header:
 * profile-menu with connection, theme, language, Settings, About). Free bases: `profile-menu`
 * (the card) inside `popover` (anchored to a small trigger with the connection dot).
 * The vendor card has no trigger of its own, so the recipe owns open/close and focus return.
 */
import { useRef, useState, type ReactNode } from "react";
import { ProfileMenu, type ProfileMenuItem } from "@tavrix/components/profile-menu/index";
import "@tavrix/components/profile-menu/index.css";
import { Popover } from "@tavrix/components/popover/index";
import "@tavrix/components/popover/index.css";

export type HostMenuTone = "online" | "connecting" | "offline";

export type HostMenuItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  badge?: string;
  onSelect: () => void;
};

export type HostMenuProps = {
  /** Host or machine name shown on the card and (on wide screens) on the trigger */
  name: string;
  /** Second line: address or connection state */
  detail: string;
  tone: HostMenuTone;
  /** Accessible name of the trigger, e.g. "Connection and account" */
  label: string;
  items: readonly HostMenuItem[];
  /** Hide the name on the trigger (phones): the dot alone stays */
  compact?: boolean;
  /**
   * D04 (05/12/2026, owner's direction (ii)): with `compact`, the trigger is a short pill that names
   * the scope of the connection in use — the protocol's own word, `act` or `read` — beside its dot.
   * The host and the pane it applies to are already readable in the header's title block.
   */
  word?: string;
  /** What the pill's word means, for assistive technology ("Can act on this host"). */
  wordLabel?: string;
  testId?: string;
};

export function HostMenu({ name, detail, tone, label, items, compact, word, wordLabel, testId }: HostMenuProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  // The card's buttons close the popover first, so a dialog the item opens gets the focus.
  const vendorItems: ProfileMenuItem[] = items.map((item) => ({
    id: item.id,
    label: item.label,
    icon: item.icon,
    badge: item.badge,
    onSelect: () => {
      close();
      item.onSelect();
    },
  }));
  return (
    <span className="hv-host-menu" data-testid={testId}>
      <button
        ref={trigger}
        type="button"
        className="hv-host-menu__trigger"
        aria-label={label}
        {...(wordLabel ? { "aria-description": wordLabel } : {})}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid="hv-host-menu-trigger"
        title={`${name} · ${detail}`}
        onClick={() => setOpen((shown) => !shown)}
      >
        <span className="hv-host-menu__dot" data-tone={tone} aria-hidden="true" />
        {!compact && <span className="hv-host-menu__name">{name}</span>}
        {compact && word && <span className="hv-host-menu__word" data-testid="hv-host-menu-word">{word}</span>}
      </button>
      <Popover open={open} onClose={close} anchor={trigger} side="bottom" align="end" width={280} unstyled>
        <ProfileMenu
          name={name}
          email={detail}
          avatar={<span className="hv-host-menu__avatar" data-tone={tone} aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>}
          items={vendorItems}
        />
      </Popover>
    </span>
  );
}
