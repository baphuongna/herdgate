import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, SlidersHorizontal } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { displayTitle, type Terminal, type TerminalMeta } from "@/lib/model";
import { session, useSession } from "@/lib/client/session";
import type { buildRoster } from "@/lib/client/roster";
import {
  advanceClock, clockTotals, emptyClock, groupByState, indicatorGlyph, indicatorStyleOf,
  INDICATOR_STYLES, sinceOf, stateWord,
  type Clock, type IndicatorStyle,
} from "@/lib/client/agent-clock";
import { advanceAlerts, chime, dismissAlert, emptyAlerts, parseAlertKinds, shownAlerts, unlockSound, type AlertKind } from "@/lib/client/alerts";
import { isUnread, markSeenCall, markUnreadCall, receiptFresh, type SeenTarget } from "@/lib/client/seen";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import { useT } from "@/lib/i18n";
import { AlertChips, SessionStats, TimeBadge } from "@/components/agents/s4-bits";
import "@/styles/s4.css";

/** The row's word for its state; `waiting` is drawn as a glyph *and* a word (never colour alone). */
const STATE_WORD: Record<string, string> = { blocked: "waiting", working: "working", idle: "idle", done: "done" };
/** Marks for the herdr-core machine states; the word beside it always stays. */
const MACHINE_GLYPH: Record<string, string> = { connected: "\u25CF", connecting: "\u25D0", needs_login: "\u26BF", unreachable: "\u00D7" };

/** Per-device preferences this view owns. `s5.muted` is S5's write, read here so the slices share no file. */
const PREF = { dismissed: "s4.dismissed", kinds: "s4.alertKinds", sound: "s4.sound", mode: "s4.mode", indicators: "s4.indicators" } as const;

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

