"use client";

/*
 * Chat view of the same pane (ticket 01, K11, sketch a-chat):
 *   - Mounted inside the pane area while TerminalView stays mounted underneath (no remount).
 *   - Renders messages sent from this view, real `agents.timeline` tool-call rows folded to one
 *     row each (when this pane matches a Herdgate Agents worker), and any waiting question as a
 *     card with numbered choice buttons that send straight into the pane.
 *   - When the backend provides no structured transcript (Herdr 0.9.5 / herdr-core per F06/U06),
 *     says so honestly and offers Peek screen + Back to Terminal rather than inventing messages.
 */
import { useEffect, useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { AgentMark, compactAge, paneToneOf } from "@/components/shell/AgentMark";
import { useShellChrome } from "@/components/shell/shell-chrome";
import { agentEntryOf } from "@/lib/client/agent-roster";
import { useHost, useSession } from "@/lib/client/hosts";
import type { AnswerOption } from "@/lib/client/prompt-choices";
import { outcomeWordKeyOf } from "@/lib/client/s7-prefs";
import { useT } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { readRunTrace, type Subagent, type SubagentRunEvent } from "@/lib/protocol/subagents";
import {
  CommandLineIcon,
  File01Icon,
  Icon,
  PencilEdit02Icon,
  Tick02Icon,
} from "@/screens/app-shell";
import { useSubagents } from "@/ui/agents/useSubagents";
import type { ChatState } from "./use-chat-state";
import { useWaitingChoices } from "./use-waiting-choices";

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export interface SentMessage {
  readonly id: string;
  readonly text: string;
  readonly at: number;
}

function toolIconFor(toolName: string | null) {
  const name = (toolName ?? "").toLowerCase();
  if (/edit|write|update|patch/.test(name)) return PencilEdit02Icon;
  if (/read|file|glob|grep|ls|find/.test(name)) return File01Icon;
  return CommandLineIcon;
}

function formatDuration(ms: number | null): string | null {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return null;
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

/** Reads `agents.timeline` once when a pane matches a Herdgate Agents worker; returns folded tool-call events. */
function usePaneToolEvents(worker: Subagent | null, online: boolean): readonly SubagentRunEvent[] {
  const session = useHost();
  const [events, setEvents] = useState<readonly SubagentRunEvent[]>([]);
  const workerId = worker?.id ?? null;
  const requestId = worker?.request?.id ?? null;

  useEffect(() => {
    let active = true;
    if (!online || !workerId) { setEvents([]); return () => { active = false; }; }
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
  }, [session, online, workerId, requestId]);

  return events;
}

interface WorkbenchChatViewProps {
  readonly terminal: Terminal;
  readonly meta?: TerminalMeta;
  readonly paneTitle: string;
  readonly sinceMs?: number;
  readonly chat: ChatState;
  readonly sentMessages: readonly SentMessage[];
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
}: WorkbenchChatViewProps) {
  const { t } = useT();
  const chrome = useShellChrome();
  const session = useHost();
  const state = useSession();
  const online = state.status === "online";
  const canAct = session.canAct && online;
  const subagents = useSubagents(online && terminal.backend === "tui");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const matchedWorker = useMemo(
    () => (subagents.load.phase === "ready" ? subagents.load.list.workers.find((w) => w.paneId === terminal.id) ?? null : null),
    [subagents.load, terminal.id],
  );
  const toolEvents = usePaneToolEvents(matchedWorker, online);
  const entry = agentEntryOf(terminal, meta);
  const tone = paneToneOf(terminal.status?.state, terminal.status?.state === "blocked");
  const waiting = terminal.status?.state === "blocked";
  const resolvedChoices = useWaitingChoices(terminal, online);
  const age = compactAge(sinceMs);

  const sendLine = async (text: string): Promise<void> => {
    const trimmed = text.replace(/\n+$/, "");
    if (!trimmed.trim() || !canAct || sending) return;
    setSending(true);
    try {
      await session.sendPromptOrText(terminal, trimmed, { asAgentPrompt: false, submit: true });
      onRecordSent(trimmed);
      setDraft("");
    } catch (failure) {
      toast({ tone: "danger", message: `${t("agents.replyFailed")}: ${errorText(failure)}` });
    } finally {
      setSending(false);
    }
  };

  const sendChoice = async (option: AnswerOption): Promise<void> => {
    if (!canAct || sending) return;
    if (option.kind === "quick") {
      await sendLine(option.text);
      return;
    }
    setSending(true);
    try {
      await session.sendKeys(terminal, [option.key]);
      onRecordSent(`${option.key}. ${option.label}`);
    } catch (failure) {
      toast({ tone: "danger", message: `${t("agents.replyFailed")}: ${errorText(failure)}` });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      data-testid={TESTID.workbench.chatView}
      className="absolute inset-0 z-10 flex min-h-0 flex-col bg-(--aui-page) text-(--aui-text)"
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto flex w-full max-w-[720px] flex-col gap-3.5">
          {sentMessages.map((msg) => (
            <div
              key={msg.id}
              className="max-w-[520px] self-end rounded-xl rounded-br-sm border border-(--aui-border) bg-(--aui-raise) px-3.5 py-2.5 text-(length:--aui-text-13) text-(--aui-ink)"
            >
              {msg.text}
            </div>
          ))}

          <div className="flex items-start gap-2.5">
            <div className="pt-1">
              <AgentMark tone={tone} seed={entry?.program ?? paneTitle} />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              {terminal.status && !waiting && (
                <div className="text-(length:--aui-text-13) text-(--aui-ink)">
                  {terminal.status.msg?.trim() || t(outcomeWordKeyOf(terminal.status.state))}
                </div>
              )}

              {toolEvents.length > 0 && (
                <div className="overflow-hidden rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface)">
                  {toolEvents.map((ev, index) => {
                    const dur = formatDuration(ev.durationMs);
                    return (
                      <div
                        key={ev.eventId}
                        className={`flex min-h-8 items-center gap-2 px-3 text-(length:--aui-text-12) ${
                          index > 0 ? "border-t border-(--aui-border)" : ""
                        }`}
                      >
                        <Icon icon={toolIconFor(ev.toolName)} size={14} />
                        <span className="min-w-0 flex-1 truncate">
                          <span className="font-medium text-(--aui-ink)">{ev.toolName ?? ev.kind}</span>
                        </span>
                        {dur && <span className="shrink-0 font-mono text-(length:--aui-text-11) text-(--aui-muted)">{dur}</span>}
                        {ev.status === "ok" && (
                          <span className="shrink-0 text-(--aui-success)" aria-hidden="true">
                            <Icon icon={Tick02Icon} size={14} />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {waiting && (
                <div className="flex flex-col gap-2.5 rounded-(--aui-radius-md) border border-(--aui-warning)/35 bg-(--aui-surface) p-3.5">
                  <div className="flex items-center justify-between gap-2 text-(length:--aui-text-12) text-(--aui-warning)">
                    <span className="font-semibold">{t("workbench.needsAnswer")}</span>
                    {age && <span className="text-(length:--aui-text-11) tabular-nums">{age}</span>}
                  </div>
                  <div className="rounded-(--aui-radius-sm) bg-(--aui-subtle) px-2.5 py-2 font-mono text-(length:--aui-text-12) text-(--aui-ink)">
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
                            <kbd
                              className={`inline-grid h-5 min-w-5 shrink-0 place-items-center rounded-(--aui-radius-sm) border px-1 font-mono text-(length:--aui-text-11) ${
                                option.recommended
                                  ? "border-(--aui-on-primary)/30 text-(--aui-on-primary)"
                                  : "border-(--aui-border-strong) text-(--aui-muted)"
                              }`}
                            >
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
              )}

              {toolEvents.length === 0 && !waiting && (
                <div className="flex flex-col gap-2 rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface) p-3 text-(length:--aui-text-12) text-(--aui-muted)">
                  <p className="m-0">{t("workbench.chatNoTranscript")}</p>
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
              )}

              {chat.peek !== null && (
                <pre className="m-0 max-h-60 overflow-auto rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface) p-3 font-mono text-(length:--aui-text-12) text-(--aui-ink)">
                  {chat.peek || t("pane.reading")}
                </pre>
              )}
            </div>
          </div>
        </div>
      </div>

      <div
        className={
          chrome.phone
            ? "shrink-0 border-t border-(--aui-border) bg-(--aui-page) px-2 py-1"
            : "shrink-0 border-t border-(--aui-border) bg-(--aui-page) px-3.5 py-2.5"
        }
      >
        <form
          onSubmit={(event) => { event.preventDefault(); void sendLine(draft); }}
          className={
            chrome.phone
              ? "flex h-9 items-center gap-1.5 rounded-[9px] border border-(--aui-border-strong) bg-(--aui-surface) pl-2.5 pr-1"
              : "flex h-10 items-center gap-2 rounded-[10px] border border-(--aui-border-strong) bg-(--aui-surface) pl-3 pr-1.5"
          }
        >
          <input
            type="text"
            value={draft}
            disabled={!canAct || sending}
            onChange={(event) => setDraft(event.target.value)}
            data-testid={TESTID.workbench.chatInput}
            aria-label={t("workbench.chatPlaceholder", { pane: paneTitle })}
            placeholder={chat.blockedReason ?? t(chrome.phone ? "workbench.typeShort" : "workbench.chatPlaceholder", { pane: paneTitle })}
            className="min-w-0 flex-1 bg-transparent text-(length:--aui-text-13) text-(--aui-ink) placeholder:text-(--aui-placeholder) focus:outline-none disabled:opacity-55"
          />
          <button
            type="submit"
            disabled={!canAct || sending || draft.trim() === ""}
            data-testid={TESTID.workbench.chatSend}
            className={`h-7 shrink-0 rounded-(--aui-radius) bg-(--aui-primary) text-(length:--aui-text-12) font-medium text-(--aui-on-primary) disabled:opacity-45 ${
              chrome.phone ? "px-2.5" : "px-3"
            }`}
          >
            {chrome.phone ? t("workbench.sendToPane") : `${t("workbench.sendToPane")} ⏎`}
          </button>
        </form>
        {!chrome.phone && (
          <p className="mt-1.5 mb-0 text-(length:--aui-text-11) text-(--aui-muted)">
            {t("workbench.chatNote")}
          </p>
        )}
      </div>
    </div>
  );
}
