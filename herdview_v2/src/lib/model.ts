/*
 * The view model: what the UI draws, from both backends' records. Pure functions, no socket, no
 * React; the adapter's frames become these records in lib/client/session.ts, and the tests run here.
 *
 * herdr-core: `terminal.list` → `{ terminals: Terminal[], machines: MachineView[] }` (herdview/adapter/hc/hc-api.generated.ts).
 * Herdr TUI: `session.snapshot` → `{ type: "session_snapshot", snapshot: { version, protocol, focused_*, workspaces[], tabs[], panes[], layouts[], agents[] } }`.
 */

import type { Backend } from "./protocol/hv.ts";

/** An agent's state as both backends word it (`herdr-core` Status; Herdr's `agent_status`). */
export interface Status {
  state: "working" | "idle" | "blocked" | "done" | "unknown";
  app?: string;
  kind?: string;
  msg?: string;
  progress?: number;
}

export interface Terminal {
  /** stable across refreshes: `${backend}:${id}` */
  key: string;
  backend: Backend;
  /** herdr-core's `address`, or Herdr's `pane_id` */
  id: string;
  label: string;
  status: Status | null;
  /** hc: a real stream exists. tui: `pane.read` snapshots only (the public API has no live attach). */
  attachable: boolean;
  machine?: string;
  /** Raw hc inventory reference; display names are not unique. */
  machineId?: string;
  cwd?: string;
  workspaceId?: string;
  tabId?: string;
  focused?: boolean;
}

/** The catalog's tree-view node shape (vendor/tavrix/code/components/tree-view). */
export interface TreeNode {
  id: string;
  label: string;
  meta?: string;
  children?: TreeNode[];
}

type Rec = Record<string, unknown>;
const isRec = (value: unknown): value is Rec => typeof value === "object" && value !== null;
const str = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);
/** A string with something in it after trimming, else undefined. */
const text = (value: unknown): string | undefined => (typeof value === "string" && value.trim() !== "" ? value : undefined);

export function statusOf(value: unknown): Status | null {
  if (!isRec(value)) return null;
  const state = str(value["state"]) ?? str(value["agent_status"]);
  if (state !== "working" && state !== "idle" && state !== "blocked" && state !== "done" && state !== "unknown") return null;
  const progress = typeof value["progress"] === "number" ? value["progress"] : undefined;
  return {
    state,
    ...(str(value["app"]) ? { app: str(value["app"]) } : {}),
    ...(str(value["kind"]) ? { kind: str(value["kind"]) } : {}),
    ...(str(value["msg"]) ? { msg: str(value["msg"]) } : {}),
    ...(progress !== undefined ? { progress } : {}),
  };
}

/** herdr-core's terminals, one row each. Labels (`labels.name`) beat `name`, then `title`, then the address. */
export function fromHcList(result: unknown): Terminal[] {
  if (!isRec(result) || !Array.isArray(result["terminals"])) return [];
  const machines = new Map<string, string>();
  const idByName = new Map<string, string>();
  if (Array.isArray(result["machines"])) {
    for (const machine of result["machines"]) {
      if (!isRec(machine) || !str(machine["id"])) continue;
      const machineId = str(machine["id"])!;
      const name = str(machine["name"]) ?? machineId;
      machines.set(machineId, name);
      idByName.set(name, machineId);
    }
  }
  /*
   * herdr-core 0.1.21 names a remote terminal `<machine name>/<id>` and sends no `on` field (read
   * live 2026-12-03). An explicit `on`/`machine` still wins; a prefix no listed machine owns stays
   * local rather than inventing a machine.
   */
  const machineOf = (row: Rec, address: string): string | undefined => {
    const explicit = str(row["on"]) ?? str(row["machine"]);
    if (explicit) return explicit;
    const slash = address.indexOf("/");
    return slash > 0 ? idByName.get(address.slice(0, slash)) : undefined;
  };
  const rows: Terminal[] = [];
  for (const row of result["terminals"]) {
    if (!isRec(row) || !str(row["address"])) continue;
    const id = str(row["address"])!;
    const labels = isRec(row["labels"]) ? row["labels"] : {};
    const machineId = machineOf(row, id);
    rows.push({
      key: `hc:${id}`,
      backend: "hc",
      id,
      // An empty name or title says nothing: the address stays the fallback (hc sends title "").
      label: text(labels["name"]) ?? text(row["name"]) ?? text(row["title"]) ?? id,
      status: statusOf(row["status"] ?? (str(row["state"]) ? { state: row["state"] } : null)),
      attachable: true,
      ...(machineId ? { machineId, machine: machines.get(machineId) ?? machineId } : {}),
      ...(str(row["cwd"]) ? { cwd: str(row["cwd"]) } : {}),
    });
  }
  return rows;
}

