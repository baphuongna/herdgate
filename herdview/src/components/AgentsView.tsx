import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Bot, Inbox, Terminal as TerminalIcon } from "lucide-react";
import { Badge, type BadgeTone } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { displayTitle, type Terminal, type TerminalMeta } from "@/lib/model";
import { session, useSession } from "@/lib/client/session";
import type { buildRoster } from "@/lib/client/roster";
import {
  advanceClock, clockTotals, emptyClock, groupByState, indicatorGlyph, indicatorStyleOf,
  INDICATOR_STYLES, sinceOf, stateWord,
  type Clock, type ClockState, type IndicatorStyle,
} from "@/lib/client/agent-clock";
import { advanceAlerts, chime, dismissAlert, emptyAlerts, parseAlertKinds, shownAlerts, unlockSound, type AlertKind } from "@/lib/client/alerts";
import { isUnread, markSeenCall, markUnreadCall, receiptFresh, type SeenTarget } from "@/lib/client/seen";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import { AlertChips, SeenControls, SessionStats, TimeBadge } from "@/components/agents/s4-bits";
import "@/styles/s4.css";

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  blocked: { label: "Waiting", tone: "warning" },
  working: { label: "Working", tone: "info" },
  idle: { label: "Idle", tone: "neutral" },
  done: { label: "Done", tone: "success" },
};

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

