/*
 * The fleet: every host this browser is connected to, each with its own `Session`.
 *
 * One `Session` is one transport (the local bridge, or one paired device through a Cloud Gate) and one
 * inventory. Before this module the app had exactly one, and opening a host replaced it; the owner
 * rejected that ("cả local và pair cùng kết nối"), so the fleet keeps one `HostSession` per host, all
 * connected at once, and remembers which one the Workbench shows.
 *
 * What lives where:
 *   - a host's inventory, selection and attach streams: its own `Session` (unchanged, `session.ts`);
 *   - a host's device-local marks and drafts: `HostSession.prefs` / `.drafts`, namespaced by host, so
 *     `tui:w1:p1` on two machines never share a pin, a mute or a half-typed line;
 *   - which host the Workbench shows and which pane sits beside it: here (`active`, `secondary`).
 *
 * The registry never reads a credential and never builds a transport: the app hands it `openCloud`
 * (the one place that loads a saved device's secret, at connect time). No React beyond the hooks.
 */

import { createContext, createElement, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Session, type SessionState } from "./session.ts";
import type { Transport, TransportHandlers } from "./transport.ts";
import { clearPref, getPref, setPref, subscribePrefs, type PrefValue } from "./prefs.ts";
import { gateHostOf, type SavedHost } from "./cloudHosts.ts";
import { defaultUrl } from "./bridge-url.ts";
import { REAL_HOST } from "./host-identity.ts";
import type { Drafts } from "../../ui/types.ts";

export type HostId = string;

/**
 * How long a host may keep trying before the fleet draws it as offline. The transport never gives up
 * on a host that does not answer (a laptop wakes, its bridge is started later) and that is right;
 * but a line that has said "Reconnecting…" for a minute is noise, not news — on a phone the local host
 * has no bridge to wait for at all. After this long in one streak a host reads "offline" on every
 * surface and still comes back by itself; an explicit Retry starts a new streak.
 */
export const HOST_QUIET_MS = 45_000;
export const LOCAL_HOST: HostId = "local";
/** The host the Workbench showed last, on this device. */
export const LAST_HOST_KEY = "s5.lastHost";
/** Saved hosts are opened one after another at start, so a page load does not hit every Gate at once. */
export const HOST_STAGGER_MS = 300;

/** A pane of one host: `key` is that host's own terminal key, unique only inside the host. */
export interface PaneRef {
  host: HostId;
  key: string;
}
export const samePane = (a: PaneRef | null | undefined, b: PaneRef | null | undefined): boolean =>
  !!a && !!b && a.host === b.host && a.key === b.key;

/** The stable id of a paired device: its Gate and its device id, the pair `hostKey` already uses. */
export function cloudHostId(gate: string, deviceId: string): HostId {
  return `cloud:${encodeURIComponent(gate)}:${deviceId}`;
}

/** What a host is, as the roster may name it: enough to find its saved record again. */
export interface HostIdentity {
  gate: string;
  deviceId: string;
  deviceName: string;
  /** The host's own name (the Gate room's) when the browser learned it; a host is named by it, not by this browser's device. */
  roomName?: string;
  roomId: string;
  scope: "read" | "act";
}
const identityOf = (host: SavedHost): HostIdentity => ({ gate: host.gate, deviceId: host.deviceId, deviceName: host.deviceName, roomName: host.roomName ?? "", roomId: host.roomId, scope: host.scope });
/** A host is called by its room's name; a device saved before the name was kept falls back to its device name. */
const hostNameOf = (identity: HostIdentity | null): string => (identity?.roomName || identity?.deviceName || "").trim();

/** The device-local lists of one host (`s5.*`): stored under the host's own namespace; the local host keeps the root. */
export interface HostPrefs {
  readList(key: string): string[];
  writeList(key: string, value: readonly string[]): void;
  toggleIn(key: string, id: string): string[];
  /** The pane this window showed on *this* host (C22). */
  rememberPane(window: string, key: string): void;
  rememberedPane(window: string): string | null;
  getPref<T extends PrefValue>(key: string, fallback: T): T;
  setPref<T extends PrefValue>(key: string, value: T): void;
}

