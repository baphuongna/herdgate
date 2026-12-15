"use client";

/*
 * Explorer (ticket 11): what one row of the tree can do, as a dialog the keyboard reaches (Shift+F10 / the Menu key on
 * the row, or the "Actions" button under the tree). It has two screens: the actions of the row, and for a pane the
 * list of places it can move to. Moving a pane between spaces is therefore a few keys, never a drag; the dialog is
 * opened by the tree that is already open (28ed3b02: the tree is expanded before the first click, so a keyboard user
 * lands on a pane without having to open anything first). Base: dialog, button. Words: i18n only.
 */
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { useEffect, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import type { MoveTarget } from "./explorer-arrange.ts";
import { useT } from "@/lib/i18n";

export interface RowAction {
  id: "open" | "pin" | "hide" | "up" | "down" | "move" | "rename" | "close" | "muteMachine" | "muteSpace" | "machineSettings";
  label: string;
  testid: string;
  danger?: boolean;
  run(): void;
}

export const ACTION_TESTID: Readonly<Record<RowAction["id"], string>> = {
  open: TESTID.explorer.actionOpen,
  pin: TESTID.explorer.actionPin,
  hide: TESTID.explorer.actionHide,
  up: TESTID.explorer.actionUp,
  down: TESTID.explorer.actionDown,
  move: TESTID.explorer.actionMove,
  rename: TESTID.rename.explorerAction,
  close: TESTID.explorer.actionClose,
  muteMachine: TESTID.attention.muteMachine,
  muteSpace: TESTID.attention.muteSpace,
  machineSettings: TESTID.explorer.actionMachineSettings,
};

export interface RowActionsProps {
  /** Heading: the row's own name. Null closes the dialog. */
  title: string | null;
  actions: readonly RowAction[];
  /** The places the pane can go; empty when the row is not a pane. Asked for only when "Move" is picked. */
  targets: readonly MoveTarget[];
  targetLabel(target: MoveTarget): string;
  onMove(target: MoveTarget): void;
  onClose(): void;
}

export function RowActions({ title, actions, targets, targetLabel, onMove, onClose }: RowActionsProps) {
  const { t } = useT();
  const [moving, setMoving] = useState(false);
  // Mở lại cho một hàng khác thì bắt đầu từ danh sách hành động, không từ màn "chuyển tới".
  useEffect(() => { setMoving(false); }, [title]);
  const open = title !== null;
  const shown = actions.map((action) => (action.id === "move" ? { ...action, run: () => setMoving(true) } : action));

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      title={moving ? t("explorer.moveToTabGroup") : (title ?? "")}
      size="sm"
      closeLabel={t("common.close")}
      data-testid={moving ? TESTID.explorer.moveDialog : TESTID.explorer.actions}
    >
      {moving ? (
        <ul className="flex max-h-[50dvh] flex-col gap-1 overflow-auto">
          {targets.length === 0 ? <li className="text-sm text-(--aui-muted)">{t("explorer.moveBesideEmpty")}</li> : null}
          {targets.map((target) => (
            <li key={target.kind === "tab" ? `t:${target.tabId}` : `n:${target.workspaceId}`}>
              <Button variant="ghost" size="sm" className="w-full justify-start pointer-coarse:min-h-11" data-testid={TESTID.explorer.moveTarget} onClick={() => onMove(target)}>
                {targetLabel(target)}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="flex flex-col gap-1">
          {shown.length === 0 ? <li className="text-sm text-(--aui-muted)">{t("shell.explorer.noActions")}</li> : null}
          {shown.map((action) => (
            <li key={action.id}>
              <Button
                variant={action.danger ? "destructive" : "ghost"}
                size="sm"
                className="w-full justify-start pointer-coarse:min-h-11"
                data-testid={action.testid}
                onClick={action.run}
              >
                {action.label}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
