/*
 * The Machines view's model (E01/E02/E03/E09/D07/E13): pure functions, no socket and no React, so
 * the tests run them directly. Since Đợt 5 every connected host is in the fleet at once, each with its
 * own session; a row is a connected host (its inventory is its own session's), a saved host that is
 * not connected (whose last reported state this browser remembers, `s6.cachedHosts`), or a host only
 * the Gate reports.
 *
 * Đợt 4c: when a Gate roster was read (`gateRoster.ts`), a row is a host registered on herdgate — named
 * by the host, online/offline as the Gate saw it — and a host this browser has no device for is its own
 * `gate` row. Herdr TUI and herdr-core are backends inside the active host, the local bridge only a path.
 *
 * Trust rule: a saved host is never shown "Online" from a cache. Only the active session's current
 * snapshot can say a host is online, and a cached inventory is labelled with when it was read.
 */

import type { Backend, Hello } from "../protocol/hv.ts";
import { normalizeText } from "../text.ts";
import type { SessionState } from "./session.ts";
import type { SavedHost } from "./cloudHosts.ts";
import type { GateHostEntry, GateProbe } from "./gateRoster.ts";
import type { MachineSummary, Terminal, WorkspaceSummary } from "../model.ts";

/** Where the active connection runs: the local bridge, or a paired host through the Cloud Gate. */
export type TransportKind = "local" | "cloud" | "none";
export type HostHealth = "online" | "offline" | "checking" | "unknown";

export interface ActiveHost {
  kind: TransportKind;
  /** The Gate's host for a cloud connection, the bridge's host for a local one. */
  where: string;
  /** The paired device's name, when the connection is a saved or temporary device. */
  device: string | null;
  /** The paired device's own id, when the connection carries one: the roster's matching key. */
  identity: string | null;
  /** account | device | bridge — how this browser authenticated. */
  auth: "account" | "device" | "bridge" | null;
  gate: string | null;
  roomId: string | null;
  scope: "read" | "act" | null;
  /** Đợt 5: the host's own name (the Gate room's) as this browser saved it; the roster's name wins when read. */
  hostName?: string;
}

/** A saved host's last reported state, as `s6.cachedHosts` stores it. */
export interface HostCacheEntry {
  /** Gate + device identity; the same key the credential storage uses. */
  key: string;
  gate: string;
  gateHost: string;
  deviceId: string;
  deviceName: string;
  roomId: string;
  scope: "read" | "act";
  /** when the inventory below was read (ms since epoch) */
  at: number;
  backendStates: Array<{ backend: Backend; online: boolean; detail?: string }>;
  machines: MachineSummary[];
  panes: Array<{ key: string; label: string; id: string; backend: Backend; workspace?: string; tab?: string; agent?: string; status?: string }>;
  workspaces: Array<{ id: string; label: string }>;
}

export type HostRow =
  | { kind: "active"; key: string; label: string; detail: string; health: HostHealth; active: ActiveHost; panes: Terminal[]; workspaces: WorkspaceSummary[]; cache: null; gateHost?: GateHostEntry }
  | { kind: "saved"; key: string; label: string; detail: string; health: HostHealth; active: null; cache: HostCacheEntry | null; saved: SavedHost; gateHost?: GateHostEntry }
  /** A host the Gate lists that this browser has no device for: shown, never opened from here. */
  | { kind: "gate"; key: string; label: string; detail: string; health: HostHealth; active: null; cache: null; host: GateHostEntry };

const roomKey = (gate: string, roomId: string): string => `${gate}\u0000${roomId}`;
export const gateRowKey = (host: Pick<GateHostEntry, "gate" | "roomId">): string => `gate:${roomKey(host.gate, host.roomId)}`;
/** Health as the Gate saw it at `probe.at`: a live presence, not a cache. */
const gateHealth = (host: GateHostEntry): HostHealth => (host.online ? "online" : "offline");

