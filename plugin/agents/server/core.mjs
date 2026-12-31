// Herdr Core (herdr-core / `hc`) transport for Herdr App terminals.
//
// Herdr App has no TUI panes and no plugin actions: every terminal it shows is
// a herdr-core terminal, identified by HC_SESSION and HC_TERMINAL_ID in the
// process environment. This module presents the small part of Herdr's API that
// the Agents controller and Pi extension need, backed by the `hc` CLI. It never
// reads another machine; a Core session is the local herdr-core session named
// by HC_SESSION (default "default").
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join } from "node:path";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { HerdrError, plain } from "./herdr.mjs";

const exec = promisify(execFile);

export class CoreHerdrError extends HerdrError {
  constructor(args, { kind = null, apiCode = null, message = "" } = {}) {
    const code = apiCode && /^[a-z_]{1,60}$/.test(apiCode) ? apiCode : null;
    super(args, { stderr: JSON.stringify({ error: { code } }), killed: kind === "timeout" || code === "timeout" });
    this.kind = typeof kind === "string" ? kind : null;
    // HerdrError keeps the raw api code only when the error came as JSON with a
    // code; Core's CLI reports `kind`, so the mapping above is the code.
    this.apiCode = code;
    this.code = code ?? (kind === "timeout" ? "timeout" : "command_failed");
    if (message) this.detail = plain(message).replace(/\s+/g, " ").slice(0, 200);
  }
}

export function coreSession(env = process.env) {
  const name = typeof env.HC_SESSION === "string" && env.HC_SESSION.trim() ? env.HC_SESSION.trim() : "default";
  return name;
}

export function coreKey(env = process.env) {
  return createHash("sha256").update(`herdr-core:${coreSession(env)}`).digest("hex");
}

const safePart = value => String(value).replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
export function corePaths(env = process.env) {
  const home = env.HOME || homedir();
  const configHome = env.XDG_CONFIG_HOME && isAbsolute(env.XDG_CONFIG_HOME) ? env.XDG_CONFIG_HOME : join(home, ".config");
  const stateHome = env.XDG_STATE_HOME && isAbsolute(env.XDG_STATE_HOME) ? env.XDG_STATE_HOME : join(home, ".local", "state");
  const session = coreSession(env);
  const slug = `${safePart(session) || "session"}-${coreKey(env).slice(0, 12)}`;
  return {
    config: join(configHome, "herdgate", "agents"),
    state: join(stateHome, "herdgate", "agents", "core", slug),
  };
}

/** Whether this process is inside a Herdr Core / Herdr App terminal. */
export const isCoreEnv = (env = process.env) => Boolean(env.HC_TERMINAL_ID && env.HERDGATE_AGENTS_CORE !== "0");

// Terminal-bound Pi session records. A terminal's Pi writes which conversation
// is running in it; the controller accepts it only while that PID is actually
// inside the terminal (same live PID and start time, descending from the
// terminal's own process or its foreground process). A record left behind by a
// dead or reused PID therefore never names a session in another conversation.
const sessionFileOf = (state, terminal) => join(state, "terminal-sessions", `${safePart(terminal) || "terminal"}.json`);
const procStat = pid => {
  try {
    const raw = readFileSync(`/proc/${pid}/stat`, "utf8");
    const close = raw.lastIndexOf(")");
    if (close < 0) return null;
    const fields = raw.slice(close + 2).split(" ");
    const ppid = Number(fields[1]), start = fields[19];
    return Number.isSafeInteger(ppid) && ppid > 0 && /^\d+$/.test(start) ? { ppid, start } : null;
  } catch { return null; }
};
export const procStart = pid => procStat(pid)?.start ?? null;
const descendsFrom = (pid, root, start) => {
  if (!Number.isSafeInteger(root) || root <= 0) return false;
  let at = pid;
  for (let i = 0; i < 32 && at > 1; i++) {
    const st = procStat(at);
    if (!st) return false;
    if (i === 0 && start && st.start !== start) return false;
    if (at === root) return true;
    at = st.ppid;
  }
  return false;
};

export function writeTerminalSession(state, record) {
  const dir = join(state, "terminal-sessions");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = sessionFileOf(state, record.terminal);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, JSON.stringify(record) + "\n", { mode: 0o600 });
  renameSync(tmp, file);
  return file;
}

