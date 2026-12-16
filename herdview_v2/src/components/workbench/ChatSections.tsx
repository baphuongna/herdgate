"use client";

/*
 * The chat sheet's sections (split out of `ChatSheet.tsx`, markup and test ids unchanged): Outcome, Composer, Replies,
 * Roles and @ mention, Peek, New session, Agent manifests. Each is a small component over the one `ChatState`; every
 * insert goes into the draft and never sends. learn-01: the draft field is the shared `ChatDraftField` (the composer
 * mode table decides font, growth and the Enter rule). Base: button, text-area. Kit: none.
 */
import { Button } from "@tavrix/components/button";
import type { ReactNode, RefObject } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { composerModePresentation, type ComposerModeContext } from "@/lib/client/composer-mode";
import { insertIntoDraft, readQuickReplies } from "@/lib/client/s7-prefs";
import { useT } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { AttachButton, DictationButton, MentionSection, OutcomeRow, RolesSection, useQueuedCount } from "./ComposerExtras";
import { CHAT_MODE_ORDER, ChatDraftField, chatModeLabel, useComposerModeContext } from "./ChatDraftField";
import type { ChatState } from "./use-chat-state";

const sectionClass = "grid gap-1.5 border-b border-(--aui-border) pb-3 last:border-0";
const headingClass = "m-0 text-xs font-medium text-(--aui-muted)";

/** One titled block of the sheet: the heading is also its accessible name. */
export function SheetSection({ testId, title, children }: { testId: string; title: string; children: ReactNode }) {
  return (
    <section className={sectionClass} data-testid={testId} aria-label={title}>
      <h3 className={headingClass}>{title}</h3>
      {children}
    </section>
  );
}

export function OutcomeSection({ terminal, live }: { terminal: Terminal; live: boolean }) {
  const { t } = useT();
  return (
    <SheetSection testId="workbench-outcome" title={t("status.workbench")}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <OutcomeRow terminal={terminal} />
        <span className="text-(--aui-muted)">{live ? t("pane.liveHerdr") : t("pane.opening")}</span>
      </div>
    </SheetSection>
  );
}

function ModeButtons({ chat, native, agentName }: { chat: ChatState; native: boolean; agentName: string | undefined }) {
  const { t } = useT();
  return (
    <div role="group" aria-label={t("composer.deliveryMode")} className="flex flex-wrap gap-1">
      {CHAT_MODE_ORDER.map((value) => (
        <Button
          key={value} type="button" size="sm" variant={chat.mode === value ? "primary" : "secondary"}
          aria-pressed={chat.mode === value} disabled={value === "agent" && !native}
          data-testid={TESTID.workbench.composerMode} data-mode={value} onClick={() => chat.setMode(value)}
        >
          {chatModeLabel(t, value, agentName)}
        </Button>
      ))}
    </div>
  );
}

function ComposerTools({ chat, terminal }: { chat: ChatState; terminal: Terminal }) {
  const { t } = useT();
  const queued = useQueuedCount();
  const { secret, blockedReason, draft } = chat;
  const insert = (text: string): void => chat.setDraft(insertIntoDraft(draft, text));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button" size="sm" variant="secondary" aria-pressed={secret} disabled={blockedReason !== null}
        title={secret ? t("composer.unmaskTip") : t("composer.maskTip")} data-testid={TESTID.workbench.secretToggle}
        onClick={() => chat.setSecret(!secret)}
      >
        {secret ? t("composer.secretOn") : t("composer.secretOff")}
      </Button>
      <DictationButton scope={chat.state.hello?.scope ?? null} disabled={blockedReason !== null} onInsert={insert} />
      <AttachButton terminal={terminal} onInsert={insert} />
      {queued > 0 && <span role="status" data-testid={TESTID.workbench.queued} className="text-xs text-(--aui-muted)">{t("composer.queued", { n: queued })}</span>}
    </div>
  );
}

function SendRow({ chat, ctx }: { chat: ChatState; ctx: ComposerModeContext }) {
  const { t } = useT();
  const presentation = composerModePresentation(chat.mode, ctx);
  const cannotSend = chat.busy || chat.blockedReason !== null || !chat.draft.trim();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" disabled={cannotSend} data-testid={TESTID.workbench.composerSend} onClick={() => void chat.send(true)}>
        {t(presentation.sendLabelKey)}
      </Button>
      {presentation.showPasteOnly && (
        <Button
          type="button" size="sm" variant="secondary" disabled={cannotSend} title={t("composer.pasteOnlyTip")}
          data-testid={TESTID.workbench.composerPaste} onClick={() => void chat.send(false)}
        >
          {t("composer.pasteOnly")}
        </Button>
      )}
      <span aria-live="polite" data-sent={chat.sent} className="text-xs text-(--aui-muted)">{chat.blockedReason}</span>
    </div>
  );
}

