"use client";

/*
 * Chat view of the same pane (ticket 01 K11 on sketch a-chat; the real transcript since ticket 18):
 *   - Mounted inside the pane area while TerminalView stays mounted underneath (no remount).
 *   - Shows the conversation as the agent's session file records it (`useTranscript`): user lines, assistant
 *     text, tool calls folded one row each, a waiting question as a card with numbered choices that send
 *     straight into the pane. Lines sent from here are recorded too, so a plain shell keeps a log.
 *   - When the host has no session file for the pane (a plain shell, an SSH machine, a read-only scope) the
 *     view says so and offers Peek screen + Back to Terminal rather than inventing messages.
 *   - learn-01: the composer is the shared `ChatDraftField` over the pane's one `ChatState` (draft kept across
 *     Terminal ⇄ Chat and pane switches, Shell / Agent / Key from the composer mode table, the Send shortcut pref).
 */
import { Button } from "@tavrix/components/button";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { AgentMark, compactAge, paneToneOf } from "@/components/shell/AgentMark";
import { useShellChrome } from "@/components/shell/shell-chrome";
import { agentEntryOf } from "@/lib/client/agent-roster";
import { composerModePresentation } from "@/lib/client/composer-mode";
import { useHost, useSession } from "@/lib/client/hosts";
import type { AnswerOption } from "@/lib/client/prompt-choices";
import { insertIntoDraft, readQuickReplies } from "@/lib/client/s7-prefs";
import { readRunTrace, type Subagent, type SubagentRunEvent } from "@/lib/protocol/subagents";
import { useT } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { Icon, PencilEdit02Icon, File01Icon, CommandLineIcon, MoreHorizontalIcon, Tick02Icon } from "@/screens/app-shell";
import { useSubagents } from "@/ui/agents/useSubagents";
import { earlierRow } from "@/ui/chat/earlier-pages";
import { jumpBehavior, jumpLabel, prefersReducedMotion } from "@/ui/chat/follow-bottom";
import type { OpenFileAt } from "@/ui/chat/prose-blocks";
import { workbenchDock } from "@/lib/client/workbench-dock";
import { shouldFill } from "@/ui/chat/underfilled";
import { useChatDisplay } from "@/ui/chat/use-chat-display";
import { ChatFindBar, useChatFind } from "@/ui/chat/ChatFind";
import { ChatOutline, useOutlineShown } from "@/ui/chat/ChatOutline";
import { groupTurns } from "@/lib/client/chat-display";
import { AttachButton, DictationButton, MentionSection, RolesSection } from "./ComposerExtras";
import { ChatDraftField, useComposerModeContext } from "./ChatDraftField";
import { ComposerModeChip } from "./ComposerModeChip";
import { MessageBubble, useFollowBottom } from "./ChatTranscript";
import { TranscriptList } from "@/ui/chat/TranscriptList";
import type { ChatState } from "./use-chat-state";
import { useTranscript } from "./use-transcript";

/** learn-06: the reader this close to the top of the transcript asks for the page above (Paseo's 96 px). */
const EARLIER_TRIGGER_PX = 96;
import { useWaitingChoices } from "./use-waiting-choices";
import { clearRevealEntry, useRevealRequest } from "@/ui/chat/reveal-request.ts";

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Reads `agents.timeline` once when a pane matches a Herdgate Agents worker; returns folded tool-call events.
 *  The second source (ticket 18): a worker has no session file, so its timeline is the only tool record. */
function usePaneToolEvents(worker: Subagent | null, online: boolean, wanted: boolean): readonly SubagentRunEvent[] {
  const session = useHost();
  const [events, setEvents] = useState<readonly SubagentRunEvent[]>([]);
  const workerId = worker?.id ?? null;
  const requestId = worker?.request?.id ?? null;

  useEffect(() => {
    let active = true;
    if (!online || !workerId || !wanted) { setEvents([]); return () => { active = false; }; }
    const params: Record<string, unknown> = { id: workerId, limit: 40 };
    if (requestId) params["requestId"] = requestId;
    void session.rpc("tui", "agents.timeline", params)
      .then((raw) => {
        if (!active) return;
        const trace = readRunTrace(raw);
        setEvents(trace.page.events.filter((ev) => ev.kind === "tool" || ev.toolName !== null));
      })
      .catch(() => { if (active) setEvents([]); });
    return () => { active = false; };
  }, [session, online, workerId, requestId, wanted]);

  return events;
}

