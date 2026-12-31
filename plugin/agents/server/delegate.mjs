import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { client, ID, paths, plain } from "./herdr.mjs";
import { coreHerdr, corePaths, isCoreEnv } from "./core.mjs";
import { briefText, controller, parseForgetNote, readBrief, requestRef, workflows } from "./control.mjs";
import { describeRetry } from "./policy.mjs";
import { Store, databasePath } from "./state.mjs";
import { callerSession, INBOX_ENV, piSession, matchesSession } from "./return.mjs";
import { handoffLine } from "./handoffs.mjs";
import { reviewLine } from "./review-index.mjs";
import { callerOf } from "./identity.mjs";
import { actorOf } from "./team.mjs";
import { loadTeams } from "./teams-config.mjs";
import { isTeamVerdict, recallRefusal, TEAM_COMMANDS, TEAM_USAGE, teamCommand, teamStart } from "./team-cli.mjs";
import { text } from "./render.mjs";

const CORE_SCAN = join(dirname(fileURLToPath(import.meta.url)), "core-scan.mjs");
const coreMode = env => !(env.HERDR_ENV === "1" && env.HERDR_PANE_ID && env.HERDR_SOCKET_PATH) && isCoreEnv(env);

export const USAGE = `herdgate agents — control your own subagents from their parent terminal
  advisor|committee|handoff <brief | @file | -> [--model provider/model-id] [--thinking <level>] [--space]
      [--worktree <branch> [--base <ref>] [--setup "<cmd>"]] [--keep] [--on-error "<policy>"]
      [--from <worker-id>]     handoff --from: a fresh worker takes over a CLOSED worker's work
                              (its brief, transcript, report and branch are named in the new brief)
                              Start a workflow; brief: text, @file or - (stdin). --worktree <branch> runs in a
                              checkout of its own, of the repository the calling directory is in (refused
                              outside one, before any pane opens); --setup prepares that checkout once (e.g. "npm ci")
  ls [-a]                     Your workers: open ones by default, -a includes closed ones
  status <id>                 One worker
  read <id>                   Visible terminal text of a worker
  send <id> <brief | @file | -> [--replace] [--on-error "<class>:<action>; …"] [--attach <file>]…
                              A new request; --replace only after reading an uncertain one. A closed
                              worker is reopened on its saved conversation first (one command).
                              --attach copies a local file (<= 5 MiB, up to 8) into the worker's
                              checkout, .agents/attach/<request-id>/, and names it in the brief
  keys <id> <key>...          Send key presses (esc interrupts); interrupt <id> is the same as keys <id> esc
  close <id> [--yes]          Close the worker pane; --yes also ends a busy or replaced worker
  restore <id>                Reopen the saved Pi conversation; no prompt is sent
  model <id> [--model <provider/model-id>] [--thinking <level>]   Change the model of a worker
      that ended on a provider error, before resume (never while it is open)
  resume <id> [--model <provider/model-id>] [--thinking <level>] [brief | @file | -]
                              Reopen the saved conversation and send one more request (default: continue)
  report <id> [--request <request-id>]        Local evidence of a request, with its usage (tokens, cost)
  trace <id> [--request <request-id>] [--cursor <event-id>] [--limit n]
                              The timeline of one request from the worker's saved Pi conversation: its
                              turns, tool calls, compactions and model changes with the times Pi recorded,
                              and its token use and cost — computed by Pi from its price table, not an
                              invoice. No text, arguments or results, ever. Oldest first, 50 at a time;
                              --cursor continues after an event ID. An earlier request is named with
                              --request; one sent before proofs were kept has no trace
  results [-a] [--verify] [--worker <id>] [--request <request-id>]
                              Every answer waiting for you, with its report, transcript and full-reply
                              paths, in one read; -a also retired workers and earlier requests;
                              --verify reads each current request's proof again and names where the
                              reply stands (registry or transcript, verified or not), matching the IDs
                              of a callback; --worker/--request narrow the read to those IDs
  reply <id> [--request <request-id>] [--full]
                              The last answer of a request, whole (its file when --full); the current
                              request's transcript is read again when the registry holds no reply
  review [--cursor <started-at>:<request-id>] [--limit n]
                              The requests awaiting your verdict, across every worker of this pane's
                              session: no verdict first (newest first), then the ones you judged —
                              one line each with delivery, verification and your verdict; 50 at a
                              time, --cursor continues after the one a page ended on. Reports stay
                              after a worker retires, so requests you have not judged yet stay listed
  verdict <id> [--request <request-id>] "<accept|reject|need evidence|defer> — <note>"
                              Record your judgement of a request in its report; written, never sent
  history <id> [--since <time>]  Timeline of a worker: spawn, each request (model, thinking, outcome,
                              error class, your verdict), model changes and who made them, restores;
                              last block, handoffs: the request edges (dispatched, replied, accepted …)
                              and the worker's own (resumed, closed)
  recall <id> [touched] [--generation <n>]   Files the worker's tool calls name and commits it made, with #N entry numbers
  diff <id> [--stat] [--base <ref>]   Uncommitted changes of the worker's checkout (also once it is closed)
  log <id> [n]                The branch's own commits since its base (last n; default 50)
  snap <id> | snap list <id> | snap restore <id> <n>
                              Snapshots of the worker's checkout, refs/herdgate/snap/<worker>/<n>: every
                              file, tracked or not, as a commit beside the branch (untracked files over
                              50 MB and .env*, *.pem, id_*, *.key are left out and named). One is taken
                              at each turn's end and before close or gc removes a checkout; snap takes
                              one now; list names them; restore puts one's files back as uncommitted
                              changes after snapshotting the current state (HEAD, index and branches stay)
  verify <id> [--attach <dir>] [--request <request-id>] [-- <verify command>]
                               Run the project's verification in the worker's checkout while no request
                               is in flight (default: npm run verify -- --out <dir>; {out} in your own
                               command is its report directory). --attach <dir> binds a run made elsewhere
                               (the parent's directory) without running anything: report.json + report.hash
                               are read, the hash recomputed, and the proof goes to the current request, the
                               last one, or the request --request names. The proof's status is verified /
                               partial / failed / dry_run / unbound ("verified" is a fact about the report,
                               not a verdict); exit 0 once bound, 1 when unbound or refused
  gc [--dry-run | --yes]      Checkouts no pane uses: clean ones go with --yes (ignored directories
                              cached for the next restore), dirty ones stay with their patch saved
  forget <id> [--request <request-id>] [--reason "<your words>"] [--dry-run]
                              Drop an answer you will never handle from results, without closing a pane:
                              for a worker whose pane Herdr already lost, or whose request retire refuses.
                              Writes retirement reason "forgotten"; the result, verdict, report and
                              transcript stay (results -a still shows them). Refused while the worker's
                              pane is live and the answer has no verdict — use verdict, close or retire
                              there. --dry-run lists what would be dropped and writes nothing
  forget --dead [--reason "…"] [--dry-run]
                              The same for every waiting answer of this pane whose worker has no pane in
                              Herdr; a row it keeps is named with its reason and the exit stays 0 as long
                              as one row was dropped, 1 when none was
  recall <id> range <from> <to> | expand <n>... | query <words | /pattern/>   [--page n]   Read entries
  retire <id> [--request <request-id>]        Close an idle worker after handling its result (default: current request)
  hold <id> [until +<n>m|h|d | HH:MM | YYYY-MM-DD HH:MM | next-result]
                              Keep an open worker from auto-retire while you wait for the user;
                              with no time it stands until unhold <id>
  unhold <id>                  Release a hold; the quiet period then counts as before
  --on-error "<class>:<action>; …"   A retry policy for a request a provider error ends early;
                              also agents.json policies.default. class: rate_limit, usage_limit,
                              context_overflow, auth, billing, unknown or *; action: stop,
                              retry <n> [in <wait>] (3-5m: the wait grows over the retries) or
                              model <provider/model-id> [<thinking>]. The same brief goes again
                              after the wait, on the same Pi or reopened; you hear once, at the
                              end. --on-error none asks for none. uncertain is never retried
  --json                      Machine-readable output instead of one line per worker
  --owner                     Read with no Herdr pane (the herdr-app mod, a shell): every worker on this
                              machine; ls, status, report, trace, results only
IDs: any unique prefix of a worker ID (4+ characters). Worker commands default to this pane; --owner reads across panes.

${TEAM_USAGE}`;