export const hostKey = (host: Pick<SavedHost, "gate" | "deviceId">): string => `${host.gate}\u0000${host.deviceId}`;
export const activeHostKey = (active: ActiveHost): string | null => active.gate && active.identity ? `${active.gate}\u0000${active.identity}` : null;

/**
 * The active connection with its device identity filled in. The session knows the Gate it opened but
 * not which saved device it is, so the identity comes from two facts only, most reliable first:
 * the device this tab opened itself (below), or a Gate that has exactly one saved device. With two
 * devices on one Gate and no record of the click, the identity stays unknown rather than guessed —
 * the roster then draws the active host without pairing it to either saved row.
 */
export function resolveActive(state: Pick<SessionState, "url" | "hello" | "status">, saved: readonly SavedHost[], opened: OpenedHost | null = lastOpenedHost()): ActiveHost {
  const active = activeHost(state);
  if (active.kind !== "cloud" || !active.gate) return active;
  const onGate = saved.filter((host) => host.gate === active.gate);
  const chosen = opened && opened.gate === active.gate ? onGate.find((host) => host.deviceId === opened.deviceId) : undefined;
  const host = chosen ?? (onGate.length === 1 ? onGate[0] : undefined);
  return host ? { ...active, device: host.deviceName, identity: host.deviceId, roomId: host.roomId } : active;
}

/** What a click on "Open host" knows: enough to say which saved host a connection belongs to. */
export interface OpenedHost {
  gate: string;
  deviceId: string;
  roomId: string;
  deviceName: string;
}

/** The device this tab opened, for the roster to match. Memory only: it is not a credential. */
let opened: OpenedHost | null = null;

export function rememberOpenedHost(host: OpenedHost): void {
  opened = host;
}

export function lastOpenedHost(): OpenedHost | null {
  return opened;
}

/** `ws://127.0.0.1:7474/ws` → `127.0.0.1:7474`; never a URL with a token. */
export function hostOf(url: string | null): string {
  if (!url) return "this browser";
  try { return new URL(url).host || url; } catch { return url; }
}

export function transportKind(url: string | null): TransportKind {
  if (!url) return "none";
  try { return new URL(url).pathname === "/v1/device/ws" ? "cloud" : "local"; } catch { return "none"; }
}

/**
 * The connection this session runs on. `HELLO_ASK`-less local bridges have no device identity; a
 * Gate connection always does, and the Gate told us the room in its own hello (kept by the opener).
 * `device` is the *identity* of the paired device (id + room), never its display name: the key the
 * roster matches against saved hosts is built from it.
 */
export function activeHost(state: Pick<SessionState, "url" | "hello" | "status">, device?: { id?: string; name?: string; roomId?: string } | null): ActiveHost {
  const kind = transportKind(state.url);
  return {
    kind,
    where: hostOf(state.url),
    device: kind === "cloud" ? (device?.name ?? "paired device") : null,
    auth: kind === "cloud" ? "device" : kind === "local" ? "bridge" : null,
    gate: kind === "cloud" ? state.url : null,
    roomId: kind === "cloud" ? (device?.roomId ?? null) : null,
    scope: state.hello?.scope ?? null,
    identity: kind === "cloud" && device?.id ? device.id : null,
  };
}

/** The connection line's one word (D07): what this device is talking to, and over what. */
export function connectionLine(active: ActiveHost, state: Pick<SessionState, "status" | "detail" | "hello">): { label: string; detail: string; health: HostHealth } {
  const backends = state.hello?.backends ?? [];
  const online = backends.filter((backend) => backend.online).map((backend) => backend.backend);
  const path = active.kind === "cloud" ? `via Cloud Gate ${active.where}` : active.kind === "local" ? `local bridge ${active.where}` : "no connection";
  const health: HostHealth = state.status === "online" ? "online"
    : state.status === "connecting" || state.status === "reconnecting" ? "checking" : "offline";
  const label = state.status === "online" ? `Connected · ${path}`
    : state.status === "connecting" ? "Connecting…"
    : state.status === "reconnecting" ? "Reconnecting…"
    : state.status === "offline" ? "Offline" : "Not connected";
  const detail = state.status === "online"
    ? [online.length ? `${online.join(" + ")} online` : "no backend online", active.scope ? `${active.scope} scope` : null, active.device].filter(Boolean).join(" · ")
    : state.detail ?? path;
  return { label, detail, health };
}

