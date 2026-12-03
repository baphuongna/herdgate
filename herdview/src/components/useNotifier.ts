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
import { deliverable, emptyWatch, watchStep, type NotifyEvent, type NotifyPrefs } from "@/lib/client/notifier";
import { useSession } from "@/lib/client/session";
import { displayTitle } from "@/lib/model";
import { useT } from "@/lib/i18n";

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

export function useNotifier({ chimeHere, onOpenPane }: { chimeHere: boolean; onOpenPane: (key: string) => void }): void {
  const { t } = useT();
  const { status, inventory, terminals, metaByKey } = useSession();
  const watch = useRef(emptyWatch());
  // The latest handlers without re-running the watch effect on every render.
  const latest = useRef({ t, chimeHere, onOpenPane });
  latest.current = { t, chimeHere, onOpenPane };

  useEffect(() => {
    const step = watchStep(watch.current, {
      status,
      inventory,
      terminals: terminals.map((pane) => ({ key: pane.key, backend: pane.backend, title: displayTitle(pane, metaByKey[pane.key]), state: pane.status?.state ?? null })),
      muted: getPref<string[]>(MUTED_KEY, []),
    });
    watch.current = step.watch;
    const prefs = readPrefs();
    const events = deliverable(step.events, prefs, new Date());
    if (events.length === 0) return;
    const { t: translate, chimeHere: sounding, onOpenPane: open } = latest.current;
    if (prefs.sound && sounding) chime(events[0]!.kind === "waiting" ? "blocked" : "ended");
    if (prefs.os && canPostOs() && document.visibilityState === "hidden") {
      for (const event of events) postOs(event, translate, open);
    }
  }, [status, inventory, terminals, metaByKey]);
}

function postOs(event: NotifyEvent, t: ReturnType<typeof useT>["t"], open: (key: string) => void): void {
  const title = event.kind === "waiting" ? t("shell4.notify.waiting") : t("shell4.notify.disconnected");
  const body = event.kind === "waiting" ? t("shell4.notify.waitingBody", { title: event.title }) : t("shell4.notify.disconnectedBody");
  try {
    // `tag` folds repeats for one pane into one notification instead of a stack.
    const note = new Notification(title, { body, tag: event.terminalKey ?? event.kind });
    note.onclick = () => {
      window.focus();
      if (event.terminalKey) open(event.terminalKey);
      note.close();
    };
  } catch (error) {
    // Android Chrome only posts from a service worker; the in-app chips still carry the event.
    console.warn("herdview: OS notification failed", error);
  }
}
