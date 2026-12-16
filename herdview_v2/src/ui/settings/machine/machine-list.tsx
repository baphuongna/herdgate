"use client";

/*
 * learn-10: the Machines section's rows, as the tree draws them and as the page opens them (04-spec §5; Paseo's
 * list + detail, `paseo/docs/design.md:177-182`).
 *
 * One row per machine the tree knows — the Herdr hosts, the herdr-core machines on them, and the hosts this browser has
 * saved but not opened — because that is the set the mute list names and the set the Explorer lists: two lists that
 * disagreed would make "the machine" mean two things. Each row carries the tree's node id in `data-machine-id`, and the
 * chevron is the navigation cue the ticket asks for (Paseo §12: a chevron means "there is a page behind this").
 *
 * Kit: `badge` for the state, `button`-shaped rows built from the same surface card `Group` draws in
 * `components/settings/settings-ui.tsx` (K4: no new card shape), Hugeicons chevron through `Icon`.
 */
import { ArrowRight01Icon, Icon } from "@/screens/app-shell";
import { TESTID } from "../../../../scripts/testids.ts";
import type { MachineNode } from "@/lib/client/explorer-model";
import { useT } from "@/lib/i18n";
import { STATE_WORD, machineShortLabel } from "@/ui/explorer/labels";

export interface MachineListProps {
  readonly nodes: readonly MachineNode[];
  readonly onOpen: (id: string) => void;
}

export function MachineList({ nodes, onOpen }: MachineListProps) {
  const { t } = useT();
  return (
    <ul data-testid={TESTID.settings.machines} className="divide-y divide-(--aui-border)">
      {nodes.map((node) => (
        <li key={node.id}>
          <button
            type="button"
            data-testid={TESTID.settings.machineRow}
            data-machine-id={node.id}
            data-state={node.state}
            onClick={() => onOpen(node.id)}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm transition-colors hover:bg-(--aui-subtle) focus-visible:outline-2 focus-visible:outline-(--aui-focus) pointer-coarse:min-h-11"
          >
            <span className="min-w-0 flex-1 truncate font-medium text-(--aui-ink)">{machineShortLabel(node, t)}</span>
            <span className="shrink-0 text-(length:--aui-text-12) text-(--aui-text)">{t(STATE_WORD[node.state])}</span>
            <Icon icon={ArrowRight01Icon} size={14} />
          </button>
        </li>
      ))}
    </ul>
  );
}
