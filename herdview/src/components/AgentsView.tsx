import { useEffect, useMemo, useRef, useState } from "react";
import { Server, SlidersHorizontal } from "lucide-react";
import { displayTitle, type Terminal, type TerminalMeta } from "@/lib/model";
import { useHost, useHostPref, useSession } from "@/lib/client/hosts";
import { type SessionState } from "@/lib/client/session";
import type { buildRoster } from "@/lib/client/roster";
import { advanceClock, emptyClock, formatSince, type Clock } from "@/lib/client/agent-clock";
import {
  advanceAlerts, ALERT_KINDS, ALERT_WORD_KEY, chime, dismissAlert, emptyAlerts, parseAlertKinds,
  shownAlerts, unlockSound, type AlertKind,
} from "@/lib/client/alerts";
import { isUnread } from "@/lib/client/seen";
import {
  applyFilter, boardStateOf, boardStateOfConfirmed, decodeFilter, encodeFilter, filterGroups, historyOf, isAgentRow, isFilterActive, sortRows, toBoardItem,
  type AgentRowInput, type AgentsFilter,
} from "@/lib/client/agents-board";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import { useT, type MessageKey } from "@/lib/i18n";
import { paneLabel } from "@/lib/client/pane-label";
import { agentEntryOf, agentTitle } from "@/lib/client/agent-roster";
import { paneName } from "@/components/explorer/labels";
import { useQuickReplies } from "@/components/chat/QuickReplies";
import {
  Empty, Loading, Menu, Row, RowAction, SelectableAgentBoard,
  type AgentBoardView, type MenuGroup, type SegmentOption,
} from "@/components/kit";
import { AlertChips } from "@/components/agents/s4-bits";
import { AgentsToolbar, type AgentsMode } from "@/components/agents/AgentsToolbar";
import { SubagentsView } from "@/components/agents/SubagentsView";
import { AgentDetailPanel, type AgentDetailActions, type AgentDetailModel, type ReplyDelivery } from "@/components/agents/AgentDetail";
import { useSeenReceipts } from "@/components/agents/useSeenReceipts";
import "@/styles/kit.css";
import "@/styles/s4.css";
import "@/styles/agents4.css";

/**
 * Agents (blueprint §13.6): every pane on one board — Needs you · Running · Done (kit AgentBoard,
 * `agent-inbox`, flagged `pro` upstream) — narrowed by a filter menu (state · machine · space) and a search field.
 * Picking a card opens its detail: the question, the answers (quick replies, the same send path as
 * the S4 inbox), Open pane, and the changes this page saw. The status bar pill and the Needs-you
 * lane read the same `waitingKeys`, so their counts agree.
 */

/** Per-device preferences this view owns. `s5.muted` is S5's write, read here so the slices share no file. */
const PREF = {
  dismissed: "s4.dismissed", kinds: "s4.alertKinds", sound: "s4.sound",
  filter: "s9.agents.filter", view: "s9.agents.view",
} as const;
type Translate = ReturnType<typeof useT>["t"];
/** How long "Sent" stays under the answers before the card is ready again. */
const SENT_RESET_MS = 2_000;
const TICK_MS = 15_000;

/** The row's own word for its state (§9.1): the glyph is never the only signal. */
const STATE_KEY: Record<string, MessageKey> = {
  blocked: "pane.state.needsYou",
  working: "pane.state.running",
  done: "pane.state.done",
  idle: "pane.state.idle",
};
const HISTORY_KEY: Record<AlertKind, MessageKey> = {
  blocked: "agents4.history.blocked",
  done: "agents4.history.done",
  ended: "agents4.history.ended",
};

type Roster = ReturnType<typeof buildRoster>;

