import { useEffect, useMemo, useRef, useState } from "react";
import { Server, SlidersHorizontal } from "lucide-react";
import { displayTitle, type Terminal, type TerminalMeta } from "@/lib/model";
import { hostLabelOf, useHost, useHostPref, useSession, type HostSession } from "@/lib/client/hosts";
import { type SessionState } from "@/lib/client/session";
import { buildRoster } from "@/lib/client/roster";
import { advanceClock, emptyClock, formatSince, type Clock } from "@/lib/client/agent-clock";
import {
  advanceAlerts, ALERT_KINDS, ALERT_WORD_KEY, chime, dismissAlert, emptyAlerts, parseAlertKinds,
  shownAlerts, unlockSound, type AlertKind,
} from "@/lib/client/alerts";
import { LANE_WORD_KEY, laneWords, type PaneLane } from "@/lib/client/pane-lane";
import { hcMachineCount, hostsConnected } from "@/lib/client/fleet-counts";
import { isUnread } from "@/lib/client/seen";
import {
  applyFilter, boardStateOf, decodeFilter, encodeFilter, filterGroups, historyOf, isAgentRow, isFilterActive, laneCounts, laneOf, oneLane, singleLane,
  sortRows, toBoardItem,
  type AgentRowInput, type AgentsFilter,
} from "@/lib/client/agents-board";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import { useT, type MessageKey } from "@/lib/i18n";
import { paneLabel } from "@/lib/client/pane-label";
import { AGENTS_VIEW_PREF, insertIntoDraft } from "@/lib/client/s7-prefs";
import { agentEntryOf, agentTitle } from "@/lib/client/agent-roster";
import { paneName } from "@/components/explorer/labels";
import { useQuickReplies } from "@/components/chat/QuickReplies";
import {
  Empty, Loading, Menu, Row, RowAction, SelectableAgentBoard,
  type AgentBoardView, type MenuGroup, type SegmentOption,
} from "@/components/kit";
import { AlertChips } from "@/components/agents/s4-bits";
import { AgentsToolbar, type AgentsMode } from "@/components/agents/AgentsToolbar";
import type { LanePick } from "@/components/agents/LaneFilter";
import { SubagentsView } from "@/components/agents/SubagentsView";
import { ReviewQueueSection } from "@/components/agents/review/ReviewQueueSection";
import { AgentDetailPanel, type AgentDetailActions, type AgentDetailModel } from "@/components/agents/AgentDetail";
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
  filter: "s9.agents.filter", view: AGENTS_VIEW_PREF,
} as const;
type Translate = ReturnType<typeof useT>["t"];
const TICK_MS = 15_000;

/** The row's own word for its state (§9.1, D05): the glyph is never the only signal — the lane table's word. */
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
/**
 * Đợt 5: a row of the fleet's board (several hosts on one board). It is named by its host — "Second ›
 * pi-worker", the machine filter offers "Second › build" — and its key is unique across hosts: the
 * same pane key on another host is another pane. `n` is the host's place in the fleet list.
 */
function fleetRow(row: AgentRowInput, host: { id: string; name: string }, n: number): AgentRowInput {
  return {
    ...row,
    key: `${n}:${row.key}`,
    machineId: `${host.id}::${row.machineId}`,
    machineLabel: [host.name, row.machineLabel].filter((part) => part !== "").join(" › "),
  };
}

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

/** Đợt 5: the fleet's hosts as the toolbar's switch draws them ("all" first: the whole fleet on one board). */
export interface AgentsHosts {
  options: SegmentOption<string>[];
  /** "all", or a host's id. */
  value: string;
  onChange: (hostId: string) => void;
  /** The host this view is bound to: what the subagents tree draws, where "all" is no answer. */
  hostId: string;
}

/** Đợt 5: every connected host's agent rows on one board — what the switch shows on "all". */
export interface AgentsFleet {
  /** A connected host, its state and the session that keeps its "handled" marks. */
  hosts: readonly { host: HostSession; state: SessionState }[];
  /** Opens the pane where it lives: the Workbench follows that host. */
  onOpenAt: (hostId: string, key: string) => void;
}

