import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import type { RemoteMachineTree } from "../../frontend/ovis/shared/herdgate-remote.ts";
import type { createMachineCatalog } from "./machine-catalog.ts";
import { HttpFault } from "./session.ts";

const run = promisify(execFile);
const PROTOCOL = 22;
const COOLDOWN_MS = 2500;
const OUTPUT_LIMIT = 2 * 1024 * 1024;
const unavailable = () => new HttpFault(503, "remote_unavailable", "Could not read the saved Herdr session");
const notGranted = () => new HttpFault(404, "remote_not_granted", "This machine is not available to Herdgate Web");

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw unavailable();
  return value as Record<string, unknown>;
}

function records(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.length > 2048) throw unavailable();
  return value.map(record);
}

const label = (text: unknown): string => typeof text === "string" ? text.replace(/\p{Cc}|\p{Bidi_Control}/gu, "").slice(0, 160) : "";

function project(raw: string): RemoteMachineTree {
  const snapshot = record(record(record(JSON.parse(raw)).result).snapshot);
  if (snapshot.protocol !== PROTOCOL) throw unavailable();
  const workspaces: RemoteMachineTree["workspaces"] = [];
  const workspaceIndex = new Map<string, RemoteMachineTree["workspaces"][number]>();
  const tabIndex = new Map<string, { workspaceId: string; tab: RemoteMachineTree["workspaces"][number]["tabs"][number] }>();
  for (const row of records(snapshot.workspaces)) {
    if (typeof row.workspace_id !== "string" || workspaceIndex.has(row.workspace_id)) throw unavailable();
    const workspace = { label: label(row.label), worktree: row.worktree != null && record(row.worktree).is_linked_worktree === true, tabs: [] };
    workspaces.push(workspace);
    workspaceIndex.set(row.workspace_id, workspace);
  }
  for (const row of records(snapshot.tabs)) {
    if (typeof row.workspace_id !== "string" || typeof row.tab_id !== "string" || tabIndex.has(row.tab_id)) throw unavailable();
    const workspace = workspaceIndex.get(row.workspace_id);
    if (!workspace) throw unavailable();
    const tab = { label: label(row.label), agents: [] };
    workspace.tabs.push(tab);
    tabIndex.set(row.tab_id, { workspaceId: row.workspace_id, tab });
  }
  for (const row of records(snapshot.panes)) {
    if (typeof row.tab_id !== "string") throw unavailable();
    const entry = tabIndex.get(row.tab_id);
    if (!entry || entry.workspaceId !== row.workspace_id) throw unavailable();
    const name = label(row.display_agent) || label(row.agent);
    if (!name) continue;
    const state = row.agent_status;
    entry.tab.agents.push({ label: name, status: state === "working" || state === "blocked" || state === "idle" || state === "done" ? state : "unknown" });
  }
  return { workspaces };
}

export function createRemoteTrees(catalog: ReturnType<typeof createMachineCatalog>, stopped: AbortSignal, now = () => performance.now()) {
  let active = false;
  let next = 0;
  return async (id: string, request: AbortSignal): Promise<RemoteMachineTree> => {
    if (active || now() < next) throw new HttpFault(429, "remote_busy", "The remote machine reader is busy; try again shortly");
    const signal = AbortSignal.any([request, stopped, AbortSignal.timeout(32_000)]);
    active = true;
    next = now() + COOLDOWN_MS;
    let dir: string | undefined;
    try {
      const profile = await catalog.resolveRemote(id, signal);
      if (!profile) throw notGranted();
      signal.throwIfAborted();
      dir = await mkdtemp("/tmp/hg-remote-"); // short private path for Herdr's temporary Unix socket
      const config = join(dir, "config.toml");
      const client = join(dir, "herdr/client");
      await mkdir(client, { mode: 0o700, recursive: true });
      await writeFile(config, "[remote]\nmanage_ssh_config = false\n", { mode: 0o600 });
      await writeFile(join(client, "endpoints.json"), JSON.stringify({ version: 1, ssh: [profile] }), { mode: 0o600 });
      // A PID namespace keeps even SSH children in their own process groups
      // cancellable. Keep networking (owner's SSH/default ProxyCommand), but
      // write nothing outside the private operation directory.
      const { stdout } = await run("/usr/bin/bwrap", ["--unshare-pid", "--die-with-parent", "--new-session", "--ro-bind", "/", "/",
        "--dev", "/dev", "--proc", "/proc", "--bind", dir, dir, "--chdir", dir, "--", "herdr", "--machine", profile.id, "api", "snapshot"], {
        env: { ...catalog.env, TMPDIR: dir, XDG_STATE_HOME: dir, HERDR_CONFIG_PATH: config }, signal, killSignal: "SIGKILL",
        maxBuffer: OUTPUT_LIMIT, encoding: "utf8",
      });
      if (!(await catalog.resolveRemote(id, signal))) throw notGranted();
      signal.throwIfAborted();
      return project(stdout);
    } catch (error) {
      if (error instanceof HttpFault) throw error;
      throw unavailable();
    } finally {
      try { if (dir) await rm(dir, { recursive: true, force: true }); }
      finally { active = false; }
    }
  };
}
