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
 * Composer extras live in ./ComposerExtras (dictation, attach upload, roles, @ file mention, outcome row, queue badge)
 * and the secret mask (B15) is here; every one writes into the draft and never sends.
 * Base: dialog, button, text-area, badge. Kit: none.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { TextArea } from "@tavrix/components/text-area";
import { useEffect, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useHost, useSession } from "@/lib/client/hosts";
import { keyForLabel, KEY_SPECS } from "@/lib/client/keys";
import { insertIntoDraft, knownState, outcomeWordKeyOf, peekReadParams, readQuickReplies } from "@/lib/client/s7-prefs";
import { useT } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { AttachButton, DictationButton, MentionSection, OutcomeRow, RolesSection, useQueuedCount } from "./ComposerExtras";

type Mode = "shell" | "agent" | "key";

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const PEEK_LINES = 40;

export interface ChatSheetProps {
  terminal: Terminal;
  meta?: TerminalMeta;
  /** The live stream is up: input is only sent into a pane that is attached. */
  live: boolean;
}

export function ChatSheet({ terminal, meta, live }: ChatSheetProps) {
  const { t } = useT();
  const session = useHost();
  const state = useSession();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("shell");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  const [sent, setSent] = useState(0);
  const [secret, setSecret] = useState(false);
  const queued = useQueuedCount();
  const field = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const key = terminal.key;
  const native = terminal.backend === "tui";
  const draft = drafts[key] ?? "";
  const readOnly = state.hello?.scope !== undefined && state.hello.scope !== "act";
  const synced = state.status === "online" && state.syncStatus === "ready";
  const blockedReason = readOnly ? t("composer.readOnly") : !synced ? t("composer.paused") : null;
  const paneState = knownState(terminal.status?.state ?? null);
  const paneName = meta?.name ?? terminal.label;

  // Mod+J toggles the sheet, never from inside the terminal's own keys (v1 UX3).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "j") return;
      if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229) return;
      if (event.target instanceof Element && event.target.closest(".xterm")) return;
      event.preventDefault();
      setOpen((value) => !value);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // A pane switch starts a clean peek and a clean error; each pane keeps its own draft.
  useEffect(() => { setPeek(null); setError(null); }, [key]);

  const setDraft = (value: string): void => setDrafts((current) => ({ ...current, [key]: value }));
  const run = async (action: () => Promise<void>): Promise<void> => {
    if (busy || blockedReason) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      setSent((count) => count + 1);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };

  const send = (submit: boolean): Promise<void> => run(async () => {
    if (mode === "key") {
      const keys = draft.trim().split(/\s+/).flatMap((label) => keyForLabel(label) ?? [label]);
      if (keys.length === 0) return;
      await session.sendKeys(terminal, keys);
      setDraft("");
      return;
    }
    const text = draft.replace(/\n+$/, "");
    if (!text) return;
    await session.sendPromptOrText(terminal, text, { asAgentPrompt: mode === "agent", submit });
    setDraft("");
    setSecret(false); // B15: a secret is not kept as a draft once it left, and the mask does not outlive it
  });

  const readPeek = (): Promise<void> => run(async () => {
    const { method, params } = peekReadParams(terminal.backend, terminal.id, PEEK_LINES);
    const result = await session.rpc(terminal.backend, method, params);
    const text = typeof (result as { text?: unknown } | null)?.text === "string" ? (result as { text: string }).text : "";
    setPeek(text);
  });

  const newSession = (): Promise<void> => run(async () => {
    await session.createHcTerminal({});
  });

  const sectionClass = "grid gap-1.5 border-b border-(--aui-border) pb-3 last:border-0";
  const headingClass = "m-0 text-xs font-medium text-(--aui-muted)";

  return (
    <section aria-label={t("dockTitle", { pane: paneName })} data-testid={TESTID.workbench.chatRow} className="shrink-0 border-t border-(--aui-border)">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-keyshortcuts="Meta+J Control+J"
        title={t("dockOpen")}
        onClick={() => setOpen(true)}
        className="flex h-7 w-full items-center gap-2 px-3 text-xs text-(--aui-muted) hover:bg-(--aui-subtle) focus-visible:outline-2 focus-visible:outline-(--aui-focus)"
      >
        {paneState !== null && <span data-state={paneState}>{t(outcomeWordKeyOf(terminal.status?.state))}</span>}
        <span className="ml-auto text-(--aui-ink)">{t("session.open")}</span>
        <span aria-hidden="true">⌃J</span>
      </button>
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
          <section className={sectionClass} data-testid="workbench-outcome" aria-label={t("status.workbench")}>
            <h3 className={headingClass}>{t("status.workbench")}</h3>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <OutcomeRow terminal={terminal} />
              <span className="text-(--aui-muted)">{live ? t("pane.liveHerdr") : t("pane.opening")}</span>
            </div>
          </section>

          <section className={sectionClass} data-testid={TESTID.workbench.composer} aria-label={t("composer.region")}>
            <h3 className={headingClass}>{t("composer.controls")}</h3>
            <div role="group" aria-label={t("composer.deliveryMode")} className="flex flex-wrap gap-1">
              {(["shell", "agent", "key"] as const).map((value) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={mode === value ? "primary" : "secondary"}
                  aria-pressed={mode === value}
                  disabled={value === "agent" && !native}
                  data-testid={TESTID.workbench.composerMode}
                  data-mode={value}
                  onClick={() => setMode(value)}
                >
                  {value === "shell" ? t("composer.shellText") : value === "agent" ? t("composer.agentMode", { name: meta?.agentName ?? t("composer.agentFallback") }) : t("composer.keyboard")}
                </Button>
              ))}
            </div>
            <div className="relative" data-on={secret || undefined}>
              <TextArea
                ref={field}
                aria-label={t("composer.terminalInput")}
                placeholder={secret ? t("composer.secretPlaceholder") : mode === "key" ? Object.keys(KEY_SPECS).slice(0, 4).join(" ") : t("composer.write", { pane: paneName })}
                value={draft}
                minRows={2}
                maxRows={8}
                maxLength={32 * 1024}
                style={secret ? { color: "transparent", caretColor: "var(--aui-ink)" } : undefined}
                autoComplete={secret ? "off" : undefined}
                spellCheck={mode === "agent" && !secret}
                data-testid={TESTID.workbench.composerDraft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
                  event.preventDefault();
                  void send(true);
                }}
              />
              {secret && draft && (
                <span aria-hidden="true" data-testid={TESTID.workbench.secretMask} className="pointer-events-none absolute inset-0 flex items-start overflow-hidden whitespace-nowrap px-3 py-2 font-mono text-sm text-(--aui-ink)">
                  {"•".repeat(Math.min(draft.length, 120))}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="secondary" aria-pressed={secret} disabled={blockedReason !== null}
                title={secret ? t("composer.unmaskTip") : t("composer.maskTip")} data-testid={TESTID.workbench.secretToggle}
                onClick={() => setSecret((on) => !on)}>
                {secret ? t("composer.secretOn") : t("composer.secretOff")}
              </Button>
              <DictationButton scope={state.hello?.scope ?? null} disabled={blockedReason !== null} onInsert={(text) => setDraft(insertIntoDraft(draft, text))} />
              <AttachButton terminal={terminal} onInsert={(text) => setDraft(insertIntoDraft(draft, text))} />
              {queued > 0 && <span role="status" data-testid={TESTID.workbench.queued} className="text-xs text-(--aui-muted)">{t("composer.queued", { n: queued })}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" disabled={busy || blockedReason !== null || !draft.trim()} data-testid={TESTID.workbench.composerSend} onClick={() => void send(true)}>
                {mode === "agent" ? t("composer.sendPrompt") : t("composer.send")}
              </Button>
              {native && mode === "shell" && (
                <Button type="button" size="sm" variant="secondary" disabled={busy || blockedReason !== null || !draft.trim()} title={t("composer.pasteOnlyTip")} data-testid={TESTID.workbench.composerPaste} onClick={() => void send(false)}>
                  {t("composer.pasteOnly")}
                </Button>
              )}
              <span aria-live="polite" data-sent={sent} className="text-xs text-(--aui-muted)">{blockedReason}</span>
            </div>
            {error && <p role="alert" className="m-0 text-xs text-(--aui-danger)">{error}</p>}
          </section>

          <section className={sectionClass} data-testid="workbench-replies" aria-label={t("replies")}>
            <h3 className={headingClass}>{t("replies")}</h3>
            <div className="flex flex-wrap gap-1">
              {readQuickReplies().map((reply) => (
                <Button key={reply} type="button" size="sm" variant="secondary" onClick={() => { setDraft(insertIntoDraft(draft, reply)); field.current?.focus(); }}>
                  {reply}
                </Button>
              ))}
            </div>
          </section>

          <section className={sectionClass} data-testid="workbench-roles-section" aria-label="Roles and commands">
            <h3 className={headingClass}>Roles and commands</h3>
            <RolesSection onInsert={(text) => { setDraft(insertIntoDraft(draft, text)); field.current?.focus(); }} />
            <h3 className={headingClass}>File mention (@)</h3>
            <MentionSection terminal={terminal} onInsert={(text) => { setDraft(insertIntoDraft(draft, text)); field.current?.focus(); }} />
          </section>

          <section className={sectionClass} data-testid="workbench-peek" aria-label={t("explorer.peekAt", { id: paneName })}>
            <h3 className={headingClass}>{t("explorer.peekAt", { id: paneName })}</h3>
            <div><Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void readPeek()}>{t("pane.reread")}</Button></div>
            {peek !== null && <pre className="m-0 max-h-40 overflow-auto rounded-(--aui-radius-sm) bg-(--aui-subtle) p-2 text-xs">{peek || t("pane.reading")}</pre>}
          </section>

          <section className={sectionClass} data-testid="workbench-new-session" aria-label={t("session.new")}>
            <h3 className={headingClass}>{t("session.new")}</h3>
            <div><Button type="button" size="sm" variant="secondary" disabled={busy || blockedReason !== null} onClick={() => void newSession()}>{t("session.new")}</Button></div>
          </section>

          <section className={sectionClass} data-testid="workbench-manifests" aria-label={t("agents.title")}>
            <h3 className={headingClass}>{t("agents.title")}</h3>
            <ul className="m-0 grid list-none gap-0.5 p-0 text-xs text-(--aui-text)">
              {state.agentManifests.rows.length === 0
                ? <li>{state.agentManifests.error ?? t("pane.lane.unknown")}</li>
                : state.agentManifests.rows.map((row) => <li key={`${row.agent}:${row.source}`}>{row.agent} · {row.source}</li>)}
            </ul>
          </section>
        </div>
      </Dialog>
    </section>
  );
}
