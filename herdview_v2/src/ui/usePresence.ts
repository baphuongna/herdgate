/*
 * This page says it is here (learn-orca-paseo-3 ticket 03). Every 15 s while open, at once on a visibility change,
 * and on activity throttled to 5 s (`lib/client/presence-tracker.ts` decides *when*), the page sends one
 * `presence.heartbeat` to the host it is connected to: whether the app is visible, which pane it is looking at,
 * which panes it has seen since the last beat, which it muted, and when the person last touched the page.
 * The server keeps that for `PRESENT_MS` and lets the attention plan ask who is around before it notifies.
 * Only sent while the transport is up and the host said it watches attention (`hello.attention`).
 */
import { useEffect } from "react";
import { attention } from "@/lib/client/attention-store";
import { isMuted, paneIdOf } from "@/lib/client/attention-store";
import type { HostSession } from "@/lib/client/hosts";
import { tracker, shouldSend, sent, HEARTBEAT_MS, type TrackerState, type Trigger } from "@/lib/client/presence-tracker";

/** The pane keys the notifier's own mute list holds (`s5.muted`), the same list `useNotifier` reads. */
const MUTED_KEY = "s5.muted";

/** When the person last pressed or pointed inside this page; module-level so every host's hook shares it. */
let lastActivityAt: number | null = null;

/** What one heartbeat carries. Shapes the server validates (`adapter/presence.ts` `parseHeartbeat`). */
export function heartbeatBody(host: HostSession, appVisible: boolean, viewedSince: number, activityAt: number | null): Record<string, unknown> {
  const snapshot = attention().getSnapshot();
  const focus = attention().viewingPane();
  const muted: Array<{ paneKey: string }> = [];
  const seen: Array<{ paneKey: string }> = [];
  // the pane on screen counts as seen on every beat (the owner is looking at it: a mark that arrived since the
  // last beat must go), and so does every pane viewed since the last beat
  if (focus && focus.hostId === host.id) seen.push({ paneKey: focus.paneKey });
  for (const [id, pane] of snapshot.panes) {
    if (pane.hostId !== host.id) continue;
    if (isMuted(snapshot, pane)) muted.push({ paneKey: pane.paneKey });
    const mark = snapshot.seen.get(id);
    if (mark && mark.at > viewedSince && !seen.some((ref) => ref.paneKey === pane.paneKey)) seen.push({ paneKey: pane.paneKey });
  }
  for (const key of host.prefs.readList(MUTED_KEY)) if (!muted.some((ref) => ref.paneKey === key)) muted.push({ paneKey: key });
  return {
    lastActivityAt: activityAt,
    appVisible,
    focus: focus && focus.hostId === host.id ? { paneKey: focus.paneKey } : null,
    seen,
    muted,
  };
}

/** Records a touch; the hook reads it at the next heartbeat. */
export function noteActivity(now: number = Date.now()): void {
  lastActivityAt = now;
}

if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", () => noteActivity(), { passive: true });
  window.addEventListener("keydown", () => noteActivity(), { passive: true });
}

/**
 * One heartbeat stream per host session. `stateRef` is read at send time, so a reconnect is seen without re-arming.
 */
export function usePresence(session: HostSession): void {
  useEffect(() => {
    const offline: TrackerState = tracker(false);
    let state = offline;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let viewedSince = Date.now();
    let stopped = false;
    const arm = (): void => {
      if (timer !== undefined) clearTimeout(timer);
      const online = session.state.status === "online" && session.state.hello?.attention === true;
      if (online !== state.connected) state = tracker(online);
      const wait = online ? Math.max(250, HEARTBEAT_MS - (state.lastSentAt === null ? 0 : Date.now() - state.lastSentAt)) : 1_000;
      timer = setTimeout(() => { timer = undefined; beat("interval"); }, wait);
    };
    const beat = (trigger: Trigger): void => {
      if (stopped) return;
      const online = session.state.status === "online" && session.state.hello?.attention === true;
      if (online !== state.connected) state = tracker(online);
      if (!shouldSend(state, trigger, Date.now())) { if (trigger === "interval") arm(); return; }
      const visible = document.visibilityState === "visible";
      const body = heartbeatBody(session, visible, viewedSince, lastActivityAt);
      viewedSince = Date.now();
      state = sent(state, Date.now());
      void session.rpc("tui", "presence.heartbeat", body).then(
        () => undefined,
        () => undefined, // a refused beat is not news: the next one says it again
      );
      if (trigger === "interval") arm();
    };
    const onActivity = (): void => beat("activity");
    const onVisibility = (): void => beat("visibility");
    window.addEventListener("pointerdown", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    // a state change only re-arms when the transport came up or went down (the timer is not reset by every pane update)
    const stopListen = session.listen(() => {
      const online = session.state.status === "online" && session.state.hello?.attention === true;
      if (online !== state.connected) arm();
    });
    arm();
    return () => {
      stopped = true;
      if (timer !== undefined) clearTimeout(timer);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      document.removeEventListener("visibilitychange", onVisibility);
      stopListen();
    };
  }, [session]);
}
