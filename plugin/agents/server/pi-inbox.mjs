// Trusted Pi extension, explicitly installed with Herdgate Agents. No tools,
// terminal input, background process or network listener. The SQLite registry
// is the outbox; only this live Pi runtime can start its own callback turn.
import { basename, isAbsolute } from "node:path";
import { watch } from "node:fs";
import { client, ID, installedAgents, paths, plain } from "./herdr.mjs";
import { loadConfig } from "./config.mjs";
import { dueNow, groupDue } from "./lifecycle.mjs";
import { databasePath, Store } from "./state.mjs";
import { recordPiSelf } from "./identity.mjs";
import { INBOX_ENV, matchesSession, RESULT_TYPE, resultMessage } from "./return.mjs";
import { takeSnapshot } from "./snapshot.mjs";
import { getMember } from "./tables.mjs";
import { loadTeams } from "./teams-config.mjs";

const ACK_MS = 5_000;
const RETRY_MS = 200;
// Directory notifications can be lost or unnamed on some platforms. One
// indexed query per interval is the safety net for an otherwise silent miss.
const HEARTBEAT_MS = 2_000;
const FAILED = "failed";

// herdgate-teams 03 §2.3 (T18): before a git command that rewrites history or throws work away, the
// member's checkout is snapshotted. Never blocks the command; a match is a reason to save, not to refuse.
const DESTRUCTIVE = [
  /\bgit\b[^;&|\n]*\breset\b[^;&|\n]*--hard\b/,
  /\bgit\b[^;&|\n]*\bcheckout\b[^;&|\n]*(?:\s--(?:\s|$)|\s\.(?:\s|$)|\s-f\b|--force\b)/,
  /\bgit\b[^;&|\n]*\brestore\b/,
  /\bgit\b[^;&|\n]*\bclean\b[^;&|\n]*\s-[a-zA-Z]*[fxd]/,
  /\bgit\b[^;&|\n]*\b(?:rebase|filter-branch|filter-repo)\b/,
  /\bgit\b[^;&|\n]*\bstash\s+(?:drop|clear|pop)\b/,
  /\bgit\b[^;&|\n]*\bbranch\b[^;&|\n]*\s(?:-D|-d\s+--force|--delete\s+--force|-f)\b/,
  /\bgit\b[^;&|\n]*\bcommit\b[^;&|\n]*--amend\b/,
  /\bgit\b[^;&|\n]*\bpush\b[^;&|\n]*(?:\s-f\b|--force)/,
  /\bgit\b[^;&|\n]*\b(?:switch|checkout)\b[^;&|\n]*\s(?:-f|--force|--discard-changes)\b/,
];
/** Whether a shell command runs a git command that can lose work (a pure matcher; tested on its own). */
export const destructiveGit = command => typeof command === "string" && DESTRUCTIVE.some(re => re.test(command));

function piSession(ctx) {
  const id = ctx.sessionManager.getSessionId();
  const path = ctx.sessionManager.getSessionFile();
  return typeof id === "string" && id && isAbsolute(path ?? "") ? { id, path } : null;
}