export function ComposerSection({ chat, terminal, meta, field }: {
  chat: ChatState; terminal: Terminal; meta: TerminalMeta | undefined; field: RefObject<HTMLTextAreaElement | null>;
}) {
  const { t } = useT();
  const native = terminal.backend === "tui";
  const ctx = useComposerModeContext(native);
  return (
    <section className={sectionClass} data-testid={TESTID.workbench.composer} aria-label={t("composer.region")}>
      <h3 className={headingClass}>{t("composer.controls")}</h3>
      <ModeButtons chat={chat} native={native} agentName={meta?.agentName} />
      <ChatDraftField chat={chat} paneName={meta?.name ?? terminal.label} paneKey={terminal.key} field={field} ctx={ctx} testId={TESTID.workbench.composerDraft} />
      <ComposerTools chat={chat} terminal={terminal} />
      <SendRow chat={chat} ctx={ctx} />
      {chat.error && <p role="alert" className="m-0 text-xs text-(--aui-danger)">{chat.error}</p>}
    </section>
  );
}

export function RepliesSection({ chat, field }: { chat: ChatState; field: RefObject<HTMLTextAreaElement | null> }) {
  const { t } = useT();
  return (
    <SheetSection testId="workbench-replies" title={t("replies")}>
      <div className="flex flex-wrap gap-1">
        {readQuickReplies().map((reply) => (
          <Button
            key={reply} type="button" size="sm" variant="secondary"
            onClick={() => { chat.setDraft(insertIntoDraft(chat.draft, reply)); field.current?.focus(); }}
          >
            {reply}
          </Button>
        ))}
      </div>
    </SheetSection>
  );
}

/** Roles (herdr-core templates) and the `@` file mention: both only fill the draft. */
export function ExtrasSection({ chat, terminal, field }: { chat: ChatState; terminal: Terminal; field: RefObject<HTMLTextAreaElement | null> }) {
  const { t } = useT();
  const insert = (text: string): void => { chat.setDraft(insertIntoDraft(chat.draft, text)); field.current?.focus(); };
  return (
    <SheetSection testId="workbench-roles-section" title={t("cx.rolesSection")}>
      <RolesSection onInsert={insert} />
      <h3 className={headingClass}>{t("cx.mentionSection")}</h3>
      <MentionSection terminal={terminal} onInsert={insert} />
    </SheetSection>
  );
}

export function PeekSection({ chat, paneName }: { chat: ChatState; paneName: string }) {
  const { t } = useT();
  return (
    <SheetSection testId="workbench-peek" title={t("explorer.peekAt", { id: paneName })}>
      <div><Button type="button" size="sm" variant="secondary" disabled={chat.busy} onClick={() => void chat.readPeek()}>{t("pane.reread")}</Button></div>
      {chat.peek !== null && <pre className="m-0 max-h-40 overflow-auto rounded-(--aui-radius-sm) bg-(--aui-subtle) p-2 text-xs">{chat.peek || t("pane.reading")}</pre>}
    </SheetSection>
  );
}

export function NewSessionSection({ chat }: { chat: ChatState }) {
  const { t } = useT();
  return (
    <SheetSection testId="workbench-new-session" title={t("session.new")}>
      <div>
        <Button type="button" size="sm" variant="secondary" disabled={chat.busy || chat.blockedReason !== null} onClick={() => void chat.newSession()}>
          {t("session.new")}
        </Button>
      </div>
    </SheetSection>
  );
}

export function ManifestsSection({ chat }: { chat: ChatState }) {
  const { t } = useT();
  const { rows, error } = chat.state.agentManifests;
  return (
    <SheetSection testId="workbench-manifests" title={t("agents.title")}>
      <ul className="m-0 grid list-none gap-0.5 p-0 text-xs text-(--aui-text)">
        {rows.length === 0
          ? <li>{error ?? t("pane.lane.unknown")}</li>
          : rows.map((row) => <li key={`${row.agent}:${row.source}`}>{row.agent} · {row.source}</li>)}
      </ul>
    </SheetSection>
  );
}
