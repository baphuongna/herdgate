import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Server, SlidersHorizontal } from "lucide-react";
import { displayTitle, type Terminal, type TerminalMeta } from "@/lib/model";
import { session, useSession } from "@/lib/client/session";
import type { buildRoster } from "@/lib/client/roster";
import {
  advanceClock, clockTotals, emptyClock, formatDuration, indicatorGlyph, indicatorStyleOf, sinceOf,
  INDICATOR_STYLES, type Clock, type IndicatorStyle,
} from "@/lib/client/agent-clock";
import {
  advanceAlerts, ALERT_KINDS, ALERT_WORDS, chime, dismissAlert, emptyAlerts, parseAlertKinds,
  shownAlerts, unlockSound, type AlertKind,
} from "@/lib/client/alerts";
import { isUnread, markSeenCall, markUnreadCall, receiptFresh, type SeenTarget } from "@/lib/client/seen";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import { useT, type MessageKey } from "@/lib/i18n";
import { useQuickReplies } from "@/components/chat/QuickReplies";
import {
  Empty, ErrorState, Loading, Menu, Row, RowAction, SectionHeader, Segmented,
  type MenuGroup, type RowState, type SegmentOption,
} from "@/components/kit";
import { AlertChips, TimeBadge } from "@/components/agents/s4-bits";
import "@/styles/kit.css";
import "@/styles/s4.css";

/**
 * S3b — Agents is the Agent Inbox (blueprint §8.4, C5): four filter tabs (All · Needs you ·
 * Running · Done), rows that open into their last steps, wait time and actions, zero explanation
 * paragraphs, and the options behind one menu. The pill in the status bar and the Needs-you tab
 * read the same `waitingKeys`, so their counts agree.
 */

/** The four tabs; the roster's own state decides which rows a tab holds. */
type TabKey = "all" | "needs" | "running" | "done";
const TAB_LABEL: Record<TabKey, MessageKey> = {
  all: "agents.tab.all",
  needs: "agents.tab.needsYou",
  running: "agents.tab.running",
  done: "agents.tab.done",
};
const TAB_EMPTY: Record<TabKey, MessageKey> = {
  all: "agents.emptyAll",
  needs: "agents.emptyNeedsYou",
  running: "agents.emptyRunning",
  done: "agents.emptyDone",
};
/** Reading order inside the All tab: what needs a person first, then what moves, then what rests. */
const TAB_ORDER: Record<string, number> = { blocked: 0, working: 1, done: 2, idle: 3 };

/** The row's own word for its state (§9.1): the glyph is never the only signal. */
const STATE_KEY: Record<string, MessageKey> = {
  blocked: "pane.state.needsYou",
  working: "pane.state.running",
  done: "pane.state.done",
  idle: "pane.state.idle",
};
/** The kit Row's own states: no "done" mark exists yet, so a finished row reads as at rest. */
const KIT_STATE: Record<string, RowState> = { blocked: "waiting", working: "running", idle: "idle", done: "idle" };

/** Per-device preferences this view owns. `s5.muted` is S5's write, read here so the slices share no file. */
const PREF = { dismissed: "s4.dismissed", kinds: "s4.alertKinds", sound: "s4.sound", indicators: "s4.indicators" } as const;
/** The old two-mode preference is read by nobody and written by nobody (the tabs replaced it). */

const OPERATOR = import.meta.env.VITE_HERDVIEW_OPERATOR === "1";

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

/** What `terminal.get` said about a row: its turn, its labels, and whether it is still live. */
interface SeenReceipt {
  turn: number | null;
  labels: Record<string, string>;
  state: string | null;
  /** When this page read it, and the inventory row's reported state then (a fresh receipt is not re-read). */
  at: number;
  rowState: string | undefined;
}

/** The target a seen/unread write needs, carrying the state the receipt read (unknown until then). */
function seenTarget(terminal: Terminal, receipt: SeenReceipt | undefined): SeenTarget {
  return { key: terminal.key, backend: terminal.backend, id: terminal.id, state: receipt?.state ?? undefined };
}

/**
 * A "handled" mark hides a waiting row on this device only, and only for the wait it was given in:
 * when the status changes (or the row leaves and returns), the mark no longer applies.
 */
function dismissalKey(terminal: Terminal): string {
  return `${terminal.key}|${terminal.status?.state ?? "none"}|${terminal.status?.msg ?? ""}`;
}