const toolIconFor = (toolName: string | null) => {
  const name = (toolName ?? "").toLowerCase();
  if (/edit|write|update|patch/.test(name)) return PencilEdit02Icon;
  if (/read|file|glob|grep|ls|find/.test(name)) return File01Icon;
  return CommandLineIcon;
};

const formatEventDuration = (ms: number | null): string | null => {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return null;
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
};

export interface SentMessage {
  readonly id: string;
  readonly text: string;
  readonly at: number;
}

interface WorkbenchChatViewProps {
  readonly terminal: Terminal;
  readonly meta?: TerminalMeta;
  readonly paneTitle: string;
  readonly sinceMs?: number;
  readonly chat: ChatState;
  readonly sentMessages: readonly SentMessage[];
  /** A numbered choice's key press, recorded for a pane without a transcript (text sends record themselves). */
  readonly onRecordSent: (text: string) => void;
  readonly onSwitchToTerminal: () => void;
}

export function WorkbenchChatView({
  terminal,
  meta,
  paneTitle,
  sinceMs,
  chat,
  sentMessages,
  onRecordSent,
  onSwitchToTerminal,
  findSignal = 0,
}: WorkbenchChatViewProps & { findSignal?: number }) {
  const { t } = useT();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const chrome = useShellChrome();
  const session = useHost();
  const state = useSession();
  const online = state.status === "online";
  const canAct = session.canAct && online;
  const transcript = useTranscript(terminal, true);
  // Herdgate Agents workers have no session file: their timeline is the one tool record (ticket 18, second source).
  const noFile = transcript.phase === "unavailable" || transcript.phase === "failed" || transcript.phase === "retrying";
  const subagents = useSubagents(online && terminal.backend === "tui" && noFile);
  const matchedWorker = useMemo(
    () => (subagents.load.phase === "ready" ? subagents.load.list.workers.find((w) => w.paneId === terminal.id) ?? null : null),
    [subagents.load, terminal.id],
  );
  const toolEvents = usePaneToolEvents(matchedWorker, online, noFile);
  const [toolsOpen, setToolsOpen] = useState(false);
  const entry = agentEntryOf(terminal, meta);
  const agentName = meta?.agentName;
  const ctx = useComposerModeContext(terminal.backend === "tui");
  const presentation = composerModePresentation(chat.mode, ctx);
  const sending = chat.busy;
  const tone = paneToneOf(terminal.status?.state, terminal.status?.state === "blocked");
  const waiting = terminal.status?.state === "blocked";
  const resolvedChoices = useWaitingChoices(terminal, online);
  const age = compactAge(sinceMs);
  const live = transcript.phase === "ready" && (transcript.entries.length > 0 || sentMessages.length > 0) || toolEvents.length > 0;

  // learn-06: earlier pages sit above the tail; the row at the top says whether more is coming, can be asked for, or is over.
  const allEntries = useMemo(() => [...transcript.earlier.entries, ...transcript.entries], [transcript.earlier.entries, transcript.entries]);
  // learn-03: the pill above the composer — detached says how to get back, and how many lines arrived since (by id: the tail is a sliding window).
  const shownIds = useMemo(() => [...transcript.entries.map((entry) => entry.id), ...toolEvents.map((ev) => `t:${ev.eventId}`), ...sentMessages.map((msg) => `s:${msg.id}`)], [transcript.entries, toolEvents, sentMessages]);
  const follow = useFollowBottom(`${transcript.version}:${sentMessages.length}:${waiting}:${toolEvents.length}`, shownIds);
  // learn-04: the display level is a pref; the turns the reader opened are this view's own (by id: stable across polls).
  const display = useChatDisplay();
  const [openTurns, setOpenTurns] = useState<ReadonlySet<string>>(() => new Set());
  const toggleTurn = (id: string): void => setOpenTurns((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  // learn-05: find over the loaded entries (Ctrl/Cmd+F, or the pane menu's "Find in chat" through `findSignal`); the outline rail
  const find = useChatFind(allEntries, true);
  useEffect(() => { if (findSignal > 0) find.reveal(); }, [findSignal]); // eslint-disable-line react-hooks/exhaustive-deps -- `find.reveal` is stable in effect
  const outlineShown = useOutlineShown(allEntries, follow.ref);
  // a match inside a turn the display level folded away: open the turn, the bar finds the row on its next pass
  // learn-orca-paseo-3 ticket 01: the pages above are read until the entry is loaded (10 at most), then the row is
  // scrolled to; a turn the display level folded is opened first so the row exists. `hv:reveal-entry` on window
  // (detail `{ id }`) is the way a search result or a deep link asks for it.
  const revealEntry = async (entryId: string): Promise<void> => {
    const turn = groupTurns(allEntries).find((candidate) => candidate.entries.some((e) => e.id === entryId));
    if (turn) setOpenTurns((prev) => new Set(prev).add(turn.id));
    const loaded = await transcript.loadUntil(entryId);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const scroller = follow.ref.current;
    const row = scroller?.querySelector<HTMLElement>(`[data-row-key="${entryId}"], [data-entry="${entryId}"]`);
    if (!row) { toast({ tone: "info", message: t("chat.entryEarliest") }); return; }
    row.scrollIntoView({ block: "center", behavior: jumpBehavior(prefersReducedMotion()) });
    row.classList.remove("hv-revealed");
    void row.offsetWidth;
    row.classList.add("hv-revealed");
    if (!loaded) toast({ tone: "info", message: t("chat.entryEarliest") });
  };
  // the listener lives as long as the view; the function it calls is always this render's (a closure from the first
  // render would hold the first, empty transcript)
  const revealRef = useRef(revealEntry);
  revealRef.current = revealEntry;
  useEffect(() => {
    const onReveal = (event: Event): void => { const id = (event as CustomEvent<{ id?: unknown }>).detail?.id; if (typeof id === "string" && id) void revealRef.current(id); };
    window.addEventListener("hv:reveal-entry", onReveal);
    return () => window.removeEventListener("hv:reveal-entry", onReveal);
  }, []);
  // ticket 03: a request made before this view existed (deep link, clicked push) is served once the transcript is
  // read — only by the chat of the pane it names (or any pane, when it names none)
  const revealRequest = useRevealRequest();
  const revealSeq = revealRequest?.seq ?? 0;
  useEffect(() => {
    if (!revealRequest || transcript.phase !== "ready") return;
    if (revealRequest.pane !== null && revealRequest.pane !== terminal.key) return;
    void revealRef.current(revealRequest.id);
    clearRevealEntry(revealSeq);
  }, [revealSeq, transcript.phase]); // eslint-disable-line react-hooks/exhaustive-deps -- serve once per request
  /** A file reference in the agent's words opens the Files tool of this pane's root, at the line and column named. */
  const openFileAt: OpenFileAt = (rel, line, column) => {
    const workspaceId = terminal.workspaceId;
    const root = terminal.cwd;
    if (!workspaceId || !root) return;
    workbenchDock.openFileTab(String(session.id), workspaceId, root, rel, line === null ? undefined : { jumpLine: line, jumpColumn: column ?? undefined });
  };
  const jump = jumpLabel(follow.stuck, follow.newCount);
  const topRow = earlierRow(transcript.earlier, transcript.truncated);
  const onScroll = (): void => {
    follow.onScroll();
    const el = follow.ref.current;
    if (el && el.scrollTop < EARLIER_TRIGGER_PX) void transcript.loadEarlier();
  };
  const fill = useRef<{ pane: string | null; asked: boolean }>({ pane: null, asked: false });
  useEffect(() => {
    const el = follow.ref.current;
    if (!el) return;
    if (fill.current.pane !== terminal.id) fill.current = { pane: terminal.id, asked: false };
    if (shouldFill(el.scrollHeight, el.clientHeight, transcript.truncated, fill.current.asked)) {
      fill.current.asked = true;
      void transcript.loadEarlier();
    }
  }, [terminal.id, follow.ref, transcript.version, transcript.truncated, transcript.phase, transcript.loadEarlier]);

  // When a page is prepended, the scroller's content grows above the reader: move scrollTop by the same height, so the
  // line under the reader's eyes stays there (measured before the browser paints).
  const geometry = useRef({ earlier: transcript.earlier.entries.length, height: 0 });
  useLayoutEffect(() => {
    const el = follow.ref.current;
    if (!el) return;
    const was = geometry.current;
    const grew = transcript.earlier.entries.length > was.earlier && was.height > 0;
    geometry.current = { earlier: transcript.earlier.entries.length, height: el.scrollHeight };
    if (grew) el.scrollTop += el.scrollHeight - was.height;
  }, [allEntries.length, transcript.earlier.entries.length]);

  const insertDraft = (text: string): void => {
    chat.setDraft(insertIntoDraft(chat.draft, text));
    inputRef.current?.focus();
  };
  const slashMatches = useMemo(() => {
    if (!chat.draft.startsWith("/")) return [];
    const q = chat.draft.slice(1).trim().toLowerCase();
    return readQuickReplies().filter((item) => !q || item.toLowerCase().includes(q));
  }, [chat.draft]);
  // learn-01 B: while the agent works, the note under the field names it (O4: Send stays enabled).
  const note = terminal.status?.state === "working"
    ? t("composer.agentRunning", { agent: agentName ?? entry?.program ?? t("composer.agentFallback") })
    : t("workbench.chatNote");

  const sendChoice = async (option: AnswerOption): Promise<void> => {
    if (!canAct || sending) return;
    if (option.kind === "quick") {
      await chat.send(true, option.text);
      return;
    }
    try {
      await session.sendKeys(terminal, [option.key]);
      onRecordSent(`${option.key}. ${option.label}`);
    } catch (failure) {
      toast({ tone: "danger", message: `${t("agents.replyFailed")}: ${errorText(failure)}` });
    }
  };

  // Escape goes back to the terminal when the input is empty (as the sheet closes on Escape).
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented || chat.draft !== "") return;
      if (document.activeElement !== inputRef.current) return;
      event.preventDefault();
      onSwitchToTerminal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chat.draft, onSwitchToTerminal]);

  return (
    <div
      ref={rootRef}
      data-testid={TESTID.workbench.chatView}
      data-transcript={transcript.phase}
      tabIndex={-1}
      className="absolute inset-0 z-10 flex min-h-0 flex-col bg-(--aui-page) text-(--aui-text) outline-none"
    >
      <ChatFindBar find={find} loaded={allEntries.length} truncated={transcript.truncated} root={rootRef} rowsVersion={`${display}|${[...openTurns].sort().join(",")}`} onReveal={(id) => void revealEntry(id)} onClose={() => { find.close(); rootRef.current?.focus(); }} />
      <div className="relative min-h-0 flex-1">
      {/* learn-05: the rail sits in the scroller's right padding, which grows by 16 px only while it is shown */}
      <div ref={follow.ref} onScroll={onScroll} className={`absolute inset-0 overflow-y-auto px-4 py-5 ${outlineShown ? "pr-8" : ""}`}>
        <div className="mx-auto flex w-full max-w-[720px] flex-col gap-3.5">
          {transcript.phase === "loading" || transcript.phase === "retrying" ? (
            <div className="flex items-center gap-2 text-(length:--aui-text-12) text-(--aui-muted)">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-(--aui-muted)" />
              {t("workbench.chatLoading")}
            </div>
          ) : null}
          {transcript.retryInMs !== null ? (
            <div className="flex gap-2 items-center text-(length:--aui-text-12) text-(--aui-muted)">
              <span data-testid={TESTID.chat.retry} role="status">{t("ux.chat.retry.status", { s: transcript.retryInMs / 1000 })}</span>
              {transcript.phase === "failed" || transcript.phase === "unavailable" ? <Button type="button" size="sm" variant="secondary" data-testid={TESTID.chat.retryButton} onClick={transcript.retry}>{t("ux.chat.retry.button")}</Button> : null}
            </div>
          ) : null}
          {topRow === "loading" ? (
            <p data-testid={TESTID.workbench.chatLoadEarlier} aria-busy="true" className="m-0 text-center text-(length:--aui-text-11) text-(--aui-muted)">
              {t("workbench.chatLoading")}
            </p>
          ) : topRow === "button" ? (
            <button
              type="button"
              data-testid={TESTID.workbench.chatLoadEarlier}
              onClick={() => void transcript.loadEarlier()}
              className="self-center rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface) px-2.5 py-1 text-(length:--aui-text-11) text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
            >
              {t("chat.loadEarlier")}
            </button>
          ) : topRow === "end" ? (
            <p data-testid={TESTID.workbench.chatNoEarlier} className="m-0 text-center text-(length:--aui-text-11) text-(--aui-muted)">
              {t("chat.noEarlier")}
            </p>
          ) : null}

          {/* Herdgate Agents worker: the timeline's tool rows, one card (no session file exists for a worker). */}
          {toolEvents.length > 0 ? (
            <div data-testid="chat-tool-card" className="overflow-hidden rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface)">
              {toolEvents.map((ev, index) => {
                const dur = formatEventDuration(ev.durationMs);
                return (
                  <div key={ev.eventId} className={`flex min-h-8 items-center gap-2 px-3 text-(length:--aui-text-12) ${index > 0 ? "border-t border-(--aui-border)" : ""}`}>
                    <Icon icon={toolIconFor(ev.toolName)} size={14} />
                    <span className="min-w-0 flex-1 truncate"><span className="font-medium text-(--aui-ink)">{ev.toolName ?? ev.kind}</span></span>
                    {dur && <span className="shrink-0 font-mono text-(length:--aui-text-11) text-(--aui-muted)">{dur}</span>}
                    {ev.status === "ok" && <span className="shrink-0 text-(--aui-success)" aria-hidden="true"><Icon icon={Tick02Icon} size={14} /></span>}
                  </div>
                );
              })}
            </div>
          ) : null}

          {transcript.phase === "ready" && transcript.entries.length > 0 ? (
            <>
              {transcript.truncated && topRow === "none" ? (
                <p className="m-0 text-center text-(length:--aui-text-11) text-(--aui-muted)">{t("workbench.chatEarlier")}</p>
              ) : null}
              <TranscriptList entries={allEntries} seed={entry?.program ?? paneTitle} program={entry?.program ?? transcript.agent} loadBody={transcript.bodyOf} loadImage={transcript.imageOf} display={display} openTurns={openTurns} onToggleTurn={toggleTurn} scrollRef={follow.ref} root={terminal.cwd ?? ""} working={terminal.status?.state === "working"} onOpenFile={openFileAt} />
            </>
          ) : null}

          {/* Lines typed from this view: the whole log for a pane without a session file; the tail otherwise. */}
          {transcript.phase !== "ready" && sentMessages.length > 0 ? (
            <>
              <p className="m-0 text-center text-(length:--aui-text-11) text-(--aui-muted)">{t("workbench.chatSentFromHere")}</p>
              {sentMessages.map((msg) => <MessageBubble key={msg.id} text={msg.text} mine />)}
            </>
          ) : null}

          {/* The agent's latest status line, when it says more than the transcript's last line. */}
          {terminal.status?.msg?.trim() && !waiting && transcript.phase !== "ready" ? (
            <div className="flex items-start gap-2.5">
              <div className="pt-1"><AgentMark tone={tone} seed={entry?.program ?? paneTitle} /></div>
              <div className="min-w-0 flex-1 text-(length:--aui-text-13) text-(--aui-ink)">{terminal.status.msg}</div>
            </div>
          ) : null}

          {waiting ? (
            <div data-testid={TESTID.workbench.waitingCard} className="flex flex-col gap-2.5 rounded-(--aui-radius-md) border border-(--aui-warning)/35 bg-(--aui-surface) p-3.5">
              <div className="flex items-center justify-between gap-2 text-(length:--aui-text-12) text-(--aui-warning)">
                <span className="font-semibold">{t("workbench.needsAnswer")}</span>
                {age && <span className="text-(length:--aui-text-11) tabular-nums">{age}</span>}
              </div>
              <div className="rounded-(--aui-radius-sm) bg-(--aui-subtle) px-2.5 py-2 font-mono text-(length:--aui-text-12) whitespace-pre-wrap text-(--aui-ink)">
                {terminal.status?.msg?.trim() || resolvedChoices.question || t("agents6.noQuestion")}
              </div>
              {canAct ? (
                <div className="flex flex-wrap gap-1.5">
                  {resolvedChoices.options.map((option, index) => (
                    <button
                      key={option.kind === "number" ? `n:${option.key}:${option.label}` : `q:${option.text}`}
                      type="button"
                      disabled={sending}
                      data-testid={TESTID.workbench.agentChoice}
                      data-choice={option.kind === "number" ? option.key : String(index + 1)}
                      data-choice-kind={option.kind}
                      onClick={() => void sendChoice(option)}
                      className={`inline-flex min-h-8 items-center gap-2 rounded-(--aui-radius) px-2.5 py-1 text-left text-(length:--aui-text-13) font-medium transition-colors disabled:opacity-50 ${
                        option.recommended
                          ? "bg-(--aui-primary) text-(--aui-on-primary)"
                          : "border border-(--aui-border-strong) bg-(--aui-surface) text-(--aui-ink) hover:bg-(--aui-subtle)"
                      }`}
                    >
                      <span>{option.label}</span>
                      {option.kind === "number" && (
                        <kbd className={`inline-grid h-5 min-w-5 shrink-0 place-items-center rounded-(--aui-radius-sm) border px-1 font-mono text-(length:--aui-text-11) ${option.recommended ? "border-(--aui-on-primary)/30 text-(--aui-on-primary)" : "border-(--aui-border-strong) text-(--aui-muted)"}`}>
                          {option.key}
                        </kbd>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="m-0 text-(length:--aui-text-12) text-(--aui-muted)">{t("composer.readOnly")}</p>
              )}
            </div>
          ) : null}

          {!live && !waiting && transcript.phase !== "loading" && transcript.phase !== "retrying" ? (
            <div className="flex flex-col gap-2 rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface) p-3 text-(length:--aui-text-12) text-(--aui-muted)">
              <p className="m-0">
                {transcript.phase === "unavailable"
                  ? t("workbench.chatNoSession")
                  : transcript.phase === "failed"
                    ? t("workbench.chatFailed", { reason: transcript.reason ?? "" })
                    : t("workbench.chatNoTranscript")}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={chat.busy}
                  onClick={() => void chat.readPeek()}
                  className="h-7 rounded-(--aui-radius) border border-(--aui-border-strong) bg-(--aui-page) px-2.5 text-(length:--aui-text-12) font-medium text-(--aui-ink) hover:bg-(--aui-subtle) disabled:opacity-50"
                >
                  {t("workbench.chatPeek")}
                </button>
                <button
                  type="button"
                  onClick={onSwitchToTerminal}
                  className="h-7 rounded-(--aui-radius) border border-(--aui-border-strong) bg-(--aui-page) px-2.5 text-(length:--aui-text-12) font-medium text-(--aui-ink) hover:bg-(--aui-subtle)"
                >
                  {t("workbench.chatToTerminal")}
                </button>
              </div>
            </div>
          ) : null}

          {chat.peek !== null ? (
            <pre className="m-0 max-h-60 overflow-auto rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface) p-3 font-mono text-(length:--aui-text-12) text-(--aui-ink)">
              {chat.peek || t("pane.reading")}
            </pre>
          ) : null}
        </div>
      </div>
      <ChatOutline entries={allEntries} scroller={follow.ref} shown={outlineShown} />
      {jump.kind !== "hidden" ? (
        <button
          type="button"
          data-testid={TESTID.workbench.jumpLatest}
          onClick={follow.jump}
          className="absolute bottom-2 left-1/2 z-10 flex h-7 -translate-x-1/2 items-center rounded-full border border-(--aui-border) bg-(--aui-surface) px-1 shadow-popover transition-colors hover:bg-(--aui-subtle)"
        >
          <span aria-live="polite" className="rounded-full px-2 py-0.5 text-(length:--aui-text-11) font-medium text-(--aui-ink)">
            {jump.kind === "count" ? t("chat.jumpLatest", { n: jump.count }) : t("chat.jumpLatest.none")}
          </span>
        </button>
      ) : null}
      </div>

      <div className={chrome.phone ? "shrink-0 border-t border-(--aui-border) bg-(--aui-page) px-2 py-1" : "shrink-0 border-t border-(--aui-border) bg-(--aui-page) px-3.5 py-2.5"}>
        {slashMatches.length > 0 ? (
          <div className="mb-1.5 flex flex-wrap gap-1">
            {slashMatches.map((item) => (
              <Button key={item} type="button" size="sm" variant="secondary" onClick={() => { chat.setDraft(item); inputRef.current?.focus(); }}>
                {item}
              </Button>
            ))}
          </div>
        ) : null}
        {toolsOpen ? (
          <div
            data-testid={TESTID.workbench.chatToolsBar}
            className="mb-2 flex flex-col gap-2 rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface) p-2.5 text-(length:--aui-text-12)"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <AttachButton terminal={terminal} onInsert={insertDraft} />
              <DictationButton scope={chat.state.hello?.scope ?? null} disabled={!canAct || chat.blockedReason !== null} onInsert={insertDraft} />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                aria-pressed={chat.secret}
                disabled={!canAct || chat.blockedReason !== null}
                data-testid={TESTID.workbench.secretToggle}
                onClick={() => chat.setSecret((was) => !was)}
              >
                {chat.secret ? t("composer.secretOn") : t("composer.secretOff")}
              </Button>
              {presentation.showPasteOnly ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!canAct || chat.busy || chat.draft.trim() === ""}
                  onClick={() => void chat.send(false)}
                >
                  {t("workbench.chatPaste")}
                </Button>
              ) : null}
              <Button type="button" size="sm" variant="secondary" disabled={chat.busy} onClick={() => void chat.readPeek()}>
                {t("workbench.chatPeek")}
              </Button>
            </div>
            <div className="flex flex-wrap gap-1">
              {readQuickReplies().map((reply) => (
                <Button key={reply} type="button" size="sm" variant="ghost" onClick={() => insertDraft(reply)}>
                  {reply}
                </Button>
              ))}
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              <RolesSection onInsert={insertDraft} />
              <MentionSection terminal={terminal} onInsert={insertDraft} />
            </div>
          </div>
        ) : null}
        {/* learn-01: one bordered row — the mode chip, the shared field (the kit box's ring off inside the row), the tools toggle, Send. */}
        <form
          onSubmit={(event) => { event.preventDefault(); void chat.send(true); }}
          className={chrome.phone
            ? "flex h-9 items-end gap-1.5 rounded-[9px] border border-(--aui-border-strong) bg-(--aui-surface) pl-1 pr-1"
            : "flex min-h-10 items-end gap-2 rounded-[10px] border border-(--aui-border-strong) bg-(--aui-surface) py-0.5 pl-1.5 pr-1.5"}
        >
          <ComposerModeChip chat={chat} native={terminal.backend === "tui"} agentName={agentName} compact={chrome.phone} className={chrome.phone ? "mb-[3px]" : "mb-[5px]"} />
          <ChatDraftField
            chat={chat} paneName={paneTitle} paneKey={terminal.key} field={inputRef} ctx={ctx} testId={TESTID.workbench.chatInput} flat disabled={!canAct}
            className="min-w-0 flex-1"
          />
          <button
            type="button"
            data-testid={TESTID.workbench.chatToolsToggle}
            aria-expanded={toolsOpen}
            aria-label={t("workbench.chatTools")}
            title={t("workbench.chatTools")}
            onClick={() => setToolsOpen((was) => !was)}
            className={`grid size-7 shrink-0 place-items-center rounded-(--aui-radius-sm) transition-colors ${chrome.phone ? "mb-[3px]" : "mb-[5px]"} ${
              toolsOpen ? "bg-(--aui-subtle) text-(--aui-ink)" : "text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
            }`}
          >
            <Icon icon={MoreHorizontalIcon} size={15} />
          </button>
          <button
            type="submit"
            disabled={!canAct || chat.busy || chat.draft.trim() === ""}
            data-testid={TESTID.workbench.chatSend}
            className={`h-7 shrink-0 rounded-(--aui-radius) bg-(--aui-primary) text-(length:--aui-text-12) font-medium text-(--aui-on-primary) disabled:opacity-45 ${chrome.phone ? "mb-[3px] min-w-[72px] px-2.5" : "mb-[5px] min-w-[124px] px-3"}`}
          >
            {chrome.phone ? t(presentation.sendLabelKey) : `${t(presentation.sendLabelKey)} ⏎`}
          </button>
        </form>
        {chat.error ? (
          <p role="alert" className="mt-1.5 mb-0 text-(length:--aui-text-12) text-(--aui-danger)">{chat.error}</p>
        ) : null}
        {!chrome.phone ? (
          <p className="mt-1.5 mb-0 text-(length:--aui-text-11) text-(--aui-muted)">{note}</p>
        ) : null}
      </div>
    </div>
  );
}
