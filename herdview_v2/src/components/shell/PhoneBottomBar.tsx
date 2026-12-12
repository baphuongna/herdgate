"use client";

/*
 * Phone bottom navigation bar (ticket 01, sketch p1/p2): Panes · Needs you (badge) · Machines · Settings.
 * Shown at phone widths (`usePhone()`): tapping Panes while already on Workbench opens the sidebar drawer
 * so the full machine/space/pane tree is one tap away without taking top-bar space.
 */
import { usePathname, useRouter } from "next/navigation";
import { TESTID } from "../../../scripts/testids.ts";
import { useT } from "@/lib/i18n";
import { ChatsIcon, ComputerIcon, Icon, SettingsIcon, SidebarLeftIcon } from "@/screens/app-shell";
import { useFleetWaiting } from "@/ui/explorer/useMachineSources";
import { viewPathOf } from "./shell-model";

interface PhoneBottomBarProps {
  readonly onOpenDrawer: () => void;
}

export function PhoneBottomBar({ onOpenDrawer }: PhoneBottomBarProps) {
  const { t } = useT();
  const router = useRouter();
  const current = viewPathOf(usePathname());
  const waiting = useFleetWaiting();

  const go = (path: "/w" | "/needs-you" | "/machines" | "/settings"): void => {
    if (path === "/w" && current === "/w") {
      onOpenDrawer();
      return;
    }
    router.push(path);
  };

  const tabClass = (active: boolean): string =>
    `relative flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-(length:--aui-text-11) leading-tight transition-colors ${
      active ? "font-medium text-(--aui-ink)" : "text-(--aui-muted)"
    }`;

  return (
    <nav
      aria-label={t("shell.views")}
      data-testid={TESTID.shell.phoneBar}
      className="flex h-[58px] shrink-0 items-center justify-around border-t border-(--aui-border) bg-(--aui-side) px-1 pb-[env(safe-area-inset-bottom)]"
    >
      <button
        type="button"
        data-testid={TESTID.shell.phoneTab}
        data-tab="panes"
        aria-current={current === "/w" ? "page" : undefined}
        onClick={() => go("/w")}
        className={tabClass(current === "/w")}
      >
        <Icon icon={SidebarLeftIcon} size={18} />
        <span>{t("shell.panes")}</span>
      </button>
      <button
        type="button"
        data-testid={TESTID.shell.phoneTab}
        data-tab="needs-you"
        aria-current={current === "/needs-you" ? "page" : undefined}
        onClick={() => go("/needs-you")}
        className={tabClass(current === "/needs-you")}
      >
        <span className="relative inline-flex">
          <Icon icon={ChatsIcon} size={18} />
          {waiting > 0 && (
            <span className="absolute -top-1.5 -right-3 rounded-full bg-(--aui-warning) px-1.5 py-0 text-(length:--aui-text-11) leading-4 font-bold tabular-nums text-(--aui-on-primary)">
              {waiting}
            </span>
          )}
        </span>
        <span>{t("pane.lane.waiting")}</span>
      </button>
      <button
        type="button"
        data-testid={TESTID.shell.phoneTab}
        data-tab="machines"
        aria-current={current === "/machines" ? "page" : undefined}
        onClick={() => go("/machines")}
        className={tabClass(current === "/machines")}
      >
        <Icon icon={ComputerIcon} size={18} />
        <span>{t("view.machines")}</span>
      </button>
      <button
        type="button"
        data-testid={TESTID.shell.phoneTab}
        data-tab="settings"
        aria-current={current === "/settings" ? "page" : undefined}
        onClick={() => go("/settings")}
        className={tabClass(current === "/settings")}
      >
        <Icon icon={SettingsIcon} size={18} />
        <span>{t("settings.title")}</span>
      </button>
    </nav>
  );
}
