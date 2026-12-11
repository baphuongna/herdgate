"use client";

/*
 * The chat row, the chat sheet and the composer (ticket 07, job 6; v1 `chat/ChatDock.tsx` + `TerminalComposer.tsx`).
 * UX3 kept: closed, the whole dock is ONE row (the pane's reported state + "Open session"); open, a base `dialog`
 * (native `showModal`: top layer, inert page, contained Tab, Esc and backdrop close, a bottom sheet under 560 px)
 * carries the duties as sections: Outcome, Replies (quick replies insert into the draft, never send), Composer,
 * Peek (what the pane shows now, `pane.read`/`terminal.read`), Session (new session), Agent manifests. Mod+J toggles.
 * The composer sends through `session.sendPromptOrText` (the lib owns ordering and the 32 KiB cap) in three modes:
 *   shell text  -> the line plus Enter;  agent prompt -> `agent.prompt` (tui only);  key -> `session.sendKeys`.
 * "Paste without Enter" (`submit:false`, tui) appends no Enter, by construction: the lib is told not to. A read
 * scope or an unsynced session disables sending and says why (`composer.readOnly`, `composer.paused`).
 * This file is only the row and the dialog; the state is `use-chat-state.ts`, the sections are `ChatSections.tsx`, and the
 * composer extras (dictation, attach upload, roles, @ file mention, outcome row, queue badge) are `ComposerExtras.tsx`.
 * Base: dialog. Kit: none.
 */
import { Dialog } from "@tavrix/components/dialog";
import { useCallback, useRef, useState, type RefObject } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { knownState, outcomeWordKeyOf } from "@/lib/client/s7-prefs";
import { useT } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { ComposerSection, ExtrasSection, ManifestsSection, NewSessionSection, OutcomeSection, PeekSection, RepliesSection } from "./ChatSections";
import { useChatShortcut, useChatState } from "./use-chat-state";

export interface ChatSheetProps {
  terminal: Terminal;
  meta?: TerminalMeta;
  /** The live stream is up: input is only sent into a pane that is attached. */
  live: boolean;
}

/** The closed dock: ONE row with the pane's reported state and "Open session". */
function ChatRow({ terminal, open, onOpen, trigger }: {
  terminal: Terminal; open: boolean; onOpen(): void; trigger: RefObject<HTMLButtonElement | null>;
}) {
  const { t } = useT();
  const paneState = knownState(terminal.status?.state ?? null);
  return (
    <button
      ref={trigger}
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-keyshortcuts="Meta+J Control+J"
      title={t("dockOpen")}
      onClick={onOpen}
      className="flex h-7 w-full items-center gap-2 px-3 text-xs text-(--aui-muted) hover:bg-(--aui-subtle) focus-visible:outline-2 focus-visible:outline-(--aui-focus)"
    >
      {paneState !== null && <span data-state={paneState}>{t(outcomeWordKeyOf(terminal.status?.state))}</span>}
      <span className="ml-auto text-(--aui-ink)">{t("session.open")}</span>
      <span aria-hidden="true">⌃J</span>
    </button>
  );
}

export function ChatSheet({ terminal, meta, live }: ChatSheetProps) {
  const { t } = useT();
  const chat = useChatState(terminal);
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const paneName = meta?.name ?? terminal.label;
  useChatShortcut(useCallback(() => setOpen((value) => !value), []));

  return (
    <section aria-label={t("dockTitle", { pane: paneName })} data-testid={TESTID.workbench.chatRow} className="shrink-0 border-t border-(--aui-border)">
      <ChatRow terminal={terminal} open={open} onOpen={() => setOpen(true)} trigger={trigger} />
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) trigger.current?.focus({ preventScroll: true });
        }}
        title={t("dockTitle", { pane: paneName })}
        size="md"
        closeButton
        closeLabel={t("dockClose")}
        closeOnBackdrop
        initialFocus={field}
        data-testid={TESTID.workbench.chatSheet}
      >
        <div className="grid gap-3">
          <OutcomeSection terminal={terminal} live={live} />
          <ComposerSection chat={chat} terminal={terminal} meta={meta} field={field} />
          <RepliesSection chat={chat} field={field} />
          <ExtrasSection chat={chat} terminal={terminal} field={field} />
          <PeekSection chat={chat} paneName={paneName} />
          <NewSessionSection chat={chat} />
          <ManifestsSection chat={chat} />
        </div>
      </Dialog>
    </section>
  );
}