export function removeTerminalSession(state, terminal, pid = process.pid) {
  const file = sessionFileOf(state, terminal);
  try {
    const record = JSON.parse(readFileSync(file, "utf8"));
    if (pid !== undefined && record?.pid !== pid) return false;
  } catch { /* absent or unreadable: remove only if it is ours */ }
  try { rmSync(file, { force: true }); return true; } catch { return false; }
}

export function readTerminalSession(state, terminal, roots = []) {
  let record;
  try { record = JSON.parse(readFileSync(sessionFileOf(state, terminal), "utf8")); } catch { return null; }
  if (!record || !Number.isSafeInteger(record.pid) || record.pid <= 0) return null;
  const session = record.session;
  if (!session || typeof session !== "object") return null;
  if (session.kind === "path" && (typeof session.value !== "string" || !isAbsolute(session.value))) return null;
  if (session.kind === "id" && (typeof session.value !== "string" || !session.value)) return null;
  if (session.kind !== "path" && session.kind !== "id") return null;
  const st = procStat(record.pid);
  if (!st || (record.start && st.start !== record.start)) return null;
  const liveRoots = roots.filter(root => Number.isSafeInteger(root) && root > 0);
  if (liveRoots.length && !liveRoots.some(root => descendsFrom(record.pid, root, record.start))) return null;
  return { ...session, terminal, pid: record.pid };
}

export function hcCli(env = process.env) {
  const name = process.platform === "win32" ? "hc.exe" : "hc";
  const home = env.HOME || homedir();
  const bins = env.HERDGATE_HC_BIN ? [env.HERDGATE_HC_BIN]
    : [name, join(home, ".local", "bin", name), join("/usr/local/bin", name), join("/opt/homebrew/bin", name)];
  async function raw(args, timeout = 5_000) {
    // A `send` from inside a Core terminal is wrapped by hc in <hc from="…">
    // tags, which changes the prompt and breaks the transcript proof. Strip the
    // sender identity just for that CLI call: the worker keeps its `--parent`
    // link and the prompt stays byte-for-byte what the controller recorded.
    let childEnv = env;
    if (args[0] === "send") {
      childEnv = { ...env };
      delete childEnv.HC_TERMINAL_ID;
      delete childEnv.HC_SCOPE;
    }
    let error;
    for (const bin of bins) {
      try {
        const result = await exec(bin, args, { env: childEnv, encoding: "utf8", timeout, maxBuffer: 32 * 1024 * 1024, windowsHide: true });
        return result.stdout;
      } catch (e) {
        error = e;
        if (env.HERDGATE_HC_BIN || e?.code !== "ENOENT") break;
      }
    }
    let parsed = null;
    const text = String(error?.stderr ?? "") + String(error?.stdout ?? "");
    for (const part of [error?.stderr, error?.stdout]) {
      try { parsed = JSON.parse(String(part ?? "")); break; } catch { /* not JSON */ }
    }
    const kind = typeof parsed?.error?.kind === "string" ? parsed.error.kind : (error?.killed ? "timeout" : error?.code === "ENOENT" ? "unavailable" : null);
    const message = typeof parsed?.error?.message === "string" ? parsed.error.message : String(error?.message ?? text ?? "");
    let apiCode;
    if (kind === "timeout" || error?.killed) apiCode = "timeout";
    else if (kind === "unavailable") apiCode = "core_unavailable";
    else if ((args[0] === "agent" && args[1] === "prompt") || args[0] === "send") {
      if (kind === "blocked" || /blocked/i.test(message)) apiCode = "agent_blocked";
      else if (["not_found", "finished", "not_ready", "gone", "status", "status_mismatch"].includes(kind)) apiCode = "agent_not_ready";
      else if (kind === "empty_prompt" || /empty.*prompt/i.test(message)) apiCode = "empty_agent_prompt";
      else apiCode = null;
    } else if (args[0] === "run") {
      if (/name.*(taken|already|in use)/i.test(message) || kind === "name_taken") apiCode = "agent_name_taken";
      else apiCode = "agent_start_failed";
    } else if (kind && /^[a-z_]{1,60}$/.test(kind)) apiCode = kind;
    else apiCode = null;
    throw new CoreHerdrError(args, { kind, apiCode, message });
  }
  async function text(args, timeout = 5_000) { return raw(args, timeout); }
  async function json(args, timeout = 5_000) {
    const out = await raw(args, timeout);
    try {
      const value = JSON.parse(out);
      if (value && typeof value === "object") return value;
    } catch { /* unexpected output is never raw terminal text */ }
    throw new CoreHerdrError(args, { kind: "invalid_response", apiCode: "invalid_response" });
  }
  return { text, json, raw, bins };
}

