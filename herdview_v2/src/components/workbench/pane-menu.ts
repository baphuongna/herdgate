/*
 * The pane menu's items (split out of `WorkbenchScreen.tsx`): a pure list over the selected pane. A row that Herdr cannot do
 * for this pane (split / zoom are native-tui only, rename and close need the act scope) is disabled here, never hidden.
 * Rename only opens the rename dialog (`RenameDialog.tsx`); the write is the dialog's.
 */
import type { DropdownMenuItem } from "@tavrix/components/dropdown-menu";
import type { PaneTool } from "@/lib/client/pane-tabs";
import type { MessageKey } from "@/lib/i18n";
import type { Terminal } from "@/lib/model";

export interface PaneMenuInput {
  t(key: MessageKey, params?: Record<string, string | number>): string;
  terminal: Terminal;
  canAct: boolean;
  zoomed: boolean;
  canSwap?: boolean;
  telexOn: boolean;
  split(direction: "right" | "down"): void;
  zoom(): void;
  swapNext?(): void;
  openFind?(): void;
  /** learn-05: "Find in chat" while the chat view is shown; the default is the pane's find. */
  findLabel?: MessageKey;
  /** Ticket 21: open a pane of another machine beside this one (a view action; never disabled by scope). */
  openTwoHosts?(): void;
  openPort?: { readonly port: number; readonly url: string }; // learn-3 04: the pane's lowest port, in a new tab
  openTool(tool: PaneTool): void;
  openReading(): void;
  toggleTelex(): void;
  copyId(): void;
  requestRename(): void;
  requestClose(): void;
}

export function paneMenuItems(input: PaneMenuInput): DropdownMenuItem[] {
  const { t, terminal, canAct } = input;
  const noNative = terminal.backend !== "tui" || !canAct;
  const noCwd = !terminal.cwd;
  return [
    { label: t("pane.splitRight"), disabled: noNative, onSelect: () => input.split("right") },
    { label: t("pane.splitDown"), disabled: noNative, onSelect: () => input.split("down") },
    { label: input.zoomed ? t("pane.unzoom") : t("pane.zoom"), disabled: noNative, onSelect: input.zoom },
    ...(input.swapNext ? [{ label: t("pane.swapNext"), disabled: noNative || !input.canSwap, onSelect: input.swapNext }] : []),
    ...(input.openFind ? [{ label: t(input.findLabel ?? "pane.find"), onSelect: input.openFind }] : []),
    ...(input.openTwoHosts ? [{ label: t("split.twoHosts"), onSelect: input.openTwoHosts }] : []),
    { label: t("git.open"), disabled: noCwd, onSelect: () => input.openTool("git") },
    { label: t("files.open"), disabled: noCwd, onSelect: () => input.openTool("files") },
    ...(input.openPort ? [{ label: t("pane.openPort", { port: input.openPort.port }), onSelect: () => { const target = input.openPort; if (target) window.open(target.url, "_blank", "noopener,noreferrer"); } }] : []),
    { label: t("rt.title"), onSelect: input.openReading },
    { label: input.telexOn ? t("pane.telex.on") : t("pane.telex.off"), onSelect: input.toggleTelex },
    { label: t("pane.rename"), disabled: !canAct, onSelect: input.requestRename },
    { label: t("pane.copyId"), onSelect: input.copyId },
    { label: t("pane.close"), danger: true, divider: true, disabled: !canAct, onSelect: input.requestClose },
  ];
}
