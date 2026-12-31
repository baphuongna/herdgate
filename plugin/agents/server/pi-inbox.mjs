// Trusted Pi extension, explicitly installed with Herdgate Agents. No tools,
// terminal input, background process or network listener. The SQLite registry
// is the outbox; only this live Pi runtime can start its own callback turn.
import { basename, isAbsolute } from "node:path";
import { watch, writeFileSync } from "node:fs";
import { client, ID, installedAgents, paths, plain } from "./herdr.mjs";
import { coreHerdr, corePaths, isCoreEnv, procStart, removeTerminalSession, writeTerminalSession } from "./core.mjs";
import { hasManagedPiInbox } from "./install.mjs";
import { loadConfig } from "./config.mjs";
import { dueNow, groupDue } from "./lifecycle.mjs";
import { databasePath, Store } from "./state.mjs";
import { recordPiSelf } from "./identity.mjs";
import { INBOX_ENV, matchesSession, RESULT_TYPE, resultMessage } from "./return.mjs";
import { destructiveGit, takeSnapshot } from "./snapshot.mjs";
import { getMember } from "./tables.mjs";
import { loadTeams } from "./teams-config.mjs";

const ACK_MS = 5_000;
const RETRY_MS = 200;
// Directory notifications can be lost or unnamed on some platforms. One
// indexed query per interval is the safety net for an otherwise silent miss.
const HEARTBEAT_MS = 2_000;
const FAILED = "failed";

// The destructive-git matcher lives with the snapshot it triggers (snapshot.mjs); Claude's hook uses it too.
export { destructiveGit };

function piSession(ctx) {
  const id = ctx.sessionManager.getSessionId();
  const path = ctx.sessionManager.getSessionFile();
  return typeof id === "string" && id && isAbsolute(path ?? "") ? { id, path } : null;
}

