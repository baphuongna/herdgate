"use client";

/*
 * Phone top-bar navigation chrome (ticket 10): replaces the 58px PhoneBottomBar so the terminal
 * and content keep the full height on phones.
 *   - `PhoneDrawerButton`: top-left 44x44 drawer toggle carrying the fleet Needs-you count badge.
 *   - `usePhoneNavItems` / `PhoneMoreMenu`: one-tap navigation to Panes, Needs you, Machines,
 *     Activity, and Settings from every page's top "⋯" menu.
 */
import { DropdownMenu, type DropdownMenuItem } from "@tavrix/components/dropdown-menu";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useT } from "@/lib/i18n";
import {
  Activity01Icon,
  ChatsIcon,
  ComputerIcon,
  Icon,
  MoreHorizontalIcon,
  SettingsIcon,
  SidebarLeftIcon,
} from "@/screens/app-shell";
import { useFleetWaiting } from "@/ui/explorer/useMachineSources";
import { useFinishedCount } from "@/ui/attention/useAttention";
import { useShellChrome } from "./shell-chrome";

export type PhoneNavRoute = "workbench" | "needs-you" | "machines" | "activity" | "settings" | "other";

export function PhoneDrawerButton() {
  const { t } = useT();
  const chrome = useShellChrome();
  // learn-07: the badge counts who waits and who finished unseen (a muted machine's finishes are not news).
  const badge = useFleetWaiting() + useFinishedCount();

  return (
    <button
      type="button"
      data-testid={TESTID.shell.sidebarToggle}
      aria-label={t("shell.expandSidebar")}
      onClick={chrome.openDrawer}
      className="relative grid size-11 shrink-0 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) transition-colors hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
    >
      <Icon icon={SidebarLeftIcon} size={17} />
      {badge > 0 && (
        <span
          data-testid={TESTID.shell.drawerBadge}
          className="absolute top-1.5 right-1 min-w-4 rounded-full bg-(--aui-warning) px-1 text-center text-(length:--aui-text-11) leading-4 font-bold tabular-nums text-(--aui-on-primary)"
        >
          {badge}
        </span>
      )}
    </button>
  );
}

export function usePhoneNavItems(current: PhoneNavRoute, onSettings?: () => void): DropdownMenuItem[] {
  const { t } = useT();
  const router = useRouter();
  const waiting = useFleetWaiting();

  return useMemo<DropdownMenuItem[]>(() => {
    const items: DropdownMenuItem[] = [];
    if (current !== "workbench") {
      items.push({
        label: t("shell.panes"),
        icon: SidebarLeftIcon,
        onSelect: () => router.push("/w"),
      });
    }
    items.push(
      {
        label: t("pane.lane.waiting"),
        icon: ChatsIcon,
        shortcut: waiting > 0 ? String(waiting) : undefined,
        onSelect: () => router.push("/needs-you"),
      },
      {
        label: t("view.machines"),
        icon: ComputerIcon,
        onSelect: () => router.push("/machines"),
      },
      {
        label: t("shell.activity"),
        icon: Activity01Icon,
        onSelect: () => router.push("/activity"),
      },
      {
        label: t("settings.title"),
        icon: SettingsIcon,
        onSelect: () => {
          if (onSettings) onSettings();
          else router.push("/settings");
        },
      },
    );
    return items;
  }, [current, onSettings, router, t, waiting]);
}

export function PhoneMoreMenu({
  current,
  onSettings,
}: {
  readonly current: PhoneNavRoute;
  readonly onSettings?: () => void;
}) {
  const { t } = useT();
  const items = usePhoneNavItems(current, onSettings);

  return (
    <DropdownMenu
      items={items}
      align="end"
      aria-label={t("shell.menuAria")}
      trigger={({ toggle, triggerProps }) => (
        <button
          type="button"
          data-testid={TESTID.shell.menuOpen}
          aria-label={t("shell.menuAria")}
          {...triggerProps}
          onClick={() => toggle()}
          className="grid size-11 shrink-0 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) transition-colors hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
        >
          <Icon icon={MoreHorizontalIcon} size={17} />
        </button>
      )}
    />
  );
}
