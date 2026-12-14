"use client";

/*
 * Sketch-A right Agent panel (ticket 01):
 *   - Waiting question card with numbered choices (1, 2, 3, …) that send directly to the pane
 *   - Subagents list from `useSubagents` (omitted when unavailable)
 *   - Session summary built strictly from real herdview fields (never invented metrics)
 * Hidden completely for plain shell panes (`isAgentPane` === false).
 */
import { useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { AgentMark, compactAge, paneToneOf } from "@/components/shell/AgentMark";
import { agentEntryOf } from "@/lib/client/agent-roster";
import { hostLabelOf, useHost, useSession } from "@/lib/client/hosts";
import { agentSessionOf, sessionRefText } from "@/lib/client/s7-agents";
import type { AnswerOption } from "@/lib/client/prompt-choices";
import { outcomeWordKeyOf } from "@/lib/client/s7-prefs";
import { useT } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import type { Subagent } from "@/lib/protocol/subagents";
import {
  CommandLineIcon,
  ComputerIcon,
  Folder01Icon,
  Icon,
  SidebarRightIcon,
} from "@/screens/app-shell";
import { useSubagents } from "@/ui/agents/useSubagents";
import { useWaitingChoices } from "./use-waiting-choices";

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** True when a pane is running an agent, reports a known agent status, or matches a Herdgate Agents worker. */
export function isAgentPane(
  terminal: Terminal | null,
  meta: TerminalMeta | undefined,
  workers: readonly Subagent[] = [],
): boolean {
  if (!terminal) return false;
  if (agentEntryOf(terminal, meta) !== null) return true;
  const state = terminal.status?.state;
  if (state && state !== "unknown") return true;
  if (terminal.status?.app || terminal.status?.msg) return true;
  return workers.some((worker) => worker.paneId === terminal.id || worker.parentPaneId === terminal.id);
}

interface AgentSidePanelProps {
  readonly terminal: Terminal;
  readonly meta?: TerminalMeta;
  readonly sinceMs?: number;
  readonly onClose: () => void;
  readonly embedded?: boolean;
}

export function AgentSidePanel({ terminal, meta, sinceMs, onClose, embedded = false }: AgentSidePanelProps) {
  const { t } = useT();
  const session = useHost();
  const state = useSession();
  const online = state.status === "online";
  const subagents = useSubagents(online && terminal.backend === "tui");
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState("");

  const entry = agentEntryOf(terminal, meta);
  const waiting = terminal.status?.state === "blocked";
  const canAct = session.canAct && online;
  const hostName = hostLabelOf(session, t("explorer4.localHost"));
  const resolvedChoices = useWaitingChoices(terminal, online);
  const age = compactAge(sinceMs);
  const sessionRef = useMemo(() => agentSessionOf(meta), [meta]);

  const workers = useMemo(() => {
    if (subagents.load.phase !== "ready") return [];
    const list = subagents.load.list.workers;
    const children = list.filter((worker) => worker.parentPaneId === terminal.id);
    return children.length > 0 ? children : list;
  }, [subagents.load, terminal.id]);

  const matchedWorker = useMemo(
    () => (subagents.load.phase === "ready" ? subagents.load.list.workers.find((worker) => worker.paneId === terminal.id) ?? null : null),
    [subagents.load, terminal.id],
  );

  const sendAnswer = async (text: string): Promise<void> => {
    const trimmed = text.trim();
    if (!trimmed || !canAct || busy) return;
    setBusy(true);
    try {
      await session.sendPromptOrText(terminal, trimmed, { asAgentPrompt: false, submit: true });
      setCustom("");
      toast({ tone: "ok", message: t("agents6.replyDone") });
    } catch (failure) {
      toast({ tone: "danger", message: `${t("agents.replyFailed")}: ${errorText(failure)}` });
    } finally {
      setBusy(false);
    }
  };

  const sendChoice = async (option: AnswerOption): Promise<void> => {
    if (!canAct || busy) return;
    if (option.kind === "quick") {
      await sendAnswer(option.text);
      return;
    }
    setBusy(true);
    try {
      await session.sendKeys(terminal, [option.key]);
      toast({ tone: "ok", message: t("agents6.replyDone") });
    } catch (failure) {
      toast({ tone: "danger", message: `${t("agents.replyFailed")}: ${errorText(failure)}` });
    } finally {
      setBusy(false);
    }
  };

  const openWorkerPane = (worker: Subagent): void => {
    if (!worker.paneId) return;
    const match = state.terminals.find((item) => item.id === worker.paneId);
    if (match) session.select(match.key);
  };

  const cwd = terminal.cwd ?? null;
  const program = entry?.program ?? terminal.status?.app ?? null;
  const statusWord = terminal.status ? t(outcomeWordKeyOf(terminal.status.state)) : null;

  return (
    <div
      data-testid={TESTID.workbench.agentPanel}
      className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto bg-(--aui-side) p-3.5 text-(length:--aui-text-13) text-(--aui-text)"
    >
      {!embedded && (
        <header className="flex items-center justify-between gap-2">
          <span className="text-(length:--aui-text-11) font-medium tracking-[0.02em] text-(--aui-muted)">
            {t("workbench.agentPanel")}
          </span>
          <button
            type="button"
            aria-label={t("shell.closeAgentPanel")}
            onClick={onClose}
            className="grid size-7 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) transition-colors hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
          >
            <Icon icon={SidebarRightIcon} size={15} />
          </button>
        </header>
      )}

      {waiting && (
        <section
          aria-label={t("workbench.needsAnswer")}
          className="flex flex-col gap-2.5 rounded-(--aui-radius-md) border border-(--aui-warning)/35 bg-(--aui-surface) p-3"
        >
          <div className="flex items-center gap-2 text-(length:--aui-text-12) text-(--aui-warning)">
            <AgentMark tone="waiting" seed={program ?? terminal.label} />
            <span className="font-semibold">{t("workbench.needsAnswer")}</span>
            {age && <span className="ml-auto text-(length:--aui-text-11) tabular-nums">{age}</span>}
          </div>
          <p className="m-0 break-words text-(length:--aui-text-13) text-(--aui-ink)">
            {terminal.status?.msg?.trim() || resolvedChoices.question || t("agents6.noQuestion")}
          </p>
          {canAct ? (
            <>
              <div className="flex flex-col gap-1.5">
                {resolvedChoices.options.map((option, index) => (
                  <button
                    key={option.kind === "number" ? `n:${option.key}:${option.label}` : `q:${option.text}`}
                    type="button"
                    disabled={busy}
                    data-testid={TESTID.workbench.agentChoice}
                    data-choice={option.kind === "number" ? option.key : String(index + 1)}
                    data-choice-kind={option.kind}
                    onClick={() => void sendChoice(option)}
                    className={`flex min-h-8 w-full items-center justify-between gap-2 rounded-(--aui-radius) px-2.5 py-1.5 text-left text-(length:--aui-text-13) font-medium transition-colors disabled:opacity-50 ${
                      option.recommended
                        ? "bg-(--aui-primary) text-(--aui-on-primary)"
                        : "border border-(--aui-border-strong) bg-(--aui-surface) text-(--aui-ink) hover:bg-(--aui-subtle)"
                    }`}
                  >
                    <span className="min-w-0 truncate">{option.label}</span>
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
              <form
                className="flex items-center gap-1.5 pt-0.5"
                onSubmit={(event) => { event.preventDefault(); void sendAnswer(custom); }}
              >
                <input
                  type="text"
                  value={custom}
                  onChange={(event) => setCustom(event.target.value)}
                  placeholder={t("agents6.own")}
                  aria-label={t("agents6.own")}
                  className="h-8 min-w-0 flex-1 rounded-(--aui-radius) border border-(--aui-border-strong) bg-(--aui-page) px-2.5 text-(length:--aui-text-12) text-(--aui-ink) placeholder:text-(--aui-placeholder)"
                />
                <button
                  type="submit"
                  disabled={busy || custom.trim() === ""}
                  className="h-8 shrink-0 rounded-(--aui-radius) bg-(--aui-primary) px-2.5 text-(length:--aui-text-12) font-medium text-(--aui-on-primary) disabled:opacity-45"
                >
                  {t("workbench.sendToPane")}
                </button>
              </form>
            </>
          ) : (
            <p className="m-0 text-(length:--aui-text-12) text-(--aui-muted)">{t("composer.readOnly")}</p>
          )}
        </section>
      )}

      {workers.length > 0 && (
        <section className="flex flex-col gap-1.5" aria-label={t("workbench.subagentsCount", { n: workers.length })}>
          <div className="text-(length:--aui-text-11) font-medium tracking-[0.02em] text-(--aui-muted)">
            {t("workbench.subagentsCount", { n: workers.length })}
          </div>
          <div className="flex flex-col gap-0.5">
            {workers.map((worker) => {
              const tone = paneToneOf(worker.status);
              const title = [worker.role, worker.mode].filter(Boolean).join(" · ") || worker.id;
              const pillClass =
                tone === "waiting"
                  ? "bg-(--aui-warning-soft) text-(--aui-warning)"
                  : tone === "running"
                    ? "bg-(--aui-info-soft) text-(--aui-info)"
                    : tone === "done"
                      ? "bg-(--aui-success-soft) text-(--aui-success)"
                      : "bg-(--aui-subtle) text-(--aui-muted)";
              return (
                <button
                  key={worker.id}
                  type="button"
                  onClick={() => openWorkerPane(worker)}
                  disabled={!worker.paneId}
                  className="flex min-h-7 w-full items-center gap-2 rounded-(--aui-radius-sm) px-1.5 text-left text-(length:--aui-text-13) text-(--aui-ink) transition-colors hover:bg-(--aui-subtle) disabled:cursor-default disabled:hover:bg-transparent"
                >
                  <AgentMark tone={tone} seed={worker.role || worker.id} />
                  <span className="min-w-0 flex-1 truncate">{title}</span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-(length:--aui-text-11) leading-none font-medium ${pillClass}`}>
                    {worker.status}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-1.5" aria-label={t("workbench.thisSession")}>
        <div className="text-(length:--aui-text-11) font-medium tracking-[0.02em] text-(--aui-muted)">
          {t("workbench.thisSession")}
        </div>
        <dl className="m-0 flex flex-col gap-1 text-(length:--aui-text-12)">
          {program && (
            <div className="flex items-center justify-between gap-2 py-0.5">
              <dt className="flex items-center gap-1.5 text-(--aui-muted)">
                <Icon icon={CommandLineIcon} size={13} />
                <span>{t("workbench.sessionProgram")}</span>
              </dt>
              <dd className="m-0 truncate font-mono text-(--aui-ink)">{program}</dd>
            </div>
          )}
          {statusWord && (
            <div className="flex items-center justify-between gap-2 py-0.5">
              <dt className="text-(--aui-muted)">{t("workbench.sessionStatus")}</dt>
              <dd className="m-0 truncate text-(--aui-ink)">{age ? `${statusWord} · ${age}` : statusWord}</dd>
            </div>
          )}
          {matchedWorker?.branch && (
            <div className="flex items-center justify-between gap-2 py-0.5">
              <dt className="text-(--aui-muted)">{t("workbench.sessionBranch")}</dt>
              <dd className="m-0 truncate font-mono text-(--aui-ink)">{matchedWorker.branch}</dd>
            </div>
          )}
          {matchedWorker?.model && (
            <div className="flex items-center justify-between gap-2 py-0.5">
              <dt className="text-(--aui-muted)">{t("workbench.sessionModel")}</dt>
              <dd className="m-0 truncate font-mono text-(--aui-ink)">{matchedWorker.model}</dd>
            </div>
          )}
          {cwd && (
            <div className="flex items-center justify-between gap-2 py-0.5">
              <dt className="flex items-center gap-1.5 text-(--aui-muted)">
                <Icon icon={Folder01Icon} size={13} />
                <span>{t("workbench.sessionDir")}</span>
              </dt>
              <dd className="m-0 min-w-0 truncate font-mono text-(--aui-ink)" title={cwd}>{cwd}</dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 py-0.5">
            <dt className="flex items-center gap-1.5 text-(--aui-muted)">
              <Icon icon={ComputerIcon} size={13} />
              <span>{t("workbench.sessionHost")}</span>
            </dt>
            <dd className="m-0 truncate text-(--aui-ink)">
              {meta?.workspaceLabel ? `${hostName} › ${meta.workspaceLabel}` : hostName}
            </dd>
          </div>
          {sessionRef && (
            <div className="flex items-center justify-between gap-2 py-0.5">
              <dt className="text-(--aui-muted)">{t("workbench.sessionRef")}</dt>
              <dd className="m-0 min-w-0 truncate font-mono text-(--aui-ink)" title={sessionRef.value}>
                {sessionRefText(sessionRef)}
              </dd>
            </div>
          )}
        </dl>
      </section>

      <div className="mt-auto flex items-center gap-1.5 pt-2 text-(length:--aui-text-11) text-(--aui-muted)">
        <span className="truncate">{[program, terminal.backend].filter(Boolean).join(" · ")}</span>
      </div>
    </div>
  );
}
