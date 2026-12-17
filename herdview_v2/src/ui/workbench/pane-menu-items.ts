/*
 * The pane menu's items for the Workbench (split out of `WorkbenchScreen.tsx` when learn-3 ticket 04 gave the menu
 * its "Open port…" item): the pure `paneMenuItems` over the selected pane, fed with the screen's actions, plus the
 * one question the ports store answers — does this pane own a port? `guard` is the screen's "run, and say the
 * failure once" wrapper (a toast, the app's one call for a failure).
 */
import type { DropdownMenuItem } from "@tavrix/components/dropdown-menu";
import { toast } from "@/components/kit";
import { paneMenuItems } from "@/components/workbench/pane-menu";
import type { HostSession } from "@/lib/client/hosts";
import type { MessageKey } from "@/lib/i18n";
import type { Terminal } from "@/lib/model";
import { useOwnedPort } from "@/ui/machines/useOwnedPort";
import { useT } from "@/lib/i18n";

export async function guard(action: () => Promise<unknown>): Promise<void> {
  try {
    await action();
  } catch (failure) {
    const said = failure instanceof Error ? failure.message : JSON.stringify(failure);
    toast({ tone: "danger", message: said });
  }
}

export interface PaneMenuDeps {
  session: HostSession;
  openTool(tool: "git" | "files"): void;
  selected: Terminal | null;
  zoomed: boolean;
  nextSwapId: string | null;
  openFind(): void;
  openTwoHosts(): void;
  telexOn: boolean;
  canAct: boolean;
  openReading(): void;
  requestRename(terminal: Terminal): void;
  requestClose(terminal: Terminal): void;
  setTelex(on: boolean): void;
}

export function usePaneMenuItems({ session, openTool, selected, zoomed, nextSwapId, openFind, findLabel, openTwoHosts, telexOn, canAct, openReading, requestRename, requestClose, setTelex }: PaneMenuDeps & { findLabel?: MessageKey }): DropdownMenuItem[] | null {
  const { t } = useT();
  const owned = useOwnedPort(session, selected);
  if (!selected) return null;
  return paneMenuItems({
    t, terminal: selected, canAct, zoomed, canSwap: nextSwapId !== null, telexOn,
    ...(owned ? { openPort: owned } : {}),
    split: (direction) => void guard(() => session.splitTuiPane(selected, direction)),
    zoom: () => void guard(() => session.zoomTuiPane(selected.id)),
    swapNext: () => { if (nextSwapId) void guard(() => session.swapTuiPanes(selected.id, nextSwapId)); },
    openFind,
    findLabel,
    openTwoHosts,
    openTool,
    openReading,
    toggleTelex: () => setTelex(!telexOn),
    copyId: () => void guard(() => navigator.clipboard.writeText(selected.id)),
    requestRename: () => requestRename(selected),
    requestClose: () => requestClose(selected),
  });
}
