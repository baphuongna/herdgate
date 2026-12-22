// `herdgate agents <read> --owner`: the fleet on this machine, for a caller with no Herdr pane —
// the herdr-app mod, a plain shell, a script. The panes' own commands answer for their pane
// (`ownedBy` and `scope` in control.mjs, which is right for a parent placing a result); this one
// answers for the machine: the same registry, read with no scope, so every worker on it is listed.
//
// Nothing here opens a worker, sends it anything or changes its record: OWNER_READS is the whole
// set of commands that arrive here, and `delegate.mjs` keeps the rest, which need a pane.
import { client, herdrCli, paths } from "./herdr.mjs";
import { controller } from "./control.mjs";
import { Store, databasePath } from "./state.mjs";
import { text } from "./render.mjs";

/** The reads that make sense without a pane. Everything else still needs one. */
export const OWNER_READS = new Set(["ls", "status", "report", "trace", "results"]);

export const OWNER_HELP = `Read the fleet on this machine with no Herdr pane (the herdr-app mod, a shell):
  ${[...OWNER_READS].join(" | ")} [--owner] [--json]
The same records the pane's commands read, with no pane's scope: every worker this machine started.
`;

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
  const herdr = client(await session(env));
  const dirs = await paths(herdr, env);
  const store = new Store(databasePath(dirs.state));
  try {
    // The controller the panes use, placed nowhere and scoped to nothing: `ownedBy` answers true
    // for every record when there is no scope, which is exactly the machine-wide read.
    const control = controller(herdr, store, dirs, {}, {});
    const all = values.all === true || values.a === true;
    let result = await control[plan.at](...plan.args);
    if (plan.at === "status" && plan.args[0] === undefined && !all) {
      // `ls` without `-a` is the open workers, whether it is printed or read as JSON: the same rule
      // the text renderer uses (render.mjs), applied here so a reader gets what the command says it
      // lists and not the whole 300-row history of the machine.
      result = { ...result, workers: (result.workers ?? []).filter((w) => open(w)) };
    }
    if (values.json) return result;
    const refused = result.ok === false || result.online === false;
    return { ok: !refused, output: text(command, result, plan.render) };
  } finally { store.close(); }
}