export default function inbox(pi, { env = process.env, watch: watchDirectory = watch } = {}) {
  let current;
  let generation = 0;

  function received(ctx, { id, requestId }) {
    return ctx.sessionManager.getBranch().some(entry => entry.type === "custom_message" && entry.customType === RESULT_TYPE
      && entry.details?.requestId === requestId && entry.details?.workerId === id);
  }

  function wake(binding = current, ms = 0) {
    if (!binding || binding !== current) return;
    const due = performance.now() + ms;
    if (binding.timer && binding.due <= due) return;
    clearTimeout(binding.timer);
    binding.due = due;
    binding.timer = setTimeout(() => {
      binding.timer = undefined;
      if (binding === current) void drain(binding);
    }, ms);
    binding.timer.unref();
  }

  async function drain(binding) {
    if (binding.draining) { binding.dirty = true; return; }
    binding.draining = true;
    const { ctx, session, terminal, store, herdr } = binding;
    const same = () => binding === current && matchesSession(session, piSession(ctx));
    const ready = () => same() && !binding.blocked && ctx.isIdle() && !ctx.hasPendingMessages();
    try {
      if (!same()) return;
      if (binding.inFlight) {
        const claim = binding.inFlight;
        const accepted = received(ctx, claim);
        if (!accepted && (!ready() || performance.now() < claim.deadline)) {
          if (ready()) wake(binding, Math.max(1, claim.deadline - performance.now()));
          return;
        }
        if (!store.finishReturn(claim.id, claim.requestId, accepted ? "accepted" : "uncertain")) {
          const { request } = store.get(claim.id).worker;
          if (request?.id === claim.requestId && request.delivery?.phase === "sending" && request.delivery.receiverPid === process.pid) {
            wake(binding, RETRY_MS);
            return;
          }
        }
        binding.inFlight = undefined;
      }
      if (!ready()) return;
      const row = store.inbox(terminal, session).find(({ worker }) => matchesSession(worker.request.delivery.session, session));
      if (!row) return;
      // A loaded extension may outlive an uninstall or a disabled plugin. A
      // failure to confirm the registration is a refusal, never a PTY fallback.
      try { await installedAgents(herdr); } catch { return; }
      if (!ready() || !store.claimReturn(row)) return;
      const { worker } = row;
      binding.inFlight = { id: worker.id, requestId: worker.request.id, deadline: performance.now() + ACK_MS };
      // No await between the live session/idle check, the claim and this call.
      // Do not post a user message or expand slash commands, or touch the editor.
      pi.sendMessage(resultMessage(worker, { state: binding.state }), { triggerTurn: true, deliverAs: "followUp" });
      wake(binding, ACK_MS);
    } catch {
      // A transient SQLite busy/locked window is safe to recheck; 'sending'
      // remains the point of no replay even if Pi never starts the callback.
      wake(binding, RETRY_MS);
    } finally {
      binding.draining = false;
      if (binding.dirty) { binding.dirty = false; wake(binding); }
    }
  }

  // The only long-lived process on this side is the parent Pi itself, and an
  // automatic retire is allowed only while this conversation is live. So the
  // pulse requests one controller sweep when a workflow's quiet period has
  // passed; that sweep verifies Herdr's live state again before any close.
  async function sweep(binding) {
    if (binding !== current || binding.sweeping) return;
    let due;
    try {
      const workers = binding.store.retireCandidates(binding.terminal, binding.session);
      // A retry whose wait has passed is as due as an automatic retire.
      const dueRetry = worker => { const retry = worker.request?.retry; return retry?.phase === "scheduled" && !retry.stopped && retry.dueAt <= Date.now(); };
      due = workers.some(worker => dueRetry(worker) || dueNow(groupDue(worker, workers, binding.autoRetireMs), worker));
    } catch { return; } // A busy registry is rechecked by the next pulse.
    if (!due) return;
    binding.sweeping = true;
    try { await binding.herdr.json(["plugin", "action", "invoke", `${ID}.inbox-scan`]); }
    catch { /* Lifecycle events and the next Herdr start still sweep it. */ }
    finally { binding.sweeping = false; }
  }

  pi.on("session_start", async (_event, ctx) => {
    if (ctx.mode !== "tui" || env.HERDR_ENV !== "1" || !env.HERDR_PANE_ID) return;
    delete env[INBOX_ENV];
    const session = piSession(ctx);
    if (!session) return;
    const starting = ++generation;
    let store;
    let herdr;
    let pane;
    try {
      herdr = client(env);
      await installedAgents(herdr);
      // Tab IDs can change while the Pi process remains in its terminal.
      const { panes } = await herdr.snapshot();
      pane = panes.find(p => p.pane_id === env.HERDR_PANE_ID && p.workspace_id === env.HERDR_WORKSPACE_ID);
      if (!pane?.terminal_id) return;
      const { state, config } = await paths(herdr, env);
      if (generation !== starting) return;
      const { autoRetireMs } = loadConfig(config);
      const file = databasePath(state);
      store = new Store(file, { busyTimeout: 30 });
      // This Pi's own pid, for identity by ancestry (02 §3). Never blocks the inbox.
      try { recordPiSelf(store.db, session, pane.terminal_id); } catch { /* a busy registry: the next session start records it */ }
      const binding = { ctx, herdr, store, session, terminal: pane.terminal_id, autoRetireMs, state };
      const name = basename(file);
      binding.watch = watchDirectory(state, { persistent: false }, (_event, filename) => {
        // Some platforms report no name. A spurious wake costs one query; a
        // dropped one would hold a ready result until Pi's next event.
        const changed = filename == null ? "" : String(filename);
        if (!changed || changed === name || changed.startsWith(`${name}-`)) wake(binding);
      });
      binding.watch.on("error", () => {
        if (binding === current && env[INBOX_ENV] === binding.marker) delete env[INBOX_ENV];
      });
      binding.pulse = setInterval(() => { wake(binding); void sweep(binding); }, HEARTBEAT_MS);
      binding.pulse.unref?.();
      binding.marker = JSON.stringify({ v: 1, key: herdr.key, terminal: binding.terminal, session });
      current = binding;
      env[INBOX_ENV] = binding.marker;
      wake(binding);
    } catch (error) {
      store?.close(); // Fail closed; the delegating CLI reports this reason.
      if (generation !== starting) return;
      // Diagnostic only: without a live session this marker authorizes nothing.
      env[INBOX_ENV] = JSON.stringify({ v: 1, key: herdr?.key, terminal: pane?.terminal_id, session,
        [FAILED]: plain(String(error?.message ?? error)).slice(0, 200) });
    }
  });

  // A team member's destructive git: a snapshot first, teams on only. Returns nothing: never a block.
  pi.on("tool_call", async (event, ctx) => {
    const binding = current;
    if (!binding || event?.toolName !== "bash" || !destructiveGit(event.input?.command)) return;
    try {
      if (!loadTeams(binding.store.db, binding.state).config.enabled) return;
      const member = getMember(binding.store.db, binding.session.id);
      if (!member || member.state === "retired") return;
      await takeSnapshot(ctx?.cwd ?? process.cwd(), member.member, { reason: `before: ${String(event.input.command).replace(/\s+/g, " ").slice(0, 160)}` });
    } catch { /* no checkout, or git could not: the command still runs */ }
  });

  pi.on("ui_prompt_start", () => { if (current) current.blocked = true; });
  pi.on("ui_prompt_end", () => { if (current) current.blocked = false; wake(); });
  for (const event of ["context", "agent_settled", "session_compact", "session_compact_failed", "session_tree"]) {
    pi.on(event, () => { wake(); });
  }
  pi.on("session_shutdown", () => {
    generation++;
    const binding = current;
    current = undefined;
    if (!binding) return;
    if (env[INBOX_ENV] === binding.marker) delete env[INBOX_ENV];
    binding.watch.close();
    clearTimeout(binding.timer);
    clearInterval(binding.pulse);
    const claim = binding.inFlight;
    try {
      if (claim) binding.store.finishReturn(claim.id, claim.requestId, received(binding.ctx, claim) ? "accepted" : "uncertain");
    } catch { /* The next reader recovers the dead receiver's claim as uncertain. */ }
    finally { try { binding.store.close(); } catch { /* already unusable */ } }
  });
}