const stringOf = value => (typeof value === "string" && value ? value : null);
function terminalList(raw) {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.terminals)) return raw.terminals;
  throw new CoreHerdrError(["ls"], { kind: "invalid_response", apiCode: "invalid_response" });
}

const CORE_STATUS = {
  idle: "idle", working: "working", blocked: "blocked", done: "done", error: "done",
};

/** Build the Herdr-snapshot shape from Core terminals. Exported for tests. */
export function snapshotFromTerminals(terms, { state, session = "default" } = {}) {
  const panes = [], agents = [], workspaces = new Map();
  for (const term of terms) {
    if (!term || term.state !== "live" || typeof term.address !== "string") continue;
    const address = term.address;
    const labels = term.labels && typeof term.labels === "object" ? term.labels : {};
    const labelName = stringOf(labels["hg.name"]);
    const workerId = stringOf(labels["hg.worker"]);
    const labelKind = stringOf(labels["hg.kind"]);
    const workspaceId = stringOf(labels["herdr.space"]) ?? stringOf(labels["hg.workspace"]) ?? "core";
    const cwd = stringOf(term.cwd) ?? cwdOf(term) ?? process.cwd();
    const fg = term.foreground && typeof term.foreground === "object" ? term.foreground : null;
    const roots = [Number.isSafeInteger(term.pid) ? term.pid : null, Number.isSafeInteger(fg?.pid) ? fg.pid : null];
    const sessionRecord = state ? readTerminalSession(state, address, roots) : null;
    const status = term.status && typeof term.status === "object" && typeof term.status.state === "string" ? term.status : null;
    const kind = labelKind ?? (sessionRecord ? "pi" : coreAppKind(status?.app));
    const reported = Boolean(term.reported || status);
    const isAgent = Boolean(kind && (labelKind || sessionRecord || reported));
    const seq = Number.isFinite(term.status_ms) && term.status_ms > 0 ? Math.floor(term.status_ms)
      : Number.isFinite(term.created_ms) && term.created_ms > 0 ? Math.floor(term.created_ms) : 1;
    // Claude and other agent kinds do not all report OSC 7501 through Core.
    // A live labelled worker with no status is ready to receive its prompt;
    // its turn outcome still comes from its transcript, not from status.
    const agentStatus = status ? (CORE_STATUS[status.state] ?? "unknown")
      : labelKind && labelKind !== "pi" ? "idle" : "unknown";
    const tabId = "core";
    const pane = {
      pane_id: address, terminal_id: address, workspace_id: workspaceId, tab_id: tabId,
      cwd, foreground_cwd: stringOf(fg?.cwd) ?? cwd,
      rect: { x: 0, y: 0, width: Number.isFinite(term.cols) ? term.cols : 200, height: Number.isFinite(term.rows) ? term.rows : 50 },
      ...(kind ? { agent: kind } : {}),
      ...(isAgent ? { agent_status: agentStatus } : {}),
      focused: false,
    };
    panes.push(pane);
    if (!workspaces.has(workspaceId)) workspaces.set(workspaceId, { workspace_id: workspaceId });
    if (!isAgent) continue;
    let agentSession = null;
    if (kind === "pi") {
      if (sessionRecord) agentSession = { agent: "pi", source: sessionRecord.source ?? "core", kind: sessionRecord.kind, value: sessionRecord.value };
      else if (workerId) agentSession = { agent: "pi", source: "core", kind: "id", value: workerId };
    }
    agents.push({
      ...pane,
      name: labelName ?? stringOf(term.name) ?? address,
      agent: kind,
      agent_status: agentStatus,
      agent_session: agentSession,
      interactive_ready: true,
      launch_pending: false,
      state_change_seq: seq,
      ...(["idle", "done"].includes(agentStatus) ? { completion_seq: seq } : {}),
    });
  }
  return { panes, agents, workspaces: [...workspaces.values()], focused_pane_id: null, session };
}
const cwdOf = term => stringOf(term.foreground?.cwd);

