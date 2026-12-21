/*
 * Delivery for the app-wide notifier (lib/client/notifier.ts decides *what*; this decides *how*):
 *   - the chime, unless the Agents view is on screen (it already chimes for its own alerts);
 *   - an OS notification while the tab is hidden, when the user turned it on and the browser
 *     granted it. Clicking one brings the window forward and opens the pane.
 * Prefs are read at delivery time, so a change in Settings applies to the next event at once.
 */
import { useEffect, useRef, useState } from "react";
import { chime } from "@/lib/client/alerts";
import { getPref } from "@/lib/client/prefs";
import { NOTIFY_DEFAULTS, NOTIFY_KEYS } from "@/lib/client/settings-data";
import { deliverable, emptyWatch, notificationTag, parseAttentionNotify, watchStep, type AttentionNotify, type NotifyEvent, type NotifyPrefs, type Watch } from "@/lib/client/notifier";
import { type HostId, hostLabelOf } from "@/lib/client/hosts";
import { useFleetStates } from "@/ui/explorer/useMachineSources";
import { displayTitle } from "@/lib/model";
import { useT } from "@/lib/i18n";
import { showFromWorker } from "@/lib/client/worker-note";

/** Same key the Agents view and Settings use for the chime. */
const SOUND_KEY = "s4.sound";
const MUTED_KEY = "s5.muted";
/** learn-3 ticket 02: "Also push when an agent finishes" — the server's finished edge honours it here too. */
const FINISHED_KEY = "s12.push.finished";
import { requestRevealEntry } from "@/ui/chat/reveal-request.ts";

function readPrefs(): NotifyPrefs {
  return {
    os: getPref<boolean>(NOTIFY_KEYS.os, NOTIFY_DEFAULTS.os),
    sound: getPref<boolean>(SOUND_KEY, false),
    waiting: getPref<boolean>(NOTIFY_KEYS.waiting, NOTIFY_DEFAULTS.waiting),
    error: getPref<boolean>(NOTIFY_KEYS.error, NOTIFY_DEFAULTS.error),
    disconnected: getPref<boolean>(NOTIFY_KEYS.disconnected, NOTIFY_DEFAULTS.disconnected),
    quiet: getPref<boolean>(NOTIFY_KEYS.quiet, NOTIFY_DEFAULTS.quiet),
    quietStart: getPref<string>(NOTIFY_KEYS.quietStart, NOTIFY_DEFAULTS.quietStart),
    quietEnd: getPref<string>(NOTIFY_KEYS.quietEnd, NOTIFY_DEFAULTS.quietEnd),
  };
}

/** True when the page may post: the API exists and the user granted it. */
function canPostOs(): boolean {
  const api = globalThis.Notification;
  return api !== undefined && api.permission === "granted";
}

/**
 * Đợt 5: one watch per host in the fleet. A pane that starts waiting on any connected host is news,
 * the chime sounds once, and an OS notification names the host when several are connected; clicking
 * it brings that host on screen with the pane.
 */
export function useNotifier({ chimeHere, onOpenPane, onOpenPaneAt }: {
  chimeHere: boolean;
  onOpenPane: (key: string) => void;
  onOpenPaneAt?: (host: HostId, key: string) => void;
}): void {
  const { t } = useT();
  const live = useFleetStates();
  const watches = useRef(new Map<HostId, Watch>());
  // learn-orca-paseo-3 ticket 03: hosts whose server watches attention send `attention.notify` (one verdict per
  // edge: which client shows the OS note). For those the page keeps the chime and drops its own OS note below.
  const [serverWatched, setServerWatched] = useState<ReadonlySet<HostId>>(() => new Set());
  // Bumped when a drop's grace elapses, so the watch effect steps again without a state change.
  const [tick, setTick] = useState(0);
  // The latest handlers without re-running the watch effect on every render.
  const latest = useRef({ t, chimeHere, onOpenPane, onOpenPaneAt });
  latest.current = { t, chimeHere, onOpenPane, onOpenPaneAt };

  useEffect(() => {
    const { t: translate, chimeHere: sounding, onOpenPane: open, onOpenPaneAt: openAt } = latest.current;
    const several = live.length > 1;
    const known = new Set<HostId>();
    let soonestRetry: number | undefined;
    for (const item of live) {
      known.add(item.host.id);
      const { terminals, metaByKey } = item.state;
      const step = watchStep(watches.current.get(item.host.id) ?? emptyWatch(), {
        status: item.state.status,
        inventory: item.state.inventory,
        terminals: terminals.map((pane) => ({ key: pane.key, backend: pane.backend, title: displayTitle(pane, metaByKey[pane.key]), state: pane.status?.state ?? null })),
        muted: item.host.prefs.readList(MUTED_KEY),
      });
      watches.current.set(item.host.id, step.watch);
      if (step.retryIn !== undefined && (soonestRetry === undefined || step.retryIn < soonestRetry)) soonestRetry = step.retryIn;
      const prefs = readPrefs();
      const events = deliverable(step.events, prefs, new Date());
      if (events.length === 0) continue;
      if (prefs.sound && sounding) chime(events[0]!.kind === "waiting" ? "blocked" : "ended");
      if (prefs.os && canPostOs() && document.visibilityState === "hidden" && !serverWatched.has(item.host.id)) {
        const name = several ? hostLabelOf(item.host, translate("explorer4.localHost")) : undefined;
        const openThere = (key: string): void => (openAt ? openAt(item.host.id, key) : item.host.show(key));
        // D01: the tag names the host too, so two hosts with the same pane key are two notifications.
        for (const event of events) postOs(event, translate, openThere, name, item.host.id);
      }
    }
    for (const id of [...watches.current.keys()]) if (!known.has(id)) watches.current.delete(id);
    const timer = soonestRetry === undefined ? undefined : window.setTimeout(() => setTick((value) => value + 1), soonestRetry);
    return () => { if (timer !== undefined) window.clearTimeout(timer); };
  }, [live, serverWatched, tick]);

  // Which hosts watch attention: read from each hello, kept as one set so the effect above compares cheaply.
  useEffect(() => {
    const watched = new Set(live.filter((item) => item.host.getState().hello?.attention === true).map((item) => item.host.id));
    setServerWatched((before) => (before.size === watched.size && [...watched].every((id) => before.has(id)) ? before : watched));
  }, [live]);

  // The server's verdict (ticket 03): chime for every client (unless muted here), the OS note only for the one it chose.
  useEffect(() => {
    const stops = live.map((item) => item.host.onAttentionNotify((data) => {
      const note = parseAttentionNotify(data);
      if (!note) return;
      const { t: translate, chimeHere: sounding, onOpenPane: open, onOpenPaneAt: openAt } = latest.current;
      const prefs = readPrefs();
      const kind = note.reason;
      if (kind === "waiting" ? prefs.waiting : getPref<boolean>(FINISHED_KEY, false)) {
        if (prefs.sound && sounding) chime(kind === "waiting" ? "blocked" : "ended");
        if (note.shouldNotify && prefs.os && canPostOs()) {
          const several = live.length > 1;
          const name = several ? hostLabelOf(item.host, translate("explorer4.localHost")) : undefined;
          const openThere = (key: string): void => (openAt ? openAt(item.host.id, key) : item.host.show(key));
          postVerdict(note, translate, openThere, name, item.host.id);
        }
      }
    }));
    return () => { for (const stop of stops) stop(); };
  }, [live]);
}