export function AgentsView({ roster, onOpenTerminal, onOpenWorkbench }: {
  roster: ReturnType<typeof buildRoster>;
  onOpenTerminal: (key: string) => void;
  /** The empty state's one action: the Workbench is where a pane is chosen. */
  onOpenWorkbench: () => void;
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
  const [mode, setMode] = usePref<string>(PREF.mode, "states");
  const [indicatorPref, setIndicatorPref] = usePref<string>(PREF.indicators, "classic");
  const indicators = indicatorStyleOf(indicatorPref);
  const [busy, setBusy] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<Record<string, SeenReceipt>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const muted = usePref<string[]>("s5.muted", [])[0];
  const played = useRef<string | null>(null);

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
  const row = (terminal: Terminal, canOpen: boolean, onHandled?: () => void) => (
    <PaneRow key={terminal.key} terminal={terminal} meta={metaByKey[terminal.key]}
      since={sinceOf(clock, terminal.key, now)} canAct={canAct} busy={busy === terminal.key}
      onOpen={canOpen ? () => onOpenTerminal(terminal.key) : undefined} rechecking={recheckingKeys.has(terminal.key)}
      indicators={indicators} onHandled={onHandled}
      expanded={expanded === terminal.key} onExpand={() => setExpanded((prev) => (prev === terminal.key ? null : terminal.key))}
      receipt={receipts[terminal.key]} onMarkSeen={() => void markSeen(terminal)} onMarkUnread={() => void markUnread(terminal)} />
  );
  const rows = (panes: Terminal[], canOpen = true) => panes.map((terminal) => row(terminal, canOpen));

  /** ↑↓ walk the row buttons; Enter opens the focused pane (a click expands it instead). */
  const onListKeys = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Enter") return;
    const buttons = [...(event.currentTarget.querySelectorAll<HTMLButtonElement>(".hv-s4-row-open"))];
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

  const current = terminals.filter((terminal) => openableKeys.has(terminal.key));
  const rechecking = Object.values(inventory).includes("revalidating");
  const incomplete = Object.values(inventory).some((value) => value !== "current" && value !== "unavailable" && value !== "revalidating") ||
    groups.some((group) => group.reachability === "Offline");
  // §3.8: no confirmed snapshot yet is the loading state — five skeleton rows, never a claim that
  // "nothing is waiting" before the host has said anything.
  const loading = !confirmed;
  // §3.8: a connection that is down — or re-dialling after a drop — is the error state. Nothing
  // below is a current claim, and "Check again" is the one thing this view can offer.
  const showError = status === "offline" || status === "reconnecting";
  // The status line only says what the list cannot: a caveat about this snapshot. When the view is
  // empty, loading or down, its own one line already says it (§3.8: one line, one action).
  const summary = showError || loading || !confirmed ? null
    : incomplete ? "Some sources are not current. Only confirmed waiting panes are shown here."
    : !Object.values(inventory).includes("current") ? "No inventory is available from this connection."
    : rechecking && recheckingKeys.size > 0 ? "Re-checking the host's latest snapshot; these panes were waiting a moment ago."
    : rechecking && waitingKeys.size > 0 ? "Re-checking one source; the waiting panes below are confirmed by the other."
    : rechecking ? "Re-checking the host's latest snapshot."
    : waitingKeys.size === 0 ? null
    : "Check the pane’s output before replying. Use pane text or keys, not a new agent prompt.";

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
  const unstableAlerts = !confirmed && alerts.alerts.length === 0;
  const stateGroups = groupByState(clock, now, current.map((terminal) => terminal.key));

  return (
    <section className="hv-s4" aria-label="Agents">
      <div className="hv-s4-inner" data-tick={tick}>
        <div className="hv-s4-bar">
          <div className="hv-s4-inbox-mode" role="group" aria-label="Agents view mode">
            <button type="button" aria-pressed={mode !== "inbox"} onClick={() => setMode("states")}>List</button>
            <button type="button" aria-pressed={mode === "inbox"} onClick={() => setMode("inbox")}>Inbox</button>
          </div>
          {!!waitingKeys.size && <Badge tone="warning">{waitingKeys.size}</Badge>}
          {/* Everything that is not the waiting list itself stays behind one control: the list is the view. */}
          <details className="hv-s4-settings">
            <summary aria-label="Agents options">
              <SlidersHorizontal size={13} aria-hidden="true" /> Options
            </summary>
            <div className="hv-s4-settings-body">
              {/* F01: herdr's two indicator sets, or the plain mark Ovis calls classic; the words stay. */}
              <div className="hv-s4-indicators" role="group" aria-label="Status indicators">
                {INDICATOR_STYLES.map((style) => (
                  <button key={style} type="button" aria-pressed={indicators === style}
                    aria-label={`Status indicators: ${style}`} onClick={() => setIndicatorPref(style)}>
                    <span className="hv-s4-mark" aria-hidden="true">{indicatorGlyph("working", style) || "\u2022"}</span> {style}
                  </button>
                ))}
              </div>
              <label className="hv-s4-check">
                <input type="checkbox" checked={sound} onChange={(event) => {
                  if (event.target.checked) void unlockSound();
                  setSound(event.target.checked);
                }} />
                Chime on new alerts
              </label>
              {sound && <span className="hv-s4-note">{availableSound() ? "Plays while this tab is open." : "The browser will not play audio until you interact with the page."}</span>}
            </div>
          </details>
        </div>

        {!unstableAlerts && (
          <AlertChips alerts={visibleAlerts} kinds={chosen}
            onDismiss={(id) => setAlerts((prev) => dismissAlert(prev, id))}
            onToggleKind={(kind: AlertKind) => setKinds(chosen.includes(kind) ? chosen.filter((item) => item !== kind) : parseAlertKinds([...chosen, kind]))} />
        )}

        <section aria-labelledby="hv-needs-you" className="hv-s4-block">
          <h1 id="hv-needs-you" className="hv-s4-h1">{mode === "inbox" ? "Inbox" : t("agentsTitle")}</h1>
          {summary && <p role="status" className="hv-s4-note">{summary}</p>}
          {showError ? (
            <p className="hv-s4-error" data-tone="danger">
              {status === "reconnecting" ? "Reconnecting: nothing below is a current claim." : "The connection is down. Nothing below is a current claim."}
              <button type="button" className="hv-s4-link" onClick={() => void session.refresh()}>{t("machines.checkAgain")}</button>
            </p>
          ) : loading ? <SkeletonRows /> : mode === "inbox" ? (
            <>
              <p className="hv-s4-note">Waiting panes only, the longest wait first. “Handled” hides a wait on this device until its status changes.</p>
              {inbox.length > 0 ? <ul className="hv-s4-list" onKeyDown={onListKeys}>{inbox.map((terminal) => row(terminal, openableKeys.has(terminal.key), () => setDismissed([...new Set([...dismissed, dismissalKey(terminal)])])))}</ul>
                : <EmptyLine text={waitingKeys.size === 0 ? t("agents.empty") : "Every waiting pane is marked handled on this device. They come back when their status changes."} onOpenWorkbench={onOpenWorkbench} />}
            </>
          ) : (
            <>
              {groups.map((group) => {
                const waiting = group.terminals.filter((terminal) => waitingKeys.has(terminal.key));
                return waiting.length > 0 && (
                  <div key={group.key} className="hv-s4-source" role="group" aria-label={`${group.label}, ${group.source}`}>
                    <h2 className="hv-s4-h2">{group.label} <Parts text={group.source} className="hv-s4-muted" /></h2>
                    <ul className="hv-s4-list" onKeyDown={onListKeys}>{rows(waiting)}</ul>
                  </div>
                );
              })}
              {groups.map((group) => {
                const pending = group.terminals.filter((terminal) => recheckingKeys.has(terminal.key));
                return pending.length > 0 && (
                  <div key={`${group.key}:rechecking`} className="hv-s4-source" role="group" aria-label={`Re-checking, ${group.label}`}>
                    <h2 className="hv-s4-h2">{group.label} <Parts text={group.source} className="hv-s4-muted" /> <span className="hv-s4-muted">re-checking</span></h2>
                    <ul className="hv-s4-list" onKeyDown={onListKeys}>{rows(pending, false)}</ul>
                  </div>
                );
              })}
              {/* One line and one action only when the list itself has nothing to draw. */}
              {inbox.length === 0 && recheckingKeys.size === 0 && current.length === 0 && (
                <EmptyLine text={t("agents.empty")} onOpenWorkbench={onOpenWorkbench} />
              )}
            </>
          )}
        </section>

        {/* The inventory Agents reads is the Machines view's own subject (§2.7): here it is one
            line that says how much there is and how much of it is confirmed, opened on demand. */}
        <section aria-labelledby="hv-machines" className="hv-s4-block">
          <h2 id="hv-machines" className="hv-s4-h2">{t("machinesTitle")}</h2>
          <details className="hv-s4-machines-fold">
            <summary aria-label="Machine inventory">
              {groups.filter((group) => group.reachability === "Online").length} online
              {groups.some((group) => group.reachability === "Unverified") ? `, ${groups.filter((group) => group.reachability === "Unverified").length} ${t("unverified").toLowerCase()}` : ""}
            </summary>
            <ul className="hv-s4-hosts">
          {groups.map((group) => {
            const freshness = inventory[group.backend];
            // While re-checking, every row is simply the last reported one; nothing is "unavailable" yet.
            const cached = freshness === "revalidating" ? [] : group.terminals.filter((terminal) => !openableKeys.has(terminal.key));
            return (
              <li key={group.key} className="hv-s4-host" data-reachability={group.reachability}>
                <span className="hv-s4-host-name">{group.label}</span>
                {/* Trust is a word, and "Unverified" is what an unconfirmed inventory may claim. */}
                <span className="hv-s4-host-state" data-reachability={group.reachability}>
                  <span aria-hidden="true">{group.reachability === "Online" ? "\u25CF" : group.reachability === "Offline" ? "\u00D7" : "?"}</span>{" "}
                  {group.reachability === "Unverified" ? t("unverified") : group.reachability}
                </span>
                <Parts text={group.source} className="hv-s4-muted" />
                <span className="hv-s4-muted">{group.terminals.length} {freshness === "current" ? "reported" : freshness === "revalidating" ? "last reported" : "cached"} panes</span>
                {freshness === "stale" && <Badge size="sm" tone="warning">{t("agents.notCurrent")}</Badge>}
                {freshness === "pending" && <Badge size="sm">Syncing</Badge>}
                {freshness === "revalidating" && <Badge size="sm">Re-checking</Badge>}
                {cached.length > 0 && (
                  <details className="hv-s4-host-more">
                    <summary>{cached.length} unavailable</summary>
                    <ul className="hv-s4-list" onKeyDown={onListKeys}>{rows(cached, false)}</ul>
                  </details>
                )}
              </li>
            );
          })}
            </ul>
            {groups.length === 0 && <EmptyLine text="No machine or session inventory yet." onOpenWorkbench={onOpenWorkbench} />}
          </details>
        </section>

        {/* The whole roster by state (F01) is the second question, not the first: it folds to one
            line and expands into the same one-line rows. §2.7's one-line list is the waiting list. */}
        {stateGroups.length > 0 && (
          <details className="hv-s4-roster">
            <summary>
              All panes <span className="hv-s4-count">{current.length}</span>
              <span className="hv-s4-roster-states">
                {stateGroups.map((group) => (
                  <span key={group.state} className="hv-s4-muted">
                    <span aria-hidden="true">{indicatorGlyph(group.state, indicators)}</span> {group.label} {group.keys.length}
                  </span>
                ))}
              </span>
            </summary>
            {stateGroups.map((group) => (
              <section key={group.state} aria-label={`${group.label}, ${group.keys.length}`} className="hv-s4-group">
                <h2 className="hv-s4-h2">
                  <span className="hv-s4-mark" aria-hidden="true">{indicatorGlyph(group.state, indicators)}</span> {group.label} <span className="hv-s4-count">{group.keys.length}</span>
                </h2>
                <ul className="hv-s4-list" onKeyDown={onListKeys}>{rows(group.keys.map((key) => current.find((terminal) => terminal.key === key)!))}</ul>
              </section>
            ))}
          </details>
        )}

        {current.length > 0 && <SessionStats totals={clockTotals(clock)} rows={current.length} />}
      </div>
    </section>
  );
}

function availableSound(): boolean {
  return typeof (globalThis as { AudioContext?: unknown }).AudioContext !== "undefined"
    || typeof (globalThis as { webkitAudioContext?: unknown }).webkitAudioContext !== "undefined";
}

/** A model string joined with ` · `, drawn with a hairline between its parts (G63: never the glyph). */
function Parts({ text, className }: { text: string; className?: string }) {
  return (
    <span className={className ? `${className} hv-s4-parts` : "hv-s4-parts"}>
      {text.split(" · ").filter(Boolean).map((part, index) => <span key={`${index}:${part}`}>{part}</span>)}
    </span>
  );
}

/** §3.8: five 28 px rows while the first snapshot is on its way — never a made-up row. */
function SkeletonRows() {
  const { t } = useT();
  return (
    <ul className="hv-s4-list hv-s4-skeleton" aria-busy="true" aria-label={t("agents.loading")}>
      {[0, 1, 2, 3, 4].map((index) => <li key={index} className="hv-s4-row" />)}
    </ul>
  );
}

/** §3.8: one line and one action, never a card of advice. */
function EmptyLine({ text, onOpenWorkbench }: { text: string; onOpenWorkbench: () => void }) {
  const { t } = useT();
  return (
    <p className="hv-s4-empty">
      <span>{text}</span>
      <button type="button" className="hv-s4-link" onClick={onOpenWorkbench}>{t("openWorkbench")}</button>
    </p>
  );
}

/**
 * One pane, one line (§2.7): state glyph · name (bold) · workspace (muted) · backend (muted) · state
 * word · key (mono, right) · Open. The row button is the whole line and expands the details; "Open" is
 * the one write-side action and is offered only for a pane the latest snapshot still confirms.
 */
function PaneRow({ terminal, meta, since, canAct, busy, onOpen, rechecking = false, expanded, onExpand, onHandled, receipt, onMarkSeen, onMarkUnread, indicators = "classic" }: {
  terminal: Terminal; meta?: TerminalMeta; since: number | null; canAct: boolean; busy: boolean;
  onOpen?: () => void; rechecking?: boolean;
  expanded: boolean; onExpand: () => void;
  /** Inbox only: hide this wait on this device until its status changes. */
  onHandled?: () => void;
  receipt?: SeenReceipt;
  onMarkSeen: () => void; onMarkUnread: () => void;
  indicators?: IndicatorStyle;
}) {
  const { t } = useT();
  const title = displayTitle(terminal, meta);
  const state = onOpen || rechecking ? STATE_WORD[terminal.status?.state ?? ""] : undefined;
  const waiting = terminal.status?.state === "blocked" && !!onOpen;
  const turn = receipt?.turn ?? null;
  const unread = isUnread(turn, receipt?.labels ?? {});
  const workspace = meta?.workspaceLabel ?? terminal.workspaceId ?? terminal.machine;
  const word = state ?? (rechecking ? "re-checking" : "");
  return (
    <li className="hv-s4-row" data-waiting={waiting || undefined} data-state={terminal.status?.state ?? "none"} data-expanded={expanded || undefined}>
      <div className="hv-s4-row-line">
        <button type="button" className="hv-s4-row-open" aria-expanded={expanded}
          aria-label={t("agents.row", { pane: title, workspace: workspace ?? "no workspace", state: word || "unknown" })}
          onClick={onExpand}>
          <span className="hv-s4-glyph" aria-hidden="true">{indicatorGlyph(terminal.status?.state, indicators) || "\u2022"}</span>
          {/* The word, not only the mark: a waiting row says "waiting" (§2.7, G40-adjacent). */}
          <span className="hv-s4-name">{title}</span>
          {workspace && <span className="hv-s4-ws">{workspace}</span>}
          <span className="hv-s4-backend">{terminal.backend}</span>
          {word && <span className="hv-s4-word" data-state={terminal.status?.state ?? undefined}>{word}</span>}
          {rechecking && <span className="hv-s4-word" data-state="unknown">re-checking</span>}
          <TimeBadge since={since} label={stateWord(terminal.status?.state)} />
          {unread && <span className="hv-s4-unread" role="img" aria-label="Unread turn" title="A turn ended after the last look" />}
          <span className="hv-s4-key">{terminal.id}</span>
          <ChevronRight size={13} className="hv-s4-chevron" aria-hidden="true" />
        </button>
        {onOpen
          ? <Button variant={waiting ? "primary" : "secondary"} size="sm" className="hv-s4-open" aria-label={t("agents.open", { pane: title })} onClick={onOpen}>Open</Button>
          : <span className="hv-s4-open" data-disabled="true" title="This pane is not confirmed by a current snapshot yet.">Open</span>}
      </div>
      {expanded && (
        <div className="hv-s4-detail">
          {terminal.status?.msg && <p className="hv-s4-note">{terminal.status.msg}</p>}
          <dl className="hv-s4-facts">
            <div><dt>Agent</dt><dd>{meta?.agentName ?? terminal.status?.app ?? "none reported"}</dd></div>
            <div><dt>Workspace</dt><dd>{meta?.workspaceLabel ?? terminal.workspaceId ?? "not reported"}</dd></div>
            <div><dt>Tab</dt><dd>{meta?.tabLabel ?? terminal.tabId ?? "not reported"}</dd></div>
            <div><dt>Session</dt><dd>{meta?.agentSessionSource ?? "not reported"}</dd></div>
            <div><dt>Path</dt><dd>{meta?.foregroundCwd ?? terminal.cwd ?? "not reported"}</dd></div>
            <div><dt>Key</dt><dd>{terminal.key}</dd></div>
            <div><dt>Turn</dt><dd>{turn === null ? "not read" : String(turn)}</dd></div>
            {meta?.cols && meta?.rows ? <div><dt>Size</dt><dd>{meta.cols} × {meta.rows}</dd></div> : null}
            {typeof meta?.scrollOffset === "number" ? <div><dt>Scroll</dt><dd>{meta.scrollOffset === 0 ? "at the bottom" : `${meta.scrollOffset} rows up`}</dd></div> : null}
          </dl>
          {onHandled && (
            <span className="hv-s4-seen">
              <Button variant="ghost" size="sm" className="hv-s4-seen-btn" aria-label={`Mark handled: ${title}`} onClick={onHandled}>Handled</Button>
            </span>
          )}
          {terminal.backend === "hc" && canAct && (
            <span className="hv-s4-seen">
              <Button variant="ghost" size="sm" className="hv-s4-seen-btn" disabled={busy} onClick={onMarkSeen}
                aria-label={turn === null ? "Mark seen" : `Mark seen at turn ${turn}`}>Seen</Button>
              <Button variant="ghost" size="sm" className="hv-s4-seen-btn" disabled={busy} onClick={onMarkUnread}
                aria-label="Mark unread">Unread</Button>
            </span>
          )}
        </div>
      )}
    </li>
  );
}
