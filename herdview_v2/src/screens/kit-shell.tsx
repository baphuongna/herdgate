"use client";

/*
 * The props every kit screen passes to `screens/app-shell` (kit-first K3): herdview's views in the sidebar, the
 * machines as its projects, and the shell's links driving the Next router. A kit screen spreads these after its own
 * defaults, so the vendor's demo menu (Thread, Inbox, Tasks, …) never shows. Labels are herdview's, through `t()`.
 */
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { AnalyticsIcon, SettingsIcon, type AppShellProps, type ShellNavItem } from "../../../herdview/vendor/tavrix/code/screens/app-shell/index.tsx";
import { InboxIcon } from "../../../herdview/vendor/tavrix/code/screens/agent-chat-rail/icons.ts";
import { CodeIcon } from "../../../herdview/vendor/tavrix/code/screens/agent-permissions/icons.ts";
import { LaptopIcon } from "../../../herdview/vendor/tavrix/code/screens/settings-privacy/icons.ts";
import { openSettings } from "@/components/settings/SettingsLayer";
import { useHosts, hostLabelOf } from "@/lib/client/hosts";
import { useT, type MessageKey } from "@/lib/i18n";

export type KitView = "/w" | "/agents" | "/insights" | "/machines";

interface NavDef { path: KitView | "settings"; key: MessageKey; icon: ShellNavItem["icon"] }
const NAV: readonly NavDef[] = [
  { path: "/w", key: "view.workbench", icon: CodeIcon },
  { path: "/agents", key: "view.agents", icon: InboxIcon },
  { path: "/insights", key: "view.insights", icon: AnalyticsIcon },
  { path: "/machines", key: "view.machines", icon: LaptopIcon },
  { path: "settings", key: "settings.title", icon: SettingsIcon },
];

/** Shell props for the view at `current`; `counts` puts a number on a nav item (waiting agents on Agents). */
export function useKitShell(current: KitView, counts: Partial<Record<KitView, number>> = {}): Partial<AppShellProps> {
  const { t } = useT();
  const router = useRouter();
  const hosts = useHosts();
  return useMemo(() => {
    const labelOf = (def: NavDef): string => t(def.key);
    const nav: ShellNavItem[] = NAV.map((def) => ({
      label: labelOf(def),
      icon: def.icon,
      count: def.path === "settings" ? undefined : counts[def.path] || undefined,
    }));
    const machines = hosts.hosts.map((host) => hostLabelOf(host, t("explorer4.localHost")));
    return {
      workspace: "Herdview",
      workspaceMeta: t("kit.shell.meta"),
      // The vendor default is a sample person; herdview has no accounts, the operator is whoever holds this device.
      user: { name: t("kit.shell.user") },
      nav,
      projects: machines,
      groups: undefined,
      active: labelOf(NAV.find((def) => def.path === current) ?? NAV[0]!),
      sideCards: false,
      onNavigate: (label: string) => {
        const def = NAV.find((item) => labelOf(item) === label);
        if (def === undefined) {
          if (machines.includes(label)) router.push("/machines");
          return;
        }
        if (def.path === "settings") openSettings();
        else router.push(def.path);
      },
    };
  }, [t, router, hosts, current, counts]);
}
