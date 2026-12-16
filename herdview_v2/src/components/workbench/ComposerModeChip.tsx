"use client";

/*
 * learn-01: the mode chip at the chat view's field's left edge — the phone composer's pattern (`WorkbenchComposer.tsx`
 * mode switch, `inlineMode`) as a kit dropdown of three radio items, so the 36 px phone row keeps its width. The sheet
 * keeps its `ModeButtons`; both call `chat.setMode` and read the same table. Base: button, dropdown-menu. Kit: none.
 */
import { Button } from "@tavrix/components/button";
import { DropdownMenu, type DropdownMenuItem } from "@tavrix/components/dropdown-menu";
import { useMemo } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useT } from "@/lib/i18n";
import { CHAT_MODE_ORDER, chatModeLabel } from "./ChatDraftField";
import type { ChatState } from "./use-chat-state";

export function ComposerModeChip({ chat, native, agentName, compact, className }: {
  chat: ChatState;
  /** Agent mode exists only on the `tui` backend. */
  native: boolean;
  agentName: string | undefined;
  /** The phone row: the chip says "Agent", the menu still names the agent. */
  compact?: boolean;
  className?: string;
}) {
  const { t } = useT();
  const { mode, setMode } = chat;
  const items = useMemo<DropdownMenuItem[]>(() => CHAT_MODE_ORDER.map((value) => ({
    label: chatModeLabel(t, value, agentName),
    checked: mode === value,
    type: "radio",
    disabled: value === "agent" && !native,
    onSelect: () => setMode(value),
  })), [t, agentName, mode, setMode, native]);
  return (
    <DropdownMenu
      items={items} align="start" aria-label={t("composer.deliveryMode")}
      trigger={({ toggle, triggerProps }) => (
        <Button
          {...triggerProps} type="button" size="sm" variant="secondary" className={className}
          data-testid={TESTID.workbench.sendMode} data-mode={mode} title={t("composer.deliveryMode")}
          onClick={() => toggle()}
        >
          {chatModeLabel(t, mode, agentName, compact)}
        </Button>
      )}
    />
  );
}
