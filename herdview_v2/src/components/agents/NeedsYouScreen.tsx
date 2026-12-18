"use client";

/*
 * Sketch-A Needs you view (ticket 02, sketches/a-pn.jpg):
 *   - Phone tab "Needs you" and desktop centre page reached from the sidebar's "Needs you · N" header.
 *   - One card per waiting agent across all connected hosts (agent pixel mark, pane title, host › space,
 *     age, question), answered in place with large buttons using the numbered-choice logic from ticket 01
 *     (number keys for numbered prompts, Quick Replies fallback otherwise). Tapping the card opens its pane.
 *   - Below: "Running · N" rows (clicking opens the pane) and a clean kit EmptyState when nothing waits.
 *
 * Folded from the old `/agents` (`AgentsScreen`):
 *   - Waiting prompts, DecisionCard, ReplyBar -> this view + Workbench right AgentSidePanel & Chat view.
 *   - Running agents list -> "Running · N" below + left sidebar tree.
 *   - Subagents tree, review queue, release history -> AgentSidePanel (subagents) + Activity (ticket 03).
 *
 * Reference: sketches/a-pn.jpg; kit components: EmptyState, Skeleton, Button, Icon.
 */
import { Button } from "@tavrix/components/button";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextField } from "@tavrix/components/text-field";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { PageFrame, toast } from "@/components/kit";
import { AgentMark, compactAge } from "@/components/shell/AgentMark";
import { PhoneDrawerButton, PhoneMoreMenu } from "@/components/shell/PhoneNavChrome";
import { useWaitingChoices } from "@/components/workbench/use-waiting-choices";
import { boardStateOf, laneOf } from "@/lib/client/agents-board";
import { paneIdOf, reasonFor } from "@/lib/client/attention-store";
import { paneLink } from "@/lib/client/back-layers";
import { hostLabelOf, hosts, useHosts } from "@/lib/client/hosts";
import type { AnswerOption } from "@/lib/client/prompt-choices";
import { usePhone } from "@/lib/client/use-phone";
import { useT } from "@/lib/i18n";
import { EmptyState, Skeleton } from "@/screens/app-shell";
import { FinishedCard } from "@/ui/attention/FinishedCard";
import { useAcknowledgeFinished, useAttention } from "@/ui/attention/useAttention";
import { DelegateDialog } from "./DelegateDialog.tsx";
import { planReply } from "./agents-model";
import { useBoardRows, type BoardEntry } from "./useBoardRows";

const TICK_MS = 30_000;
const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

import { inboxCount } from "@/lib/client/teams-model";
import { useTeamInboxes } from "@/ui/teams/useTeams";
import { TeamNeedsYou, type TeamFilter } from "./TeamNeedsYou.tsx";

type LaneFilter = "all" | "waiting" | "running" | "done" | "idle" | Exclude<TeamFilter, "all">;