/** A Herdr session: its panes as rows, and its workspaces → tabs → panes as a tree. */
export function fromTuiSnapshot(result: unknown): { terminals: Terminal[]; tree: TreeNode[] } {
  const snapshot = isRec(result) && isRec(result["snapshot"]) ? result["snapshot"] : (result as Rec | null);
  if (!isRec(snapshot)) return { terminals: [], tree: [] };
  const agents = new Map<string, Rec>();
  if (Array.isArray(snapshot["agents"])) for (const agent of snapshot["agents"]) if (isRec(agent) && str(agent["pane_id"])) agents.set(str(agent["pane_id"])!, agent);
  const workspaces = Array.isArray(snapshot["workspaces"]) ? snapshot["workspaces"].filter(isRec) : [];
  const tabs = Array.isArray(snapshot["tabs"]) ? snapshot["tabs"].filter(isRec) : [];
  const panes = Array.isArray(snapshot["panes"]) ? snapshot["panes"].filter(isRec) : [];
  const focusedPane = str(snapshot["focused_pane_id"]) ?? null;

  const terminals: Terminal[] = [];
  const paneNodes = new Map<string, TreeNode[]>();
  // Match both relationships from the same snapshot. A reported pane can still be read by ID
  // when its parent is missing, but it must not appear under a space the backend did not report.
  const parentKey = (workspaceId: string, tabId: string) => JSON.stringify([workspaceId, tabId]);
  for (const pane of panes) {
    const id = str(pane["pane_id"]);
    if (!id) continue;
    const agent = agents.get(id);
    const workspaceId = str(pane["workspace_id"]);
    const tabId = str(pane["tab_id"]);
    const label = str(pane["label"]) || str(pane["title"]) || str(agent?.["agent"]) || id;
    const status = statusOf(agent ?? pane);
    const key = `tui:${id}`;
    terminals.push({
      key, backend: "tui", id, label, status, attachable: false, workspaceId, tabId,
      ...(str(pane["cwd"]) ? { cwd: str(pane["cwd"]) } : {}),
      ...(focusedPane === id ? { focused: true } : {}),
    });
    if (workspaceId && tabId) {
      const parent = parentKey(workspaceId, tabId);
      const children = paneNodes.get(parent) ?? [];
      children.push({ id: key, label, meta: status?.state ?? "unknown" });
      paneNodes.set(parent, children);
    }
  }
  const tabNodes = new Map<string, TreeNode[]>();
  for (const tab of tabs) {
    const tid = str(tab["tab_id"]);
    const wid = str(tab["workspace_id"]);
    if (!tid || !wid) continue;
    const children = tabNodes.get(wid) ?? [];
    children.push({
      id: `tab:${tid}`,
      label: str(tab["label"]) || tid,
      meta: str(tab["agent_status"]),
      children: paneNodes.get(parentKey(wid, tid)) ?? [],
    });
    tabNodes.set(wid, children);
  }
  const tree: TreeNode[] = workspaces.flatMap((workspace) => {
    const wid = str(workspace["workspace_id"]);
    return wid ? [{
      id: `ws:${wid}`,
      label: str(workspace["label"]) || wid,
      meta: str(workspace["agent_status"]),
      children: tabNodes.get(wid) ?? [],
    }] : [];
  });
  return { terminals, tree };
}

/**
 * F27: one agent manifest as Herdr's `server.agent_manifests` reports it (`AgentManifestInfo`, protocol
 * 22). It says which agent definitions this Herdr knows, where they came from and which version is
 * active — never whether the agent's command is installed on this machine, which Herdr does not probe.
 */
export interface AgentManifestInfo {
  agent: string;
  source: string;
  sourceKind: string;
  activeVersion?: string;
  cachedRemoteVersion?: string;
  warning?: string;
  remoteUpdateError?: string;
  remoteUpdateResult?: string;
  localOverrideShadowingRemote: boolean;
}

/**
 * `server.agent_manifests` → rows. The answer carries a `type` (`agent_manifest_status`) and a
 * `manifests[]`; anything else (an older protocol, an error body) is no rows rather than a guess.
 */