/** What Core reports in `status.app`, as a herdgate kind: its own names differ for some agents (agy reports as `antigravity`). */
const CORE_APP_KINDS = { antigravity: "agy" };
export const coreAppKind = app => { const name = stringOf(app); return name ? CORE_APP_KINDS[name] ?? name : null; };

export function coreHerdr(env = process.env, { dirs = corePaths(env), session } = {}) {
  const cli = hcCli(env);
  const key = coreKey(env);
  const coreSessionName = session ?? coreSession(env);
  const adapter = {
    core: true, mode: "core", key, env, dirs, config: dirs.config, state: dirs.state,
    text: cli.text, json: cli.json,
    async getTerminal(ref, timeout = 5_000) {
      return cli.json(["get", String(ref), "--json"], timeout);
    },
    async ls(all = false) {
      return terminalList(await cli.json(all ? ["ls", "--all", "--json"] : ["ls", "--json"]));
    },
    async snapshot() {
      const list = await adapter.ls(false);
      const live = list.filter(t => t && t.state === "live" && typeof t.address === "string");
      const terms = (await Promise.all(live.map(t => adapter.getTerminal(t.address).catch(error => {
        if (error?.kind === "not_found") return null;
        throw error;
      })))).filter(Boolean);
      return snapshotFromTerminals(terms, { state: dirs.state, session: coreSessionName });
    },
    async findTerminalByName(name) {
      const list = await adapter.ls(false);
      const direct = list.find(t => t && t.state === "live" && t.name === name);
      if (direct) return adapter.getTerminal(direct.address);
      for (const item of list) {
        if (!item || item.state !== "live" || typeof item.address !== "string") continue;
        const term = await adapter.getTerminal(item.address).catch(error => {
          if (error?.kind === "not_found") return null;
          throw error;
        });
        if (term && ((term.labels && term.labels["hg.name"] === name) || term.name === name)) return term;
      }
      throw new CoreHerdrError(["get", String(name)], { kind: "not_found", apiCode: null, message: `no terminal "${plain(name)}"` });
    },
    /** Start one Core terminal for a worker; returns the compact RunResult with address/state. */
    async startWorker({ name, cwd, parent, labels = {}, command, args = [], timeout = 15_000 }) {
      const argv = ["run", "--bg", "--json", "--name", name, "--no-notify", "--outlive-parent"];
      if (cwd) argv.push("--cwd", cwd);
      if (parent) argv.push("--parent", parent);
      else argv.push("--no-parent");
      for (const [key, value] of Object.entries(labels)) {
        const clean = String(value ?? "").replace(/[\r\n]+/g, " ").trim();
        if (key && clean) argv.push("--label", `${key}=${clean}`);
      }
      argv.push("--", command, ...args);
      const result = await cli.json(argv, timeout);
      if (!result || typeof result.address !== "string" || !result.address) {
        throw new CoreHerdrError(["run"], { kind: "agent_start_failed", apiCode: "agent_start_failed" });
      }
      return result;
    },
    /** Wait until a Core terminal boots and its program reports ready. */
    async waitReady(address, kind, ms = 30_000, started = Date.now()) {
      const deadline = performance.now() + ms;
      let last = null;
      while (performance.now() < deadline) {
        last = await adapter.getTerminal(address, 4_000).catch(error => {
          if (error?.kind === "not_found") return null;
          throw error;
        });
        if (!last) throw new CoreHerdrError(["get", address], { kind: "not_found", apiCode: "agent_start_failed" });
        if (last.state !== "live") throw new CoreHerdrError(["get", address], { kind: "finished", apiCode: "agent_start_failed" });
        const state = last.status?.state;
        if (state === "idle" || state === "done") return last;
        // Claude/other kinds may not report OSC 7501 in every build. Once the
        // foreground program is the requested agent, wait briefly then allow
        // the prompt to be delivered; Pi is always waited on for its status.
        if (kind !== "pi" && !last.status) {
          const fgName = stringOf(last.foreground?.name) ?? stringOf(last.agent);
          if ((fgName === kind || (last.foreground?.argv?.[0] && basename(String(last.foreground.argv[0])).startsWith(kind))) && Date.now() - started >= 1_500) return last;
        }
        await delay(75);
      }
      throw new CoreHerdrError(["agent", "start", "--timeout"], { kind: "timeout", apiCode: "timeout" });
    },
    async closeTerminal(address) {
      let removed = false;
      try {
        const killed = await cli.json(["kill", String(address), "--json"], 5_000);
        if (killed?.state === "finished") removed = true;
      } catch (error) {
        if (error?.kind === "not_found") return { removed: false };
        if (error?.kind === "finished" || error?.kind === "already_finished") removed = true;
        else throw error;
      }
      if (!removed) {
        const deadline = performance.now() + 2_000;
        while (performance.now() < deadline) {
          const term = await adapter.getTerminal(address, 2_000).catch(error => error?.kind === "not_found" ? null : Promise.reject(error));
          if (!term || term.state !== "live") { removed = true; break; }
          await delay(50);
        }
      }
      try { await cli.json(["rm", String(address), "--json"], 5_000); } catch (error) {
        if (error?.kind === "not_found") return { removed: true };
        // The kill was accepted but the terminal was still winding down.
        await delay(150);
        try { await cli.json(["rm", String(address), "--json"], 5_000); } catch (again) {
          if (again?.kind !== "not_found") throw again;
        }
      }
      return { removed: true };
    },
    async removeTerminal(address) {
      try { await cli.json(["rm", String(address), "--json"], 5_000); return true; } catch (error) {
        if (error?.kind === "not_found") return false;
        throw error;
      }
    },
    /** Read-only agent view of a terminal (or null when it is not an agent terminal). */
    async agentFromTerminal(term) {
      const snapshot = snapshotFromTerminals([term], { state: dirs.state, session: coreSessionName });
      return snapshot.agents[0] ?? null;
    },
  };
  adapter.json = async function (args, timeout) {
    const [group, action, ...rest] = args;
    if (group === "agent" && action === "prompt") {
      const [name, text] = rest;
      let term;
      try { term = await adapter.findTerminalByName(name); }
      catch (error) {
        if (error?.kind === "not_found") throw new CoreHerdrError(args, { kind: "not_found", apiCode: "agent_not_ready" });
        throw error;
      }
      if (term.state !== "live") throw new CoreHerdrError(args, { kind: "finished", apiCode: "agent_not_ready" });
      await cli.json(["send", term.address, "--json", "--", String(text ?? "")], timeout ?? 9_000);
      const updated = await adapter.getTerminal(term.address, 4_000);
      const agent = await adapter.agentFromTerminal(updated);
      if (!agent) throw new CoreHerdrError(args, { kind: "not_ready", apiCode: "agent_not_ready" });
      return { agent };
    }
    if (group === "agent" && action === "send-keys") {
      const [name, ...keys] = rest;
      const term = await adapter.findTerminalByName(name);
      await cli.json(["keys", term.address, ...keys, "--json"], timeout ?? 5_000);
      const updated = await adapter.getTerminal(term.address, 4_000);
      const agent = await adapter.agentFromTerminal(updated);
      return { agent };
    }
    if (group === "agent" && action === "read") {
      const [name] = rest;
      const term = await adapter.findTerminalByName(name);
      return { text: await cli.text(["read", term.address, "--lines", "0"], timeout ?? 5_000) };
    }
    if (group === "agent" && action === "focus") return { ok: true };
    if (group === "pane" && action === "close") {
      await adapter.closeTerminal(rest[0]);
      return { ok: true };
    }
    if (group === "pane" && action === "process-info") {
      const at = rest.indexOf("--pane");
      const paneId = at >= 0 ? rest[at + 1] : rest[0];
      const term = await adapter.getTerminal(paneId, timeout ?? 5_000);
      const fg = term.foreground && typeof term.foreground === "object" ? term.foreground : null;
      const pid = Number.isSafeInteger(fg?.pid) && fg.pid > 0 ? fg.pid : null;
      const name = stringOf(fg?.name) ?? stringOf(term.agent) ?? "";
      return {
        process_info: {
          pane_id: term.address, shell_pid: null,
          foreground_process_group_id: pid, foreground_processes: pid ? [{ pid, name }] : [],
        },
      };
    }
    throw new CoreHerdrError(args, { kind: "core_unsupported", apiCode: "core_unsupported" });
  };
  return adapter;
}

/** Whether a Herdr Core server for this session has state on this machine. */
export function coreStateExists(env = process.env) {
  return existsSync(corePaths(env).state);
}