const option = { type: "boolean" };
const common = { json: option, model: { type: "string" }, thinking: { type: "string" }, space: option, worktree: { type: "string" }, base: { type: "string" }, keep: option, attach: { type: "string", multiple: true }, from: { type: "string" },
  replace: option, request: { type: "string" }, yes: option, "brief-file": { type: "string" }, all: option, a: option, page: { type: "string" },
  verify: option, full: option, worker: { type: "string" }, since: { type: "string" }, jq: { type: "string" }, "on-error": { type: "string" },
  cursor: { type: "string" }, limit: { type: "string" }, reason: { type: "string" }, dead: option,
  stat: option, base: { type: "string" }, setup: { type: "string" }, "dry-run": option, usage: option,
  // herdgate-teams: a Lead's start names its Peer's declared scope and contracts; lead takes a name and kind.
  scope: { type: "string", multiple: true }, contracts: { type: "string", multiple: true }, inputs: { type: "string", multiple: true }, name: { type: "string" }, kind: { type: "string" }, "no-wait": option,
  // part (b): a Peer's task, its order and test; the charter a Lead starts from; a verdict's override; merge-main's evidence.
  task: { type: "string" }, after: { type: "string", multiple: true }, test: { type: "string" }, charter: { type: "string" }, override: { type: "string" }, evidence: { type: "string", multiple: true },
  // approver grant: the process the owner lends approve/reject to, and for how long.
  pid: { type: "string" }, hours: { type: "string" },
  // part (c): a note to drop, a lesson's confidence.
  drop: { type: "string" }, confidence: { type: "string" },
  // step 5: a Supervisor's Lead quota.
  quota: { type: "string" },
  // step 4: an earlier session of a handed-off member.
  generation: { type: "string" } };