/** §9.1: the meta path is Space › Tab › Pane — never a host:port, never a `wR:` code. */
function metaPath(terminal: Terminal, meta?: TerminalMeta): string | undefined {
  const space = meta?.workspaceLabel ?? (terminal.backend === "tui" ? "Herdr" : terminal.machine ?? "herdr-core");
  const tab = meta?.tabLabel ?? terminal.tabId;
  return [space, tab, terminal.id].filter((part): part is string => typeof part === "string" && part !== "").join(" › ");
}

export function AgentsView({ roster, onOpenTerminal, onOpenWorkbench, onSwitchView }: {
  roster: ReturnType<typeof buildRoster>;
  onOpenTerminal: (key: string) => void;
  /** The empty states' one action: the Workbench is where a pane is chosen. */
  onOpenWorkbench: () => void;
  /**
   * App owns the view switch; it does not pass this prop to this view yet (App.tsx:305). While it
   * is absent, the Machines row falls back to the app's own ⌘3 chord, which the app gates on its
   * operator builds — there the header menu stays the route, so the action hides rather than no-op.
   */
  onSwitchView?: (view: "machines") => void;
}) {
  const { t } = useT();
  const state = useSession();
  const { terminals, metaByKey, status, inventory, snapshotAt, notices, hello } = state;
  const { groups, waitingKeys, openableKeys, recheckingKeys } = roster;
  const canAct = hello?.scope === "act" && status === "online";
  const [clock, setClock] = useState<Clock>(emptyClock);
  const [alerts, setAlerts] = useState(emptyAlerts);
  const [dismissed, setDismissed] = usePref<string[]>(PREF.dismissed, []);
  const [kinds, setKinds] = usePref<string[]>(PREF.kinds, ["blocked", "done", "ended"]);
  const [sound, setSound] = usePref<boolean>(PREF.sound, false);
  const [indicatorPref, setIndicatorPref] = usePref<string>(PREF.indicators, "classic");
  const indicators = indicatorStyleOf(indicatorPref);
  const [busy, setBusy] = useState<string | null>(null);
  const [replyBusy, setReplyBusy] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<Record<string, SeenReceipt>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  /** The chosen tab; null means the default is still in charge (Needs you when a wait exists). */
  const [tab, setTab] = useState<TabKey | null>(null);
  const [tick, setTick] = useState(0);
  const [replies] = useQuickReplies();
  const muted = usePref<string[]>("s5.muted", [])[0];
  const played = useRef<string | null>(null);

  const active: TabKey = tab ?? (waitingKeys.size > 0 ? "needs" : "all");
  const confirmed = snapshotAt !== null;
  const clockInput = useMemo(() => ({
    at: snapshotAt,
    inventory,
    terminals: terminals.map((terminal) => ({ key: terminal.key, backend: terminal.backend, status: terminal.status })),
  }), [snapshotAt, inventory, terminals]);
  useEffect(() => {
    setClock((prev) => advanceClock(prev, clockInput, Date.now()));
    setAlerts((prev) => advanceAlerts(prev, {
      at: clockInput.at,
      inventory: clockInput.inventory,
      terminals: terminals.map((terminal) => ({
        key: terminal.key, backend: terminal.backend, state: terminal.status?.state ?? null,
        title: displayTitle(terminal, metaByKey[terminal.key]),
      })),
      notices,
    }, Date.now()));
  }, [clockInput, terminals, metaByKey, notices]);

  // `herdr.seen` lives in a terminal's own labels and turn, which an inventory row does not carry: the
  // one read that has them is `terminal.get`. It is made for herdr-core rows at rest (where a turn can be
  // unread), once per confirmed snapshot, and never for a row the host stopped confirming.
  const receiptsRef = useRef(receipts);
  receiptsRef.current = receipts;
  const liveRows = useRef({ terminals, openableKeys });
  liveRows.current = { terminals, openableKeys };
  useEffect(() => {
    // A receipt is only ever used to write, so a read-only connection asks for none.
    if (status !== "online" || !confirmed || !canAct) return;
    const now = Date.now();
    const wanted = liveRows.current.terminals
      .filter((terminal) => terminal.backend === "hc" && liveRows.current.openableKeys.has(terminal.key) && terminal.status?.state !== "working")
      // A receipt read moments ago for a row in the same reported state still stands.
      .filter((terminal) => !receiptFresh(receiptsRef.current[terminal.key], terminal.status?.state, now))
      .slice(0, 12);
    let cancelled = false;
    void (async () => {
      for (const terminal of wanted) {
        try {
          const result = await session.rpc("hc", "terminal.get", { terminal: terminal.id });
          if (cancelled || result === null || typeof result !== "object") continue;
          const row = result as Record<string, unknown>;
          const turn = typeof row["turn"] === "number" ? row["turn"] : null;
          const labels = row["labels"] !== null && typeof row["labels"] === "object" ? row["labels"] as Record<string, string> : {};
          // `state` is the terminal's own word ("live" | "finished"), which decides whether a label write
          // is worth making at all: a receipt on a finished terminal says nothing to the next reader.
          const state = typeof row["state"] === "string" ? row["state"] : null;
          const before = receiptsRef.current[terminal.key];
          if (cancelled) return;
          const rowState = terminal.status?.state;
          if (before !== undefined && before.turn === turn && before.state === state && JSON.stringify(before.labels) === JSON.stringify(labels)) {
            // Unchanged: only the receipt's age moves, so the next snapshot does not read it again at once.
            setReceipts((prev) => (prev[terminal.key] === before ? { ...prev, [terminal.key]: { ...before, at: Date.now(), rowState } } : prev));
            continue;
          }
          setReceipts((prev) => ({ ...prev, [terminal.key]: { turn, labels, state, at: Date.now(), rowState } }));
        } catch {
          /* a row whose read failed simply shows no receipt; nothing is inferred */
        }
      }
    })();
    return () => { cancelled = true; };
  }, [snapshotAt, status, confirmed, canAct]);

  // The badges count up between snapshots; an unmounted view stops the timer.
  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 15_000);
    return () => clearInterval(timer);
  }, []);

  const chosen = parseAlertKinds(kinds);
  const visibleAlerts = shownAlerts(alerts, chosen, muted);
  useEffect(() => {
    if (!sound || !confirmed || visibleAlerts.length === 0) return;
    const newest = visibleAlerts[0]!;
    if (played.current === newest.id) return;
    played.current = newest.id;
    chime(newest.kind);
  }, [sound, confirmed, visibleAlerts]);

  const now = Date.now();
  const markSeen = async (terminal: Terminal): Promise<void> => {
    const receipt = receipts[terminal.key];
    const call = markSeenCall(seenTarget(terminal, receipt), receipt?.turn ?? null, receipt?.labels ?? {});
    if (call === null) return;
    setBusy(terminal.key);
    try {
      await session.rpc("hc", "terminal.label", call.params);
    } catch (error) {
      session.notify({ badge: "Seen", title: "Could not mark seen", text: (error as Error).message, terminalKey: terminal.key });
    } finally {
      setBusy(null);
    }
  };
  const markUnread = async (terminal: Terminal): Promise<void> => {
    const receipt = receipts[terminal.key];
    const call = markUnreadCall(seenTarget(terminal, receipt), receipt?.turn ?? null, receipt?.labels ?? {});
    if (call === null) return;
    setBusy(terminal.key);
    try {
      await session.rpc("hc", "terminal.label", call.params);
    } catch (error) {
      session.notify({ badge: "Seen", title: "Could not mark unread", text: (error as Error).message, terminalKey: terminal.key });
    } finally {
      setBusy(null);
    }
  };
  /** One chip press is one reply: text and a distinct Enter, never an inferred approval. */
  const sendReply = async (terminal: Terminal, text: string): Promise<void> => {
    if (!canAct || !session.canAct || !waitingKeys.has(terminal.key) || replyBusy !== null) return;
    setReplyBusy(terminal.key);
    try {
      await session.sendPromptOrText(terminal, text);
    } catch (error) {
      session.notify({ badge: "Needs you", title: t("agents.replyFailed"), text: (error as Error).message, terminalKey: terminal.key });
    } finally {
      setReplyBusy(null);
    }
  };
  /** Retry is one action and no write: the pane opens in the Workbench, the keyboard on its composer. */
  const retry = (terminal: Terminal): void => {
    onOpenTerminal(terminal.key);
    // Best effort: the Workbench mounts after the switch; hc panes keep the prompt bar optional.
    window.setTimeout(() => {
      document.querySelector<HTMLTextAreaElement>(`[data-composer-pane="${terminal.key}"] textarea`)?.focus({ preventScroll: true });
    }, 120);
  };
  const openMachines = (): void => {
    if (onSwitchView != null) {
      onSwitchView("machines");
      return;
    }
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "3", metaKey: true, bubbles: true }));
  };
  const machinesAction = onSwitchView != null || !OPERATOR;

  // F03: the inbox is the waiting rows, longest wait first, minus what this device already handled.
  const handled = new Set(dismissed);
  const inboxAll = [...waitingKeys].map((key) => terminals.find((terminal) => terminal.key === key)).filter((terminal): terminal is Terminal => terminal !== undefined);
  const inbox = inboxAll.filter((terminal) => !handled.has(dismissalKey(terminal)))
    .sort((a, b) => (clock.rows[a.key]?.since ?? now) - (clock.rows[b.key]?.since ?? now));
  // A mark for a wait that has ended (or a row that is gone) is never kept: the list does not grow forever.
  useEffect(() => {
    const live = new Set(inboxAll.map(dismissalKey));
    const kept = dismissed.filter((key) => live.has(key));
    if (kept.length !== dismissed.length) setDismissed(kept);
  }, [dismissed, inboxAll, setDismissed]);

  const current = terminals.filter((terminal) => openableKeys.has(terminal.key));
  const rechecking = terminals.filter((terminal) => recheckingKeys.has(terminal.key));
  const totals = clockTotals(clock);
  const held = (terminal: Terminal): number => clock.rows[terminal.key]?.since ?? 0;
  const rows: Terminal[] = active === "needs"
    ? [...inbox, ...rechecking]
    : active === "running"
      ? current.filter((terminal) => terminal.status?.state === "working").sort((a, b) => held(a) - held(b))
      : active === "done"
        ? current.filter((terminal) => terminal.status?.state === "done").sort((a, b) => held(a) - held(b))
        : [...current].sort((a, b) => {
          const rank = (terminal: Terminal): number => TAB_ORDER[terminal.status?.state ?? ""] ?? 4;
          return rank(a) !== rank(b) ? rank(a) - rank(b) : held(a) - held(b);
        });

  const revalidating = Object.values(inventory).includes("revalidating");
  const incomplete = Object.values(inventory).some((value) => value !== "current" && value !== "unavailable" && value !== "revalidating") ||
    groups.some((group) => group.reachability === "Offline");
  const needsCount = inbox.length + rechecking.length;
  const summary = visibleAlerts.length === 0 ? null
    : !confirmed ? null
    : incomplete ? t("agents.summary.incomplete")
    : !Object.values(inventory).includes("current") ? t("agents.summary.noInventory")
    : revalidating && recheckingKeys.size > 0 ? t("agents.summary.recheckingStale")
    : revalidating && waitingKeys.size > 0 ? t("agents.summary.recheckingOne")
    : revalidating ? t("agents.summary.rechecking")
    : waitingKeys.size === 0 ? null
    : t("agents.summary.reply");

  const runningCount = current.filter((terminal) => terminal.status?.state === "working").length;
  const doneCount = current.filter((terminal) => terminal.status?.state === "done").length;
  const tabs: SegmentOption<TabKey>[] = [
    { value: "all", label: t("agents.tab.all"), count: current.length || undefined },
    { value: "needs", label: t("agents.tab.needsYou"), count: needsCount || undefined },
    { value: "running", label: t("agents.tab.running"), count: runningCount || undefined },
    { value: "done", label: t("agents.tab.done"), count: doneCount || undefined },
  ];
  // The stats line counts the same states the tabs count; time and turns only once there are some,
  // so "0s working" never reads as "nobody is working" next to a Running tab that says 1.
  const statsLine = t("agents.statsLine", { rows: current.length, running: runningCount, waiting: needsCount })
    + (totals.turns > 0 || totals.workingMs > 0 ? t("agents.statsWork", { working: formatDuration(totals.workingMs), turns: totals.turns }) : "");

  /** ↑↓ walk the row buttons; Enter opens the focused pane (a click expands it instead). */
  const onListKeys = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Enter") return;
    const buttons = [...(event.currentTarget.querySelectorAll<HTMLButtonElement>(".hv-row__pick"))];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    if (event.key === "Enter") {
      event.preventDefault();
      buttons[index]?.click();
      return;
    }
    event.preventDefault();
    const next = event.key === "ArrowDown" ? Math.min(index + 1, buttons.length - 1) : Math.max(index - 1, 0);
    buttons[next]?.focus();
  };

  const machineOnline = groups.filter((group) => group.reachability === "Online").length;

  return (
    <section className="hv-s4" aria-label="Agents">
      <div className="hv-s4-inner" data-tick={tick}>
        <div className="hv-s4-bar">
          <Segmented kind="tabs" label={t("agents.viewTabs")} options={tabs} value={active} onChange={setTab} testId="s4-tabs" />
          {/* Everything that is not the list stays behind one control: the list is the view. */}
          <Menu
            label={t("agents.options")}
            align="end"
            groups={[
              { entries: ALERT_KINDS.map((kind) => ({
                label: ALERT_WORDS[kind],
                checked: chosen.includes(kind),
                keepOpen: true,
                onSelect: () => setKinds(chosen.includes(kind) ? chosen.filter((item) => item !== kind) : parseAlertKinds([...chosen, kind])),
              })) },
              { entries: [{
                label: "Chime on new alerts",
                checked: sound,
                keepOpen: true,
                onSelect: () => {
                  if (!sound) void unlockSound();
                  setSound(!sound);
                },
              }] },
              { entries: INDICATOR_STYLES.map((style) => ({
                label: style,
                checked: indicators === style,
                keepOpen: true,
                onSelect: () => setIndicatorPref(style),
              })) },
            ] satisfies readonly MenuGroup[]}
            trigger={({ triggerProps }) => (
              <button type="button" className="hv-s4-options" data-testid="s4-options" {...triggerProps} aria-label={t("agents.options")}>
                <SlidersHorizontal size={13} aria-hidden="true" />
              </button>
            )}
          />
        </div>

        {visibleAlerts.length > 0 && (
          <AlertChips alerts={visibleAlerts} onDismiss={(id) => setAlerts((prev) => dismissAlert(prev, id))} />
        )}

        {summary != null && <p role="status" className="hv-s4-note">{summary}</p>}

        {status === "offline" || status === "reconnecting" ? (
          <ErrorState
            what={status === "reconnecting" ? t("agents.errorReconnecting") : t("agents.errorDown")}
            why={t("agents.errorClaim")}
            next={{ label: t("machines.checkAgain"), onSelect: () => void session.refresh() }}
            testId="s4-error"
          />
        ) : !confirmed ? (
          <Loading rows={5} testId="s4-loading" />
        ) : (
          <div className="hv-s4-panel" role="tabpanel" data-testid="s4-panel">
            <SectionHeader label={t(TAB_LABEL[active])} count={rows.length} testId="s4-sechead" />
            {active === "all" && current.length > 0 && (
              <p className="hv-s4-statsline">
                {statsLine}
              </p>
            )}
            {rows.length > 0 ? (
              <ul className="hv-s4-rows" data-testid="s4-rows" onKeyDown={onListKeys}>
                {rows.map((terminal) => (
                  <InboxRow key={terminal.key} terminal={terminal} meta={metaByKey[terminal.key]}
                    since={sinceOf(clock, terminal.key, now)} canAct={canAct} busy={busy === terminal.key}
                    replyBusy={replyBusy} replies={replies} indicators={indicators}
                    onOpen={openableKeys.has(terminal.key) ? () => onOpenTerminal(terminal.key) : undefined}
                    onHandled={waitingKeys.has(terminal.key) ? () => setDismissed([...new Set([...dismissed, dismissalKey(terminal)])]) : undefined}
                    onReply={(text) => void sendReply(terminal, text)} onRetry={() => retry(terminal)}
                    rechecking={recheckingKeys.has(terminal.key)}
                    expanded={expanded === terminal.key} onExpand={() => setExpanded((prev) => (prev === terminal.key ? null : terminal.key))}
                    receipt={receipts[terminal.key]} onMarkSeen={() => void markSeen(terminal)} onMarkUnread={() => void markUnread(terminal)} />
                ))}
              </ul>
            ) : (
              <Empty
                message={t(TAB_EMPTY[active])}
                action={<button type="button" className="hv-s4-act" onClick={onOpenWorkbench}>{t("openWorkbench")}</button>}
                testId="s4-empty"
              />
            )}
          </div>
        )}

        {/* The inventory Agents reads is the Machines view's own subject (§2.7): here it is one row. */}
        <div className="hv-s4-machines">
          <Row
            label={t("machinesTitle")}
            meta={t("agents.machinesOnline", { n: machineOnline })}
            state={machineOnline > 0 ? "running" : "off"}
            actions={machinesAction ? (
              <RowAction label={t("agents.openMachines")} icon={<Server size={13} aria-hidden="true" />} onSelect={openMachines} testId="s4-open-machines" />
            ) : undefined}
            onPick={machinesAction ? openMachines : undefined}
            testId="s4-machines"
          />
        </div>
      </div>
    </section>
  );
}

