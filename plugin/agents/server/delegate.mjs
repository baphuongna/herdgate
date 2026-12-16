import { parseArgs } from "node:util";
import { client, ID, paths, plain } from "./herdr.mjs";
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

export const USAGE = `herdgate agents — control your own subagents from their parent pane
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
  usage <id>                   What each of this worker's requests used, summed: one line per request
                              (its turns, tokens and cost) and a sum line beside them. A request that
                              could not be read is a row with its reason; the sum says partial (n of m)
                              when it is. Read from the saved Pi conversation through each request's
                              proof, never a bill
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
IDs: any unique prefix of a worker ID (4+ characters). All commands act only on workers of this pane.

${TEAM_USAGE}`;

const option = { type: "boolean" };
const common = { json: option, model: { type: "string" }, thinking: { type: "string" }, space: option, worktree: { type: "string" }, base: { type: "string" }, keep: option, attach: { type: "string", multiple: true }, from: { type: "string" },
  replace: option, request: { type: "string" }, yes: option, "brief-file": { type: "string" }, all: option, a: option, page: { type: "string" },
  verify: option, full: option, worker: { type: "string" }, since: { type: "string" }, jq: { type: "string" }, "on-error": { type: "string" },
  cursor: { type: "string" }, limit: { type: "string" }, reason: { type: "string" }, dead: option,
  stat: option, base: { type: "string" }, setup: { type: "string" }, "dry-run": option,
  // herdgate-teams: a Lead's start names its Peer's declared scope and contracts; lead takes a name and kind.
  scope: { type: "string", multiple: true }, contracts: { type: "string", multiple: true }, name: { type: "string" }, kind: { type: "string" }, "no-wait": option,
  // part (b): a Peer's task, its order and test; the charter a Lead starts from; a verdict's override; merge-main's evidence.
  task: { type: "string" }, after: { type: "string", multiple: true }, test: { type: "string" }, charter: { type: "string" }, override: { type: "string" }, evidence: { type: "string", multiple: true },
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

const short = id => String(id ?? "").slice(0, 8);
// Local time, to the second: the operator reads a timeline against their clock.
const clock = at => { const d = new Date(at); const p = n => String(n).padStart(2, "0"); return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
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
const indent = (text, pad = "   ") => String(text ?? "").split("\n").map(l => l.trim() ? `${pad}${l}` : "").join("\n");
const where = w => `${[w.tabId && w.tabId !== w.parent?.tabId ? w.tabId : "", w.paneId].filter(Boolean).join("/")}${w.spaceId && w.spaceId !== w.parent?.workspaceId ? ` Space ${w.spaceId}` : ""}`;
const retireNote = auto => auto?.dueAt ? ` · auto-retire in ${Math.max(1, Math.ceil((auto.dueAt - Date.now()) / 60_000))}m`
  + (auto.skipped ? ` (held: ${auto.skipped})` : auto.stopped ? ` (stopped: ${auto.stopped})` : "")
  : auto?.waiting === "keep" ? " · keep open" : auto?.waiting === "sibling_hold" ? " · a held sibling keeps the workflow" : auto?.waiting === "disabled" ? " · auto-retire off" : "";
const costBasis = basis => basis === "pi-price-table" ? "Pi's price table, not an invoice" : basis === "provider" ? "the provider's figure" : "mixed: Pi's table and the provider's";
// One line of what a request used, shortened to tokens and cost for the `usage` list (`usageLine` has the whole).
const usageShort = u => !u ? "usage unknown" : `${u.turns === null ? "turns unknown" : `${u.turns} turn${u.turns === 1 ? "" : "s"}${u.turnsWithoutUsage ? ` (${u.turnsWithoutUsage} without usage)` : ""}`}`
  + ` · ${whole(u.totalTokens)} tokens · cost ${u.cost ? `$${u.cost.total.toFixed(4)} (${costBasis(u.cost.basis)})` : "unknown"}`;
// The verification bound to the request (compact form): what was proven about a report, never a verdict.
const check = v => !v ? "" : ` · verify ${v.status} (${v.source ?? "run"})${v.headMatch === false ? ", HEAD differs from the request's tree at its end" : ""}`;
const tally = s => s ? ` · ${s.pass ?? 0} pass, ${s.fail ?? 0} fail, ${s.timeout ?? 0} timeout, ${s.refused ?? 0} refused, ${s.skipped ?? 0} skipped` : "";
// One line of what a request used (O.7 §3), as Pi computed it: the cost is its price-table arithmetic, never a bill.
const whole = n => Number.isFinite(n) ? n.toLocaleString("en-US") : "unknown";
const usageLine = u => !u ? "usage unknown" : `${u.turns} turn${u.turns === 1 ? "" : "s"}${u.turnsWithoutUsage ? ` (${u.turnsWithoutUsage} without usage)` : ""}${u.model ? ` · ${u.model}${u.thinking ? ` ${u.thinking}` : ""}` : ""}`
  + ` · ${whole(u.totalTokens)} tokens (in ${whole(u.inputTokens)}, out ${whole(u.outputTokens)}, cache read ${whole(u.cacheReadTokens)}, write ${whole(u.cacheWriteTokens)}, reasoning ${whole(u.reasoningTokens)})`
  + ` · cost ${u.cost ? `$${u.cost.total.toFixed(4)} (${u.cost.basis === "pi-price-table" ? "Pi's price table, not an invoice" : u.cost.basis === "provider" ? "the provider's figure" : "mixed: Pi's table and the provider's"})` : "unknown"}`
  + ` · context ${whole(u.contextUsed)} / ${whole(u.contextLimit)} · ${u.toolCalls} tool call${u.toolCalls === 1 ? "" : "s"}, ${u.toolErrors} error${u.toolErrors === 1 ? "" : "s"}, ${u.compactions} compaction${u.compactions === 1 ? "" : "s"}`
  + `${u.startedAt ? ` · ${clock(Date.parse(u.startedAt))} → ${u.endedAt ? clock(Date.parse(u.endedAt)) : "…"}` : ""}${u.complete ? "" : " · incomplete"}`;
function line(w) {
  const retry = r => !r ? "" : r.stopped ? ` · retry stopped (${r.stopped})` : r.phase === "scheduled" && r.dueAt > Date.now()
    ? ` · ${describeRetry(r)} at ${clock(r.dueAt)}${r.skipped ? ` (held: ${r.skipped})` : ""}` : ` · ${describeRetry(r)}`;
  const request = (w.request ? ` · ${w.request.phase}${w.request.source === "pane" ? " (typed in the pane)" : ""}${w.request.interruptRequested ? " / interrupt sent" : ""}${w.request.delivery
    ? ` · return ${w.request.delivery.phase}${w.request.delivery.waiting ? ` (${w.request.delivery.waiting})` : ""}` : ""}${retry(w.request.retry)}${w.request.retirement ? ` · retired by ${w.request.retirement.by}` : ""}${retireNote(w.request.autoRetire)}${check(w.request.verification)}` : "") + (w.hold ? ` · held${w.hold.expired ? " (expired)" : w.hold.mode === "until" ? ` until ${w.hold.untilText}` : w.hold.mode === "next-result" ? " until its next result" : " (unhold <id> to release)"}` : "") + (w.takesOver ? ` · takes over ${short(w.takesOver.id)}` : w.handedOff ? ` · handed off to ${short(w.handedOff.to)}` : "");
  const session = w.sessionModel?.model ? ` · ${w.sessionModel.model}${w.sessionModel.thinking ? ` ${w.sessionModel.thinking}` : ""}${w.sessionModel.model === w.profile?.model ? "" : w.sessionModel.source === "cli" ? " (changed by you)" : " (changed in pane)"}`
    : w.sessionModel?.unknown ? " · model unknown (session too large to read)" : "";
  const failure = w.request?.error ? ` · ${w.request.error.message}` : "";
  const error = w.error ? ` · ${w.errorStage ? `${w.errorStage}: ` : ""}${w.error}${w.cleanup ? ` / ${w.cleanup}` : ""}` : "";
  const worktree = w.worktree?.state === "kept" ? ` · worktree kept (${w.worktree.reason}) ${w.worktree.path}${w.worktree.patch ? ` · patch ${w.worktree.patch}` : w.worktree.untracked ? ` · untracked ${w.worktree.untracked}` : ""}`
    : w.worktree?.state === "removed" ? ` · worktree removed${w.worktree.cached?.length || w.worktree.ignored?.length ? ` (cached: ${w.worktree.cached?.join(", ") ?? ""}${w.worktree.cached?.length && w.worktree.ignored?.length ? "; " : ""}${w.worktree.ignored?.length ? `deleted with it: ${w.worktree.ignored.join(", ")}` : ""})` : ""}` : ""
      + (w.worktree?.state !== "kept" && w.worktree?.state !== "removed" && w.worktree && (w.worktree.linked?.length || w.worktree.setup) ? ` · checkout ${w.worktree.linked?.length ? `linked from cache: ${w.worktree.linked.join(", ")}` : "fresh"}${w.worktree.setup ? ` · setup ${w.worktree.setup.exitCode === 0 ? "ok" : `exit ${w.worktree.setup.exitCode}`} ${Math.round(w.worktree.setup.durationMs / 1000)}s` : ""}` : "")
      + (w.worktree?.restored ? ` · uncommitted work restored${w.worktree.restored.reason ? ` (${w.worktree.restored.reason}; patch kept at ${w.worktree.patch})` : ""}` : "");
  return plain(`${short(w.id)} ${String(w.role ?? w.mode).padEnd(8)} ${w.status.padEnd(15)} ${where(w)}${request}${session}${failure}${error}${worktree}${w.attention ? ` · ${w.attention}` : ""}`);
}
// A row that failed says why beneath it, as `status` does: the footer sends the reader to the line above.
const group = result => result.workers.map(x => `${line(x)}${x.errorDetail ? `\n   why: ${x.errorDetail}` : ""}`).join("\n");
// Herdr could not be read: what follows is the last record on file, and the notice names why (the same bounded,
// redacted line as a worker's `why:`), so a stale answer is never mistaken for a current one.
const outage = result => result.online === false ? `Herdr unavailable${result.errorDetail ? ` (${result.errorDetail})` : ""}; showing stale records. ` : "";
const text = (command, result, args) => {
  const w = result.worker ?? result.workers?.[0];
  switch (command) {
    case "ls": {
      // A pane that outlived its Pi still holds the parent's slot, so it stays listed.
      // A closed worker still shows while its checkout could not be removed.
      const open = result.workers.filter(x => !["closed", "gone"].includes(x.status) || x.worktree?.state === "kept");
      const shown = args.all ? result.workers : open;
      return [`${outage(result)}${open.length} open worker${open.length === 1 ? "" : "s"}${args.all ? `, ${result.workers.length} records` : ""}`, ...shown.map(line)].join("\n");
    }
    case "status": return [...(result.online === false ? [outage(result).trim()] : []), ...result.workers.map(x => `${line(x)}${x.errorDetail ? `\n   why: ${x.errorDetail}` : ""}\n   workflow ${x.workflowId}${x.request ? ` · request ${x.request.id}${x.request.source === "pane" ? " (typed in the pane)" : ""}` : ""}${x.worktree ? ` · ${x.worktree.path} @ ${x.worktree.branch}` : ""}${x.request?.reportPath ? `\n   report ${x.request.reportPath}` : ""}${x.evidence ? `\n   verified ${x.evidence.head ? short(x.evidence.head) : "head unknown"}${x.evidence.dirty ? " (dirty working tree)" : ""} · ${x.evidence.reportHash} · ${x.evidence.path}` : ""}`)].join("\n");
    case "results": {
      const head = `${outage(result)}${result.waiting} answer${result.waiting === 1 ? "" : "s"}${args.all ? " (retired workers included)" : ""}${args.verify ? `${args.worker || args.request ? "" : " waiting for you"}; --verify${result.match === false ? ": no request matches those IDs in this pane" : ""}` : " waiting for you"}`;
      const block = x => {
        const r = x.request;
        const v = r.verification;
        const paths = [r.reportPath ? `report     ${r.reportPath}` : "", r.transcriptPath ? `transcript ${r.transcriptPath}` : "",
          r.result.replyPath ? `full reply ${r.result.replyPath} (the text below is its first ${r.result.reply.length} characters)` : "",
          r.result.evidence ? `evidence   ${r.result.evidence.head ? short(r.result.evidence.head) : "head unknown"}${r.result.evidence.dirty ? " (dirty working tree)" : ""} · ${r.result.evidence.reportHash} · ${r.result.evidence.path}` : "",
          v ? `verification ${v.status} (${v.source ?? "run"})${v.reportHash ? ` · ${v.reportHash}` : ""}${v.headSha ? ` @ ${short(v.headSha)}` : ""}${v.headMatch === false ? " · HEAD differs from the request's tree at its end" : ""}` : ""].filter(Boolean).map(p => `   ${p}`);
        const progress = p => `saved progress: ${p.toolResults ?? 0} tool result(s)${p.lastAssistantText ? `\n${indent(p.lastAssistantText)}` : ""}`;
        let body = r.result.reply ? indent(r.result.reply) : `   ${r.result.status}: no reply${r.progress ? `; ${progress(r.progress)}` : ""}`;
        if (r.verify) {
          const v = r.verify;
          const where = `verify     ${v.status} from ${v.source}${v.inconclusive ? " (transcript re-read inconclusive)" : ""}${v.reason ? ` (${v.reason})` : ""} · registry ${v.registry}`;
          body = v.reply ? `   ${where}\n${indent(v.reply)}${v.unverified ? "\n   (unverified text, not an answer)" : ""}`
            : `   ${where}\n   ${v.unverifiedText ? `unverified text, not an answer:\n${indent(v.unverifiedText)}` : "no reply text on record"}`;
        }
        return [line(x), ...paths, body].filter(Boolean).join("\n");
      };
      return [head, ...result.workers.map(block)].join("\n\n");
    }
    case "reply": {
      if (result.reply) return result.truncated ? `${result.reply}\n\n(the first ${result.reply.length} characters; --full prints the whole answer)` : result.reply;
      return `No verified reply for request ${result.requestId}: ${result.status}${result.reason ? ` (${result.reason})` : ""}.${result.unverifiedText ? `\n\nUnverified text from the worker's last message, not an answer:\n${indent(result.unverifiedText)}` : ""}`;
    }
    case "review": {
      const { rows, nextCursor, sourceState } = result;
      const head = `${rows.length} request${rows.length === 1 ? "" : "s"} awaiting your verdict or judged — no verdict first, newest first; ${sourceState.reports} report${sourceState.reports === 1 ? "" : "s"}, ${sourceState.live} live request${sourceState.live === 1 ? "" : "s"}${sourceState.skipped ? `, ${sourceState.skipped} unreadable` : ""} (since ${sourceState.since})`;
      const foot = [sourceState.skipped ? `   ${sourceState.skipped} report${sourceState.skipped === 1 ? "" : "s"} could not be read and made no row` : "",
        nextCursor ? `   next page: --cursor ${nextCursor}` : ""].filter(Boolean);
      return [head, ...rows.map(row => reviewLine(row, clock)), ...foot].join("\n");
    }
    case "forget": {
      // One line per row: what was (or, under --dry-run, would be) dropped, and what was kept and why.
      // Never a reply: a forgotten answer carries its worker and request IDs, nothing of its text.
      const head = result.dryRun
        ? `Dry run: nothing written; ${result.forgotten.length} row${result.forgotten.length === 1 ? "" : "s"} would be forgotten${result.kept.length ? `, ${result.kept.length} kept` : ""}`
        : `${result.forgotten.length} row${result.forgotten.length === 1 ? "" : "s"} forgotten${result.kept.length ? `, ${result.kept.length} kept` : ""}`;
      const rows = result.forgotten.map(entry => `${result.dryRun ? "would forget" : "forget"} ${short(entry.workerId)} ${short(entry.requestId)}${entry.note ? ` · ${entry.note}` : ""}`);
      const kept = result.kept.map(entry => `keep ${short(entry.workerId)} ${short(entry.requestId)} · ${entry.reason}`);
      return [head, ...rows, ...kept].join("\n");
    }
    case "recall": {
      const head = `${line(result.worker)}\n   ${result.entryCount} conversation entries; #N is the entry number that range, expand and query take`;
      if (result.mode === "touched") {
        const list = (name, { files, more }) => files.length || more ? `   ${name} (${files.length}${more ? ` shown, ${more} more` : ""}): ${files.map(f => `${f.path} (#${f.n})`).join(", ")}` : "";
        const commits = result.commits.length ? `   Commits (${result.commits.length}): ${result.commits.map(c => `${c.hash ? `${c.hash}: ` : ""}${c.subject} (#${c.n})`).join("; ")}` : "";
        const body = [list("Modified", result.modified), list("Created", result.created), list("Read", result.read), commits].filter(Boolean);
        return [head, ...body].join("\n");
      }
      const rows = result.entries.map(e => result.mode === "expand" ? `   #${e.n} ${e.role}${e.truncated ? " (truncated)" : ""}\n${indent(e.text)}`
        : `   #${String(e.n).padEnd(6)}${e.role.padEnd(11)}${e.score !== undefined ? `${String(e.score).padEnd(7)}` : ""}${e.terms ? `[${e.terms.join(" ")}] ` : ""}${e.summary.replace(/\n/g, " ⏎ ")}`);
      const foot = [`   page ${result.page}/${result.pages} · ${result.total} entries${result.missing?.length ? ` · no entry ${result.missing.join(", ")}` : ""}`,
        result.pages > 1 ? `   next page: --page ${result.page + 1}` : ""].filter(Boolean);
      return [head, rows.join("\n"), foot.join("\n")].join("\n");
    }
    case "report": return `${w ? line(w) : short(args.ref)}\nrequest ${result.requestId}${result.phase ? ` · ${result.phase}` : ""}${result.result ? ` · ${result.result.status}${result.result.truncated ? " (truncated)" : ""}` : ""}`
      + `${result.retirement ? `\nretired by ${result.retirement.by}` : ""}\nreport ${result.reportPath}${result.transcriptPath ? `\ntranscript ${result.transcriptPath}` : ""}${result.result?.replyPath ? `\nfull reply ${result.result.replyPath}` : ""}`
      + `${result.usage ? `\nusage ${usageLine(result.usage)}` : ""}`
      + `${result.result?.reply ? `\n\n${result.result.reply}` : result.progress ? `\n\nNo final reply; saved progress: ${result.progress.toolResults ?? 0} tool result(s)${result.progress.lastAssistantText ? `\n${result.progress.lastAssistantText}` : ""}` : ""}`;
    case "trace": {
      const u = result.usage, page = result.page;
      const head = `${w ? line(w) : short(args.ref)}\n   trace request ${short(result.request.requestId)}${result.historical ? " (an earlier request; proof from its report file)" : ""}`;
      if (result.reason) return `${head}\n   not traced: ${result.reason}${result.reason === "no_proof" ? " (the request was sent before file proofs were kept)" : result.reason === "no_file" ? " (no saved Pi conversation for this worker, or not the one the proof names)" : result.reason === "busy" ? " (Pi was writing during the read; read again)" : result.reason === "lineage" ? " (the rows after the proof are not one straight branch, or the proof's bytes are gone)" : result.reason === "prompt" ? " (the first prompt after the proof is not the request's)" : ""}`;
      const rows = page.events.map(e => `   ${e.startAt ? clock(Date.parse(e.startAt)) : "--     --:--:--"} ${e.kind.padEnd(15)}${(e.role ?? "").padEnd(11)}${e.kind === "tool" ? `${e.toolName ?? ""} `.padEnd(17) : ""}${e.status.padEnd(8)}${e.endAt ? `${Math.round(e.durationMs ?? 0)} ms` : e.status === "running" ? "running" : ""}`
        + (e.kind === "compaction" ? ` · ${e.tokensBefore ?? "?"} tokens before` : e.kind === "model_change" ? ` · ${e.model ?? "unknown"}` : e.kind === "thinking_change" ? ` · ${e.thinking ?? "unknown"}` : ""));
      return [head, `   ${usageLine(u)}`, ...rows, page.next ? `   next page: --cursor ${page.next}` : "", page.truncated ? "   truncated: the read hit its budget (64 MiB or 2 s); the usage above is of what was read" : "", page.inFlight ? "   in flight: the request has not ended, or its last line is still being written" : "", `   ${page.events.length} event${page.events.length === 1 ? "" : "s"} on this page`].filter(Boolean).join("\n");
    }
    case "usage": {
      const head = `${line(result.worker)}\n   ${result.requests.length} request${result.requests.length === 1 ? "" : "s"} on record`;
      const rows = result.requests.map(row => `   request ${short(row.requestId)}${row.startedAt ? ` · ${clock(Date.parse(row.startedAt))}` : ""}${row.endedAt ? ` → ${clock(Date.parse(row.endedAt))}` : ""} · ${usageShort(row.usage)}${row.usage ? "" : row.reason ? ` (${row.reason})` : ""}`);
      const sum = result.sum ? `   sum · ${usageShort(result.sum)}${result.partial ? ` · partial (${result.partial.requests} of ${result.requests.length}) — ${result.partial.reason}` : ""}` : "   sum · no request on record";
      return [head, ...rows, sum].join("\n");
    }
    case "verdict": {
      const v = result.verdict;
      return `${line(result.worker)}\n   verdict ${v.decision}${v.note ? ` — ${v.note}` : ""} · request ${short(v.requestId)} · recorded ${clock(v.at)} (written to the report; nothing sent)`;
    }
    case "history": {
      const head = `${line(result.worker)}\n   ${result.events.length} event${result.events.length === 1 ? "" : "s"}${result.since ? ` since ${result.since}` : ""}${result.truncated ? " · transcript read was cut short" : ""}`;
      const rows = result.events.map(e => {
        const what = e.kind === "spawn" ? `spawn ${e.mode} · ${e.role}${e.branch ? ` · branch ${e.branch}` : ""}${e.profile ? ` · profile ${e.profile}` : ""}`
          : e.kind === "request" ? `request ${short(e.requestId)}${e.current ? " (current)" : ""} · ${e.phase}${e.source === "pane" ? " (typed in the pane)" : ""}${e.endedAt ? ` · ended ${clock(e.endedAt)}` : ""}${e.outcome ? ` · ${e.outcome}` : ""}${e.reason ? ` (${e.reason})` : ""}`
            + `${e.model ? ` · ${e.model}${e.thinking ? ` ${e.thinking}` : ""}` : " · model unknown"}${Number.isSafeInteger(e.compactions) ? ` · compactions ${e.compactions}` : ""}${e.retry?.phase === "attempt" ? ` · ${describeRetry(e.retry)}` : ""}${e.error ? `\n${indent(e.error.message)}` : ""}`
            + `${e.retry?.phase === "scheduled" ? `\n   ${describeRetry(e.retry)}${e.retry.stopped ? ` — stopped (${e.retry.stopped})` : e.retry.dueAt > Date.now() ? ` at ${clock(e.retry.dueAt)}` : ""}` : ""}`
            + `${e.retired ? `\n   retired by ${e.retired.by}` : ""}${e.verdict ? `\n   verdict ${e.verdict}` : ""}`
          : e.kind === "model" ? `model ${e.model ?? "unknown"}${e.by === "policy" ? " (by policy)" : e.source ? ` (${e.source})` : ""}${e.thinking ? ` · thinking ${e.thinking}` : ""}`
          : e.kind === "retry" ? `retry ${e.n} sent${e.class ? ` (${e.class})` : ""} · request ${short(e.requestId)}`
          : e.kind === "thinking" ? `thinking ${e.thinking ?? "unknown"}${e.source ? ` (${e.source})` : ""}`
          : e.kind === "verdict" ? `verdict ${e.decision} · request ${short(e.requestId)}`
          : e.kind === "forget" ? `forget by ${e.by} · request ${short(e.requestId)} · dropped from the waiting list${e.reason ? ` — ${e.reason}` : ""}`
          : e.kind === "interrupt" ? `interrupt sent · request ${short(e.requestId)}`
          : e.kind === "hold" ? e.until ? `hold until ${clock(e.until)}` : `hold ${e.mode}`
          : e.kind === "unhold" ? `unhold${e.reason ? ` (${e.reason === "result" ? "its result arrived" : e.reason})` : ""}`
          : e.kind === "handoff" ? `handed off to ${short(e.to)}`
          : e.kind === "verify" ? e.source === "attach"
            ? `verify attached · ${e.status}${e.reportHash ? ` · ${e.reportHash}` : ""}${e.head ? ` @ ${short(e.head)}` : ""}${e.reason ? ` (${e.reason})` : ""}`
            : `verify ${e.exit ?? "timed out"}${e.reportHash ? ` · ${e.reportHash}` : ""}${e.head ? ` @ ${short(e.head)}` : ""}${e.status ? ` · ${e.status}` : ""}${e.reason ? ` (${e.reason})` : ""}`
          : e.kind === "close" ? `closed${e.forced ? " (--yes)" : e.for === "retry" ? " (to relaunch for a retry)" : ""}`
          : e.kind === "restore" || e.kind === "resume" ? `${e.kind}${e.then ? ` → ${e.then}` : ""}${e.model ? ` · ${e.model}` : ""}${e.thinking ? ` · thinking ${e.thinking}` : ""}`
          : e.kind;
        return `${clock(e.at)} ${what}`;
      });
      // The handoff edges (O.7 §4) go last, one line each; the event lines above are as they were.
      const handoffs = Array.isArray(result.handoffs) ? result.handoffs : [];
      return [head, ...rows, ...(handoffs.length ? [`handoffs:`, ...handoffs.map(edge => handoffLine(edge, clock))] : [])].join("\n");
    }
    case "read": return `${line(result.worker)}\n\n${result.text || "(no visible terminal text)"}`;
    case "hold": case "unhold": return `${line(result.worker)}${result.changed ? "" : "\n(not held)"}`;
    case "verify": {
      const e = result.evidence;
      const proof = result.verification;
      // The proof bound to a request: which request, and how the report's HEAD stands against the request's tree (an unbound report's HEAD proves nothing: not said).
      const matches = !proof || proof.status === "unbound" ? "" : proof.headMatch === true ? " · HEAD matches the request's tree at its end" : proof.headMatch === false ? " · HEAD differs from the request's tree at its end" : " · the request's tree at its end is unknown";
      const bound = proof && result.request ? `\n   request ${short(result.request.requestId)}${result.request.historical ? " (an earlier request; written to its report file)" : ""} · ${proof.status} (${proof.source})${matches}` : "";
      if (args.attach) {
        const tail = e ? `\n   evidence ${e.head ? short(e.head) : "head unknown"}${e.dirty ? " (dirty working tree)" : ""} · ${e.reportHash}\n   report ${e.path}${tally(e.summary)}\n   travels with the next result and callback`
          : `\n   not evidence: ${result.reason ?? "the report did not hold"}\n   report ${result.reportPath}`;
        const request = result.request ? `\n   request ${short(result.request.requestId)}${result.request.historical ? " (an earlier request; written to its report file)" : ""} · ${proof.status} (${proof.source})${matches}` : "";
        return `${line(result.worker)}\n   verify attached · ${proof.status} · ${result.dir}${request}${tail}`;
      }
      const head = `${line(result.worker)}\n   verify exit ${result.exit ?? "unknown"}${result.timedOut ? " (timed out after 30 min)" : ""} in ${Math.round((result.durationMs ?? 0) / 1000)} s · ${result.out}`;
      return e ? `${head}\n   evidence ${e.head ? short(e.head) : "head unknown"}${e.dirty ? " (dirty working tree)" : ""} · ${e.reportHash}\n   report ${e.path}${tally(e.summary)}\n   travels with the next result and callback${bound}`
        : `${head}${bound}\n   command ${result.command}\n   no evidence: the command wrote no report.json and report.hash${result.outputTail ? `\n${indent(result.outputTail)}` : ""}`;
    }
    case "diff": return `${line(result.worker)}\n   ${result.path} @ ${result.branch} · against ${result.base}\n\n${result.text || "(clean: nothing modified or untracked)"}`;
    case "log": return `${line(result.worker)}\n   ${result.path} @ ${result.branch} · since ${result.base ?? "the beginning"}\n\n${result.text || "(no commits since then)"}`;
    case "snap": {
      const skipped = list => list?.length ? `\n   left out: ${list.slice(0, 20).map(s => `${s.path} (${s.why})`).join(", ")}${list.length > 20 ? ` and ${list.length - 20} more` : ""}` : "";
      if (result.action === "list") return [`${line(result.worker)}\n   ${result.snapshots.length} snapshot${result.snapshots.length === 1 ? "" : "s"}${result.path ? ` of ${result.path}` : " (the checkout is gone)"}`,
        ...result.snapshots.map(x => `   #${x.seq} ${clock(x.at)} ${x.commit.slice(0, 12)}${x.reason ? ` · ${x.reason}` : ""}${x.skipped.length ? ` · ${x.skipped.length} left out` : ""}`)].join("\n");
      if (result.action === "restore") return `${line(result.worker)}\n   restored snapshot #${result.restored.seq} into ${result.path} as uncommitted changes; the state before it is snapshot #${result.restored.saved.seq}`;
      const x = result.snapshot;
      return `${line(result.worker)}\n   snapshot #${x.seq} ${x.ref} · ${x.commit.slice(0, 12)}${x.reused ? " (nothing changed since this one)" : ""}${skipped(x.skipped)}`;
    }
    case "gc": {
      const head = `${result.dryRun ? "Dry run: nothing removed; " : ""}${result.workers.length} checkout${result.workers.length === 1 ? "" : "s"} of this session's workers`;
      const rows = result.workers.map(x => {
        const tail = x.state === "removed" ? `removed${x.reason ? ` (${x.reason})` : ""}${x.snapshot?.seq ? ` · snapshot #${x.snapshot.seq}` : ""}${x.cached?.length ? ` · cached ${x.cached.join(", ")}` : ""}${x.note ? ` · ${x.note}` : ""}`
          : x.state === "kept" ? `kept (${x.reason})${x.patch || x.untrackedArchive ? `\n   saved: ${[x.patch ? `patch ${x.patch}` : "", x.untrackedArchive ? `untracked ${x.untrackedArchive}` : ""].filter(Boolean).join(" · ")}` : ""}${x.modified?.length ? `\n   modified: ${x.modified.join(", ")}` : ""}${x.untracked?.length ? `\n   untracked: ${x.untracked.join(", ")}` : ""}${x.note ? `\n   ${x.note}` : ""}`
          : `${x.state}${x.note ? ` · ${x.note}` : ""}`;
        return `${short(x.workerId)} ${String(x.role).padEnd(8)} ${String(x.status).padEnd(15)} ${x.path} · ${x.branch ? `${x.branch} · ` : ""}${tail}`;
      });
      // herdgate-teams: team branches and snapshot refs (teams on only).
      const team = result.team?.error ? [`team: ${result.team.error}`] : (result.team?.items ?? []).map(x => `team ${x.action} ${x.branch ?? x.ref}${x.why ? ` · ${x.why}` : ""}`);
      return [head, ...rows, ...team].join("\n");
    }
    default: return `${result.workflowId ? `workflow ${short(result.workflowId)} ${result.ok ? "ok" : "FAILED"}\n` : ""}${result.worker ? line(result.worker) : group(result)}${result.reopened ? "\nReopened on its saved conversation; the brief went to it as a new request." : ""}${result.ok === false ? "\nNot done; read the line above for the reason." : ""}`;
  }
};

/** Called by the CLI dispatcher from the enabled bundle registered with this
 *  Herdr server. Use the caller's pane, not the TUI's current focus. */
export async function delegate(command, args, env) {
  const herdr = client(env);
  const { pane: parent, agent, marker: reissued } = await caller(herdr, env);
  let session;
  // Every workflow form (start, advisor, committee, handoff) and send routes
  // its results back to this Pi conversation. A Pi parent without a verified
  // route is refused before any pane exists; a plain shell may still start
  // workers for the human to watch, as the dashboard does.
  const workflow = Object.hasOwn(workflows, command) || command === "start";
  let marker;
  try { marker = JSON.parse(env[INBOX_ENV] || "null"); } catch { /* no inbox */ }
  // Only a Pi has an inbox: a Claude or Codex pane is a caller like a plain shell, whose workers the human watches
  // (before, any agent counted, and `resume` from a Claude parent was refused with "enable the Herdr Pi integration").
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
    else if (strict && !session) refusal = new Error("No Herdgate Agents inbox in this Pi conversation; install agents --with-pi and /reload Pi. No prompt was sent");
    if (refusal && !workflow) throw refusal;
  }
  const dirs = await paths(herdr, env);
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
        try { await herdr.json(["plugin", "action", "invoke", `${ID}.inbox-scan`]); }
        catch { console.error("herdgate agents: could not enqueue the inbox scan; lifecycle hooks still observe this worker"); }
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
      const teamOptions = teamWorkflow ? teamStart(team.actor, loadTeams(store.db, dirs.state).config, { scope: values.scope ?? [], contracts: values.contracts ?? [], task: values.task, after: values.after, test: values.test }) : null;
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
    if (command === "usage") { only(1); return show(await control.usage(target)); }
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
