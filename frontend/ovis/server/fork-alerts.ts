/**
 * The Herdgate profile's alerts: the pane alerts of server/push.ts, to the alert webhook alone.
 *
 * Under `HERDGATE_FORK=ovis-local-only` there is no web push: no VAPID key, no subscription, no endpoint is read,
 * made or called (`createPushService` does not run; spec 2026-11-26-ovis-f3-f5-delivery.md F3). What stays is the
 * opt-in destination outside the app (server/alert-webhook.ts `createAlertWebhook`, Settings → Alerts → Also send
 * to): a question, a finish, an error or an ended pane reaches it after the same wait, with the same call-off on a
 * change of the pane's status, the same mute list and the same "nobody is told while a window is in use" rule as
 * upstream, because the status hub drives this service with the calls it makes on every snapshot.
 *
 * This is an explicit endpoint-independent mode of the alert logic, not a push service with a hidden endpoint: the
 * type is `PushService` (what the hub and the routes hold), and every member that is web push's own throws
 * `RemovedInHerdgate` instead of answering. Nothing here reads or writes a file, starts a helper or opens a socket:
 * with no destination configured `prefs()` is null, so no timer is even made for an alert.
 */
import { hostname } from "node:os";

import { paneStorageId } from "../shared/machines.ts";
import type { AgentStatus, HerdrPane, PushPayload } from "../shared/protocol.ts";
import { type AlertKind, type AlertPrefs, alertKindAllowed, blockedAlertKind, pushPaneTitle, shouldNotifyStatus } from "../shared/notify-policy.ts";
import type { AlertWebhook } from "./alert-webhook.ts";
import { RemovedInHerdgate } from "./fork.ts";
import { type AlertTiming, DEFAULT_ALERT_TIMING, endedMessage, failedMessage, statusMessage, type PushService } from "./push.ts";

interface Scheduled {
  key: string;
  machineId: string;
  paneId: string;
  silenced: boolean;
  cancel: () => void;
}

export interface WebhookAlertsOptions {
  /** the destination, as the status hub made it (createAlertWebhook) */
  webhook: Pick<AlertWebhook, "prefs" | "wants" | "generation" | "send">;
  timing?: Partial<AlertTiming>;
  now?: () => number;
  /** this PC's name in an alert; upstream's is the hostname */
  localName?: string;
  /** a window of the app is in use somewhere: nobody is told */
  inUse?: () => boolean;
  muted?: (machineId: string, paneId: string) => boolean;
  lookupPane?: (paneId: string) => Promise<{ title: string; agent_kind?: string } | undefined>;
}