/** A route word for one hop, from facts this browser actually has (never guessed). */
export function connectionPath(active: ActiveHost): { kind: "local" | "gate" | "none"; label: string; detail: string } {
  if (active.kind === "cloud") return { kind: "gate", label: "Cloud Gate", detail: `${active.where} · end-to-end payload, no relay detail reported` };
  if (active.kind === "local") return { kind: "local", label: "Local bridge", detail: active.where };
  return { kind: "none", label: "No connection", detail: "Open a host to see its path" };
}

/** Whether the session's own inventory is a confirmed snapshot for `backend`. */
function confirmed(state: Pick<SessionState, "inventory">, backend: Backend): boolean {
  return state.inventory[backend] === "current";
}

/**
 * The active host's health. Online means the adapter said so *and* at least one backend answered
 * with a current inventory; anything else is unverified rather than invented.
 */
export function activeHealth(state: Pick<SessionState, "status" | "hello" | "inventory">): HostHealth {
  if (state.status === "connecting" || state.status === "reconnecting") return "checking";
  if (state.status !== "online" || !state.hello) return "offline";
  const reporting = state.hello.backends.filter((backend) => backend.online);
  if (reporting.length === 0) return "offline";
  return reporting.some((backend) => confirmed(state, backend.backend)) ? "online" : "unknown";
}

/**
 * The panes this browser may open: only a backend whose inventory is *current* can confirm a pane
 * exists. `revalidating` still draws the last confirmed rows, but a row it cannot confirm is not
 * opened (the same rule as `roster.ts`'s `openableKeys`), and a stale or offline backend opens none.
 */
export function openablePanes<T extends { backend: Backend }>(state: Pick<SessionState, "inventory">, panes: readonly T[]): T[] {
  return panes.filter((pane) => confirmed(state, pane.backend));
}

/**
 * Whether a pane's reported state may be drawn as a fact. Only a current inventory confirms it: in
 * any other freshness it is what the backend said a moment ago, not a claim about now.
 */
export function paneConfirmed(state: Pick<SessionState, "inventory">, pane: { backend: Backend }): boolean {
  return confirmed(state, pane.backend);
}

/** Trim a session's inventory into the cache shape, bounded so one host cannot fill storage. */
export function cacheEntry(input: {
  active: ActiveHost;
  backends: Hello["backends"];
  machines: MachineSummary[];
  terminals: Terminal[];
  workspaces: WorkspaceSummary[];
  meta: SessionState["metaByKey"];
  at?: number;
}): HostCacheEntry | null {
  const { active } = input;
  if (!active.gate || !active.identity || !active.roomId) return null;
  const at = input.at ?? Date.now();
  return {
    key: `${active.gate}\u0000${active.identity}`,
    gate: active.gate,
    gateHost: active.where,
    deviceId: active.identity,
    deviceName: active.device ?? active.identity,
    roomId: active.roomId,
    scope: active.scope === "act" ? "act" : "read",
    at,
    backendStates: input.backends.slice(0, 4).map((backend) => ({ backend: backend.backend, online: backend.online, ...(backend.detail ? { detail: backend.detail.slice(0, 120) } : {}) })),
    machines: input.machines.slice(0, 32).map((machine) => ({ ...machine })),
    panes: input.terminals.slice(0, 200).map((terminal) => {
      const meta = input.meta[terminal.key];
      return {
        key: terminal.key, label: terminal.label, id: terminal.id, backend: terminal.backend,
        ...(meta?.workspaceLabel ?? terminal.workspaceId ? { workspace: meta?.workspaceLabel ?? terminal.workspaceId } : {}),
        ...(meta?.tabLabel ?? terminal.tabId ? { tab: meta?.tabLabel ?? terminal.tabId } : {}),
        ...(meta?.agentName ?? terminal.status?.app ? { agent: meta?.agentName ?? terminal.status?.app } : {}),
        ...(terminal.status?.state ? { status: terminal.status.state } : {}),
      };
    }),
    workspaces: input.workspaces.slice(0, 64).map((workspace) => ({ id: workspace.id, label: workspace.label })),
  };
}

