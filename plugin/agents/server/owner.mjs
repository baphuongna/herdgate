// `herdgate agents <read> --owner`: the fleet on this machine, for a caller with no Herdr pane —
// the herdr-app mod, a plain shell, a script. The panes' own commands answer for their pane
// (`ownedBy` and `scope` in control.mjs, which is right for a parent placing a result); this one
// answers for the machine: the same registry, read with no scope, so every worker on it is listed.
//
// Nothing here opens a worker, sends it anything or changes its record: OWNER_READS is the whole
// set of commands that arrive here, and `delegate.mjs` keeps the rest, which need a pane.
import { client, herdrCli, paths } from "./herdr.mjs";
import { coreHerdr, corePaths, coreStateExists, isCoreEnv } from "./core.mjs";
import { controller } from "./control.mjs";
import { Store, databasePath } from "./state.mjs";
import { text } from "./render.mjs";

/** The reads that make sense without a pane. Everything else still needs one. */
export const OWNER_READS = new Set(["ls", "status", "report", "trace", "results"]);

// The session this machine is running, when the caller has none: `herdr status --json` names the
// server that owns the fleet and the socket to reach it on. A machine with no Herdr open has no
// fleet to read, and says so rather than answering with an empty list.
async function session(env) {
  if (env.HERDR_SOCKET_PATH) return env;
  let status;
  try { status = JSON.parse(await herdrCli(env).text(["status", "--json"])); } catch { status = null; }
  const socket = status?.server?.running ? status.server.socket : null;
  if (typeof socket !== "string" || !socket) throw new Error("No Herdr session is running on this machine; start Herdr and read again");
  return { ...env, HERDR_SOCKET_PATH: socket };
}

const option = { type: "boolean" };

/**
 * Whether a record is one `ls` names without `-a`: a pane that outlived its Pi still holds the
 * parent's slot, so it stays listed, and a closed worker still shows while its checkout could not
 * be removed. The same rule as `render.mjs`.
 */
export const open = (worker) => !["closed", "gone"].includes(worker?.status) || worker?.worktree?.state === "kept";

/**
 * Which read `command` is, and what it asks the controller for. Pure: nothing is opened, read or
 * written, so the mapping is tested by calling it (test/agents-owner-read.test.mts) instead of a
 * real Herdr session. A value it refuses throws the sentence the operator sees.
 */
export function read(command, values, target) {
  const limit = values.limit === undefined ? undefined : /^\d+$/.test(String(values.limit)) ? Number(values.limit) : NaN;
  if (limit !== undefined && command !== "trace") throw new Error("--limit is for trace");
  if (limit !== undefined && !(limit >= 1 && limit <= 200)) throw new Error("trace takes --limit from 1 to 200");
  const all = values.all === true || values.a === true;
  if (command === "report") {
    if (!target) throw new Error("Use report <id> [--request <request-id>] [--json]");
    return { at: "report", args: [target, values.request], render: { all, request: values.request } };
  }
  if (command === "trace") {
    if (!target) throw new Error("Use trace <id> [--request <request-id>] [--cursor <event-id>] [--limit n] [--json]");
    return { at: "trace", args: [target, { requestId: values.request, cursor: values.cursor, limit }], render: { all } };
  }
  if (command === "results") {
    const options = { all, verify: values.verify === true, worker: values.worker, request: values.request };
    return { at: "results", args: [options], render: options };
  }
  // ls, and status with no id: every record on this machine, since there is no pane to scope to.
  return { at: "status", args: [target], render: { all, verify: values.verify === true, worker: values.worker, request: values.request } };
}

/**
 * Run one of `OWNER_READS`. `argv` as typed after the command (`--json`, `-a`, `--request <id>`).
 * Answers the same shape `delegate()` answers: with `--json` the record itself, else `{ ok, output }`.
 */