export function AgentsView({ roster, onOpenTerminal }: { roster: ReturnType<typeof buildRoster>; onOpenTerminal: (key: string) => void }) {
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
  const rows = (panes: Terminal[], canOpen = true) => panes.map((terminal) => (
    <PaneRow key={terminal.key} terminal={terminal} meta={metaByKey[terminal.key]}
      since={sinceOf(clock, terminal.key, now)} canAct={canAct} busy={busy === terminal.key}
      onOpen={canOpen ? () => onOpenTerminal(terminal.key) : undefined} rechecking={recheckingKeys.has(terminal.key)}
      indicators={indicators}
      receipt={receipts[terminal.key]} onMarkSeen={() => void markSeen(terminal)} onMarkUnread={() => void markUnread(terminal)} />
  ));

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
  const summary = status !== "online" ? "Connect to check which panes are waiting."
    : incomplete ? "Some sources are not current. Only confirmed waiting panes are shown here."
    : !Object.values(inventory).includes("current") ? "No inventory is available from this connection."
    : rechecking && recheckingKeys.size > 0 ? "Re-checking the host's latest snapshot; these panes were waiting a moment ago."
    : rechecking && waitingKeys.size > 0 ? "Re-checking one source; the waiting panes below are confirmed by the other."
    : rechecking ? "Re-checking the host's latest snapshot."
    : waitingKeys.size === 0 ? "No waiting panes in the latest snapshot."
    : "Check the pane’s output before replying. Use pane text or keys, not a new agent prompt.";

  // F03: the inbox is the waiting rows, longest wait first, minus what this device already handled.
  const handled = new Set(dismissed);
  const inboxAll = [...waitingKeys].map((key) => terminals.find((terminal) => terminal.key === key)).filter((terminal): terminal is Terminal => terminal !== undefined);
  const inbox = inboxAll.filter((terminal) => !handled.has(dismissalKey(terminal)))
    .sort((a, b) => (clock.rows[a.key]?.since ?? now) - (clock.rows[b.key]?.since ?? now));
  // A mark for a wait that has ended (or a row that is gone) is not kept: the list does not grow forever.
  useEffect(() => {
    const live = new Set(inboxAll.map(dismissalKey));
    const kept = dismissed.filter((key) => live.has(key));
    if (kept.length !== dismissed.length) setDismissed(kept);
  }, [dismissed, inboxAll, setDismissed]);
  const unstableAlerts = !confirmed && alerts.alerts.length === 0;

  return (
    <section className="min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-label="Agents">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 p-3 sm:p-5" data-tick={tick}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="hv-s4-inbox-mode" role="group" aria-label="Agents view mode">
            <button type="button" aria-pressed={mode !== "inbox"} onClick={() => setMode("states")}>List</button>
            <button type="button" aria-pressed={mode === "inbox"} onClick={() => setMode("inbox")}>Inbox</button>
          </div>
          {/* F01: herdr's two indicator sets, or the plain mark Ovis calls classic; the words stay. */}
          <div className="hv-s4-indicators" role="group" aria-label="Status indicators">
            {INDICATOR_STYLES.map((style) => (
              <button key={style} type="button" aria-pressed={indicators === style}
                aria-label={`Status indicators: ${style}`} onClick={() => setIndicatorPref(style)}>
                <span className="hv-s4-mark" aria-hidden="true">{indicatorGlyph("working", style) || "•"}</span> {style}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1.5 text-xs text-(--aui-muted)">
            <input type="checkbox" checked={sound} onChange={(event) => {
              if (event.target.checked) void unlockSound();
              setSound(event.target.checked);
            }} />
            Chime on new alerts
          </label>
          {sound && <span className="text-xs text-(--aui-muted)">{availableSound() ? "Plays while this tab is open." : "The browser will not play audio until you interact with the page."}</span>}
        </div>

        {!unstableAlerts && (
          <AlertChips alerts={visibleAlerts} kinds={chosen}
            onDismiss={(id) => setAlerts((prev) => dismissAlert(prev, id))}
            onToggleKind={(kind: AlertKind) => setKinds(chosen.includes(kind) ? chosen.filter((item) => item !== kind) : parseAlertKinds([...chosen, kind]))} />
        )}

        <section aria-labelledby="hv-needs-you">
          <div className="flex items-center gap-2">
            <h1 id="hv-needs-you" className="text-lg font-semibold">{mode === "inbox" ? "Inbox" : "Needs you"}</h1>
            {!!waitingKeys.size && <Badge tone="warning">{waitingKeys.size}</Badge>}
          </div>
          <p role="status" className="mt-1 mb-3 text-sm text-(--aui-muted)">{summary}</p>
          {mode === "inbox" ? (
            <>
              <p className="mb-2 text-xs text-(--aui-muted)">
                Waiting panes only, the longest wait first. “Handled” hides a wait on this device until its status changes.
              </p>
              {inbox.length > 0 ? <ul className="space-y-2">{inbox.map((terminal) => (
                <PaneRow key={terminal.key} terminal={terminal} meta={metaByKey[terminal.key]}
                  since={sinceOf(clock, terminal.key, now)} canAct={canAct} busy={busy === terminal.key}
                  onOpen={openableKeys.has(terminal.key) ? () => onOpenTerminal(terminal.key) : undefined}
                  rechecking={recheckingKeys.has(terminal.key)}
                  indicators={indicators}
                  onHandled={() => setDismissed([...new Set([...dismissed, dismissalKey(terminal)])])}
                  receipt={receipts[terminal.key]} onMarkSeen={() => void markSeen(terminal)} onMarkUnread={() => void markUnread(terminal)} />
              ))}</ul> : (
                <p className="text-sm text-(--aui-muted)">
                  {waitingKeys.size === 0 ? "Nothing is waiting right now." : "Every waiting pane is marked handled on this device. They come back when their status changes."}
                </p>
              )}
            </>
          ) : (
            <>
              {groups.map((group) => {
                const waiting = group.terminals.filter((terminal) => waitingKeys.has(terminal.key));
                return waiting.length > 0 && (
                  <div key={group.key} className="mb-3" role="group" aria-label={`${group.label} · ${group.source}`}>
                    <h2 className="mb-1 wrap-anywhere text-sm font-medium">{group.label} <span className="text-xs text-(--aui-muted)">· {group.source}</span></h2>
                    <ul className="space-y-2">{rows(waiting)}</ul>
                  </div>
                );
              })}
              {groups.map((group) => {
                const pending = group.terminals.filter((terminal) => recheckingKeys.has(terminal.key));
                return pending.length > 0 && (
                  <div key={`${group.key}:rechecking`} className="mb-3" role="group" aria-label={`Re-checking · ${group.label}`}>
                    <h2 className="mb-1 wrap-anywhere text-sm font-medium">{group.label} <span className="text-xs text-(--aui-muted)">· {group.source} · re-checking</span></h2>
                    <ul className="space-y-2">{rows(pending, false)}</ul>
                  </div>
                );
              })}
            </>
          )}
        </section>

        <section aria-labelledby="hv-machines">
          <h2 id="hv-machines" className="text-base font-semibold">Machines</h2>
          <p className="mt-1 mb-3 text-sm text-(--aui-muted)">Read-only inventory from the connected host, not a network scan.</p>
          {groups.length > 0 ? <ul className="grid gap-2 sm:grid-cols-2">{groups.map((group) => {
            const freshness = inventory[group.backend];
            // While re-checking, every row is simply the last reported one; nothing is "unavailable" yet.
            const cached = freshness === "revalidating" ? [] : group.terminals.filter((terminal) => !openableKeys.has(terminal.key));
            return (
              <li key={group.key} className="min-w-0 rounded-(--aui-radius) border border-(--aui-border) bg-(--hv-rail) p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="wrap-anywhere text-sm font-semibold">{group.label}</h3>
                  <Badge size="sm" tone={group.reachability === "Online" ? "success" : "neutral"}>{group.reachability}</Badge>
                  {freshness === "stale" && <Badge size="sm" tone="warning">Not current</Badge>}
                  {freshness === "pending" && <Badge size="sm">Syncing</Badge>}
                  {freshness === "revalidating" && <Badge size="sm">Re-checking</Badge>}
                </div>
                <p className="mt-1 wrap-anywhere text-xs text-(--aui-muted)">{group.source} · {group.terminals.length} {freshness === "current" ? "reported" : freshness === "revalidating" ? "last reported" : "cached"} panes</p>
                {cached.length > 0 && <details className="mt-2 text-sm"><summary className="cursor-pointer">Unavailable panes · {cached.length}</summary><ul className="mt-2 space-y-2">{rows(cached, false)}</ul></details>}
              </li>
            );
          })}</ul> : <p className="text-sm text-(--aui-muted)">No machine or session inventory yet.</p>}
        </section>

        {groupByState(clock, now, current.map((terminal) => terminal.key)).map((group) => (
          <section key={group.state} aria-label={`${group.label} · ${group.keys.length}`} className="hv-s4-group">
            <h2 className="mb-2 text-sm font-semibold text-(--aui-muted)">
              <StateMark state={group.state} style={indicators} /> {group.label} · {group.keys.length}
            </h2>
            <ul className="space-y-2">{rows(group.keys.map((key) => current.find((terminal) => terminal.key === key)!))}</ul>
          </section>
        ))}

        {current.length > 0 && <SessionStats totals={clockTotals(clock)} rows={current.length} />}
      </div>
    </section>
  );
}

function availableSound(): boolean {
  return typeof (globalThis as { AudioContext?: unknown }).AudioContext !== "undefined"
    || typeof (globalThis as { webkitAudioContext?: unknown }).webkitAudioContext !== "undefined";
}

/** The state's mark, so a group's rows read the same in every indicator set (F01: the word stays). */
function StateMark({ state, style }: { state: ClockState; style: IndicatorStyle }) {
  return <span className="hv-s4-mark" aria-hidden="true">{indicatorGlyph(state, style)}</span>;
}

function PaneRow({ terminal, meta, since, canAct, busy, onOpen, rechecking = false, onHandled, receipt, onMarkSeen, onMarkUnread, indicators = "classic" }: {
  terminal: Terminal; meta?: TerminalMeta; since: number | null; canAct: boolean; busy: boolean;
  onOpen?: () => void; rechecking?: boolean; onHandled?: () => void;
  receipt?: SeenReceipt;
  onMarkSeen: () => void; onMarkUnread: () => void;
  indicators?: IndicatorStyle;
}) {
  const title = displayTitle(terminal, meta);
  const state = onOpen || rechecking ? STATUS[terminal.status?.state ?? ""] : undefined;
  const waiting = state?.label === "Waiting";
  const agent = meta?.agentName ?? terminal.status?.app;
  const turn = receipt?.turn ?? null;
  const unread = isUnread(turn, receipt?.labels ?? {});
  return (
    <li className={`flex items-start gap-2.5 rounded-(--aui-radius) border p-2.5 sm:p-3 ${waiting ? "border-(--aui-warning)/35 bg-(--aui-warning-soft)" : "border-(--aui-border) bg-(--hv-rail)"}`}>
      {state || agent ? <Bot size={16} className="mt-0.5 shrink-0 text-(--aui-primary)" aria-hidden="true" /> : <TerminalIcon size={16} className="mt-0.5 shrink-0 text-(--aui-muted)" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="wrap-anywhere text-sm font-semibold">{title}</h3>
          {state && <Badge size="sm" tone={state.tone}><span className="hv-s4-mark" aria-hidden="true">{indicatorGlyph(terminal.status?.state, indicators)}</span>{state.label}</Badge>}
          {rechecking && <Badge size="sm">Re-checking</Badge>}
          {terminal.status?.state && <TimeBadge since={since} label={stateWord(terminal.status.state)} />}
          {unread && <span className="hv-s4-unread" role="img" aria-label="Unread turn" title="A turn ended after the last look" />}
        </div>
        <p className="mt-0.5 wrap-anywhere text-xs text-(--aui-muted)">
          {[meta?.workspaceLabel ?? terminal.workspaceId ?? terminal.machine, agent, terminal.backend, terminal.id].filter(Boolean).join(" · ")}
        </p>
        {onOpen && (terminal.status?.msg || waiting) && (
          <p className="mt-1.5 wrap-anywhere text-xs text-(--aui-ink)">{terminal.status?.msg || "The backend reports this pane is waiting. Open it to inspect the request."}</p>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        {onOpen && <Button variant={waiting ? "primary" : "secondary"} size="sm" className="min-h-10 shrink-0" icon={<ArrowUpRight size={14} aria-hidden="true" />} aria-label={`Open pane: ${title}`} onClick={onOpen}>
          Open pane
        </Button>}
        {onHandled && <Button variant="ghost" size="sm" className="min-h-8" icon={<Inbox size={13} aria-hidden="true" />} aria-label={`Mark handled: ${title}`} onClick={onHandled}>Handled</Button>}
        {terminal.backend === "hc" && canAct && (
          <SeenControls unread={unread} turn={turn} busy={busy}
            onMarkSeen={onMarkSeen}
            onMarkUnread={onMarkUnread} />
        )}
      </div>
    </li>
  );
}
