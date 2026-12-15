"use client";

/*
 * learn-10: what Settings › Machines draws — the machine list, or one machine's page (ticket step 1 and step 2).
 *
 * One component decides between them, so the section that mounts it (`components/settings/MachinesKeysRepliesSections.tsx`)
 * stays a table of groups with no routing in it, and the machine sources are read once for both shapes.
 *
 * An id no machine in the fleet carries falls back to the list, with no error: an old link, or a device this browser has
 * forgotten, is not a dead end (`parseDeepLink` cannot know the fleet; this is where the fleet answers).
 */
import { Group } from "@/components/settings/settings-ui.tsx";
import { useT } from "@/lib/i18n";
import { useMachineSources } from "@/ui/explorer/useMachineSources";
import { MachineList } from "./machine-list.tsx";
import { MachinePage } from "./machine-page.tsx";
import { machineNodeOf } from "@/lib/client/machine-page";
import { useMachineRoute } from "./machine-route.tsx";

export function MachineSettingsSection() {
  const { t } = useT();
  const { machine, open, goTo } = useMachineRoute();
  const sources = useMachineSources();
  const node = machineNodeOf(sources.nodes, machine);

  if (!node) {
    return (
      <Group title={t("set4.machines.list")} hint={t("set4.machines.listHint")}>
        <MachineList nodes={sources.nodes} onOpen={open} />
      </Group>
    );
  }
  const live = sources.hosts.find((item) => item.host.id === node.hostId) ?? null;
  return <MachinePage node={node} live={live} onBack={() => open(null)} onSection={goTo} />;
}
