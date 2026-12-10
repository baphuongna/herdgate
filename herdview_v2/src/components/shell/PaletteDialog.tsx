"use client";

/*
 * Command palette (ticket 11, matrix `palette`). Base: `command-menu` inside base `dialog`. The list is NOT written
 * here: it is `listPaletteActions()` from lib/client/palette-registry.ts, so tickets 08 and 09 add their groups by
 * registering, and this file never changes when they do. Ranking of a typed query stays the base's own filter; the
 * registry only supplies actions and hides those whose `when()` is false.
 */
import CommandMenu from "@tavrix/components/command-menu";
import { Dialog } from "@tavrix/components/dialog";
import { useEffect, useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useBackLayer } from "@/lib/client/back-layers";
import { afterLayerClosed } from "./after-layer";
import { listPaletteActions, subscribePalette, type PaletteAction, type PaletteGroup } from "@/lib/client/palette-registry";
import { useT, type MessageKey } from "@/lib/i18n";

const GROUP_LABEL: Readonly<Record<PaletteGroup, MessageKey>> = {
  go: "shell.groupGo",
  pane: "palette.panes",
  agents: "view.agents",
  machines: "view.machines",
  settings: "palette.settings",
  app: "palette.actions",
};

export function PaletteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT();
  // Danh sách đổi khi một ticket đăng ký thêm nguồn: đọc lại qua subscribePalette, không poll.
  const [version, setVersion] = useState(0);
  useEffect(() => subscribePalette(() => setVersion((n) => n + 1)), []);
  useBackLayer(open, onClose);

  const { groups, byId } = useMemo(() => {
    const actions = open ? listPaletteActions() : [];
    const map = new Map<string, PaletteAction>(actions.map((action) => [action.id, action]));
    const order: PaletteGroup[] = [];
    for (const action of actions) if (!order.includes(action.group)) order.push(action.group);
    return {
      byId: map,
      groups: order.map((group) => ({
        id: group,
        label: t(GROUP_LABEL[group]),
        commands: actions.filter((action) => action.group === group).map((action) => ({
          id: action.id, label: t(action.labelKey), hint: action.hint, keywords: [...(action.keywords ?? [])].join(" "),
        })),
      })),
    };
  }, [open, version, t]);

  const run = (commandId: string): void => {
    const action = byId.get(commandId);
    onClose();
    // Đóng trước: một hành động mở hộp thoại khác không được tranh focus với hộp thoại này.
    if (action) afterLayerClosed(action.run);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }} title={t("palette.commands")} size="md" closeLabel={t("palette.close")} data-testid={TESTID.shell.palette}>
      <CommandMenu groups={groups as never} placeholder={t("shell.palettePlaceholder")} onRun={run} onClose={onClose} autoFocus className="" />
    </Dialog>
  );
}