// ---- the cache, as one preference value (`prefs.ts` stores arrays of strings, not objects) ----

export const HOST_CACHE_KEY = "s6.cachedHosts";
/** How many hosts keep a last-reported inventory; the oldest is dropped past this. */
export const HOST_CACHE_LIMIT = 8;

/** Parse the `s6.cachedHosts` strings, dropping anything malformed. */
export function decodeCaches(values: readonly string[]): HostCacheEntry[] {
  const out: HostCacheEntry[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string" || value.length > 200_000) continue;
    let parsed: unknown;
    try { parsed = JSON.parse(value); } catch { continue; }
    if (!isCacheEntry(parsed) || seen.has(parsed.key)) continue;
    seen.add(parsed.key);
    out.push(parsed);
  }
  return out;
}

/** The new list after storing `entry`: it replaces its own key, newest first, bounded. */
export function mergeCache(current: readonly HostCacheEntry[], entry: HostCacheEntry, limit = HOST_CACHE_LIMIT): HostCacheEntry[] {
  return [entry, ...current.filter((item) => item.key !== entry.key)].slice(0, limit);
}

/** What `prefs.ts` stores: one JSON string per host, newest first. */
export function encodeCaches(entries: readonly HostCacheEntry[]): string[] {
  return entries.slice(0, HOST_CACHE_LIMIT).map((entry) => JSON.stringify(entry));
}

/** Is `entry` a well-formed cache row? Anything else is dropped rather than shown. */
export function isCacheEntry(value: unknown): value is HostCacheEntry {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return typeof row.key === "string" && typeof row.gate === "string" && typeof row.deviceId === "string" &&
    typeof row.at === "number" && Number.isFinite(row.at) && Array.isArray(row.panes) && Array.isArray(row.machines);
}

/** One connected host as the roster draws it: what it is, and what its session says right now. */
export interface LiveHost {
  active: ActiveHost;
  state: HostState;
}
export type HostState = Pick<SessionState, "status" | "hello" | "inventory" | "terminals" | "workspaces" | "machines" | "metaByKey" | "url">;

/** The `ActiveHost` of one fleet host's own session, named by the device it is paired as. */
export function liveHost(active: ActiveHost, state: HostState): LiveHost {
  return { active, state };
}

/**
 * The roster rows (Đợt 5: one row per *connected* host, then every saved host with its cache or
 * without one, then the hosts only the Gate reports). A saved host that is connected is not drawn
 * twice: its connected row is its row. A connection that was closed on purpose (`idle`) is not drawn.
 */
