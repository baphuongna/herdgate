"use client";

/*
 * Builds herdview's own ⌘K command groups for our AppShell fork (ticket 01, O2):
 *   - Panes across every connected host (jump straight to host + pane in Workbench)
 *   - Machines / hosts (jump to Machines or activate a host)
 *   - Registered palette actions from `palette-registry.ts` (views, Agents, Settings, actions)
 * Never lets upstream's sample `commandGroups` ("Write an email", Gmail, ...) appear.
 */
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { paneLink } from "@/lib/client/back-layers";
import { hostLabelOf, hosts, useHosts, type HostSession } from "@/lib/client/hosts";
import { listPaletteActions, subscribePalette, type PaletteGroup } from "@/lib/client/palette-registry";
import { paneLabel } from "@/lib/client/pane-label";
import { useT, type MessageKey } from "@/lib/i18n";
import { paneName } from "@/ui/explorer/labels";
import {
  CommandLineIcon,
  ComputerIcon,
  Icon,
  type ShellCommandGroup,
} from "@/screens/app-shell";
import { useMachineSources } from "@/ui/explorer/useMachineSources";
import { afterLayerClosed } from "./after-layer";

const GROUP_LABEL: Readonly<Record<PaletteGroup, MessageKey>> = {
  go: "shell.groupGo",
  pane: "palette.panes",
  agents: "view.agents",
  machines: "view.machines",
  settings: "palette.settings",
  app: "palette.actions",
};

export interface ShellCommandsResult {
  readonly groups: ShellCommandGroup[];
  readonly run: (commandId: string) => void;
}

export function useShellCommands(open: boolean): ShellCommandsResult {
  const { t } = useT();
  const router = useRouter();
  const fleet = useHosts();
  const sources = useMachineSources();
  const [version, setVersion] = useState(0);
  useEffect(() => subscribePalette(() => setVersion((n) => n + 1)), []);

  return useMemo(() => {
    const runners = new Map<string, () => void>();
    const groups: ShellCommandGroup[] = [];

    // 1. Live panes across all connected hosts.
    const paneCommands = fleet.hosts.flatMap((host: HostSession) => {
      const state = host.getState();
      const hostName = hostLabelOf(host, t("explorer4.localHost"));
      return state.terminals.map((terminal) => {
        const id = `pane:${host.id}:${terminal.key}`;
        const meta = state.metaByKey[terminal.key];
        const label = paneName(paneLabel(terminal, meta), t);
        const space = meta?.workspaceLabel ?? "";
        const hint = space ? `${hostName} › ${space}` : hostName;
        runners.set(id, () => {
          if (hosts.active.id !== host.id) hosts.setActive(host.id);
          host.select(terminal.key);
          router.push(`/w${paneLink({ host: host.id, key: terminal.key })}`);
        });
        return {
          id,
          label,
          hint,
          keywords: `${terminal.id} ${terminal.cwd ?? ""} ${terminal.status?.app ?? ""} ${hostName} ${space}`,
          icon: <Icon icon={CommandLineIcon} size={15} />,
        };
      });
    });
    if (paneCommands.length > 0) {
      groups.push({ id: "panes", label: t("palette.panes"), commands: paneCommands });
    }

    // 2. Machines / hosts.
    const hostCommands = sources.nodes.map((node) => {
      const id = `host:${node.id}`;
      const label = node.name || t("explorer4.localHost");
      const hint = node.transport === "local" ? t("shell.local") : t(node.state === "online" ? "explorer4.state.online" : "status.offline");
      runners.set(id, () => router.push("/machines"));
      return {
        id,
        label,
        hint,
        keywords: `${node.address ?? ""} ${node.state}`,
        icon: <Icon icon={ComputerIcon} size={15} />,
      };
    });
    if (hostCommands.length > 0) {
      groups.push({ id: "hosts", label: t("shell.hostsGroup"), commands: hostCommands });
    }

    // 3. Registered shell / agents / settings actions.
    const actions = open ? listPaletteActions() : listPaletteActions();
    const order: PaletteGroup[] = [];
    for (const action of actions) if (!order.includes(action.group)) order.push(action.group);
    for (const group of order) {
      const items = actions.filter((action) => action.group === group);
      if (items.length === 0) continue;
      groups.push({
        id: group,
        label: t(GROUP_LABEL[group]),
        commands: items.map((action) => {
          runners.set(action.id, action.run);
          return {
            id: action.id,
            label: t(action.labelKey),
            hint: action.hint,
            keywords: [...(action.keywords ?? [])].join(" "),
          };
        }),
      });
    }

    return {
      groups,
      run: (commandId: string) => {
        const fn = runners.get(commandId);
        if (fn) afterLayerClosed(fn);
      },
    };
  }, [open, version, fleet.hosts, sources.nodes, t, router]);
}