function useMinuteTick(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function locationLabel(entry: BoardEntry, localLabel: string): string {
  const hostName = hostLabelOf(entry.host, localLabel);
  const space = entry.row.space.trim();
  return space ? `${hostName} › ${space}` : hostName;
}

interface WaitingCardProps {
  readonly entry: BoardEntry;
  readonly now: number;
  readonly phone: boolean;
  readonly draft: string;
  readonly onDraft: (text: string) => void;
  readonly onLater: () => void;
  readonly onOpen: (entry: BoardEntry) => void;
}

function WaitingCard({ entry, now, phone, draft, onDraft, onLater, onOpen }: WaitingCardProps) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const online = entry.host.getState().status === "online";
  const canAct = entry.host.canAct && online && entry.openable;
  const resolved = useWaitingChoices(entry.terminal, online, entry.host);
  const age = compactAge(entry.row.since, now);
  const loc = locationLabel(entry, t("explorer4.localHost"));
  const question = entry.terminal.status?.msg?.trim() || resolved.question || t("agents6.noQuestion");

  const sendChoice = async (option: AnswerOption): Promise<void> => {
    if (!canAct || busy) return;
    setBusy(true);
    try {
      if (option.kind === "number") {
        await entry.host.sendKeys(entry.terminal, [option.key]);
      } else {
        await entry.host.sendPromptOrText(entry.terminal, option.text, { asAgentPrompt: false, submit: true });
      }
      onDraft("");
      toast({ tone: "ok", message: t("agents6.replyDone") });
    } catch (failure) {
      toast({ tone: "danger", message: `${t("agents.replyFailed")}: ${errorText(failure)}` });
    } finally {
      setBusy(false);
    }
  };

  const sendOwn = async (): Promise<void> => {
    if (!canAct || busy) return;
    const plan = planReply("shell", draft);
    if (plan === null || plan.via !== "line") return;
    setBusy(true);
    try {
      await entry.host.sendPromptOrText(entry.terminal, plan.text, { asAgentPrompt: false, submit: true });
      onDraft("");
      setReplyOpen(false);
      toast({ tone: "ok", message: t("agents6.replyDone") });
    } catch (failure) {
      toast({ tone: "danger", message: `${t("agents.replyFailed")}: ${errorText(failure)}` });
    } finally {
      setBusy(false);
    }
  };

  const showForm = !phone || replyOpen || draft !== "";

  return (
    <article
      data-testid={TESTID.agents.needsCard}
      data-key={entry.row.key}
      data-host={entry.hostId}
      data-health="waiting"
      data-rechecking={entry.row.rechecking ? "true" : undefined}
      className="flex flex-col rounded-(--aui-radius-lg) border border-(--aui-warning)/35 bg-(--aui-surface) p-3 transition-colors hover:border-(--aui-warning)/55"
    >
      <button
        type="button"
        data-testid={TESTID.agents.rowOpen}
        onClick={() => onOpen(entry)}
        className="flex w-full flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--aui-focus)"
      >
        <div className="flex w-full items-center gap-2">
          <AgentMark tone="waiting" seed={entry.row.agent ?? entry.terminal.label} />
          <span className="min-w-0 flex-1 truncate text-(length:--aui-text-13) font-semibold text-(--aui-ink)">
            {entry.row.title}
          </span>
          {age && (
            <span className="shrink-0 text-(length:--aui-text-11) font-medium tabular-nums text-(--aui-warning)">
              {age}
            </span>
          )}
        </div>
        <div className="truncate pl-[22px] text-(length:--aui-text-11) text-(--aui-muted)">
          {loc}
        </div>
        <p className="mt-2 mb-2.5 break-words text-(length:--aui-text-13) leading-[1.45] text-(--aui-ink)">
          {question}
        </p>
      </button>

      {canAct ? (
        <div data-testid={TESTID.agents.decision} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {resolved.options.map((option, index) => (
              <button
                key={option.kind === "number" ? `n:${option.key}:${option.label}` : `q:${option.text}`}
                type="button"
                disabled={busy}
                data-testid={TESTID.agents.needsChoice}
                data-choice={option.kind === "number" ? option.key : String(index + 1)}
                data-choice-kind={option.kind}
                onClick={() => void sendChoice(option)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-(--aui-radius) px-3 text-(length:--aui-text-12) font-medium transition-colors disabled:opacity-50 ${
                  phone ? "min-h-[38px]" : "min-h-[34px]"
                } ${
                  option.recommended
                    ? "border border-transparent bg-(--aui-primary) text-(--aui-on-primary) hover:opacity-90"
                    : "border border-(--aui-border-strong) bg-(--aui-raise) text-(--aui-ink) hover:bg-(--aui-subtle)"
                }`}
              >
                {option.kind === "number" ? `${option.key} · ${option.label}` : option.label}
              </button>
            ))}
          </div>

          {showForm ? (
            <form
              className="flex min-w-0 items-center gap-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                void sendOwn();
              }}
            >
              <TextField
                size="sm"
                autoFocus={phone && replyOpen}
                aria-label={t("needsYou.reply")}
                placeholder={t("needsYou.reply")}
                value={draft}
                onChange={(event) => onDraft(event.target.value)}
                data-testid={TESTID.agents.replyInput}
                className="flex-[1_1_0] min-w-0"
              />
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                disabled={busy || draft.trim() === ""}
                data-testid={TESTID.agents.replySend}
              >
                {t("composer.send")}
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onLater}>
                {t("agents6.later")}
              </Button>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setReplyOpen(true)}>
                {t("needsYou.reply")}
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onLater}>
                {t("agents6.later")}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <p className="m-0 text-(length:--aui-text-11) text-(--aui-muted)">
          {entry.row.rechecking ? t("agents4.detail.rechecking") : t("agents4.detail.readOnly")}
        </p>
      )}
    </article>
  );
}

export function NeedsYouScreen() {
  const { t } = useT();
  const router = useRouter();
  const phone = usePhone();
  const board = useBoardRows();
  const attention = useAttention();
  const now = useMinuteTick();
  const [hostFilter, setHostFilter] = useState<string>("all");
  const [laneFilter, setLaneFilter] = useState<LaneFilter>("all");
  const [query, setQuery] = useState("");
  const [delegateOpen, setDelegateOpen] = useState(false);
  const [parked, setParked] = useState<readonly string[]>([]);
  // Kept on the screen so a typed reply survives a card unmounting across an hc events_lost resync.
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const activeHostFilter = hostFilter === "all" || board.hosts.some((host) => host.id === hostFilter) ? hostFilter : "all";

  // Ticket 07: the owner's herdgate team decisions (approvals, escalated questions, lessons) from every host.
  const fleet = useHosts();
  const teamInboxes = useTeamInboxes(fleet.hosts);
  const teamEntries = teamInboxes.filter((entry) => activeHostFilter === "all" || entry.host.id === activeHostFilter);
  const teamCount = teamEntries.reduce((sum, entry) => sum + inboxCount(entry.inbox), 0);
  const teamFilter: TeamFilter = laneFilter === "approvals" || laneFilter === "questions" || laneFilter === "lessons" ? laneFilter : laneFilter === "all" ? "all" : "approvals";
  const showTeam = laneFilter === "all" || teamFilter === laneFilter;

  // learn-07: a pane whose turn ended unseen is a finished card here, not a quiet Done row; leaving this page
  // after a look acknowledges the cards that were shown.
  const { waiting, running, finished, done, idle } = useMemo(() => {
    const w: BoardEntry[] = [];
    const r: BoardEntry[] = [];
    const f: BoardEntry[] = [];
    const d: BoardEntry[] = [];
    const i: BoardEntry[] = [];
    const q = query.trim().toLowerCase();
    for (const entry of board.entries) {
      if (activeHostFilter !== "all" && entry.hostId !== activeHostFilter) continue;
      const lane = laneOf(boardStateOf(entry.row.state, entry.row.rechecking), entry.row.knownState);
      if (q && !`${entry.row.title} ${entry.terminal.label} ${entry.row.space} ${entry.row.agent ?? ""}`.toLowerCase().includes(q)) continue;
      if (lane === "waiting") {
        if (!parked.includes(`${entry.hostId}:${entry.terminal.key}`)) w.push(entry);
      } else if (lane === "running") {
        r.push(entry);
      } else if (reasonFor(attention, entry.hostId, entry.terminal.key) === "finished") {
        f.push(entry);
      } else if (lane === "done") {
        d.push(entry);
      } else if (lane === "idle") {
        i.push(entry);
      }
    }
    return { waiting: w, running: r, finished: f, done: d, idle: i };
  }, [board.entries, activeHostFilter, parked, query, attention]);
  useAcknowledgeFinished(finished.map((entry) => ({ hostId: entry.hostId, paneKey: entry.terminal.key })));

  const openPane = (entry: BoardEntry): void => {
    if (hosts.active.id !== entry.hostId) hosts.setActive(entry.hostId);
    entry.host.select(entry.terminal.key);
    router.push(`/w${paneLink({ host: entry.hostId, key: entry.terminal.key })}`);
  };

  return (
    <PageFrame
      testId={TESTID.agents.screen}
      title={t("needsYou.title")}
      leading={phone ? <PhoneDrawerButton /> : undefined}
      actions={
        <>
          {finished.length > 0 && (
            <span className="shrink-0 text-(length:--aui-text-12) text-(--aui-muted)">
              {t("needs.finished", { n: finished.length })}
            </span>
          )}
          <span
            data-testid={TESTID.agents.needsCount}
            className={`inline-flex shrink-0 h-5 min-w-5 items-center justify-center rounded-(--aui-radius-sm) px-1.5 text-(length:--aui-text-11) font-medium tabular-nums ${
              waiting.length + teamCount > 0
                ? "bg-(--aui-warning-soft) text-(--aui-warning)"
                : "bg-(--aui-subtle) text-(--aui-muted)"
            }`}
          >
            {waiting.length + teamCount}
          </span>
          <Button size="sm" variant="secondary" className="pointer-coarse:min-h-11" data-testid={TESTID.agents.delegateOpen} onClick={() => setDelegateOpen(true)}>
            {t("agents7.delegate.open")}
          </Button>
          {phone && <PhoneMoreMenu current="needs-you" />}
        </>
      }
      toolbar={
        board.confirmed ? (
          <>
            {board.hosts.length > 1 && (
              <div data-testid={TESTID.agents.host} className="min-w-0 shrink-0 max-w-full">
                <SegmentedControl
                  aria-label={t("view.machines")}
                  size="sm"
                  options={[
                    { value: "all", label: t("agents6.laneAll") },
                    ...board.hosts.map((host) => ({ value: host.id, label: host.label })),
                  ]}
                  value={activeHostFilter}
                  onChange={setHostFilter}
                />
              </div>
            )}
            <div data-testid={TESTID.agents.laneFilter} className="min-w-0 max-w-full sm:shrink-0">
              <SegmentedControl<LaneFilter>
                aria-label={t("agents6.modes")}
                size="sm"
                value={laneFilter}
                onChange={setLaneFilter}
                options={[
                  { value: "all", label: t("agents6.laneAll") },
                  ...(teamInboxes.length > 0 ? [
                    { value: "approvals" as const, label: t("teams.laneApprovals") },
                    { value: "questions" as const, label: t("teams.laneQuestions") },
                    { value: "lessons" as const, label: t("teams.laneLessons") },
                  ] : []),
                  { value: "waiting", label: t("pane.lane.waiting") },
                  { value: "running", label: t("pane.lane.running") },
                  { value: "done", label: t("pane.lane.done") },
                  { value: "idle", label: t("pane.lane.idle") },
                ]}
              />
            </div>
            <div className="min-w-44 flex-1">
              <TextField
                aria-label={t("agents7.results.search")}
                placeholder={t("agents7.results.search")}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                clearable
              />
            </div>
          </>
        ) : undefined
      }
    >
      <div className="mx-auto flex w-full max-w-[720px] flex-col gap-2.5 px-(--page-gutter) py-3">
        {!board.confirmed && !board.offline ? (
          <div data-testid={TESTID.agents.loading} className="flex flex-col gap-2.5">
            <Skeleton width="100%" height={116} />
            <Skeleton width="100%" height={116} />
          </div>
        ) : !board.confirmed && board.offline ? (
          <div data-testid={TESTID.agents.offline}>
            <EmptyState
              title={t("needsYou.offlineTitle")}
              text={t("needsYou.offlineDesc")}
              action={
                <Button size="sm" variant="secondary" onClick={() => router.push("/machines")}>
                  {t("view.machines")}
                </Button>
              }
            />
          </div>
        ) : (
          <>
            {showTeam && <TeamNeedsYou entries={teamEntries} filter={teamFilter} now={now} />}
            {(laneFilter === "all" || laneFilter === "waiting") && (waiting.length > 0 || teamCount > 0 ? (
              <section aria-label={t("needsYou.title")} className="flex flex-col gap-2.5">
                {waiting.map((entry) => {
                  const cardKey = `${entry.hostId}:${entry.terminal.key}`;
                  return (
                    <WaitingCard
                      key={cardKey}
                      entry={entry}
                      now={now}
                      phone={phone}
                      draft={drafts[cardKey] ?? ""}
                      onDraft={(text) => setDrafts((prev) => ({ ...prev, [cardKey]: text }))}
                      onLater={() => setParked((list) => (list.includes(cardKey) ? list : [...list, cardKey]))}
                      onOpen={openPane}
                    />
                  );
                })}
              </section>
            ) : (
              <div data-testid={TESTID.agents.empty}>
                <EmptyState
                  title={t("needsYou.emptyTitle")}
                  text={t("needsYou.emptyDesc")}
                  action={
                    <Button size="sm" variant="secondary" onClick={() => router.push("/w")}>
                      {t("needsYou.openWorkbench")}
                    </Button>
                  }
                />
              </div>
            ))}

            {(laneFilter === "all" || laneFilter === "running") && running.length > 0 && (
              <section aria-label={t("pane.lane.running")} className="mt-2 flex flex-col gap-1">
                <div
                  data-testid={TESTID.agents.runningHeader}
                  className="px-2 text-(length:--aui-text-11) font-medium uppercase tracking-[0.04em] text-(--aui-muted)"
                >
                  {`${t("pane.lane.running")} · ${running.length}`}
                </div>
                <div className="flex flex-col gap-0.5">
                  {running.map((entry) => {
                    const age = compactAge(entry.row.since, now);
                    const loc = locationLabel(entry, t("explorer4.localHost"));
                    return (
                      <button
                        key={`${entry.hostId}:${entry.terminal.key}`}
                        type="button"
                        data-testid={TESTID.agents.runningRow}
                        data-key={entry.row.key}
                        data-host={entry.hostId}
                        data-health="running"
                        data-rechecking={entry.row.rechecking ? "true" : undefined}
                        onClick={() => openPane(entry)}
                        className="flex min-h-10 w-full items-center gap-2 rounded-(--aui-radius) px-2 text-left text-(length:--aui-text-12) text-(--aui-ink) transition-colors hover:bg-(--aui-subtle)"
                      >
                        <AgentMark tone="running" seed={entry.row.agent ?? entry.terminal.label} />
                        <span className="min-w-0 flex-1 truncate">
                          <span className="font-medium">{entry.row.title}</span>
                          {board.hosts.length > 1 && (
                            <span className="text-(--aui-muted)">{` · ${loc}`}</span>
                          )}
                        </span>
                        {age && (
                          <span className="shrink-0 text-(length:--aui-text-11) tabular-nums text-(--aui-muted)">
                            {age}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {(laneFilter === "all" || laneFilter === "done") && finished.length > 0 && (
              <section aria-label={t("needs.finished", { n: finished.length })} data-testid={TESTID.agents.finishedSection} className="mt-2 flex flex-col gap-2.5">
                <div data-testid={TESTID.agents.finishedHeader} className="flex flex-wrap items-baseline gap-x-2 px-2 text-(length:--aui-text-11) font-medium uppercase tracking-[0.04em] text-(--aui-muted)">
                  <span className="text-(--aui-success)">{t("needs.finished", { n: finished.length })}</span>{" "}
                  <span className="font-normal normal-case tracking-normal">{t("needs.finishedHint")}</span>
                </div>
                {finished.map((entry) => (
                  <FinishedCard
                    key={`${entry.hostId}:${entry.terminal.key}`}
                    entry={entry}
                    since={attention.panes.get(paneIdOf(entry.hostId, entry.terminal.key))?.mark?.since ?? now}
                    now={now}
                    multiHost={board.hosts.length > 1}
                    localLabel={t("explorer4.localHost")}
                    onOpen={openPane}
                  />
                ))}
              </section>
            )}

            {laneFilter === "all" || laneFilter === "done" ? <IdleLane kind="done" rows={done} now={now} openPane={openPane} multiHost={board.hosts.length > 1} localLabel={t("explorer4.localHost")} /> : null}
            {laneFilter === "all" || laneFilter === "idle" ? <IdleLane kind="idle" rows={idle} now={now} openPane={openPane} multiHost={board.hosts.length > 1} localLabel={t("explorer4.localHost")} /> : null}

            {(waiting.length > 0 || running.length > 0) && (
              <p className="m-0 px-2 pt-1 text-(length:--aui-text-11) text-(--aui-muted)">
                {t("needsYou.tapHint")}
              </p>
            )}
          </>
        )}
      </div>
      <DelegateDialog parent={hosts.active.getState().selected ? hosts.active.terminal(hosts.active.getState().selected) : null} open={delegateOpen} onOpenChange={setDelegateOpen} />
    </PageFrame>
  );
}

/** The Finished and Idle lanes: a quiet row per pane, opening it on click (ticket 21). */
function IdleLane({ kind, rows, now, openPane, multiHost, localLabel }: { kind: "done" | "idle"; rows: readonly BoardEntry[]; now: number; openPane: (entry: BoardEntry) => void; multiHost: boolean; localLabel: string }) {
  const { t } = useT();
  if (rows.length === 0) return null;
  const title = kind === "done" ? t("pane.lane.done") : t("pane.lane.idle");
  return (
    <section aria-label={title} className="mt-2 flex flex-col gap-1" data-testid={TESTID.agents.doneCard} data-lane={kind}>
      <div className="px-2 text-(length:--aui-text-11) font-medium uppercase tracking-[0.04em] text-(--aui-muted)">{`${title} · ${rows.length}`}</div>
      <div className="flex flex-col gap-0.5">
        {rows.map((entry) => {
          const age = compactAge(entry.row.since, now);
          const loc = locationLabel(entry, localLabel);
          return (
            <button
              key={`${entry.hostId}:${entry.terminal.key}`}
              type="button"
              data-testid={TESTID.agents.doneRow}
              data-key={entry.row.key}
              data-host={entry.hostId}
              data-health={kind}
              onClick={() => openPane(entry)}
              className="flex min-h-10 w-full items-center gap-2 rounded-(--aui-radius) px-2 text-left text-(length:--aui-text-12) text-(--aui-ink) transition-colors hover:bg-(--aui-subtle)"
            >
              <AgentMark tone={kind} seed={entry.row.agent ?? entry.terminal.label} />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{entry.row.title}</span>
                {multiHost && <span className="text-(--aui-muted)">{` · ${loc}`}</span>}
              </span>
              {age && <span className="shrink-0 text-(length:--aui-text-11) tabular-nums text-(--aui-muted)">{age}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