export function fleetRows(input: {
  fleet: readonly LiveHost[];
  saved: SavedHost[];
  cached: HostCacheEntry[];
  /** The Gate rosters read for this browser's saved Gates; a failed probe adds nothing. */
  gate?: readonly GateProbe[];
}): HostRow[] {
  const { saved, cached } = input;
  const roster = new Map<string, GateHostEntry>();
  for (const probe of input.gate ?? []) if (probe.ok) for (const host of probe.hosts) roster.set(roomKey(host.gate, host.roomId), host);
  const placed = new Set<string>();
  const hostOfRoom = (gate: string | null, roomId: string | null): GateHostEntry | undefined => {
    if (!gate || !roomId) return undefined;
    const host = roster.get(roomKey(gate, roomId));
    if (host) placed.add(roomKey(gate, roomId));
    return host;
  };
  const rows: HostRow[] = [];
  const connected = new Set<string>();
  for (const { active, state } of input.fleet) {
    // A connected row is drawn whenever a connection is still this host's subject: connecting, online,
    // reconnecting or just lost. `idle` means nothing was ever opened, or it was closed on purpose.
    if (active.kind === "none" || state.status === "idle") continue;
    const key = activeHostKey(active);
    if (key) connected.add(key);
    const named = active.kind === "cloud" ? hostOfRoom(active.gate, active.roomId) : undefined;
    rows.push({
      kind: "active",
      key: key ?? `active:${active.where}`,
      // A paired connection is named by its host: the roster's name, else the name saved with the
      // device, else the device; a temporary one has no name the browser chose.
      label: named?.name ?? active.hostName ?? (active.kind === "cloud" ? (active.identity && active.device ? active.device : `Cloud host · ${active.where}`) : `Local host · ${active.where}`),
      detail: active.kind === "cloud" ? `${active.where} · ${active.scope ?? "scope unknown"}` : "local bridge",
      health: activeHealth(state),
      active,
      panes: state.terminals,
      workspaces: state.workspaces,
      cache: null,
      ...(named ? { gateHost: named } : {}),
    });
  }
  const cacheByKey = new Map(cached.map((entry) => [entry.key, entry]));
  for (const host of saved) {
    const key = hostKey(host);
    // A saved host that is connected is drawn once, as its connected row above.
    if (connected.has(key)) continue;
    const listed = hostOfRoom(host.gate, host.roomId);
    rows.push({
      kind: "saved",
      key,
      label: listed?.name ?? (host.roomName || host.deviceName || host.roomId),
      detail: `${host.gateHost} · ${host.scope}${host.roomId ? ` · ${host.roomId}` : ""}`,
      // Without a Gate roster a saved host is "unknown" until this browser opens it: a cache is not a
      // live check. With one, the Gate's own presence says whether the host is connected.
      health: listed ? gateHealth(listed) : "unknown",
      active: null,
      cache: cacheByKey.get(key) ?? null,
      saved: host,
      ...(listed ? { gateHost: listed } : {}),
    });
  }
  for (const [room, host] of roster) {
    if (placed.has(room)) continue;
    rows.push({ kind: "gate", key: gateRowKey(host), label: host.name, detail: host.gateHost, health: gateHealth(host), active: null, cache: null, host });
  }
  return rows;
}

/** A fleet host's `ActiveHost`: its own session's line, named by the device it is paired as (nothing for the bridge). */
export function hostActive(host: { kind: "local" | "cloud"; name?: string; identity: { deviceId: string; deviceName: string; roomId: string } | null; state: HostState }): ActiveHost {
  const active = activeHost(host.state, host.identity ? { id: host.identity.deviceId, name: host.identity.deviceName, roomId: host.identity.roomId } : undefined);
  return host.kind === "cloud" && host.name ? { ...active, hostName: host.name } : active;
}

/** The roster rows of one host's session (the fleet with a single host in it). */
export function hostRows(input: {
  active: ActiveHost;
  state: HostState;
  saved: SavedHost[];
  cached: HostCacheEntry[];
  gate?: readonly GateProbe[];
}): HostRow[] {
  return fleetRows({ fleet: [liveHost(input.active, input.state)], saved: input.saved, cached: input.cached, ...(input.gate ? { gate: input.gate } : {}) });
}

/** What a saved host's row says about its last reported inventory (E02: never "Online" from cache). */
export function cacheSummary(entry: HostCacheEntry | null, now = Date.now()): string {
  if (!entry) return "No inventory read from this browser yet. Open the host to read it.";
  const age = Math.max(0, now - entry.at);
  const minutes = Math.floor(age / 60_000);
  const when = minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
  const backends = entry.backendStates.map((backend) => `${backend.backend} ${backend.online ? "on" : "off"}`).join(", ");
  return `Last reported ${when} by this browser${backends ? ` · ${backends}` : ""} · ${entry.panes.length} panes · level not checked since`;
}

// ---- E09: hide and reorder, per device ----

export const MACHINE_ORDER_KEY = "s6.machineOrder";
export const HIDDEN_MACHINES_KEY = "s6.hiddenMachines";
const ORDER_LIMIT = 128;