export function createWebhookAlerts(options: WebhookAlertsOptions): PushService {
  const timing = { ...DEFAULT_ALERT_TIMING, ...options.timing };
  const now = options.now ?? Date.now;
  const lastStatus = new Map<string, AgentStatus>();
  const titles = new Map<string, string>();
  // the workspace a pane was last seen in: an alert names it, so the tap of an ended pane can open its workspace
  const workspaces = new Map<string, string>();
  // what a blocked pane last said it waits for (herdr-core's agent_kind), for a pane that is not looked up
  const kinds = new Map<string, string>();
  const turnStart = new Map<string, number>();
  const waiting = new Map<string, Scheduled>();
  const unsent = new Set<Scheduled>();
  const inFlight = new Set<Promise<void>>();

  const changes = new Map<string, number>();

  const epochs = new Map<string, number>();
  const hooked = new Map<string, { machineId: string; paneId: string }>();
  const bump = (key: string): void => { epochs.set(key, (epochs.get(key) ?? 0) + 1); };

  function tellWebhook(key: string, machineId: string, paneId: string, message: PushPayload, generation?: number): void {
    const workspace = workspaces.get(key);
    const at = epochs.get(key) ?? 0;
    hooked.set(key, { machineId, paneId });
    options.webhook.send({
      kind: message.kind ?? "input", title: message.title, body: message.body, pane_id: paneId,
      // a terminal that ended stays ended: what changes the pane after it (closed, gone from a snapshot) does not call it off
      current: () => (message.kind === "ended" || (epochs.get(key) ?? 0) === at) && !muted(machineId, paneId) && options.inUse?.() !== true,
      ...(machineId === "local" ? { pc: options.localName ?? hostname() } : { machine_id: machineId }),
      ...(workspace ? { workspace_id: workspace } : {}),
      ...(generation === undefined ? {} : { generation }),
    });
  }

  function callOff(key: string): void {
    changes.set(key, (changes.get(key) ?? 0) + 1);
    bump(key);
    waiting.get(key)?.cancel();
    waiting.delete(key);
  }

  /** an alert under way for it, its timer already fired, is silenced too; and with no status left a late one is not told */
  function forget(key: string): void {
    for (const entry of unsent) if (entry.key === key) entry.silenced = true;
    callOff(key);
    changes.delete(key);
    turnStart.delete(key);
    lastStatus.delete(key);
  }

  function gone(panes: readonly HerdrPane[], newer: ReadonlySet<string>, machineId: string): void {
    const present = new Set(panes.map((pane) => paneStorageId(machineId, pane.pane_id)));
    const newerKeys = new Set([...newer].map((paneId) => paneStorageId(machineId, paneId)));
    const remotePrefix = `remote:${encodeURIComponent(machineId)}:`;
    const onThisPc = (key: string): boolean => machineId === "local" ? !key.startsWith("remote:") : key.startsWith(remotePrefix);
    for (const key of [...lastStatus.keys()]) {
      if (onThisPc(key) && !present.has(key) && !newerKeys.has(key)) forget(key);
    }
  }

  const muted = (machineId: string, paneId: string): boolean => options.muted?.(machineId, paneId) === true;

  function delayFor(prefs: AlertPrefs, status: AgentStatus, worked: number | null): number | null {
    if (status === "blocked") return alertKindAllowed(prefs, "input") || alertKindAllowed(prefs, "permission") ? timing.short : null;
    if (status !== "done" || prefs.done === "off") return null;
    if (prefs.done === "always") return timing.short;
    return worked === null || worked >= timing.longTurn ? timing.long : null;
  }

  function schedule(key: string, machineId: string, paneId: string, delay: number, send: (pane: Scheduled) => Promise<void>): void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let fired = false;
    let release: () => void = () => {};
    const done = new Promise<void>((resolve) => {
      release = resolve;
      timer = setTimeout(() => {
        fired = true;
        if (waiting.get(key) === entry) waiting.delete(key);
        send(entry).catch((error: unknown) => {
          console.error(`alert webhook failed: ${error instanceof Error ? error.message : String(error)}`);
        }).finally(resolve);
      }, delay);
    });
    const entry: Scheduled = { key, machineId, paneId, silenced: false, cancel: () => { if (fired) return; clearTimeout(timer); release(); } };
    inFlight.add(done);
    void done.finally(() => {
      inFlight.delete(done);
      unsent.delete(entry);
    });
    waiting.set(key, entry);
    unsent.add(entry);
  }

  async function lookUp(key: string, machineId: string, paneId: string): Promise<{ title: string; agentKind: string | undefined }> {
    if (machineId === "local") {
      try {
        const fresh = await options.lookupPane?.(paneId);
        if (fresh?.title) return { title: fresh.title, agentKind: fresh.agent_kind };
      } catch {
      }
    }
    return { title: titles.get(key) ?? paneId, agentKind: kinds.get(key) };
  }

  /** `timed`: a turn this change begins is timed from now; a first reading came after its turn began */
  async function statusChanged(paneId: string, status: AgentStatus, machineId: string, timed: boolean): Promise<void> {
    const key = paneStorageId(machineId, paneId);
    const previous = lastStatus.get(key);
    lastStatus.set(key, status);
    if (previous === status) return;
    callOff(key);
    const busy = (value: AgentStatus | undefined): boolean => value === "working" || value === "blocked";
    if (timed && busy(status) && previous !== undefined && !busy(previous)) turnStart.set(key, now());
    let worked: number | null = null;
    if (!busy(status)) {
      const start = turnStart.get(key);
      worked = start === undefined ? null : now() - start;
      turnStart.delete(key);
    }
    if (!shouldNotifyStatus(previous, status)) return;
    if (muted(machineId, paneId)) return;
    // the destination's own choices decide the wait (a question waits `short`, a finish `long`, as upstream)
    const hookPrefs = options.webhook.prefs();
    const hookDelay = hookPrefs === null ? null : delayFor(hookPrefs, status, worked);
    if (hookDelay === null) return;
    // the destination the alert arose for: one set before the timer fires was not there to be told
    const hookAt = options.webhook.generation();
    schedule(key, machineId, paneId, hookDelay, async (pane) => {
      if (options.inUse?.() || muted(machineId, pane.paneId)) return;
      const asked = changes.get(pane.key);
      const { title, agentKind } = await lookUp(pane.key, machineId, pane.paneId);
      if (options.inUse?.() || pane.silenced || muted(machineId, pane.paneId)) return;
      // a question whose pane changed while its title was read: the next asking's alert, under the same tag, holds what
      // the pane asks now. A finish already under way still goes out
      if (status === "blocked" && changes.get(pane.key) !== asked) return;
      const kind: AlertKind = status === "blocked" ? blockedAlertKind(agentKind) : "done";
      // the destination as it is now: one that does not want this kind is not told
      if (options.webhook.wants(kind) !== true) return;
      tellWebhook(pane.key, machineId, pane.paneId, statusMessage(pane.paneId, title, status, kind), hookAt);
    });
  }

  /** What only web push has: refused, never faked. The push routes answer 410 before they could ask (fork.ts removedRoute). */
  const removed = (member: string) => (): never => { throw new RemovedInHerdgate(`push.${member}`); };

  return {
    publicKey: removed("publicKey"),
    parse: removed("parse"),
    subscribe: removed("subscribe"),
    revokeDevice: removed("revokeDevice"),
    unsubscribe: removed("unsubscribe"),
    retired: removed("retired"),
    sendTest: removed("sendTest"),
    status: removed("status"),
    // no device is paired under the profile and none is subscribed: there is nobody to tell of a pairing
    async devicePaired() {},

    seed(panes: readonly HerdrPane[], machineId = "local", machineName?: string): void {
      for (const pane of panes) {
        const key = paneStorageId(machineId, pane.pane_id);
        titles.set(key, `${machineName ? machineName + " · " : ""}${pushPaneTitle(pane)}`);
        workspaces.set(key, pane.workspace_id);
        if (pane.agent_kind) kinds.set(key, pane.agent_kind); else kinds.delete(key);
        if (!lastStatus.has(key)) lastStatus.set(key, pane.agent_status);
      }
    },

    assume(paneId: string, status: AgentStatus, machineId = "local"): void {
      const key = paneStorageId(machineId, paneId);
      if (!lastStatus.has(key)) lastStatus.set(key, status);
    },

    resync(panes: readonly HerdrPane[], newer: ReadonlySet<string>, machineId = "local"): void {
      const busy = (value: AgentStatus | undefined): boolean => value === "working" || value === "blocked";
      gone(panes, newer, machineId);
      for (const pane of panes) {
        if (newer.has(pane.pane_id)) continue;
        const key = paneStorageId(machineId, pane.pane_id);
        const previous = lastStatus.get(key);
        const status = pane.agent_status;
        if (previous === status) continue;
        // done and idle are both at rest: herdr reports a finish nobody has seen as idle. No
        // alert is called off for it, but it is what the next event is measured against
        if (previous !== undefined && !busy(previous) && !busy(status)) { lastStatus.set(key, status); continue; }
        lastStatus.set(key, status);
        if (previous === undefined) continue;
        callOff(key);
        if (busy(status) !== busy(previous)) turnStart.delete(key);
      }
    },

    gone(panes: readonly HerdrPane[], newer: ReadonlySet<string>, machineId = "local"): void {
      gone(panes, newer, machineId);
    },

    closed(paneId: string, machineId = "local"): void {
      forget(paneStorageId(machineId, paneId));
    },

    moved(from: string, to: string, status: AgentStatus, machineId = "local"): void {
      const before = paneStorageId(machineId, from);
      const after = paneStorageId(machineId, to);
      forget(after);
      for (const state of [lastStatus, turnStart, changes, titles, workspaces, kinds, waiting] as Map<string, unknown>[]) {
        if (!state.has(before)) continue;
        state.set(after, state.get(before));
        state.delete(before);
      }
      // its alert reads the pane it is for when it goes out: under way already, it goes out under the new ID too
      for (const entry of unsent) {
        if (entry.key !== before) continue;
        entry.key = after;
        entry.paneId = to;
      }
      // The collector has already taken the move's working status as its baseline.
      if (status === "working" && lastStatus.get(after) === "blocked") {
        lastStatus.set(after, status);
        bump(before); // A queued webhook still checks the old ID.
        callOff(after);
      }
    },

    firstStatus(paneId: string, created: AgentStatus, status: AgentStatus, machineId = "local"): Promise<void> {
      const key = paneStorageId(machineId, paneId);
      const atRest = (value: AgentStatus): boolean => value === "idle" || value === "done";
      if (lastStatus.has(key) || (atRest(created) && atRest(status))) return Promise.resolve();
      lastStatus.set(key, created);
      return statusChanged(paneId, status, machineId, false);
    },

    onStatus(paneId: string, status: AgentStatus, machineId = "local"): Promise<void> {
      return statusChanged(paneId, status, machineId, true);
    },

    async onFailed(paneId: string, machineId = "local"): Promise<void> {
      const key = paneStorageId(machineId, paneId);
      const at = lastStatus.get(key);
      if (at === "working" || at === "blocked" || muted(machineId, paneId)) return;
      if (options.webhook.wants("error") !== true) return;
      const hookAt = options.webhook.generation();
      schedule(key, machineId, paneId, timing.short, async (pane) => {
        if (options.inUse?.() || muted(machineId, pane.paneId)) return;
        const { title } = await lookUp(pane.key, machineId, pane.paneId);
        if (options.inUse?.() || pane.silenced || muted(machineId, pane.paneId)) return;
        if (options.webhook.wants("error") !== true) return;
        tellWebhook(pane.key, machineId, pane.paneId, failedMessage(pane.paneId, title), hookAt);
      });
    },

    async onEnded(paneId: string, machineId = "local"): Promise<void> {
      const key = paneStorageId(machineId, paneId);
      callOff(key);
      changes.delete(key);
      turnStart.delete(key);
      if (muted(machineId, paneId)) return;
      if (options.webhook.wants("ended") !== true || options.inUse?.()) return;
      // the pane may already be gone from herdr: the seeded title is what is left
      tellWebhook(key, machineId, paneId, endedMessage(paneId, titles.get(key) ?? paneId));
    },

    mutesChanged(): void {
      for (const [key, pane] of hooked) {
        if (!muted(pane.machineId, pane.paneId)) continue;
        bump(key);
        hooked.delete(key);
      }
      for (const entry of [...unsent]) {
        if (!muted(entry.machineId, entry.paneId)) continue;
        entry.silenced = true;
        entry.cancel();
        unsent.delete(entry);
        if (waiting.get(entry.key) === entry) waiting.delete(entry.key);
      }
    },

    async settled(): Promise<void> {
      while (inFlight.size > 0) await Promise.all([...inFlight]);
    },
  };
}