const lastPaneKey = (window: string): string => `s5.lastPane.${window}`;

/**
 * One host's session plus what belongs to the host rather than to the connection. Components get it
 * from `useHost()`: inside a `HostProvider` it is that host, elsewhere the one the Workbench shows.
 */
export class HostSession extends Session {
  readonly id: HostId;
  readonly kind: "local" | "cloud";
  readonly drafts: Drafts;
  readonly prefs: HostPrefs;
  /** Stable snapshot accessor for `useSyncExternalStore` (a new closure per render would resubscribe every time). */
  readonly getState = (): SessionState => this.state;
  #identity: HostIdentity | null;
  /** The device's name as it was paired or saved; empty for the local host (the UI names it). */
  #name: string;
  readonly #fleet: FleetHooks;
  /** The status last read (streaks are told apart by reads: every change notification is followed by one). */
  #seenStatus: SessionState["status"] | null = null;
  /** When the current streak of trying began; null while online, idle or offline for good. */
  #tryingSince: number | null = null;
  /** The drawn copy of the live state: kept while both the live state and the drawn status are the same. */
  #drawn: { from: SessionState; state: SessionState } | null = null;
  /** Fires once when a streak of trying reaches `HOST_QUIET_MS`: the transport retries at most every 30 s, and a store is re-read only when it speaks. */
  #quietTimer: ReturnType<typeof setTimeout> | null = null;
  /** The listeners told about that moment, on top of the session's own notifications. */
  #drawnListeners = new Set<() => void>();

  constructor(fleet: FleetHooks, id: HostId, kind: "local" | "cloud", identity: HostIdentity | null) {
    super();
    this.#fleet = fleet;
    const sessionListen = this.listen;
    this.listen = (listener: () => void): (() => void) => {
      const stop = sessionListen(listener);
      this.#drawnListeners.add(listener);
      return () => {
        stop();
        this.#drawnListeners.delete(listener);
      };
    };
    this.id = id;
    // O8: adapter health samples are stamped with this host at the session's border (Session.health()).
    this.healthHost = id;
    this.kind = kind;
    this.#identity = identity;
    this.#name = hostNameOf(identity);
    this.drafts = { values: new Map(), pending: new Map(), changed: () => fleet.touch() };
    const scope = kind === "local" ? "" : `${id}:`;
    this.prefs = {
      readList: (key) => getPref<string[]>(scope + key, []),
      writeList: (key, value) => setPref(scope + key, [...value]),
      toggleIn: (key, id) => {
        const current = getPref<string[]>(scope + key, []);
        const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
        setPref(scope + key, next);
        return next;
      },
      rememberPane: (window, key) => setPref(scope + lastPaneKey(window), key),
      rememberedPane: (window) => {
        const value = getPref(scope + lastPaneKey(window), "");
        return typeof value === "string" && value ? value : null;
      },
      getPref: <T extends PrefValue>(key: string, fallback: T): T => getPref(scope + key, fallback),
      setPref: <T extends PrefValue>(key: string, value: T): void => setPref(scope + key, value),
    };
  }

  /**
   * The live state with the status the fleet draws (see `HOST_QUIET_MS`): a host that has been trying
   * for that long without answering reads "offline" here — and keeps trying. The session's own logic
   * reads its live state and never this; the surfaces read this. The same object for as long as the
   * live state and the drawn status are the same, as a store snapshot must be.
   */
  override get state(): SessionState {
    const live = super.state;
    this.#track(live.status);
    const status = this.#drawnStatus(live.status);
    if (status === live.status) return live;
    if (this.#drawn?.from !== live) this.#drawn = { from: live, state: { ...live, status, detail: this.#quietDetail() } };
    return this.#drawn.state;
  }

  /** What the quiet line says in place of a close code: where no answer came from, and that it keeps trying. */
  #quietDetail(): string {
    return this.kind === "local"
      ? `No local bridge answered${this.address ? ` at ${this.address}` : ""} — still trying. Start the local bridge ('npm --prefix herdview_v2 start' from a herdgate checkout) on this machine, or pair a host.`
      : `No answer from ${this.address} — still trying.`;
  }