// The calling agent's pane, resolved through Herdr rather than trusted from the
// environment: the same Pi process keeps its terminal while Herdr moves its tab.
async function caller(herdr, env) {
  const { panes, agents } = await herdr.snapshot();
  const live = pane => pane?.terminal_id && panes.some(p => p.pane_id === pane.pane_id && p.terminal_id === pane.terminal_id) ? pane : null;
  const sessionOf = pane => piSession(agents.find(a => a.pane_id === pane.pane_id && a.terminal_id === pane.terminal_id));
  // The inbox marker names the terminal of this Pi conversation. It is used
  // only for the pane it was issued in, or when Herdr still shows that exact
  // conversation in the terminal (a move); never for a stranger's pane.
  let marker;
  try { marker = JSON.parse(env[INBOX_ENV] || "null"); } catch { /* no inbox */ }
  const own = marker?.v === 1 && marker.key === herdr.key && typeof marker.terminal === "string" ? marker : undefined;
  if (own) {
    const pane = live(panes.find(p => p.terminal_id === own.terminal));
    const same = pane && (pane.pane_id === env.HERDR_PANE_ID
      || matchesSession(sessionOf(pane), own.session));
    if (same) return { pane, agent: agents.find(a => a.pane_id === pane.pane_id && a.terminal_id === pane.terminal_id) };
  }
  if (env.HERDR_PANE_ID) {
    try {
      const pane = live((await herdr.json(["pane", "current", "--current"])).pane);
      if (pane) {
        const agent = agents.find(a => a.pane_id === pane.pane_id && a.terminal_id === pane.terminal_id);
        // A Herdr server restart re-creates terminal IDs under a surviving Pi
        // process; the conversation is the identity, so the marker is re-issued
        // for the terminal Herdr reports now.
        const stale = Boolean(own?.session && matchesSession(piSession(agent), own.session));
        return { pane, agent, ...(stale ? { marker: { ...own, terminal: pane.terminal_id } } : {}) };
      }
    } catch { /* reported below */ }
  }
  throw new Error("Calling Herdr pane moved or closed; run this again from the agent's own pane");
}