export async function ownerRead(command, argv, env = process.env) {
  if (!OWNER_READS.has(command)) throw new Error(`${command} acts on a worker, so it needs the pane that worker reports to; --owner reads ${[...OWNER_READS].join(", ")}`);
  const { parseArgs } = await import("node:util");
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    json: option, all: option, a: option, verify: option, worker: { type: "string" },
    request: { type: "string" }, cursor: { type: "string" }, limit: { type: "string" },
  } });
  // Only `report` and `trace` address one worker by ID; `ls`, `status` with no ID and `results` read
  // the fleet, so a positional there is a typo worth naming rather than a silent filter.
  const [target, ...rest] = positionals;
  const byId = command === "report" || command === "trace" || command === "status";
  if (rest.length || (target !== undefined && !byId)) {
    throw new Error(`Too many arguments for ${command}; see \`herdgate agents --help\``);
  }
  const plan = read(command, values, target);
  const sources = await ownerSources(env);
  const all = values.all === true || values.a === true;
  const result = await readSources(command, plan, target, values, sources);
  const shaped = plan.at === "status" && plan.args[0] === undefined && !all
    ? { ...result, workers: (result.workers ?? []).filter((w) => open(w)) }
    : result;
  if (values.json) return shaped;
  const refused = shaped.ok === false || shaped.online === false;
  return { ok: !refused, output: text(command, shaped, plan.render) };
}

// A TUI session (socket + plugin registration, as before) and a Herdr Core
// session (its state under XDG and its local hc terminals) can both exist on
// one machine. The owner's read merges whichever are reachable; an App-only
// machine works with Core alone, and a TUI-only machine keeps its old answer.
async function tuiSource(env) {
  const herdr = client(await session(env));
  const dirs = await paths(herdr, env);
  const store = Store.snapshot(databasePath(dirs.state));
  return { kind: "tui", herdr, dirs, dirsState: dirs.state, store, control: controller(herdr, store, dirs, {}, {}) };
}

function coreSource(env) {
  const dirs = corePaths(env);
  const herdr = coreHerdr(env, { dirs });
  const store = Store.snapshot(databasePath(dirs.state));
  return { kind: "core", herdr, dirs, dirsState: dirs.state, store, control: controller(herdr, store, dirs, {}, {}) };
}

function coreCandidate(env) {
  // The App Mod may not live inside a terminal, but it carries HERDR_APP_HOME;
  // a terminal carries HC_TERMINAL_ID; and the registry itself is plain state.
  return coreStateExists(env) || isCoreEnv(env) || Boolean(env.HERDR_APP_HOME) || env.HERDGATE_AGENTS_CORE === "1";
}

async function ownerSources(env) {
  const out = [];
  let tuiError = null;
  try { out.push(await tuiSource(env)); } catch (error) { tuiError = error; }
  if (coreCandidate(env)) {
    try { out.push(coreSource(env)); } catch { /* no readable Core state; TUI may still answer */ }
  }
  if (!out.length) throw tuiError ?? new Error("No Herdr session is running on this machine; start Herdr or Herdr App and read again");
  return out;
}

const hasWorker = (source, ref) => {
  if (typeof ref !== "string" || !/^[0-9a-f]{4}[0-9a-f-]{0,32}$/.test(ref)) return false;
  try { return source.store.rows().some(({ id }) => id.startsWith(ref)); } catch { return false; }
};

const combineStatus = list => {
  const online = list.filter(r => r.online !== false);
  if (!online.length) return list[0];
  return { ...online[0], online: true, workers: online.flatMap(r => r.workers ?? []) };
};

const combineResults = list => {
  const online = list.filter(r => r.online !== false);
  if (!online.length) return list[0];
  const workers = online.flatMap(r => r.workers ?? []);
  return { ...online[0], online: true, waiting: workers.length, workers,
    ...(list.some(r => r.match === false) ? { match: false } : {}) };
};

async function readSources(command, plan, target, values, sources) {
  // A worker ID belongs to exactly one registry (TUI or Core). For a targeted read, pick the source
  // that has that row before asking; for the fleet, ask every source and combine the online ones.
  const refs = [target, plan.at === "results" ? values.worker : undefined].filter(Boolean);
  const targeted = refs.length > 0;
  const chosen = targeted
    ? (sources.find(s => refs.some(ref => hasWorker(s, ref))) ?? null)
    : null;
  const pick = chosen ? [chosen] : (targeted ? [sources.find(s => s.kind === "tui") ?? sources[0]] : sources);
  const results = [];
  for (const source of pick) {
    try {
      // A fleet read on an offline source is not an error to throw; keep its {online:false} answer
      // so the combined read can still use another online source or explain why none answered.
      results.push(await source.control[plan.at](...plan.args));
    } catch (error) {
      if (pick.length === 1) throw error;
      results.push({ online: false, workers: [], reason: "source_failed", errorDetail: String(error?.message ?? error).slice(0, 200) });
    }
  }
  if (plan.at === "status") return combineStatus(results);
  if (plan.at === "results") return combineResults(results);
  // report and trace address one worker/request: the first answer is the one.
  return results[0];
}