  /** A streak of trying begins when the status turns to "connecting"/"reconnecting" from anything else. */
  #track(status: SessionState["status"]): void {
    if (status === this.#seenStatus) return;
    const trying = status === "connecting" || status === "reconnecting";
    const wasTrying = this.#seenStatus === "connecting" || this.#seenStatus === "reconnecting";
    this.#seenStatus = status;
    if (!trying) {
      this.#tryingSince = null;
      if (this.#quietTimer !== null) clearTimeout(this.#quietTimer);
      this.#quietTimer = null;
    } else if (!wasTrying) {
      this.#tryingSince = this.#fleet.now();
      if (this.#quietTimer === null) {
        this.#quietTimer = setTimeout(() => {
          this.#quietTimer = null;
          for (const listener of this.#drawnListeners) listener();
        }, HOST_QUIET_MS + 20);
        // Under node:test a registry that is disposed must not be held alive by this.
        (this.#quietTimer as { unref?: () => void }).unref?.();
      }
    }
  }

  #drawnStatus(status: SessionState["status"]): SessionState["status"] {
    if (this.#tryingSince === null || (status !== "connecting" && status !== "reconnecting")) return status;
    return this.#fleet.now() - this.#tryingSince >= HOST_QUIET_MS ? "offline" : status;
  }

  /** The paired device this host is, when the browser knows it (a saved host, or one it just paired). */
  get identity(): HostIdentity | null {
    return this.#identity;
  }
  get name(): string {
    return this.#name;
  }
  /** The Gate's host for a paired device, the bridge's for the local one; never a URL with a token. */
  get address(): string {
    if (this.kind === "cloud") return this.#identity ? gateHostOf(this.#identity.gate) : "Cloud Gate";
    // The live state: this is read while the drawn state is being built.
    return hostOf(super.state.url);
  }
  /** Whether the Workbench shows this host. */
  get active(): boolean {
    return this.#fleet.isActive(this.id);
  }
  /** Show this host's pane `key` in the Workbench (this host becomes the one every host-scoped view draws). */
  show(key: string | null): void {
    this.#fleet.activate(this.id);
    this.select(key);
  }
  /** Put this host's pane `key` beside the primary one; `null` closes the split. */
  sideBySide(key: string | null): void {
    this.#fleet.secondary(key === null ? null : { host: this.id, key });
  }
  /** The saved record is the authority on the device's name and scope; the fleet hands it over whenever it changes. */
  adopt(identity: HostIdentity): boolean {
    if (sameIdentity(this.#identity, identity)) return false;
    this.#identity = identity;
    this.#name = hostNameOf(identity);
    return true;
  }
}

const sameIdentity = (a: HostIdentity | null, b: HostIdentity | null): boolean =>
  !!a && !!b && a.gate === b.gate && a.deviceId === b.deviceId && a.deviceName === b.deviceName && a.roomName === b.roomName && a.roomId === b.roomId && a.scope === b.scope;
function hostOf(url: string | null): string {
  if (!url) return "";
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
}

export interface FleetHooks {
  isActive(id: HostId): boolean;
  activate(id: HostId): void;
  secondary(ref: PaneRef | null): void;
  touch(): void;
  /** The page's clock (a test hands in its own). */
  now(): number;
}

/** What the fleet looks like right now; a new object each time the fleet, the active host or the split changes. */
export interface FleetSnapshot {
  readonly hosts: readonly HostSession[];
  readonly active: HostSession;
  readonly secondary: PaneRef | null;
  /** True once `start()` has been called (lets first-run distinguish "pre-boot" from "booted with no machines"). */
  readonly started: boolean;
}

/** Opens a host's transport (the `Session.connect` opener). */
export type SessionOpener = (url: string, token: string | null, handlers: TransportHandlers) => Transport;

export interface FleetOptions {
  /** Open a paired host's transport: the one place a saved device's secret is loaded (at connect time). */
  openCloud(host: HostSession): void;
  /** The local bridge to dial at boot and on a retry; null where the page's origin has none (the Gateway build). */
  localUrl: string | null;
  /** The local bridge's transport; only a test substitutes this. */
  localOpener?: SessionOpener;
}

const emptySnapshot = (active: HostSession): FleetSnapshot => ({ hosts: [active], active, secondary: null, started: false });

export class Hosts {
  #entries = new Map<HostId, HostSession>();
  #order: HostId[] = [];
  #active: HostId;
  #secondary: PaneRef | null = null;
  /** Hosts the user closed on purpose in this page: not reopened until they say so or the page loads again. */
  #paused = new Set<HostId>();
  /** Paired hosts that were opened from a saved device — the only ones a Forget (here or in another tab) takes out. */
  #fromSaved = new Set<HostId>();
  #listeners = new Set<() => void>();
  #version = 0;
  #snapshot: FleetSnapshot;
  #options: FleetOptions | null = null;
  #offline = false;
  #timers = new Set<ReturnType<typeof setTimeout>>();
  /** Each host's transport status as the fleet last announced it (see #watch). */
  #announced = new Map<HostId, SessionState["status"]>();
  /** Hosts that have been online in this page's life: the first one to come online may take the screen. */
  #everOnline = new Set<HostId>();
  /** The user (or the remembered choice) picked the host on screen: no automatic switch after that. */
  #chosen = false;
  readonly #hooks: FleetHooks;

  constructor(options: { now?: () => number } = {}) {
    const now = options.now ?? (() => Date.now());
    this.#hooks = {
      isActive: (id) => this.#active === id,
      activate: (id) => this.setActive(id),
      secondary: (ref) => this.setSecondary(ref),
      touch: () => this.#emit(),
      now,
    };
    const local = this.#add(LOCAL_HOST, "local", null);
    this.#active = LOCAL_HOST;
    this.#snapshot = emptySnapshot(local);
  }

  listen = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  /** Changes identity on every fleet change (useSyncExternalStore's snapshot for "anything moved"). */
  version = (): number => this.#version;
  snapshot = (): FleetSnapshot => this.#snapshot;

  /** Every host, the local one first, then the paired ones in the order they were saved. */
  get list(): readonly HostSession[] {
    return this.#snapshot.hosts;
  }
  get active(): HostSession {
    return this.#snapshot.active;
  }
  get secondary(): PaneRef | null {
    return this.#snapshot.secondary;
  }
  get(id: HostId | null | undefined): HostSession | null {
    return id ? this.#entries.get(id) ?? null : null;
  }
  get local(): HostSession {
    return this.#entries.get(LOCAL_HOST)!;
  }
  /** The host that is this saved device, when it is in the fleet. */
  byIdentity(identity: Pick<HostIdentity, "gate" | "deviceId">): HostSession | null {
    return this.#entries.get(cloudHostId(identity.gate, identity.deviceId)) ?? null;
  }
  isPaused(id: HostId): boolean {
    return this.#paused.has(id);
  }
  /** Whether this host was opened from a saved device's record (a Forget in `syncSaved` takes it out). */
  isSaved(id: HostId): boolean {
    return this.#fromSaved.has(id);
  }

  #add(id: HostId, kind: "local" | "cloud", identity: HostIdentity | null): HostSession {
    const host = new HostSession(this.#hooks, id, kind, identity);
    this.#entries.set(id, host);
    this.#order.push(id);
    host.listen(() => this.#watch(host));
    this.#emit();
    return host;
  }

  /**
   * The first host to come online takes the screen when nothing has been shown yet: a phone has no
   * local bridge, so without this its Workbench would wait on "Connecting…" while a paired host is
   * already live. A host the user picked (or the one remembered from the last visit) is never replaced.
   */
  #watch(host: HostSession): void {
    const status = host.state.status;
    // A host coming online or dropping changes which hosts' panes can be shown, summed or opened beside: the fleet's
    // listeners hear it once per transition, never per event, so a list read from the fleet stays true (14/12/2026:
    // ticket 21's two-host picker listed nothing for a host that connected after the page did).
    const announced = this.#announced.get(host.id) !== status;
    if (announced) this.#announced.set(host.id, status);
    if (status !== "online") {
      if (announced) this.#emit();
      return;
    }
    const first = !this.#everOnline.has(host.id);
    this.#everOnline.add(host.id);
    // `setActive` announces the fleet itself.
    if (first && !this.#chosen && host.id !== this.#active && !this.#everOnline.has(this.#active)) {
      this.setActive(host.id, false);
      return;
    }
    if (announced) this.#emit();
  }

  /**
   * Đợt 5: the hosts' names as the Gate's roster gives them. A device saved before the host's name was
   * kept is named from here (the roster arrives with every live host's Gate hello).
   */
  adoptRoster(probes: readonly { gate: string; ok: boolean; hosts?: readonly { roomId: string; name: string }[] }[]): void {
    let changed = false;
    for (const probe of probes) {
      if (!probe.ok) continue;
      for (const host of this.list) {
        const identity = host.identity;
        if (!identity || identity.gate !== probe.gate || identity.roomName) continue;
        const name = probe.hosts?.find((room) => room.roomId === identity.roomId)?.name ?? "";
        if (name) changed = host.adopt({ ...identity, roomName: name }) || changed;
      }
    }
    if (changed) this.#emit();
  }

  #emit(): void {
    this.#version++;
    const ordered = this.#order.filter((id) => this.#entries.has(id));
    this.#order = ordered;
    const active = this.#entries.get(this.#active) ?? this.local;
    this.#active = active.id;
    const secondary = this.#secondary && this.#entries.has(this.#secondary.host) ? this.#secondary : null;
    this.#secondary = secondary;
    this.#snapshot = { hosts: ordered.map((id) => this.#entries.get(id)!), active, secondary, started: this.#options !== null };
    for (const listener of this.#listeners) listener();
  }

  #later(run: () => void, delay: number): void {
    const timer = setTimeout(() => {
      this.#timers.delete(timer);
      run();
    }, delay);
    this.#timers.add(timer);
  }

  /**
   * Boot: the local bridge and every saved host, all connected at once. The saved hosts are opened one
   * after another (`HOST_STAGGER_MS`) so a load with several devices does not hit every Gate in the
   * same instant. With `offline` nothing is opened; the fleet still knows its hosts, so a `?offline`
   * page can show what it remembers.
   */
  start(options: FleetOptions & { saved?: readonly SavedHost[]; offline?: boolean } ): void {
    this.#options = options;
    this.#offline = options.offline === true;
    for (const saved of options.saved ?? []) {
      const id = cloudHostId(saved.gate, saved.deviceId);
      if (this.#paused.has(id)) continue;
      this.#fromSaved.add(id);
      const existing = this.#entries.get(id);
      if (existing) existing.adopt(identityOf(saved));
      else this.#add(id, "cloud", identityOf(saved));
    }
    const wanted = getPref<string>(LAST_HOST_KEY, "");
    if (wanted && this.#entries.has(wanted)) {
      this.#active = wanted;
      this.#chosen = true;
    }
    if (!options.offline && options.localUrl !== null) this.local.connect(options.localUrl, null, options.localOpener);
    this.#emit();
    if (options.offline) return;
    this.list.filter((host) => host.kind === "cloud").forEach((host, index) => this.#openLater(host, (index + 1) * HOST_STAGGER_MS));
  }

  #openLater(host: HostSession, delay: number): void {
    if (this.#offline) return;
    this.#later(() => {
      // Removed or paused while it waited: nothing to open.
      if (this.#entries.get(host.id) !== host || this.#paused.has(host.id) || host.state.status !== "idle") return;
      this.#options?.openCloud(host);
    }, delay);
  }

  /**
   * Keep the fleet in step with what this browser has saved: a host saved later is opened at once, a
   * device forgotten here or in another tab leaves the fleet, and a host the user closed stays closed.
   * A device paired without "remember" is temporary by choice: it has no saved record to forget, so
   * it stays in the fleet for this page like any other host opened by hand.
   */
  syncSaved(saved: readonly SavedHost[]): void {
    const known = new Set<HostId>();
    let changed = false;
    saved.forEach((item, index) => {
      const id = cloudHostId(item.gate, item.deviceId);
      known.add(id);
      this.#fromSaved.add(id);
      const existing = this.#entries.get(id);
      if (!existing) {
        if (this.#paused.has(id)) return;
        const host = this.#add(id, "cloud", identityOf(item));
        if (this.#options) this.#openLater(host, index * HOST_STAGGER_MS);
        return;
      }
      // A host that is in the fleet but idle (its line was closed, not by the user) is opened again.
      if (existing.adopt(identityOf(item))) changed = true;
      if (!this.#paused.has(id) && this.#options && !this.#offline && existing.state.status === "idle") this.#openLater(existing, index * HOST_STAGGER_MS);
    });
    for (const id of [...this.#fromSaved]) {
      if (!known.has(id)) {
        this.#fromSaved.delete(id);
        this.remove(id);
      }
    }
    if (changed) this.#emit();
  }

  /**
   * Open (or return) the host that is one paired device. `opener` connects it now — the caller built it
   * from the device's secret, which never passes through here. A host opened by hand becomes the one
   * the Workbench shows; `activate: false` keeps the current one. `fromSaved` marks a host opened
   * from its saved record, so a Forget takes it out again (`syncSaved`).
   */
  openCloud(identity: HostIdentity, options: { opener?: Parameters<Session["connect"]>[2]; activate?: boolean; fromSaved?: boolean } = {}): HostSession {
    const id = cloudHostId(identity.gate, identity.deviceId);
    this.#paused.delete(id);
    if (options.fromSaved) this.#fromSaved.add(id);
    let host = this.#entries.get(id);
    if (!host) host = this.#add(id, "cloud", identity);
    else host.adopt(identity);
    if (options.opener) host.connect(identity.gate, null, options.opener);
    if (options.activate !== false) this.setActive(id);
    this.#emit();
    return host;
  }

  /** Close a host and take it out of the fleet; the local host is only closed (it stays, to reconnect). */
  remove(id: HostId): void {
    const host = this.#entries.get(id);
    if (!host) return;
    host.disconnect();
    if (id === LOCAL_HOST) {
      this.#emit();
      return;
    }
    this.#entries.delete(id);
    this.#emit();
  }

  /** Close a paired host and keep it closed for this page, until `openCloud` or the next load. */
  pause(id: HostId): void {
    if (id === LOCAL_HOST) {
      this.local.disconnect();
      return;
    }
    this.#paused.add(id);
    this.remove(id);
  }

  /**
   * Open a host that is not connected right now: the local bridge again, or a saved device from the
   * top (a line that is still retrying on its own is closed first, so the retry is not a second one).
   */
  retry(id: HostId): boolean {
    const host = this.#entries.get(id);
    if (!host) return false;
    if (host.kind === "local") {
      // With no boot address (the Gateway), a retry reopens the address the user last gave, if any.
      const url = this.#options ? (this.#options.localUrl ?? host.getState().url) : defaultUrl();
      if (url === null) return false;
      host.connect(url, null, this.#options?.localOpener);
      return true;
    }
    if (!this.#options) return false;
    this.#paused.delete(id);
    if (host.state.status !== "idle") host.disconnect();
    this.#options.openCloud(host);
    return true;
  }

  setActive(id: HostId, byUser = true): void {
    if (this.#active === id || !this.#entries.has(id)) return;
    if (byUser) this.#chosen = true;
    this.#active = id;
    setPref(LAST_HOST_KEY, id);
    this.#emit();
  }

  /** The pane beside the primary one; a pane of any host in the fleet. */
  setSecondary(ref: PaneRef | null): void {
    if (samePane(ref, this.#secondary)) return;
    if (ref && !this.#entries.has(ref.host)) return;
    this.#secondary = ref ? { ...ref } : null;
    this.#emit();
  }

  /** The session and terminal a pane reference names, or `null` when either is gone. */
  resolve(ref: PaneRef | null | undefined): { host: HostSession; terminal: NonNullable<ReturnType<Session["terminal"]>> } | null {
    const host = ref ? this.#entries.get(ref.host) : null;
    if (!host || !ref) return null;
    const terminal = host.terminal(ref.key);
    return terminal ? { host, terminal } : null;
  }

  /** `true` while any fleet timer is pending (tests wait for the stagger to drain). */
  get pending(): boolean {
    return this.#timers.size > 0;
  }

  /** Test and teardown aid: close every host, drop the timers and forget the pause list. */
  dispose(): void {
    for (const timer of this.#timers) clearTimeout(timer);
    this.#timers.clear();
    for (const host of this.list) host.disconnect();
    for (const id of [...this.#entries.keys()]) if (id !== LOCAL_HOST) this.#entries.delete(id);
    this.#paused.clear();
    this.#fromSaved.clear();
    this.#everOnline.clear();
    this.#chosen = false;
    this.#secondary = null;
    this.#active = LOCAL_HOST;
    clearPref(LAST_HOST_KEY);
    this.#emit();
  }
}



export const hosts = new Hosts();

// ---- React ----

export const HostContext = createContext<HostSession | null>(null);

/** Binds a subtree to one host: `useHost()` and `useSession()` inside it follow that host, whichever the Workbench shows. */
export function HostProvider({ host, children }: { host: HostSession; children: ReactNode }) {
  return createElement(HostContext.Provider, { value: host }, children);
}

const NEVER = (): (() => void) => () => {};
const ZERO = (): number => 0;

/**
 * The session of the host this component belongs to. Outside a `HostProvider` it is the host the
 * Workbench shows, through a facade that always forwards to the current one, so a callback captured
 * once (`useCallback(…, [])`) keeps talking to the host on screen after a switch.
 */
export function useHost(): HostSession {
  const scoped = useContext(HostContext);
  useSyncExternalStore(scoped ? NEVER : hosts.listen, scoped ? ZERO : hosts.version, scoped ? ZERO : hosts.version);
  return scoped ?? activeFacade;
}

/** The state of the host this component belongs to (see `useHost()`). */
export function useSession(): SessionState {
  const scoped = useContext(HostContext);
  useSyncExternalStore(scoped ? NEVER : hosts.listen, scoped ? ZERO : hosts.version, scoped ? ZERO : hosts.version);
  const target = scoped ?? hosts.active;
  return useSyncExternalStore(target.listen, target.getState, target.getState);
}

/**
 * A device-local preference of *this component's host* (the one `useHost()` names), as `[value, set]`:
 * the marks that are about a host's panes ("muted", "handled") must not leak to same-named panes of
 * another host. Follows writes from anywhere and re-reads when the host on screen changes.
 */
export function useHostPref<T extends PrefValue>(key: string, fallback: T): [T, (value: T) => void] {
  const session = useHost();
  const prefs = session.prefs;
  const [value, setValue] = useState<T>(() => prefs.getPref(key, fallback));
  useEffect(() => {
    setValue(prefs.getPref(key, fallback));
    return subscribePrefs(() => setValue(prefs.getPref(key, fallback)));
    // `fallback` is a literal per call site; re-subscribing on its identity would loop on arrays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs, key]);
  const write = useCallback((next: T) => prefs.setPref(key, next), [prefs, key]);
  return [value, write];
}

/**
 * What a host is called in a menu or a list: its own name; the local host is named by the caller's
 * word for it, with its address; a paired host without a name by its Gate's address.
 */
export function hostLabelOf(host: { kind: "local" | "cloud"; name: string; address: string }, localWord = "This machine"): string {
  return host.name || (host.kind === "local" ? (host.address ? `${localWord} · ${host.address}` : localWord) : host.address);
}

/** The whole fleet: every host, the one on screen and the pane beside it. Re-renders when the fleet changes. */
export function useHosts(): FleetSnapshot {
  return useSyncExternalStore(hosts.listen, hosts.snapshot, hosts.snapshot);
}

/** The pane beside the primary one (any host's); changes identity only when that pane changes. */
export function useSecondary(): PaneRef | null {
  return useSyncExternalStore(hosts.listen, () => hosts.secondary, () => hosts.secondary);
}

/** One named host's state, whichever host the Workbench shows. */
export function useHostState(host: HostSession): SessionState {
  return useSyncExternalStore(host.listen, host.getState, host.getState);
}

/** A facade over whichever host the Workbench shows: reads and calls resolve at use time. */
const activeFacade: HostSession = new Proxy({} as HostSession, {
  get: (_target, property) => {
    const current = hosts.active;
    // Caches keyed by a session handle ask for the host itself (`realHost`).
    if (property === REAL_HOST) return current;
    const value = Reflect.get(current, property, current) as unknown;
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(current) : value;
  },
});