/** Keep only strings that look like host keys, deduplicated, bounded. */
export function cleanHostKeys(value: unknown, limit = ORDER_LIMIT): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || item.length === 0 || item.length > 400 || seen.has(item)) continue;
    seen.add(item);
    if (seen.size >= limit) break;
  }
  return [...seen];
}

/**
 * Rows in the user's order: keys in `order` first (in that order), then anything new in roster
 * order, so a host saved later still appears without the user re-sorting.
 */
export function orderRows<T extends { key: string }>(rows: readonly T[], order: readonly string[]): T[] {
  const position = new Map(order.map((key, index) => [key, index]));
  return rows
    .map((row, index) => ({ row, index, rank: position.get(row.key) }))
    .sort((a, b) => (a.rank === undefined && b.rank === undefined ? a.index - b.index : a.rank === undefined ? 1 : b.rank === undefined ? -1 : a.rank - b.rank))
    .map((item) => item.row);
}

/** The visible rows; the active host is never hidden (a hidden active host would look like a lost connection). */
export function visibleRows(rows: readonly HostRow[], hidden: readonly string[]): HostRow[] {
  const hiddenSet = new Set(hidden);
  const shown = rows.filter((row) => row.kind === "active" || !hiddenSet.has(row.key));
  return shown.length > 0 ? shown : [...rows].slice(0, 1);
}

export function isHidden(rows: readonly HostRow[], hidden: readonly string[], key: string): boolean {
  const row = rows.find((item) => item.key === key);
  return !!row && row.kind !== "active" && hidden.includes(key);
}

export function toggleHidden(rows: readonly HostRow[], hidden: readonly string[], key: string): string[] {
  const row = rows.find((item) => item.key === key);
  if (!row || row.kind === "active") return cleanHostKeys(hidden);
  return cleanHostKeys(hidden.includes(key) ? hidden.filter((item) => item !== key) : [...hidden, key]);
}

/** Move `key` one place up (`-1`) or down (`1`) in the drawn order. */
export function moveRow(rows: readonly { key: string }[], order: readonly string[], key: string, direction: -1 | 1): string[] {
  const current = orderRows(rows, order).map((row) => row.key);
  const from = current.indexOf(key);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= current.length) return cleanHostKeys(current);
  const next = [...current];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return cleanHostKeys(current);
  next.splice(to, 0, moved);
  return cleanHostKeys(next);
}

// ---- E03/B18: find a pane across hosts, and remember the hosts that were used ----

export const RECENT_HOSTS_KEY = "s6.recentHosts";
export const RECENT_HOSTS_LIMIT = 8;

/** One hit: a pane on the active host, or a pane in a host's last-reported inventory. */
export interface Hit {
  hostKey: string;
  hostLabel: string;
  kind: "active" | "cached";
  paneKey: string;
  label: string;
  subtitle: string;
  /** true only for the active host's confirmed inventory: a cached row cannot be opened here */
  openable: boolean;
  waiting: boolean;
}

export interface SearchSource {
  hostKey: string;
  hostLabel: string;
  kind: "active" | "cached";
  panes: Array<{ key: string; label: string; backend: Backend; id: string; workspace?: string; tab?: string; agent?: string; status?: string }>;
  /** whether this source's inventory is confirmed right now (only the active host can be) */
  openable: boolean;
}

/** The active host's panes, in the shape a search source takes. */
export function activeSource(input: {
  hostKey: string; hostLabel: string; terminals: Terminal[]; meta: SessionState["metaByKey"]; openable: boolean;
}): SearchSource {
  return {
    hostKey: input.hostKey, hostLabel: input.hostLabel, kind: "active", openable: input.openable,
    panes: input.terminals.map((terminal) => {
      const meta = input.meta[terminal.key];
      return {
        key: terminal.key, label: terminal.label, backend: terminal.backend, id: terminal.id,
        ...(meta?.workspaceLabel ?? terminal.workspaceId ? { workspace: meta?.workspaceLabel ?? terminal.workspaceId } : {}),
        ...(meta?.tabLabel ?? terminal.tabId ? { tab: meta?.tabLabel ?? terminal.tabId } : {}),
        ...(meta?.agentName ?? terminal.status?.app ? { agent: meta?.agentName ?? terminal.status?.app } : {}),
        ...(terminal.status?.state ? { status: terminal.status.state } : {}),
      };
    }),
  };
}