/**
 * One pane, one kit Row (26/40): glyph + word (never colour alone), the pane's title, its
 * Space › Tab › Pane path, and its Open action on hover (always on coarse). Opening the row shows
 * the last steps, how long it has held its state, and the actions this row supports.
 */
function InboxRow({ terminal, meta, since, canAct, busy, replyBusy, replies, indicators, onOpen, onHandled, onReply, onRetry, rechecking, expanded, onExpand, receipt, onMarkSeen, onMarkUnread }: {
  terminal: Terminal; meta?: TerminalMeta; since: number | null; canAct: boolean; busy: boolean;
  replyBusy: string | null; replies: readonly string[]; indicators: IndicatorStyle;
  onOpen?: () => void; onHandled?: () => void; onReply: (text: string) => void; onRetry: () => void;
  rechecking: boolean; expanded: boolean; onExpand: () => void;
  receipt?: SeenReceipt; onMarkSeen: () => void; onMarkUnread: () => void;
}) {
  const { t } = useT();
  const title = displayTitle(terminal, meta);
  const state = terminal.status?.state;
  const word = state != null && state in STATE_KEY ? t(STATE_KEY[state]!) : rechecking ? t("pane.state.rechecking") : "";
  const waiting = state === "blocked" && !!onOpen;
  const turn = receipt?.turn ?? null;
  const unread = isUnread(turn, receipt?.labels ?? {});
  // Retry: a finished turn (or a program that ended) on an hc pane the snapshot still confirms.
  const retryable = terminal.backend === "hc" && !!onOpen && (state === "done" || receipt?.state === "finished");
  const chips = waiting && canAct ? replies.slice(0, 3) : [];
  return (
    <li className="hv-s4-item" data-expanded={expanded || undefined}>
      <Row
        className="hv-s4-rowline"
        state={state != null && state in KIT_STATE ? KIT_STATE[state]! : undefined}
        label={title}
        meta={metaPath(terminal, meta)}
        selected={expanded}
        data-waiting={waiting || undefined}
        data-unread={unread || undefined}
        onPick={onExpand}
        actions={onOpen != null ? (
          <RowAction label={t("agents.open", { pane: title })} icon={<ArrowUpRight size={13} aria-hidden="true" />} onSelect={onOpen} testId="s4-open" />
        ) : undefined}
      />
      {expanded && (
        <div className="hv-s4-detail" data-testid="s4-detail">
          {/* U06: opening a row reads nothing new; no pane text is kept in this page's state, so
              the last steps point at the session that has them. */}
          <p className="hv-s4-steps">{t("agents.openToRead")}</p>
          <p className="hv-s4-statusline">
            {word !== "" && (
              <>
                <span className="hv-s4-mark" aria-hidden="true">{indicatorGlyph(state, indicators) || "\u2022"}</span>
                <span className="hv-s4-word" data-state={state ?? undefined}>{word}</span>
              </>
            )}
            <TimeBadge since={since} label={word !== "" ? word : "unknown"} />
            {unread && <span className="hv-s4-unread" role="img" aria-label="Unread turn" title="A turn ended after the last look" />}
          </p>
          <div className="hv-s4-rowactions">
            {onOpen != null && (
              <button type="button" className="hv-s4-act" data-testid="s4-open-detail" aria-label={t("agents.open", { pane: title })} onClick={onOpen}>{t("agents.openLabel")}</button>
            )}
            {chips.map((text) => (
              <button key={text} type="button" className="hv-s4-reply" title={text} disabled={replyBusy !== null} onClick={() => onReply(text)}>{text}</button>
            ))}
            {onHandled != null && (
              <button type="button" className="hv-s4-act" aria-label={`Mark handled: ${title}`} onClick={onHandled}>{t("agents.handled")}</button>
            )}
            {retryable && (
              <button type="button" className="hv-s4-act" data-testid="s4-retry" onClick={onRetry}>{t("agents.retry")}</button>
            )}
            {terminal.backend === "hc" && canAct && (
              <>
                <button type="button" className="hv-s4-act" disabled={busy} onClick={onMarkSeen}
                  aria-label={turn === null ? "Mark seen" : `Mark seen at turn ${turn}`}>Seen</button>
                <button type="button" className="hv-s4-act" disabled={busy} onClick={onMarkUnread}
                  aria-label="Mark unread">Unread</button>
              </>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