// The calling terminal in Herdr App / herdr-core. Its address comes from the
// Core environment of the process; the terminal record must still be live and
// its workspace is the one Core reports on the terminal's labels.
async function coreCaller(herdr, env) {
  let term;
  try {
    term = await herdr.getTerminal(env.HC_TERMINAL_ID);
  } catch (error) {
    if (["core_unavailable", "unavailable"].includes(error?.apiCode) || ["unavailable"].includes(error?.kind)) {
      throw new Error("No live local herdr-core session is reachable for this Herdr App terminal. Start workers inside the calling agent's Herdr TUI pane or a live Herdr App terminal. With a running local Herdr TUI or Herdr App session, try herdgate agents ls --owner (machine-wide read).");
    }
    throw error;
  }
  if (!term || term.state !== "live") throw new Error("Calling Herdr App terminal moved or closed; run this again from the agent's own terminal");
  const workspace = term.labels?.["herdr.space"] ?? term.labels?.["hg.workspace"] ?? "core";
  const pane = { pane_id: term.address, terminal_id: term.address, workspace_id: workspace, tab_id: "core",
    cwd: term.cwd, foreground_cwd: term.foreground?.cwd ?? term.cwd };
  return { pane, agent: await herdr.agentFromTerminal(term) };
}

async function briefFrom(value) {
  if (value === undefined || value === "-") {
    const chunks = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      size += chunk.length;
      if (size > 12 * 1024) throw new Error("Brief must be at most 12 KiB");
      chunks.push(chunk);
    }
    return briefText(Buffer.concat(chunks).toString("utf8"));
  }
  return value.startsWith("@") ? readBrief(value.slice(1)) : briefText(value);
}

// `model` and `resume` change how the next turn runs; a bad value is refused
// before the pane or the registry is touched. `resume` without either keeps
// the profile the record already has, so the chain survives a lost turn.
function profileOptions(values) {
  if (!values.model && !values.thinking) return {};
  if (values.model && !/^[\w.-]+\/[\w./:-]{1,160}$/.test(values.model)) throw new Error("Specify a model as provider/model-id");
  if (values.thinking && !["off", "minimal", "low", "medium", "high", "xhigh", "max"].includes(values.thinking)) throw new Error("Specify a thinking level: off, minimal, low, medium, high, xhigh or max");
  return { model: values.model, thinking: values.thinking };
}

// `recall <id> touched | range <from> <to> | expand <n>... | query <text>`:
// without a view it says what the worker touched.
function recallOptions(mode, rest, page) {
  const number = (value, name) => {
    if (!/^\d+$/.test(String(value ?? ""))) throw new Error(`Entry numbers are whole numbers (${name})`);
    return Number(value);
  };
  const view = { page: page === undefined ? 1 : number(page, "--page") };
  if (mode === undefined || mode === "touched") return { mode: "touched" };
  if (mode === "range") { if (rest.length !== 2) throw new Error("Use recall <id> range <from> <to>"); return { mode, from: number(rest[0], "from"), to: number(rest[1], "to"), ...view }; }
  if (mode === "expand") { if (!rest.length || rest.length > 16) throw new Error("Use recall <id> expand <n>... (up to 16 entry numbers)"); return { mode, ids: rest.map((v, i) => number(v, `#${i + 1}`)) }; }
  if (mode === "query") { if (!rest.length) throw new Error("Use recall <id> query <words or /pattern/>"); return { mode, text: rest.join(" "), ...view }; }
  throw new Error(USAGE);
}

// `--jq a.b.0.c`: one field of the record by path, nothing evaluated.
function pick(value, path) {
  let at = value;
  for (const key of String(path).split(".")) {
    if (at === null || at === undefined) throw new Error(`--jq: no field ${key} (null on the way)`);
    if (Array.isArray(at)) { if (!/^\d+$/.test(key)) throw new Error(`--jq: no field ${key} in an array`); at = at[Number(key)]; continue; }
    if (typeof at !== "object" || !Object.hasOwn(at, key)) throw new Error(`--jq: no field ${key}`);
    at = at[key];
  }
  return at;
}