export function AgentsView({ roster, hosts, fleet, onOpenTerminal, onOpenWorkbench, onSwitchView }: {
  roster: Roster;
  /** Present when several hosts are connected: the board follows the host picked here. */
  hosts?: AgentsHosts;
  /** Present while that switch is on "all": the board is the fleet's, and a card opens on its own host. */
  fleet?: AgentsFleet;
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
  // Số worker của lần đọc `agents.list` đang giữ, do chính cây báo lên (`SubagentsView.onCount`); `null` =
  // chưa biết, và thanh điều hướng con vẽ nhãn không có số. Không giữ số của một lần đọc cũ.
  const [workers, setWorkers] = useState<number | null>(null);
  const [replies] = useQuickReplies();

  const chosen = parseAlertKinds(kinds);
  const { clock, alerts, visible: visibleAlerts, dismiss } = useAgentSignals(state, chosen, muted, sound, session.id);
  const seen = useSeenReceipts({ terminals, openableKeys, snapshotAt, online: status === "online", canAct });
  const filter = useMemo(() => decodeFilter(storedFilter), [storedFilter]);
  const setFilter = (next: AgentsFilter): void => setStoredFilter(encodeFilter(next));
  const view: AgentBoardView = storedView === "list" ? "list" : "board";
  // Đợt 5: "subagents" thay bảng bằng cây Herdgate Agents; bảng giữ lựa chọn board/list của nó.
  const mode: AgentsMode = storedView === "subagents" ? "subagents" : view;
  const overview = fleet !== undefined && mode !== "subagents";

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
  const hostRows = useMemo(() => shownTerminals
    .map((terminal) => rowInput(terminal, metaByKey[terminal.key], groupOf, clock, recheckingKeys.has(terminal.key), t))
    .filter(isAgentRow), [shownTerminals, metaByKey, groupOf, clock, recheckingKeys, t]);

  // Đợt 5: the fleet's board. Each host's rows are built as its own board builds them — its roster, its
  // "handled" marks, a clock kept per host (one step per new state object, so no state is counted twice;
  // a gap the page did not watch accrues nothing, as on the host's own board).
  const fleetClocks = useRef(new Map<string, { state: SessionState; clock: Clock }>()).current;
  const fleetRows = useMemo(() => {
    if (fleet === undefined) return [];
    return fleet.hosts.flatMap((host, n) => {
      const own = host.state;
      if (own.snapshotAt === null) return [];
      let kept = fleetClocks.get(host.host.id);
      if (kept?.state !== own) {
        kept = {
          state: own,
          clock: advanceClock(kept?.clock ?? emptyClock(), {
            at: own.snapshotAt,
            inventory: own.inventory,
            terminals: own.terminals.map((t) => ({ key: t.key, backend: t.backend, status: t.status })),
          }, Date.now()),
        };
        fleetClocks.set(host.host.id, kept);
      }
      const ownRoster = buildRoster(own);
      const handled = new Set(host.host.prefs.getPref<string[]>(PREF.dismissed, []));
      const groupsOf = new Map(ownRoster.groups.flatMap((group) => group.terminals.map((terminal) => [terminal.key, group] as const)));
      const name = hostLabelOf(host.host, t("explorer4.localHost"));
      return own.terminals
        .filter((terminal) => (ownRoster.openableKeys.has(terminal.key) || ownRoster.recheckingKeys.has(terminal.key)) &&
          !(ownRoster.waitingKeys.has(terminal.key) && handled.has(dismissalKey(terminal))))
        .map((terminal) => ({
          hostId: host.host.id,
          key: terminal.key,
          row: fleetRow(rowInput(terminal, own.metaByKey[terminal.key], groupsOf, kept.clock, ownRoster.recheckingKeys.has(terminal.key), t), { id: host.host.id, name }, n),
        }))
        .filter(({ row }) => isAgentRow(row));
    });
  }, [fleet, fleetClocks, t]);
  const fleetOrigin = useMemo(() => new Map(fleetRows.map((entry) => [entry.row.key, entry])), [fleetRows]);
  const allRows = overview ? fleetRows.map((entry) => entry.row) : hostRows;
  const rows = sortRows(applyFilter(allRows, filter, query));
  // Một bộ lọc cho cả board, dòng tóm tắt và các chip (mission-control): bộ lọc làn đọc/ghi cùng ô `state`
  // của menu, nên hai điều khiển không thể nói khác nhau. Số của nó đọc từ ĐÚNG những hàng bảng vẽ.
  const lanePick: LanePick = singleLane(filter) ?? "all";
  const counts = laneCounts(allRows);
  const pickLane = (next: LanePick): void => setFilter({ ...filter, state: next === "all" ? [] : [next] });
  // Một lựa chọn nhiều làn của bản cũ thu về làn đầu (một radiogroup một làn) — ghi lại, để điều khiển
  // không nói "tất cả" trong khi bảng vẫn giấu hàng.
  useEffect(() => {
    const kept = oneLane(filter);
    if (kept !== filter) setStoredFilter(encodeFilter(kept));
  }, [filter, setStoredFilter]);
  const now = Date.now();
  const historyFor = (key: string): { label: string; time: string }[] =>
    historyOf(key, alerts.alerts).map((event) => ({
      label: t(HISTORY_KEY[event.kind as AlertKind] ?? "agents4.history.ended"),
      time: t("agents4.history.ago", { time: formatSince(now - event.at) }),
    }));
  // The changes this page saw are the host's own log: the fleet's board has none for another host's rows.
  const items = rows.map((row) => toBoardItem(row, { waitingFallback: t("agents4.detail.waitingFallback"), history: overview ? undefined : historyFor(row.key) }));
  // The recap is the board's, not the fleet's: a chip for a pane the picked lane hides would contradict the
  // board next to it. Its lane is the row's own lane — a chip whose pane is not on this board is only shown
  // when every lane is.
  const laneOfKey = useMemo(() => new Map(allRows.map((row) => [row.key, laneOf(boardStateOf(row.state, row.rechecking), row.knownState)] as const)), [allRows]);
  const recap = lanePick === "all" ? visibleAlerts : visibleAlerts.filter((alert) => laneOfKey.get(alert.terminalKey) === lanePick);
  const filterMenuGroups = filterGroups(allRows, {
    groups: { state: t("agents4.filter.state"), machine: t("agents4.filter.machine"), space: t("agents4.filter.space") },
    // D05: the five lanes in the lane table's words — the same words the board's lanes and cards carry.
    lanes: laneWords(t),
    rechecking: t("agents4.filter.rechecking"),
    // The lane group belongs to the LaneFilter (numbers, one lane at a time); the menu keeps the two facets
    // that are genuinely multi-pick. One preference, one control per question.
  }).filter((group) => group.id !== "state");
  const filtering = isFilterActive(filter) || query.trim() !== "";
  const clearFilters = (): void => { setFilter({}); setQuery(""); };

  /**
   * Retry is one action and no write: the pane opens in the Workbench, the keyboard on its composer.
   * O5b-1 follow-up (brief O5b-3 §1b, 06/12/2026): a reply chip also opens the composer it filled, so
   * only Send is left. The composer belongs to the frame (TuiTerminalView keeps it closed until the
   * pane's own "Reply…" door is pressed), so this presses that door — in the pane it just opened, found
   * by the pane's own id, never the first banner in the document (a split can hold two waiting panes).
   * The draft mounts a render after the press, so the keyboard is taken once it is on screen. Nothing
   * is sent here.
   */
  const retry = (terminal: Terminal, openComposer = false): void => {
    onOpenTerminal(terminal.key);
    // Best effort: the Workbench mounts after the switch; hc panes keep the prompt bar optional.
    window.setTimeout(() => {
      const draft = () => document.querySelector<HTMLTextAreaElement>(`[data-composer-pane="${CSS.escape(terminal.key)}"] textarea`);
      if (openComposer) {
        const pane = document.querySelector(`.hv-pane:has(button[aria-label="Details: ${CSS.escape(terminal.id)}"])`);
        // The banner's class is Tailwind's `bg-(--aui-warning-soft)`, matched as a class token (a plain
        // class selector could not spell its parentheses).
        pane?.querySelector<HTMLButtonElement>('[class~="bg-(--aui-warning-soft)"] > button')?.click();
      }
      const area = draft();
      if (area) { area.focus({ preventScroll: true }); return; }
      if (!openComposer) return;
      // The composer mounts a render after the press: focus its draft once it is on screen (a few frames).
      let frames = 0;
      const tick = (): void => {
        const next = draft();
        if (next) next.focus({ preventScroll: true });
        else if (++frames < 60) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, 120);
  };
  const openIfAllowed = (key: string): void => { if (openableKeys.has(key)) onOpenTerminal(key); };
  /** The fleet's board: its action opens the pane where it lives (the Workbench follows that host). */
  const openFleet = (id: string): void => {
    const origin = fleetOrigin.get(id);
    if (origin !== undefined) fleet?.onOpenAt(origin.hostId, origin.key);
  };
  /** …and a card's fold opens that host's own board on the card, its detail beside it. */
  const selectFleet = (id: string): void => {
    const origin = fleetOrigin.get(id);
    if (origin === undefined) return;
    setPicked({ host: origin.hostId, key: origin.key });
    hosts?.onChange(origin.hostId);
  };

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
    delivery: "idle",
    onReply: (text) => {
      if (!openableKeys.has(selectedTerminal.key)) return;
      const drafts = session.drafts;
      drafts.values.set(selectedTerminal.key, insertIntoDraft(drafts.values.get(selectedTerminal.key) ?? "", text));
      drafts.changed();
      retry(selectedTerminal, true);
    },
    onOpen: openableKeys.has(selectedTerminal.key) ? () => onOpenTerminal(selectedTerminal.key) : undefined,
    onRetry: () => retry(selectedTerminal),
    onHandled: waitingKeys.has(selectedTerminal.key)
      ? () => { setDismissed([...new Set([...dismissed, dismissalKey(selectedTerminal)])]); setSelected(null); }
      : undefined,
    seenBusy: seen.busy === selectedTerminal.key,
    onMarkSeen: () => void seen.markSeen(selectedTerminal),
    onMarkUnread: () => void seen.markUnread(selectedTerminal),
  };

  const summary = summaryKey(state, roster, recap.length > 0);
  // D05: the row below the board counts hosts with a denominator ("Hosts connected 1/3"), never machines
  // and hosts added together. The fleet's board counts every host; a host's own board is that host alone.
  const hostsKnown = overview && fleet
    ? hostsConnected(fleet.hosts.filter((host) => host.state.status === "online").length, fleet.hosts.length)
    : hostsConnected(status === "online" ? 1 : 0, 1);
  // "Máy herdr-core n": the hc fleets of the hosts that are online, confirmed only when every one of them has
  // a current (or absent) hc inventory; otherwise "chưa xác nhận" — a stale source's machines are not 0 and
  // are not counted. Herdr's own SSH machines are the Machines view's subject (reading them probes SSH).
  const hcMachines = hcMachineCount(overview && fleet
    ? fleet.hosts.map((host) => ({ online: host.state.status === "online", hc: host.state.inventory.hc, machines: host.state.machines.length }))
    : [{ online: status === "online", hc: state.inventory.hc, machines: state.machines.length }]);
  const machinesMeta = [
    hostsKnown.known === null ? t("fleet.hostsConnectedOpen", { n: hostsKnown.online }) : t("fleet.hostsConnected", { n: hostsKnown.online, total: hostsKnown.known }),
    hcMachines === null ? t("fleet.hcMachinesUnconfirmed") : t("fleet.hcMachinesCount", { n: hcMachines }),
  ].join(", ");
  const openMachines = (): void => onSwitchView("machines");
  const offline = !overview && (status === "offline" || status === "reconnecting");
  // On the fleet's board the page waits for any host: one confirmed host draws rows, the rest follow.
  const unconfirmed = overview && fleet ? fleet.hosts.every((host) => host.state.snapshotAt === null) : !confirmed;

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
  ) : unconfirmed ? (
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
      onOpen={overview ? openFleet : openIfAllowed}
      onSelect={overview ? selectFleet : (id) => setSelected(id)}
      highlight={detail !== null ? selected ?? undefined : undefined}
      testId="agents4-board"
    />
  );

  return (
    <section className="hv-s4 hv-a4" aria-label={t("agents.title")}>
      <div className="hv-s4-inner hv-a4-inner" data-tick={tick}>
        <AgentsToolbar groups={filterMenuGroups} filter={filter} onFilter={setFilter} lane={lanePick} counts={counts} onLane={pickLane}
          query={query} onQuery={setQuery} view={mode} onView={setStoredView} workers={workers} shown={items.length} total={allRows.length} options={optionsMenu} hosts={hosts} />

        {mode === "subagents" ? (
          <SubagentsView onOpenTerminal={onOpenTerminal} onCount={setWorkers} />
        ) : (
          <>
            {/* The chips and the note are one host's (the one this view is bound to): the fleet's board has none.
                They follow the lane filter in the toolbar: a chip for a pane the picked lane hides would
                contradict the board next to it. */}
            {!overview && recap.length > 0 && <AlertChips alerts={recap} onDismiss={dismiss} />}
            {!overview && summary != null && <p role="status" className="hv-s4-note">{t(summary)}</p>}

            <div className="hv-a4-body" data-has-detail={detail !== null || undefined}>
              <div className="hv-a4-main" role="region" aria-label={t("agents4.title")} data-testid="s4-panel">{body}
                {/* O9-2: hàng chờ duyệt của host — một mục dưới bảng, lazy theo chính view Agents (không poll). */}
                <ReviewQueueSection />
              </div>
              <AgentDetailPanel model={detail} actions={actions} onClose={() => setSelected(null)} />
            </div>
          </>
        )}

        {/* The inventory Agents reads is the Machines view's own subject (§2.7): here it is one row. */}
        <div className="hv-s4-machines">
          <Row
            label={t("machinesTitle")}
            meta={machinesMeta}
            state={hostsKnown.online > 0 ? "running" : "off"}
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
  // D05: the panel's word is the lane's word — "Xong việc" only when Herdr says done, "Rảnh" for idle,
  // "Chưa biết" when nothing was reported (it used to read "Rảnh" for every unreported state).
  const lane: PaneLane = laneOf(boardState, row.state === "rechecking" ? row.knownState : undefined);
  const word = t(LANE_WORD_KEY[lane]);
  const message = row.msg?.trim() || undefined;
  return {
    key: row.key,
    title: row.title,
    machine: row.machineLabel,
    space: row.space,
    stateWord: word,
    stateTone: lane,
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