export function agentManifestsOf(result: unknown): AgentManifestInfo[] {
  if (!isRec(result)) return [];
  const inner = isRec(result["result"]) ? result["result"] : null;
  const rows = Array.isArray(result["manifests"]) ? result["manifests"] : Array.isArray(inner?.["manifests"]) ? inner["manifests"] : null;
  if (!rows) return [];
  const out: AgentManifestInfo[] = [];
  for (const row of rows) {
    if (!isRec(row) || !str(row["agent"]) || !str(row["source"])) continue;
    out.push({
      agent: str(row["agent"])!,
      source: str(row["source"])!,
      sourceKind: str(row["source_kind"]) ?? "unknown",
      ...(str(row["active_version"]) ? { activeVersion: str(row["active_version"]) } : {}),
      ...(str(row["cached_remote_version"]) ? { cachedRemoteVersion: str(row["cached_remote_version"]) } : {}),
      ...(str(row["warning"]) ? { warning: str(row["warning"]) } : {}),
      ...(str(row["remote_update_error"]) ? { remoteUpdateError: str(row["remote_update_error"]) } : {}),
      ...(str(row["remote_update_result"]) ? { remoteUpdateResult: str(row["remote_update_result"]) } : {}),
      localOverrideShadowingRemote: row["local_override_shadowing_remote"] === true,
    });
  }
  return out.sort((a, b) => a.agent.localeCompare(b.agent));
}

/**
 * A03: herdr-core's `terminal.read` answer (`ReadResult`) as the peek overlay shows it. The read is a
 * text snapshot with its own completeness note; the overlay says so instead of pretending to stream.
 */
export interface TerminalReadView {
  text: string;
  complete: boolean;
  how?: string;
  why?: string;
}

export function fromHcRead(result: unknown): TerminalReadView | null {
  if (!isRec(result)) return null;
  const text = result["text"];
  if (typeof text !== "string") return null;
  return {
    text,
    complete: result["complete"] === true,
    ...(str(result["how"]) ? { how: str(result["how"]) } : {}),
    ...(str(result["why"]) ? { why: str(result["why"]) } : {}),
  };
}

/** hc's layout document (`doc.get` on "ovis-layout") as a tree, whatever shape its value has. */
export function fromHcDoc(result: unknown): TreeNode[] {
  if (!isRec(result)) return [];
  const value = result["value"];
  const node = (candidate: unknown, fallback: string): TreeNode | null => {
    if (Array.isArray(candidate)) {
      const children = candidate.map((child, index) => node(child, `${fallback}.${index}`)).filter((child): child is TreeNode => child !== null);
      return { id: fallback, label: fallback, children };
    }
    if (!isRec(candidate)) return null;
    const id = str(candidate["id"]) ?? fallback;
    const children = Array.isArray(candidate["children"])
      ? candidate["children"]
      : Array.isArray(candidate["tabs"])
        ? candidate["tabs"]
        : Array.isArray(candidate["panes"])
          ? candidate["panes"]
          : null;
    return {
      id,
      label: str(candidate["label"]) ?? str(candidate["name"]) ?? str(candidate["title"]) ?? id,
      meta: str(candidate["state"]) ?? str(candidate["status"]),
      children: children ? children.map((child, index) => node(child, `${id}.${index}`)).filter((child): child is TreeNode => child !== null) : undefined,
    };
  };
  if (Array.isArray(value)) return value.map((child, index) => node(child, `doc.${index}`)).filter((child): child is TreeNode => child !== null);
  const root = node(value, "doc");
  return root ? [root] : [];
}

// ---- Rich session metadata for the workbench UI ----

export interface MachineSummary {
  id: string;
  name: string;
  host?: string;
  target?: string;
  state?: string;
  version?: string;
}

export interface WorkspaceSummary {
  id: string;
  label: string;
  number?: number;
  focused: boolean;
  paneCount: number;
  tabCount: number;
  activeTabId?: string;
  agentStatus?: string;
}

export interface TabSummary {
  id: string;
  workspaceId: string;
  label: string;
  number?: number;
  focused: boolean;
  paneCount: number;
  agentStatus?: string;
}