function usePref<T extends string | boolean | string[]>(key: string, fallback: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => getPref(key, fallback));
  useEffect(() => {
    setValue(getPref(key, fallback));
    return subscribePrefs(() => setValue(getPref(key, fallback)));
    // `fallback` is a literal at every call site: the key alone decides the value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [value, (next: T) => { setPref(key, next); setValue(next); }];
}

/**
 * A "handled" mark hides a waiting row on this device only, and only for the wait it was given in:
 * when the status changes (or the row leaves and returns), the mark no longer applies.
 */
function dismissalKey(terminal: Terminal): string {
  return `${terminal.key}|${terminal.status?.state ?? "none"}|${terminal.status?.msg ?? ""}`;
}

/**
 * Flattens one terminal for the pure board helpers: machine from its roster group, space from meta,
 * and the agent it runs (agent-roster). The title is "agent · project" ("pi · Ecom"); a terminal
 * with no agent program keeps its readable pane name, and `isAgentRow` decides whether it stays.
 */
function rowInput(terminal: Terminal, meta: TerminalMeta | undefined, groupOf: ReadonlyMap<string, Roster["groups"][number]>, clock: Clock, rechecking: boolean, t: Translate): AgentRowInput {
  const group = groupOf.get(terminal.key);
  const row = clock.rows[terminal.key];
  const entry = agentEntryOf(terminal, meta);
  return {
    key: terminal.key,
    title: entry !== null ? agentTitle(entry) : paneName(paneLabel(terminal, meta), t),
    agent: entry?.program ?? null,
    path: entry?.path ?? null,
    activity: entry?.activity ?? null,
    state: terminal.status?.state,
    msg: terminal.status?.msg,
    machineId: group?.key ?? terminal.backend,
    machineLabel: group?.label ?? terminal.machine ?? terminal.backend,
    space: meta?.workspaceLabel ?? terminal.workspaceId ?? "",
    since: row?.since,
    rechecking,
    // §14 A5: a re-checking row keeps the lane of what a current snapshot last confirmed for it.
    knownState: row?.confirmedState ?? null,
  };
}

/** The one line above the board; null when there is nothing to qualify. */
function summaryKey(state: SessionState, roster: Roster, alertsShown: boolean): MessageKey | null {
  const { inventory, snapshotAt } = state;
  if (!alertsShown || snapshotAt === null) return null;
  const values = Object.values(inventory);
  const revalidating = values.includes("revalidating");
  const incomplete = values.some((value) => value !== "current" && value !== "unavailable" && value !== "revalidating") ||
    roster.groups.some((group) => group.reachability === "Offline");
  if (incomplete) return "agents.summary.incomplete";
  if (!values.includes("current")) return "agents.summary.noInventory";
  if (revalidating && roster.recheckingKeys.size > 0) return "agents.summary.recheckingStale";
  if (revalidating && roster.waitingKeys.size > 0) return "agents.summary.recheckingOne";
  if (revalidating) return "agents.summary.rechecking";
  return roster.waitingKeys.size === 0 ? null : "agents.summary.reply";
}

/** Clock + alert log, advanced on every snapshot; the chime plays once per newest shown alert. */
function useAgentSignals(state: SessionState, chosen: readonly AlertKind[], muted: readonly string[], sound: boolean, hostId: string) {
  const { terminals, metaByKey, inventory, snapshotAt, notices } = state;
  const [clock, setClock] = useState<Clock>(emptyClock);
  const [alerts, setAlerts] = useState(emptyAlerts);
  const played = useRef<string | null>(null);
  const signalsHost = useRef(hostId);
  useEffect(() => {
    const now = Date.now();
    // Đợt 5: the board switched host — the previous host's panes did not "end"; the signals start over.
    const switched = signalsHost.current !== hostId;
    if (switched) {
      signalsHost.current = hostId;
      played.current = null;
    }
    setClock((prev) => advanceClock(switched ? emptyClock() : prev, { at: snapshotAt, inventory, terminals: terminals.map((t) => ({ key: t.key, backend: t.backend, status: t.status })) }, now));
    setAlerts((prev) => advanceAlerts(switched ? emptyAlerts() : prev, {
      at: snapshotAt,
      inventory,
      terminals: terminals.map((t) => ({ key: t.key, backend: t.backend, state: t.status?.state ?? null, title: displayTitle(t, metaByKey[t.key]) })),
      notices,
    }, now));
  }, [hostId, snapshotAt, inventory, terminals, metaByKey, notices]);
  const visible = shownAlerts(alerts, chosen, muted);
  useEffect(() => {
    if (!sound || snapshotAt === null || visible.length === 0) return;
    const newest = visible[0]!;
    if (played.current === newest.id) return;
    played.current = newest.id;
    chime(newest.kind);
  }, [sound, snapshotAt, visible]);
  return { clock, alerts, visible, dismiss: (id: string) => setAlerts((prev) => dismissAlert(prev, id)) };
}

/** One reply at a time: text and a distinct Enter, never an inferred approval. */
function useReply(canAct: boolean, waitingKeys: ReadonlySet<string>) {
  const session = useHost();
  const { t } = useT();
  const [delivery, setDelivery] = useState<{ key: string; state: ReplyDelivery } | null>(null);
  useEffect(() => {
    if (delivery?.state !== "sent") return;
    const timer = window.setTimeout(() => setDelivery(null), SENT_RESET_MS);
    return () => window.clearTimeout(timer);
  }, [delivery]);
  const send = async (terminal: Terminal, text: string): Promise<void> => {
    if (!canAct || !session.canAct || !waitingKeys.has(terminal.key) || delivery?.state === "sending") return;
    setDelivery({ key: terminal.key, state: "sending" });
    try {
      await session.sendPromptOrText(terminal, text);
      setDelivery({ key: terminal.key, state: "sent" });
    } catch (error) {
      setDelivery({ key: terminal.key, state: "failed" });
      session.notify({ badge: t("nav.needsYouLabel"), title: t("agents.replyFailed"), text: (error as Error).message, terminalKey: terminal.key });
    }
  };
  const stateOf = (key: string): ReplyDelivery => (delivery?.key === key ? delivery.state : "idle");
  return { send, stateOf };
}

/** Đợt 5: the fleet's hosts as the toolbar's switch draws them — this view draws one host at a time. */
export interface AgentsHosts {
  options: SegmentOption<string>[];
  value: string;
  onChange: (hostId: string) => void;
}

export function AgentsView({ roster, hosts, onOpenTerminal, onOpenWorkbench, onSwitchView }: {
  roster: Roster;
  /** Present when several hosts are connected: the board follows the host picked here. */
  hosts?: AgentsHosts;
  onOpenTerminal: (key: string) => void;
  /** The empty board's one action: the Workbench is where a pane is chosen. */
  onOpenWorkbench: () => void;
  onSwitchView: (view: "machines") => void;
}) {
  const session = useHost();
  const { t } = useT();
  const state = useSession();
  const { terminals, metaByKey, status, snapshotAt, hello } = state;
  const { groups, waitingKeys, openableKeys, recheckingKeys } = roster;
  const canAct = hello?.scope === "act" && status === "online";
  const confirmed = snapshotAt !== null;

  // Đợt 5: marks about this host's panes live under the host's own namespace — "tui:p1" of another
  // host is another pane. The view's own choices (alerts, sound, filter, board/list) stay device-wide.
  const [dismissed, setDismissed] = useHostPref<string[]>(PREF.dismissed, []);
  const [kinds, setKinds] = usePref<string[]>(PREF.kinds, ["blocked", "done", "ended"]);
  const [sound, setSound] = usePref<boolean>(PREF.sound, false);
  const [storedFilter, setStoredFilter] = usePref<string[]>(PREF.filter, []);
  const [storedView, setStoredView] = usePref<string>(PREF.view, "board");
  const muted = useHostPref<string[]>("s5.muted", [])[0];
  const [query, setQuery] = useState("");
  // Đợt 5: the picked row belongs to the host it was picked on — "tui:p1" of another host is another pane.
  const [picked, setPicked] = useState<{ host: string; key: string } | null>(null);
  const selected = picked && picked.host === session.id ? picked.key : null;
  const setSelected = (key: string | null): void => setPicked(key === null ? null : { host: session.id, key });
  const [tick, setTick] = useState(0);
  const [replies] = useQuickReplies();

  const chosen = parseAlertKinds(kinds);
  const { clock, alerts, visible: visibleAlerts, dismiss } = useAgentSignals(state, chosen, muted, sound, session.id);
  const seen = useSeenReceipts({ terminals, openableKeys, snapshotAt, online: status === "online", canAct });
  const reply = useReply(canAct, waitingKeys);
  const filter = useMemo(() => decodeFilter(storedFilter), [storedFilter]);
  const setFilter = (next: AgentsFilter): void => setStoredFilter(encodeFilter(next));
  const view: AgentBoardView = storedView === "list" ? "list" : "board";
  // Đợt 5: "subagents" thay bảng bằng cây Herdgate Agents; bảng giữ lựa chọn board/list của nó.
  const mode: AgentsMode = storedView === "subagents" ? "subagents" : view;

  // The durations count up between snapshots; an unmounted view stops the timer.
  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  // F03: a waiting row this device marked handled leaves the board for that wait only.
  const handled = useMemo(() => new Set(dismissed), [dismissed]);
  const shownTerminals = useMemo(() => terminals.filter((terminal) =>
    (openableKeys.has(terminal.key) || recheckingKeys.has(terminal.key)) &&
    !(waitingKeys.has(terminal.key) && handled.has(dismissalKey(terminal)))), [terminals, openableKeys, recheckingKeys, waitingKeys, handled]);
  // A mark for a wait that has ended (or a row that is gone) is never kept: the list does not grow forever.
  useEffect(() => {
    const live = new Set(terminals.filter((terminal) => waitingKeys.has(terminal.key)).map(dismissalKey));
    const kept = dismissed.filter((key) => live.has(key));
    if (confirmed && kept.length !== dismissed.length) setDismissed(kept);
  }, [dismissed, terminals, waitingKeys, confirmed, setDismissed]);

  const groupOf = useMemo(() => new Map(groups.flatMap((group) => group.terminals.map((terminal) => [terminal.key, group] as const))), [groups]);
  // Only agents reach the board: shells, Spaces and idle terminals are the Workbench's, not this view's.
  const allRows = useMemo(() => shownTerminals
    .map((terminal) => rowInput(terminal, metaByKey[terminal.key], groupOf, clock, recheckingKeys.has(terminal.key), t))
    .filter(isAgentRow), [shownTerminals, metaByKey, groupOf, clock, recheckingKeys, t]);
  const rows = sortRows(applyFilter(allRows, filter, query));
  const now = Date.now();
  const historyFor = (key: string): { label: string; time: string }[] =>
    historyOf(key, alerts.alerts).map((event) => ({
      label: t(HISTORY_KEY[event.kind as AlertKind] ?? "agents4.history.ended"),
      time: t("agents4.history.ago", { time: formatSince(now - event.at) }),
    }));
  const items = rows.map((row) => toBoardItem(row, { waitingFallback: t("agents4.detail.waitingFallback"), history: historyFor(row.key) }));
  const filterMenuGroups = filterGroups(allRows, {
    groups: { state: t("agents4.filter.state"), machine: t("agents4.filter.machine"), space: t("agents4.filter.space") },
    lanes: { needs: t("agents.tab.needsYou"), running: t("agents.tab.running"), done: t("agents.tab.done") },
    rechecking: t("agents4.filter.rechecking"),
  });
  const filtering = isFilterActive(filter) || query.trim() !== "";
  const clearFilters = (): void => { setFilter({}); setQuery(""); };

  /** Retry is one action and no write: the pane opens in the Workbench, the keyboard on its composer. */
  const retry = (terminal: Terminal): void => {
    onOpenTerminal(terminal.key);
    // Best effort: the Workbench mounts after the switch; hc panes keep the prompt bar optional.
    window.setTimeout(() => {
      document.querySelector<HTMLTextAreaElement>(`[data-composer-pane="${terminal.key}"] textarea`)?.focus({ preventScroll: true });
    }, 120);
  };
  const openIfAllowed = (key: string): void => { if (openableKeys.has(key)) onOpenTerminal(key); };

  const selectedTerminal = selected === null ? undefined : shownTerminals.find((terminal) => terminal.key === selected);
  const selectedRow = selectedTerminal === undefined ? undefined : allRows.find((row) => row.key === selectedTerminal.key);
  const detail = selectedTerminal !== undefined && selectedRow !== undefined
    ? buildDetail(selectedTerminal, selectedRow, {
      t, now, history: historyFor(selectedRow.key), canAct, openable: openableKeys.has(selectedRow.key),
      receipt: seen.receipts[selectedRow.key],
    })
    : null;
  const actions: AgentDetailActions | null = selectedTerminal === undefined ? null : {
    canAct,
    replies,
    delivery: reply.stateOf(selectedTerminal.key),
    onReply: (text) => void reply.send(selectedTerminal, text),
    onOpen: openableKeys.has(selectedTerminal.key) ? () => onOpenTerminal(selectedTerminal.key) : undefined,
    onRetry: () => retry(selectedTerminal),
    onHandled: waitingKeys.has(selectedTerminal.key)
      ? () => { setDismissed([...new Set([...dismissed, dismissalKey(selectedTerminal)])]); setSelected(null); }
      : undefined,
    seenBusy: seen.busy === selectedTerminal.key,
    onMarkSeen: () => void seen.markSeen(selectedTerminal),
    onMarkUnread: () => void seen.markUnread(selectedTerminal),
  };

  const summary = summaryKey(state, roster, visibleAlerts.length > 0);
  const machineOnline = groups.filter((group) => group.reachability === "Online").length;
  const openMachines = (): void => onSwitchView("machines");
  const offline = status === "offline" || status === "reconnecting";

  const optionsMenu = (
    <Menu
      label={t("agents.options")}
      align="end"
      groups={[
        { entries: ALERT_KINDS.map((kind) => ({
          label: t(ALERT_WORD_KEY[kind]),
          checked: chosen.includes(kind),
          keepOpen: true,
          onSelect: () => setKinds(chosen.includes(kind) ? chosen.filter((item) => item !== kind) : parseAlertKinds([...chosen, kind])),
        })) },
        { entries: [{
          label: t("agents4.chime"),
          checked: sound,
          keepOpen: true,
          onSelect: () => {
            if (!sound) void unlockSound();
            setSound(!sound);
          },
        }] },
      ] satisfies readonly MenuGroup[]}
      trigger={({ triggerProps }) => (
        <button type="button" className="hv-s4-options" data-testid="s4-options" {...triggerProps} aria-label={t("agents.options")}>
          <SlidersHorizontal size={13} aria-hidden="true" />
        </button>
      )}
    />
  );

  const body = offline ? (
    <Empty art="offline" message={status === "reconnecting" ? t("agents.errorReconnecting") : t("agents4.empty.offline")}
      text={t("agents4.empty.offlineText")}
      action={<button type="button" className="hv-a4-btn" onClick={() => void session.refresh()}>{t("machines.checkAgain")}</button>}
      testId="s4-error" />
  ) : !confirmed ? (
    <Loading rows={5} testId="s4-loading" />
  ) : allRows.length === 0 ? (
    <Empty art="quiet" message={t("agents4.empty.quiet")} text={t("agents4.empty.quietText")}
      action={<button type="button" className="hv-a4-btn" onClick={onOpenWorkbench}>{t("openWorkbench")}</button>}
      testId="s4-empty" />
  ) : items.length === 0 ? (
    <Empty art="nothing" message={t("agents4.empty.nothing")} text={t("agents4.empty.nothingText")}
      action={<button type="button" className="hv-a4-btn" onClick={clearFilters}>{t("agents4.clearFilters")}</button>}
      testId="agents4-nothing" />
  ) : (
    <SelectableAgentBoard
      title={filtering ? t("agents4.shown", { shown: items.length, total: allRows.length }) : t("agents4.title")}
      items={items}
      view={view}
      onOpen={openIfAllowed}
      onSelect={(id) => setSelected(id)}
      highlight={detail !== null ? selected ?? undefined : undefined}
      testId="agents4-board"
    />
  );

  return (
    <section className="hv-s4 hv-a4" aria-label={t("agents.title")}>
      <div className="hv-s4-inner hv-a4-inner" data-tick={tick}>
        <AgentsToolbar groups={filterMenuGroups} filter={filter} onFilter={setFilter} query={query} onQuery={setQuery}
          view={mode} onView={setStoredView} shown={items.length} total={allRows.length} options={optionsMenu} hosts={hosts} />

        {mode === "subagents" ? (
          <SubagentsView onOpenTerminal={onOpenTerminal} />
        ) : (
          <>
            {visibleAlerts.length > 0 && <AlertChips alerts={visibleAlerts} onDismiss={dismiss} />}
            {summary != null && <p role="status" className="hv-s4-note">{t(summary)}</p>}

            <div className="hv-a4-body" data-has-detail={detail !== null || undefined}>
              <div className="hv-a4-main" role="region" aria-label={t("agents4.title")} data-testid="s4-panel">{body}</div>
              <AgentDetailPanel model={detail} actions={actions} onClose={() => setSelected(null)} />
            </div>
          </>
        )}

        {/* The inventory Agents reads is the Machines view's own subject (§2.7): here it is one row. */}
        <div className="hv-s4-machines">
          <Row
            label={t("machinesTitle")}
            meta={t("agents.machinesOnline", { n: machineOnline })}
            state={machineOnline > 0 ? "running" : "off"}
            actions={<RowAction label={t("agents.openMachines")} icon={<Server size={13} aria-hidden="true" />} onSelect={openMachines} testId="s4-open-machines" />}
            onPick={openMachines}
            testId="s4-machines"
          />
        </div>
      </div>
    </section>
  );
}

/** The detail panel's model for one selected row (pure apart from the translator it is handed). */
function buildDetail(terminal: Terminal, row: AgentRowInput, context: {
  t: ReturnType<typeof useT>["t"];
  now: number;
  history: { label: string; time: string }[];
  canAct: boolean;
  openable: boolean;
  receipt: ReturnType<typeof useSeenReceipts>["receipts"][string] | undefined;
}): AgentDetailModel {
  const { t, now, receipt } = context;
  const boardState = boardStateOf(row.state, row.rechecking);
  const word = row.state != null && row.state in STATE_KEY ? t(STATE_KEY[row.state]!) : row.rechecking ? t("pane.state.rechecking") : t("pane.state.idle");
  const message = row.msg?.trim() || undefined;
  return {
    key: row.key,
    title: row.title,
    machine: row.machineLabel,
    space: row.space,
    stateWord: word,
    // A re-checking row reads as what it last was confirmed to be (nothing confirmed yet: running).
    stateTone: (() => {
      const shown = boardState === "rechecking" ? (row.knownState == null ? "working" : boardStateOfConfirmed(row.knownState)) : boardState;
      return shown === "waiting" ? "waiting" : shown === "working" ? "running" : "idle";
    })(),
    held: row.since === undefined ? null : formatSince(now - row.since),
    waiting: boardState === "waiting",
    rechecking: row.rechecking === true,
    message,
    history: context.history,
    unread: isUnread(receipt?.turn ?? null, receipt?.labels ?? {}),
    canMarkSeen: terminal.backend === "hc" && context.canAct,
    // Retry: a finished turn (or a program that ended) on an hc pane the snapshot still confirms.
    retryable: terminal.backend === "hc" && context.openable && (row.state === "done" || receipt?.state === "finished"),
  };
}