/** Called by the CLI dispatcher from the enabled bundle registered with this
 *  Herdr server. Use the caller's pane, not the TUI's current focus. */
export async function delegate(command, args, env) {
  const core = coreMode(env);
  const herdr = core ? coreHerdr(env, { dirs: corePaths(env) }) : client(env);
  const { pane: parent, agent, marker: reissued } = core ? await coreCaller(herdr, env) : await caller(herdr, env);
  let session;
  // Every workflow form (start, advisor, committee, handoff) and send routes
  // its results back to this Pi conversation. A Pi parent without a verified
  // route is refused before any pane exists; a plain shell may still start
  // workers for the human to watch, as the dashboard does.
  const workflow = Object.hasOwn(workflows, command) || command === "start";
  let marker;
  try { marker = JSON.parse(env[INBOX_ENV] || "null"); } catch { /* no inbox */ }
  // Only a Pi has an inbox: a Claude, Codex or agy pane is a caller like a plain shell, whose workers the human
  // watches (before, any agent counted, and `resume` from a Claude parent was refused with "enable the Herdr Pi
  // integration"). Their team commands still work: those go over the Bus and the registry, not to an inbox.
  const piCaller = (Boolean(agent) && (agent.agent ?? "pi") === "pi") || marker?.v === 1 || env.PI_SESSION_FILE || env.PI_SESSION_ID || env.PI_CODING_AGENT === "true";
  // The conversation also owns the workers it started, so listing and closing
  // adopt them even from a resumed terminal; only sending needs it strictly.
  // herdgate-teams: a workflow refused here may still be a team Lead's start (its results go over the
  // Bus, not to an inbox); that is decided by identity once the store is open, below.
  let refusal = null;
  if (piCaller && !TEAM_COMMANDS.has(command)) {
    const reported = piSession(agent);
    session = reported ? callerSession(env, herdr.key, parent.terminal_id, reported, reissued) : undefined;
    const strict = command === "retire" || command === "send" || command === "resume" || workflow;
    if (strict && !reported) refusal = new Error("Automatic results need an identified Pi session in the calling pane; enable the Herdr Pi integration; no prompt was sent");
    else if (strict && session?.failed) refusal = new Error(`The Herdgate Agents inbox could not start in this Pi conversation (${session.failed}); no prompt was sent. Check the Herdr session, then /reload Pi`);
    else if (strict && !session) refusal = new Error("No Herdgate Agents inbox in this Pi conversation; run herdgate agents install --with-pi and /reload Pi. No prompt was sent");
    if (refusal && !workflow) throw refusal;
  }
  const dirs = core ? corePaths(env) : await paths(herdr, env);
  const store = new Store(databasePath(dirs.state));
  // herdgate-teams: the caller's identity (process ancestry, 02 §3) for team commands, and for a
  // workflow while teams are on. With teams off and no team command nothing here changes.
  let team = null;
  try {
    const teamsOn = loadTeams(store.db, dirs.state).config.enabled;
    if (TEAM_COMMANDS.has(command) || (teamsOn && (workflow || command === "verdict" || command === "recall" || command === "model"))) team = { actor: actorOf(store.db, callerOf(store.db, { env })), on: teamsOn };
  } catch (error) { store.close(); throw error; }
  const teamWorkflow = Boolean(team?.on && workflow && (team.actor.kind === "lead" || team.actor.kind === "peer" || team.actor.kind === "supervisor"));
  if (refusal && !teamWorkflow) { store.close(); throw refusal; }
  if (teamWorkflow) session = undefined;
  const selection = { pane: parent.pane_id, workspace: parent.workspace_id, tab: parent.tab_id, terminal: parent.terminal_id, session };
  const parsed = parseArgs({ args, allowPositionals: true, options: common });
  const values = parsed.values;
  const [target, brief, ...rest] = parsed.positionals;
  const only = n => { if (parsed.positionals.length !== n) throw new Error(USAGE); };
  const show = (result, extra = {}) => {
    // `verify --attach` exits 0 once the proof is bound (any status but `unbound`); its `ok` says only whether it is `verified`.
    const refused = result.ok === false || result.online === false;
    const code = extra.attach ? (result.attached === true ? 0 : 1) : refused ? 1 : 0;
    if (values.jq) {
      const chosen = pick(result, values.jq);
      return { ok: code === 0, output: plain(typeof chosen === "object" ? JSON.stringify(chosen) : String(chosen)) };
    }
    if (values.json) return extra.attach ? { ...result, exitCode: code } : result;
    return { ok: code === 0, output: plain(text(command, result, { ...extra, ref: target })) };
  };
  try {
    const control = controller(herdr, store, dirs, selection, { scope: selection.terminal });
    // Rescan once after dispatch releases the worker lease. A fast completion
    // event can arrive while the dispatching process still owns that lease.
    async function rescan(result) {
      if (session) {
        if (core) {
          try {
            const child = spawn(process.execPath, [CORE_SCAN], { detached: true, stdio: "ignore", env, windowsHide: true });
            child.unref();
          } catch { console.error("herdgate agents: could not start the inbox scan; worker events still observe this worker"); }
        } else {
          try { await herdr.json(["plugin", "action", "invoke", `${ID}.inbox-scan`]); }
          catch { console.error("herdgate agents: could not enqueue the inbox scan; lifecycle hooks still observe this worker"); }
        }
      }
      return result;
    }
    const teamVerdict = command === "verdict" && team?.on && isTeamVerdict(store.db, team.actor, loadTeams(store.db, dirs.state).config, parsed.positionals);
    if (TEAM_COMMANDS.has(command) || teamVerdict) {
      // A charter is read like a brief: text, @file or - (stdin).
      // So is a Supervisor's goal (step 5).
      // So is a Lead's first brief (`lead --name n @brief.md`), which went in as the literal path before.
      const goal = (command === "supervisor" && parsed.positionals.length && !["ledger", "digest"].includes(parsed.positionals[0])) || (command === "lead" && parsed.positionals.length > 0);
      const positionals = command === "charter" || goal ? [await briefFrom(parsed.positionals.length ? parsed.positionals.join(" ") : undefined)] : parsed.positionals;
      const result = await teamCommand(command, positionals, values, { db: store.db, state: dirs.state, actor: team.actor, control });
      // The board's --json is its stable shape (team-board.d.mts), nothing around it.
      if (values.json) return command === "team" && result.board ? result.board : command === "approvals" && result.view ? result.view : result;
      return { ok: result.ok !== false, output: plain(result.output ?? "") };
    }
    if (command === "ls" || (command === "status" && !target)) return show(await control.status(), { all: values.all || values.a });
    if (command === "status") { only(1); return show(await control.status(target)); }
    if (Object.hasOwn(workflows, command) || command === "start") {
      const mode = command === "start" ? target : command;
      const body = command === "start" ? brief : target;
      if (values["brief-file"] && body !== undefined) throw new Error("Give the brief once: text, @file or --brief-file");
      const content = values["brief-file"] ? readBrief(values["brief-file"]) : await briefFrom(body);
      if (values.worktree === "" || values.base === "") throw new Error("Worktree branch and base must be nonempty");
      // A Lead's start makes Peers of its own team; a Peer's is refused for depth (herdgate-teams 03 §2).
      const teamOptions = teamWorkflow ? teamStart(team.actor, loadTeams(store.db, dirs.state).config, { scope: values.scope ?? [], contracts: values.contracts ?? [], inputs: values.inputs ?? [], task: values.task, after: values.after, test: values.test }) : null;
      const result = await rescan(await control.start(mode, content, { ...(teamOptions ? { team: teamOptions, name: values.name, ...(values.kind ? { kind: values.kind } : {}) } : {}), model: values.model, thinking: values.thinking, branch: values.worktree, base: values.base, space: values.space === true, keep: values.keep === true,
        onError: values["on-error"], setup: values.setup, from: values.from }));
      if (result.waiting) return values.json ? result : { ok: true, output: `task ${result.task} waits until ${result.after.join(", ")} ${result.after.length === 1 ? "is" : "are"} merged into int; its Peer starts then` };
      // A launch that failed before its prompt (a checkout that could not be made, a pane that did not
      // open) carries its own reason in its row and has no result to route: it is reported as failed, not
      // mistaken for a worker that started without a route.
      const started = (result.workers ?? []).filter(w => w.status !== "launch_failed" && w.status !== "launch_uncertain");
      if (session && !teamOptions && started.some(w => !w.request?.delivery)) throw new Error("A worker was started without a verified result route; close it with close <id> and start again");
      return show(result);
    }
    if (command === "send") {
      if (!target || (brief === undefined && !values["brief-file"])) throw new Error(USAGE);
      if (values["brief-file"] && brief !== undefined) throw new Error("Give the brief once: text, @file or --brief-file");
      const content = values["brief-file"] ? readBrief(values["brief-file"]) : await briefFrom(brief);
      return show(await rescan(await control.run(command, target, content, { replace: values.replace === true, onError: values["on-error"], attach: values.attach })));
    }
    if (command === "report") { only(1); return show(await control.report(target, values.request), { ref: target }); }
    if (command === "trace") {
      only(1);
      const limit = values.limit === undefined ? undefined : /^\d+$/.test(values.limit) ? Number(values.limit) : NaN;
      if (limit !== undefined && !(limit >= 1 && limit <= 100)) throw new Error("trace takes --limit from 1 to 100 (events per page)");
      return show(await control.trace(target, { requestId: values.request, cursor: values.cursor, limit }), { ref: target });
    }
    if (command === "results") { only(0); return show(await control.results({ all: values.all || values.a, verify: values.verify === true, worker: values.worker, request: values.request }), { all: values.all || values.a, verify: values.verify === true, worker: values.worker, request: values.request }); }
    if (command === "reply") { only(1); return show(await control.reply(target, values.request, { full: values.full === true })); }
    if (command === "verdict") { if (!target || brief === undefined || rest.length) throw new Error('Use verdict <id> [--request <request-id>] "<accept|reject|need evidence|defer> — <note>"'); return show(await control.verdict(target, brief, { requestId: values.request })); }
    if (command === "history") { only(1); return show(await control.history(target, { since: values.since })); }
    if (command === "forget") {
      // `forget --dead` takes no worker; `forget <id>` takes exactly one and no brief.
      if (brief !== undefined || rest.length) throw new Error("Use forget <id> [--request <request-id>] [--reason \"<your words>\"] [--dry-run], or forget --dead [--reason \"…\"] [--dry-run]");
      const note = parseForgetNote(values.reason);
      const dryRun = values["dry-run"] === true;
      if (values.dead === true) {
        if (target !== undefined) throw new Error("forget --dead walks this pane's workers on its own; give either --dead or a worker ID");
        if (values.request !== undefined) throw new Error("forget --dead is about workers that have no pane; --request names a request of one worker, not this form");
        const swept = await control.forgetDead({ note, dryRun });
        return show(swept, { dead: true });
      }
      if (!target) throw new Error("Use forget <id> [--request <request-id>] [--reason \"…\"] [--dry-run], or forget --dead [--reason \"…\"] [--dry-run]");
      return show(await control.forget(target, { requestId: requestRef(values.request), note, dryRun }), { dead: false });
    }
    if (command === "review") {
      only(0);
      const limit = values.limit === undefined ? undefined : /^\d+$/.test(values.limit) ? Number(values.limit) : NaN;
      if (limit !== undefined && !(limit >= 1 && limit <= 200)) throw new Error("review takes --limit from 1 to 200 (requests per page)");
      return show(await control.reviewIndex({ cursor: values.cursor, limit }));
    }
    if (command === "diff") { only(1); return show(await control.view(command, target, { stat: values.stat === true, base: values.base })); }
    if (command === "log") {
      if (!target || parsed.positionals.length > 2) throw new Error("Use log <id> [n] — the number of commits to show");
      const count = brief === undefined ? undefined : /^\d+$/.test(brief) ? Number(brief) : NaN;
      if (count !== undefined && !Number.isInteger(count)) throw new Error("log takes the number of commits to show (1 to 500)");
      return show(await control.view(command, target, { n: count, base: values.base }));
    }
    if (command === "verify") {
      if (!target) throw new Error("Use verify <id> [--attach <dir>] [--request <request-id>] [-- <verify command>]");
      const attach = values.attach ?? [];
      if (attach.length > 1) throw new Error("verify takes one --attach <dir>: the directory of a run made elsewhere");
      if (attach.length) {
        if (brief !== undefined || rest.length) throw new Error("verify --attach <dir> reads a run that already happened; it takes no command");
        return show(await control.verify(target, [], { attach: attach[0], request: values.request }), { attach: true });
      }
      if (values.request !== undefined) throw new Error("--request names the request an --attach is bound to; a run in the checkout binds to the worker's current or last request");
      return show(await control.verify(target, brief === undefined ? rest : [brief, ...rest]));
    }
    if (command === "gc") {
      if (target || (values.yes && values["dry-run"])) throw new Error("Use gc [--dry-run | --yes]");
      return show(await control.gc({ dryRun: values.yes !== true }));
    }
    if (command === "snap") {
      const action = target === "list" || target === "restore" ? target : "take";
      const id = action === "take" ? target : brief;
      const extra = action === "take" ? [brief, ...rest].filter(x => x !== undefined) : rest;
      if (!id || (action === "restore" ? extra.length !== 1 || !/^\d{1,9}$/.test(extra[0]) : extra.length)) throw new Error("Use snap <id>, snap list <id> or snap restore <id> <n>");
      return show(await control.snap(id, { action, seq: action === "restore" ? Number(extra[0]) : undefined }));
    }
    if (command === "recall") {
      if (!target) throw new Error(USAGE);
      // herdgate-teams 04 §2: a team member reads its own team's members only.
      const refused = team?.on ? recallRefusal(store.db, team.actor, target) : null;
      if (refused) return { ok: false, output: refused };
      return show(await control.recall(target, { ...recallOptions(brief, rest, values.page), ...(values.generation !== undefined ? { generation: values.generation } : {}) })); }
    if (command === "retire") { only(1); return show(await control.run(command, target, values.request)); }
    if (command === "read") { only(1); return show(await control.run(command, target)); }
    if (command === "interrupt") { only(1); return show(await control.run(command, target)); }
    if (command === "keys") { if (!target || !rest.length || rest.length > 16) throw new Error("Use keys <id> <key>... (up to 16 Herdr key names)"); return show(await control.run(command, target, rest)); }
    if (command === "close") { only(1); return show(await control.run(command, target, undefined, { yes: values.yes === true })); }
    if (command === "hold") { if (!target || rest.length > 1 || (brief !== undefined && brief !== "manual" && brief !== "next-result" && brief !== "until") || (brief === "until" && !rest.length)) throw new Error("Use hold <id> [until +<n>m|h|d | HH:MM | YYYY-MM-DD HH:MM | next-result]"); return show(await control.run(command, target, undefined, { args: [brief, ...rest] })); }
    if (command === "unhold") { only(1); return show(await control.run(command, target)); }
    if (command === "restore") { only(1); return show(await control.run(command, target)); }
    if (command === "model") {
      only(1);
      if (!values.model && !values.thinking) throw new Error("Give --model <provider/model-id> and/or --thinking <level>");
      const chooser = team?.on && ["lead", "supervisor", "peer"].includes(team.actor.kind) ? team.actor.kind : team?.actor?.kind === "owner" ? "owner" : "lead";
      return show(await control.run(command, target, undefined, { ...profileOptions(values), chooser }));
    }
    if (command === "resume") {
      // `resume <id> [brief | @file | -]`, as the usage says: the brief positional was refused by only(1) (seen live).
      if (parsed.positionals.length < 1 || parsed.positionals.length > 2) throw new Error(USAGE);
      if (values["brief-file"] && brief !== undefined) throw new Error("Give the brief once: text, @file or --brief-file");
      const content = values["brief-file"] ? readBrief(values["brief-file"]) : brief === undefined ? undefined : await briefFrom(brief);
      return show(await rescan(await control.run(command, target, content, { ...profileOptions(values), onError: values["on-error"] })));
    }
    throw new Error(USAGE);
  } finally { store.close(); }
}