export interface PaneRect {
  paneId: string;
  focused: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TabSplit {
  path: boolean[];
  direction: "right" | "down";
  ratio: number;
  area: { x: number; y: number; width: number; height: number };
}

export interface TabLayoutView {
  workspaceId: string;
  tabId: string;
  zoomed: boolean;
  width: number;
  height: number;
  focusedPaneId?: string;
  panes: PaneRect[];
  splits?: TabSplit[];
}

export interface TerminalMeta {
  key: string;
  /** Explicit pane/terminal name (e.g. "hg-advisor-a657c1c0" or labels.name) */
  name?: string;
  /** Live terminal title stripped of control codes (e.g. "π - herdgate") */
  terminalTitle?: string;
  /** Detected agent tool name (e.g. "pi", "claude", "codex") */
  agentName?: string;
  agentSessionSource?: string;
  interactiveReady?: boolean;
  foregroundCwd?: string;
  workspaceLabel?: string;
  tabLabel?: string;
  cols?: number;
  rows?: number;
  argv?: string[];
  createdMs?: number;
  viewportRows?: number;
  scrollOffset?: number;
  /** Herdr's `terminal_id` of the pane: the parent a workflow is delegated from (ticket 21). */
  terminalId?: string;
}

const num = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

export interface SpaceActivity {
  key: number;
  active: boolean;
}

/** O10: a session-local sequence, not a timestamp. Absent Spaces have key 0 and are inactive. */
export function spaceActivityOf(raw: unknown): Map<string, SpaceActivity> {
  const activity = new Map<string, SpaceActivity>();
  const snapshot = isRec(raw) && isRec(raw["snapshot"]) ? raw["snapshot"] : raw;
  if (!isRec(snapshot) || !Array.isArray(snapshot["agents"])) return activity;
  for (const agent of snapshot["agents"]) {
    if (!isRec(agent)) continue;
    const id = str(agent["workspace_id"]);
    if (!id) continue;
    const previous = activity.get(id);
    const state = statusOf(agent)?.state;
    activity.set(id, {
      key: Math.max(previous?.key ?? 0, num(agent["state_change_seq"]) ?? 0),
      active: previous?.active === true || state === "working" || state === "blocked",
    });
  }
  return activity;
}

/** Best human-readable display name for a terminal when rich metadata is available. */
export function displayTitle(terminal: Terminal, meta?: TerminalMeta): string {
  if (meta?.name) return meta.name;
  if (terminal.backend === "hc") return terminal.label;
  if (meta?.terminalTitle) return meta.terminalTitle;
  // A fresh Herdr pane has no title yet: its tab label says more than "w1:p6".
  if (meta?.tabLabel && terminal.label === terminal.id) return meta.tabLabel;
  return terminal.label;
}

/** Rich machine & per-terminal metadata extracted alongside `fromHcList`. */
export function fromHcListDetails(result: unknown): { machines: MachineSummary[]; meta: Record<string, TerminalMeta> } {
  if (!isRec(result)) return { machines: [], meta: {} };
  const machines: MachineSummary[] = [];
  if (Array.isArray(result["machines"])) {
    for (const row of result["machines"]) {
      if (!isRec(row) || !str(row["id"])) continue;
      const id = str(row["id"])!;
      machines.push({
        id,
        name: str(row["name"]) ?? id,
        ...(str(row["host"]) ? { host: str(row["host"]) } : {}),
        ...(str(row["target"]) ? { target: str(row["target"]) } : {}),
        ...(str(row["state"]) ? { state: str(row["state"]) } : {}),
        ...(str(row["version"]) ? { version: str(row["version"]) } : {}),
      });
    }
  }
  const meta: Record<string, TerminalMeta> = {};
  if (Array.isArray(result["terminals"])) {
    for (const row of result["terminals"]) {
      if (!isRec(row) || !str(row["address"])) continue;
      const id = str(row["address"])!;
      const key = `hc:${id}`;
      const labels = isRec(row["labels"]) ? row["labels"] : {};
      const status = isRec(row["status"]) ? row["status"] : null;
      const argv = Array.isArray(row["argv"]) ? row["argv"].filter((item): item is string => typeof item === "string") : undefined;
      meta[key] = {
        key,
        ...(str(labels["name"]) ?? str(row["name"]) ? { name: str(labels["name"]) ?? str(row["name"]) } : {}),
        ...(str(row["title"]) ? { terminalTitle: str(row["title"]) } : {}),
        ...(status && str(status["app"]) ? { agentName: str(status["app"]) } : {}),
        ...(num(row["cols"]) !== undefined ? { cols: num(row["cols"]) } : {}),
        ...(num(row["rows"]) !== undefined ? { rows: num(row["rows"]) } : {}),
        ...(argv && argv.length > 0 ? { argv } : {}),
        ...(num(row["created_ms"]) !== undefined ? { createdMs: num(row["created_ms"]) } : {}),
      };
    }
  }
  return { machines, meta };
}

/** Rich workspace, tab, layout, and pane/agent metadata extracted alongside `fromTuiSnapshot`. */
export function fromTuiSnapshotDetails(result: unknown): {
  version?: string;
  focusedWorkspaceId?: string;
  focusedTabId?: string;
  focusedPaneId?: string;
  workspaces: WorkspaceSummary[];
  tabs: TabSummary[];
  layouts: TabLayoutView[];
  meta: Record<string, TerminalMeta>;
} {
  const snapshot = isRec(result) && isRec(result["snapshot"]) ? result["snapshot"] : (result as Rec | null);
  if (!isRec(snapshot)) return { workspaces: [], tabs: [], layouts: [], meta: {} };

  const agents = new Map<string, Rec>();
  if (Array.isArray(snapshot["agents"])) {
    for (const agent of snapshot["agents"]) if (isRec(agent) && str(agent["pane_id"])) agents.set(str(agent["pane_id"])!, agent);
  }

  const rawWorkspaces = Array.isArray(snapshot["workspaces"]) ? snapshot["workspaces"].filter(isRec) : [];
  const rawTabs = Array.isArray(snapshot["tabs"]) ? snapshot["tabs"].filter(isRec) : [];
  const rawPanes = Array.isArray(snapshot["panes"]) ? snapshot["panes"].filter(isRec) : [];
  const rawLayouts = Array.isArray(snapshot["layouts"]) ? snapshot["layouts"].filter(isRec) : [];

  const workspaceMap = new Map<string, WorkspaceSummary>();
  const workspaces: WorkspaceSummary[] = rawWorkspaces
    .map((ws): WorkspaceSummary | null => {
      const id = str(ws["workspace_id"]);
      if (!id) return null;
      const item: WorkspaceSummary = {
        id,
        label: str(ws["label"]) || id,
        ...(num(ws["number"]) !== undefined ? { number: num(ws["number"]) } : {}),
        focused: ws["focused"] === true,
        paneCount: num(ws["pane_count"]) ?? 0,
        tabCount: num(ws["tab_count"]) ?? 0,
        ...(str(ws["active_tab_id"]) ? { activeTabId: str(ws["active_tab_id"]) } : {}),
        ...(str(ws["agent_status"]) ? { agentStatus: str(ws["agent_status"]) } : {}),
      };
      workspaceMap.set(id, item);
      return item;
    })
    .filter((ws): ws is WorkspaceSummary => ws !== null);

  const tabMap = new Map<string, TabSummary>();
  const tabs: TabSummary[] = rawTabs
    .map((tab): TabSummary | null => {
      const id = str(tab["tab_id"]);
      const workspaceId = str(tab["workspace_id"]);
      if (!id || !workspaceId) return null;
      const item: TabSummary = {
        id,
        workspaceId,
        label: str(tab["label"]) || id,
        ...(num(tab["number"]) !== undefined ? { number: num(tab["number"]) } : {}),
        focused: tab["focused"] === true,
        paneCount: num(tab["pane_count"]) ?? 0,
        ...(str(tab["agent_status"]) ? { agentStatus: str(tab["agent_status"]) } : {}),
      };
      tabMap.set(id, item);
      return item;
    })
    .filter((tab): tab is TabSummary => tab !== null);

  const layouts: TabLayoutView[] = rawLayouts
    .map((layout): TabLayoutView | null => {
      const workspaceId = str(layout["workspace_id"]);
      const tabId = str(layout["tab_id"]);
      if (!workspaceId || !tabId) return null;
      const area = isRec(layout["area"]) ? layout["area"] : {};
      const originX = num(area["x"]) ?? 0;
      const originY = num(area["y"]) ?? 0;
      const splits = Array.isArray(layout["splits"]) ? layout["splits"].flatMap((split): TabSplit[] => {
        if (!isRec(split)) return [];
        const path = /^split_\d+_(root|[01]+)$/.exec(str(split["id"]) ?? "")?.[1];
        const direction = split["direction"];
        const ratio = num(split["ratio"]);
        const rect = split["rect"];
        if (!path || (direction !== "right" && direction !== "down") || ratio === undefined || ratio <= 0 || ratio >= 1 || !isRec(rect)) return [];
        const x = num(rect["x"]), y = num(rect["y"]), width = num(rect["width"]), height = num(rect["height"]);
        if (x === undefined || y === undefined || width === undefined || height === undefined || width <= 0 || height <= 0) return [];
        return [{ path: path === "root" ? [] : [...path].map((side) => side === "1"), direction, ratio, area: { x: x - originX, y: y - originY, width, height } }];
      }) : [];
      const panes: PaneRect[] = (Array.isArray(layout["panes"]) ? layout["panes"].filter(isRec) : [])
        .map((p): PaneRect | null => {
          const paneId = str(p["pane_id"]);
          if (!paneId) return null;
          const rect = isRec(p["rect"]) ? p["rect"] : {};
          return {
            paneId,
            focused: p["focused"] === true,
            x: (num(rect["x"]) ?? originX) - originX,
            y: (num(rect["y"]) ?? originY) - originY,
            width: Math.max(1, num(rect["width"]) ?? 1),
            height: Math.max(1, num(rect["height"]) ?? 1),
          };
        })
        .filter((p): p is PaneRect => p !== null);
      return {
        workspaceId,
        tabId,
        zoomed: layout["zoomed"] === true,
        width: Math.max(1, num(area["width"]) ?? 100),
        height: Math.max(1, num(area["height"]) ?? 40),
        ...(str(layout["focused_pane_id"]) ? { focusedPaneId: str(layout["focused_pane_id"]) } : {}),
        panes,
        ...(splits.length > 0 ? { splits } : {}),
      };
    })
    .filter((l): l is TabLayoutView => l !== null);

  const meta: Record<string, TerminalMeta> = {};
  for (const pane of rawPanes) {
    const id = str(pane["pane_id"]);
    if (!id) continue;
    const key = `tui:${id}`;
    const agent = agents.get(id);
    const sessionObj = isRec(agent?.["agent_session"]) ? agent["agent_session"] : isRec(pane["agent_session"]) ? pane["agent_session"] : null;
    const scroll = isRec(pane["scroll"]) ? pane["scroll"] : null;
    const wsId = str(pane["workspace_id"]);
    const tabId = str(pane["tab_id"]);
    const name = str(pane["label"]) || str(agent?.["name"]) || str(pane["name"]);
    const terminalTitle = str(pane["terminal_title_stripped"]) ?? str(pane["terminal_title"]) ?? str(agent?.["terminal_title_stripped"]) ?? str(agent?.["terminal_title"]);
    const agentName = str(agent?.["agent"]) ?? str(pane["agent"]) ?? (sessionObj ? str(sessionObj["agent"]) : undefined);
    meta[key] = {
      key,
      ...(name ? { name } : {}),
      ...(str(pane["terminal_id"]) ? { terminalId: str(pane["terminal_id"]) } : {}),
      ...(terminalTitle ? { terminalTitle } : {}),
      ...(agentName ? { agentName } : {}),
      ...(sessionObj && str(sessionObj["source"]) ? { agentSessionSource: str(sessionObj["source"]) } : {}),
      ...(agent?.["interactive_ready"] === true ? { interactiveReady: true } : {}),
      ...(str(pane["foreground_cwd"]) ? { foregroundCwd: str(pane["foreground_cwd"]) } : {}),
      ...(wsId && workspaceMap.get(wsId) ? { workspaceLabel: workspaceMap.get(wsId)!.label } : {}),
      ...(tabId && tabMap.get(tabId) ? { tabLabel: tabMap.get(tabId)!.label } : {}),
      ...(scroll && num(scroll["viewport_rows"]) !== undefined ? { viewportRows: num(scroll["viewport_rows"]) } : {}),
      ...(scroll && num(scroll["offset_from_bottom"]) !== undefined ? { scrollOffset: num(scroll["offset_from_bottom"]) } : {}),
    };
  }

  return {
    ...(str(snapshot["version"]) ? { version: str(snapshot["version"]) } : {}),
    ...(str(snapshot["focused_workspace_id"]) ? { focusedWorkspaceId: str(snapshot["focused_workspace_id"]) } : {}),
    ...(str(snapshot["focused_tab_id"]) ? { focusedTabId: str(snapshot["focused_tab_id"]) } : {}),
    ...(str(snapshot["focused_pane_id"]) ? { focusedPaneId: str(snapshot["focused_pane_id"]) } : {}),
    workspaces,
    tabs,
    layouts,
    meta,
  };
}
