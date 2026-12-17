/*
 * Delivery for the app-wide notifier (lib/client/notifier.ts decides *what*; this decides *how*):
 *   - the chime, unless the Agents view is on screen (it already chimes for its own alerts);
 *   - an OS notification while the tab is hidden, when the user turned it on and the browser
 *     granted it. Clicking one brings the window forward and opens the pane.
 * Prefs are read at delivery time, so a change in Settings applies to the next event at once.
 */
import { useEffect, useRef } from "react";
import { chime } from "@/lib/client/alerts";
import { getPref } from "@/lib/client/prefs";
import { NOTIFY_DEFAULTS, NOTIFY_KEYS } from "@/lib/client/settings-data";
import { deliverable, emptyWatch, notificationTag, watchStep, type NotifyEvent, type NotifyPrefs, type Watch } from "@/lib/client/notifier";
import { type HostId, hostLabelOf } from "@/lib/client/hosts";
import { useFleetStates } from "@/ui/explorer/useMachineSources";
import { displayTitle } from "@/lib/model";
import { useT } from "@/lib/i18n";
import { showFromWorker } from "@/lib/client/worker-note";

/** Same key the Agents view and Settings use for the chime. */
const SOUND_KEY = "s4.sound";
const MUTED_KEY = "s5.muted";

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
  // The latest handlers without re-running the watch effect on every render.
  const latest = useRef({ t, chimeHere, onOpenPane, onOpenPaneAt });
  latest.current = { t, chimeHere, onOpenPane, onOpenPaneAt };

  useEffect(() => {
    const { t: translate, chimeHere: sounding, onOpenPane: open, onOpenPaneAt: openAt } = latest.current;
    const several = live.length > 1;
    const known = new Set<HostId>();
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
      const prefs = readPrefs();
      const events = deliverable(step.events, prefs, new Date());
      if (events.length === 0) continue;
      if (prefs.sound && sounding) chime(events[0]!.kind === "waiting" ? "blocked" : "ended");
      if (prefs.os && canPostOs() && document.visibilityState === "hidden") {
        const name = several ? hostLabelOf(item.host, translate("explorer4.localHost")) : undefined;
        const openThere = (key: string): void => (openAt ? openAt(item.host.id, key) : item.host.show(key));
        // D01: the tag names the host too, so two hosts with the same pane key are two notifications.
        for (const event of events) postOs(event, translate, openThere, name, item.host.id);
      }
    }
    for (const id of [...watches.current.keys()]) if (!known.has(id)) watches.current.delete(id);
  }, [live]);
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