/** The OS note for a server verdict: the pane's name and the agent's words; a click opens the pane and reveals the entry. */
function postVerdict(note: AttentionNotify, t: ReturnType<typeof useT>["t"], open: (key: string) => void, host?: string, hostId?: string): void {
  const title = note.reason === "waiting" ? t("shell4.notify.waiting") : t("shell4.notify.finished");
  const body = note.body || (note.reason === "waiting" ? t("shell4.notify.waitingBody", { title: note.title }) : note.title);
  const text = host ? t("shell4.notify.onHost", { body, host }) : body;
  const pane = note.paneKey;
  const tag = hostId === undefined ? `${pane}:${note.reason}` : notificationTag(hostId, { kind: note.reason, terminalKey: pane, title: note.title } as NotifyEvent);
  const show = (): void => {
    try {
      const osNote = new Notification(`${title} · ${note.title}`.slice(0, 200), { body: text, tag });
      osNote.onclick = () => {
        window.focus();
        open(pane);
        if (note.entry) requestRevealEntry(note.entry, pane);
        osNote.close();
      };
    } catch (error) {
      console.warn("herdview: OS notification failed", error);
      void showFromWorker({ title: `${title} · ${note.title}`.slice(0, 200), body: text, tag, host: hostId, pane, entry: note.entry ?? undefined }).catch(() => false);
    }
  };
  // Android Chrome only posts from a service worker (ticket 02, target 7): the worker's note carries the entry too.
  void showFromWorker({ title: `${title} · ${note.title}`.slice(0, 200), body: text, tag, host: hostId, pane, entry: note.entry ?? undefined }).then(
    (shown) => { if (!shown) show(); },
    () => show(),
  );
}

function postOs(event: NotifyEvent, t: ReturnType<typeof useT>["t"], open: (key: string) => void, host?: string, hostId?: string): void {
  const waiting = event.kind === "waiting";
  const title = waiting ? t("shell4.notify.waiting") : t("shell4.notify.disconnected");
  const body = waiting ? t("shell4.notify.waitingBody", { title: event.title }) : t("shell4.notify.disconnectedBody");
  const text = host ? t("shell4.notify.onHost", { body, host }) : body;
  try {
    // `tag` folds repeats for one pane of one host into one notification instead of a stack.
    const note = new Notification(title, { body: text, tag: hostId === undefined ? (event.terminalKey || event.kind) : notificationTag(hostId, event) });
    note.onclick = () => {
      window.focus();
      if (event.terminalKey) open(event.terminalKey);
      note.close();
    };
  } catch (error) {
    // Android Chrome only posts from a service worker: the worker is asked to show the same note (ticket 02, target 7),
    // with the push's own data, so a click takes the same door. The in-app chips carry the event either way.
    console.warn("herdview: OS notification failed", error);
    const pane = event.terminalKey || undefined;
    void showFromWorker({ title, body: text, tag: hostId === undefined ? (pane ?? event.kind) : notificationTag(hostId, event), host: hostId, pane }).catch(() => false);
  }
}