let teamTools = false;
async function registerTeamTools(pi, binding, env) {
  if (teamTools || typeof pi.registerTool !== "function") return;
  if (!loadTeams(binding.store.db, binding.state).config.enabled) return;
  const member = getMember(binding.store.db, binding.session.id);
  if (!member || member.state === "retired") return;
  const { TOOLS, callTool } = await import("./herdgate-mcp.mjs");
  const { openTeamContext } = await import("./team-context.mjs");
  teamTools = true;
  for (const [name, tool] of Object.entries(TOOLS)) {
    pi.registerTool({
      name, label: name.replace("herdgate_", "herdgate "), description: tool.description, parameters: tool.inputSchema,
      async execute(_id, params) {
        const team = await openTeamContext({ state: binding.state, env, control: true });
        try {
          const { ok, text } = await callTool(name, params ?? {}, team);
          return { content: [{ type: "text", text: text || (ok ? "ok" : "failed") }], details: { ok }, ...(ok ? {} : { isError: true }) };
        } finally { team.close(); }
      },
    });
  }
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

  // Herdr Core has no plugin action to call `inbox-scan`. Reconcile in this
  // live Pi instead, under the same registry locks the controller always uses.
  async function reconcileCore(binding, { paneId = null } = {}) {
    if (!binding || binding.mode !== "core") return;
    if (binding.managed && !hasManagedPiInbox(env)) return;
    if (binding.reconciling) { binding.reconcileAgain = true; return; }
    binding.reconciling = true;
    try {
      const { controller } = await import("./control.mjs");
      binding.control ??= controller(binding.herdr, binding.store, binding.dirs, {}, {});
      await binding.control.reconcile(paneId ? { pane_id: paneId } : {});
      binding.lastCoreSweep = Date.now();
    } catch { /* next event or pulse retries */ }
    finally {
      binding.reconciling = false;
      if (binding.reconcileAgain) {
        binding.reconcileAgain = false;
        const timer = setTimeout(() => { if (binding === current) void reconcileCore(binding); }, 0);
        timer.unref?.();
      }
    }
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
      // In Herdr App/Core, the managed Pi loader is the registration.
      if (binding.mode === "core") {
        if (binding.managed && !hasManagedPiInbox(env)) return;
      } else {
        try { await installedAgents(herdr); } catch { return; }
      }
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
    if (!due && binding.mode === "core") {
      try {
        // In Herdr Core only this live Pi can run reconcile for a worker whose
        // own Pi died before its last event; check for such an unfinished turn.
        const active = binding.store.rows().some(({ worker }) => worker.parent?.terminalId === binding.terminal
          && worker.request && !worker.request.result && !worker.request.retirement
          && !["closed", "gone", "exited", "launch_failed", "launch_uncertain"].includes(worker.status));
        if (active && Date.now() - (binding.lastCoreSweep ?? 0) >= 5_000) due = true;
      } catch { /* a busy registry is rechecked by the next pulse */ }
    }
    if (!due) return;
    binding.sweeping = true;
    try {
      if (binding.mode === "core") await reconcileCore(binding);
      else await binding.herdr.json(["plugin", "action", "invoke", `${ID}.inbox-scan`]);
    } catch { /* Lifecycle events and the next Herdr start still sweep it. */ }
    finally { binding.sweeping = false; }
  }

  pi.on("session_start", async (_event, ctx) => {
    const tui = ctx.mode === "tui" && env.HERDR_ENV === "1" && env.HERDR_PANE_ID;
    const core = !tui && isCoreEnv(env);
    if (!tui && !core) return;
    delete env[INBOX_ENV];
    const starting = ++generation;
    // A headless scan, started by `core-scan.mjs` after a worker's agent
    // event or a parent's sweep: no session, no marker, no terminal record.
    if (core && env.HERDGATE_AGENTS_SCAN === "1") {
      let store, binding;
      try {
        const dirs = corePaths(env);
        const herdr = coreHerdr(env, { dirs });
        const term = await herdr.getTerminal(env.HC_TERMINAL_ID);
        if (term?.state !== "live") throw new Error("Herdr Core terminal is not live");
        const { autoRetireMs } = loadConfig(dirs.config);
        store = new Store(databasePath(dirs.state), { busyTimeout: 30 });
        binding = { mode: "core", scanOnly: true, env, herdr, store, dirs, terminal: term.address, autoRetireMs,
          state: dirs.state, managed: hasManagedPiInbox(env), control: null };
        if (generation === starting) {
          current = binding;
          await reconcileCore(binding);
        }
      } catch { /* the receipt below still tells the caller the pass ended */ }
      finally {
        if (binding && current === binding) current = undefined;
        try { store?.close(); } catch { /* already closed */ }
        if (env.HERDGATE_AGENTS_SCAN_RECEIPT) { try { writeFileSync(env.HERDGATE_AGENTS_SCAN_RECEIPT, "done\n"); } catch { /* caller times out */ } }
      }
      return;
    }
    const session = piSession(ctx);
    if (!session) return;
    let store, herdr, pane, dirs, terminalWritten = false;
    try {
      let binding;
      if (core) {
        dirs = corePaths(env);
        herdr = coreHerdr(env, { dirs });
        const term = await herdr.getTerminal(env.HC_TERMINAL_ID);
        if (term?.state !== "live") return;
        pane = { terminal_id: term.address };
        const { autoRetireMs } = loadConfig(dirs.config);
        store = new Store(databasePath(dirs.state), { busyTimeout: 30 });
        if (generation !== starting) { store.close(); return; }
        binding = { mode: "core", ctx, env, herdr, store, session, terminal: term.address, autoRetireMs, state: dirs.state, dirs, managed: hasManagedPiInbox(env), control: null };
        try { recordPiSelf(store.db, session, term.address, { shellPid: null }); } catch { /* a busy registry: the next session start records it */ }
        try {
          writeTerminalSession(dirs.state, { terminal: term.address, pid: process.pid, start: procStart(process.pid), session: { kind: "path", value: session.path } });
          terminalWritten = true;
        } catch { /* the parent can still identify this Pi by session id */ }
      } else {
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
        binding = { mode: "tui", ctx, herdr, store, session, terminal: pane.terminal_id, autoRetireMs, state };
      }
      const name = basename(databasePath(binding.state));
      binding.watch = watchDirectory(binding.state, { persistent: false }, (_event, filename) => {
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
      // A team member's herdgate tools (the MCP server's table, herdgate-mcp.mjs): only for a member,
      // teams on, once per process. Who calls is this Pi's ancestry, never a tool argument.
      try { await registerTeamTools(pi, binding, env); } catch { /* the member still has the CLI */ }
    } catch (error) {
      if (core && terminalWritten) { try { removeTerminalSession(dirs.state, pane?.terminal_id, process.pid); } catch { /* none */ } }
      store?.close(); // Fail closed; the delegating CLI reports this reason.
      if (generation !== starting) return;
      // Diagnostic only: without a live session this marker authorizes nothing.
      env[INBOX_ENV] = JSON.stringify({ v: 1, key: herdr?.key, terminal: pane?.terminal_id, session,
        [FAILED]: plain(String(error?.message ?? error)).slice(0, 200) });
    }
  });

  // herdgate-teams step 3: `/herd <command>` typed into this pane. The handler answers in Pi's UI only
  // (`notify`): the line never becomes a prompt, so the model never sees it (herd.mjs has the rules).
  pi.registerCommand?.("herd", {
    description: "herdgate team commands (reads run; anything else waits for the owner's confirmation)",
    handler: async (args, ctx) => {
      const binding = current;
      const say = (text, level = "info") => ctx?.ui?.notify?.(text, level);
      if (!binding) return say("/herd: this Pi has no herdgate session (enable the Herdr Pi integration)", "error");
      try {
        const { herdCommand } = await import("./herd.mjs");
        const { openTeamContext } = await import("./team-context.mjs");
        const team = await openTeamContext({ state: binding.state, env, control: true });
        try { const result = await herdCommand(`/herd ${args ?? ""}`, team); say(result.output, result.ok ? "info" : "warning"); }
        finally { team.close(); }
      } catch (error) { say(`/herd failed: ${plain(String(error?.message ?? error)).slice(0, 300)}`, "error"); }
    },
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
    pi.on(event, () => {
      wake();
      if (current?.mode === "core" && !current.scanOnly && !["context"].includes(event)) {
        void reconcileCore(current, { paneId: current.terminal });
      }
    });
  }
  pi.on("session_shutdown", () => {
    generation++;
    const binding = current;
    current = undefined;
    if (!binding) return;
    if (env[INBOX_ENV] === binding.marker) delete env[INBOX_ENV];
    binding.watch?.close();
    clearTimeout(binding.timer);
    clearInterval(binding.pulse);
    if (binding.mode === "core" && !binding.scanOnly) {
      try { removeTerminalSession(binding.state, binding.terminal, process.pid); } catch { /* already gone */ }
    }
    const claim = binding.inFlight;
    try {
      if (claim) binding.store.finishReturn(claim.id, claim.requestId, received(binding.ctx, claim) ? "accepted" : "uncertain");
    } catch { /* The next reader recovers the dead receiver's claim as uncertain. */ }
    finally { try { binding.store.close(); } catch { /* already unusable */ } }
  });
}