/** A cached host's panes, as a search source: readable, never openable from here. */
export function cachedSource(entry: HostCacheEntry): SearchSource {
  return { hostKey: entry.key, hostLabel: entry.deviceName || entry.gateHost, kind: "cached", openable: false, panes: entry.panes };
}

/**
 * Rank panes by the text the palette searches: host, workspace, tab, label/title, agent kind and
 * id. An empty query keeps source order; a match on a later field scores lower, and words may match
 * in any order (as Ovis' palette does for machines, `L/paletteSearch.ts`).
 */
export function searchPanes(query: string, sources: readonly SearchSource[]): Hit[] {
  const needle = normalizeText(query.trim());
  const words = needle.split(/\s+/).filter(Boolean);
  const hits: Array<Hit & { score: number; order: number }> = [];
  let order = 0;
  for (const source of sources) {
    for (const pane of source.panes) {
      order += 1;
      const fields = [pane.label, pane.workspace, pane.tab, pane.agent, source.hostLabel, pane.id].filter((value): value is string => !!value);
      const haystack = normalizeText(fields.join(" "));
      const label = normalizeText(pane.label);
      if (words.length > 0 && !words.every((word) => haystack.includes(word))) continue;
      // A label match beats a workspace/tab match, which beats a host-only match.
      const score = needle === "" ? 0
        : label === needle ? 4 : label.startsWith(needle) ? 3 : label.includes(needle) ? 2 : 1;
      hits.push({
        hostKey: source.hostKey,
        hostLabel: source.hostLabel,
        kind: source.kind,
        paneKey: pane.key,
        label: pane.label,
        subtitle: [source.hostLabel, pane.workspace, pane.tab, pane.agent, pane.backend, pane.id].filter(Boolean).join(" · "),
        openable: source.openable,
        waiting: pane.status === "blocked",
        score,
        order,
      });
    }
  }
  return hits
    .sort((a, b) => (b.score - a.score) || (a.order - b.order))
    .map(({ score: _score, order: _order, ...hit }) => hit);
}

/** The recently used host keys, most recent first, deduplicated. */
export function rememberHost(current: readonly string[], key: string, limit = RECENT_HOSTS_LIMIT): string[] {
  return [key, ...current.filter((item) => item !== key)].slice(0, limit);
}

/** Hosts the user used recently, drawn before the rest so "Open host" is one keystroke away. */
export function recentHosts<T extends { key: string }>(rows: readonly T[], recent: readonly string[]): T[] {
  const position = new Map(recent.map((key, index) => [key, index]));
  return rows
    .map((row, index) => ({ row, index, rank: position.get(row.key) }))
    .sort((a, b) => (a.rank === undefined && b.rank === undefined ? a.index - b.index : a.rank === undefined ? 1 : b.rank === undefined ? -1 : a.rank - b.rank))
    .map((item) => item.row);
}

// ---- E13: which runtime a new terminal starts on ----

export type DefaultBackend = "hc" | "tui";
export const DEFAULT_BACKEND_KEY = "s6.defaultBackend";

export function readDefaultBackend(value: unknown): DefaultBackend | null {
  return value === "hc" || value === "tui" ? value : null;
}

/**
 * The "Show Herdr TUI's terminals?" filter (E13): a *view filter*, not a switch that hides a
 * backend's connection. `all` shows both; the other two narrow the pane lists the Machines view
 * draws, and every backend stays reachable from the Workbench either way.
 */
export type PaneFilter = "all" | "tui" | "hc";
export const PANE_FILTER_KEY = "s6.paneFilter";

export function readPaneFilter(value: unknown): PaneFilter {
  return value === "tui" || value === "hc" ? value : "all";
}
