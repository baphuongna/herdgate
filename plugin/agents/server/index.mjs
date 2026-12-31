#!/usr/bin/env node
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { client, context, herdrCli, ID, installedAgents, paths, plain } from "./herdr.mjs";
import { coreHerdr, corePaths, isCoreEnv } from "./core.mjs";
import { controller, workflows } from "./control.mjs";
import { describeContext, guide, paneContext } from "./guide.mjs";

const argv = process.argv.slice(2);
const command = argv[0];
const args = argv.slice(1);
const env = process.env;
const events = new Set(["pane.agent_status_changed", "pane.agent_detected", "pane.moved", "pane.exited", "pane.closed"]);
const agentCommands = new Set(["ls", "start", "advisor", "committee", "handoff", "status", "read", "send", "keys", "interrupt", "close", "restore", "model", "resume", "report", "trace", "results", "reply", "review", "verdict", "history", "recall", "retire", "diff", "log", "snap", "gc", "hold", "unhold", "verify", "forget",
  // herdgate-teams (team-cli.mjs TEAM_COMMANDS)
  "supervisor", "team", "note", "lesson", "lessons", "contradicts", "search", "charter", "tasks", "integrate", "merge-main", "lead", "ask", "answer", "inform", "alert", "steer", "control", "decision", "resolve", "config", "approvals", "approve", "reject", "approver", "messages", "handoff-fill"]);

async function main() {
  if (!command || ["help", "--help", "-h"].includes(command)) {
    console.log(await guide(args.length > 1 ? null : args[0]));
    return;
  }
  if (command === "context") {
    if (args.length && (args.length !== 1 || args[0] !== "--json")) throw new Error("Use herdgate agents context [--json]");
    const result = paneContext(env);
    console.log(args.length ? JSON.stringify(result) : describeContext(result));
    return;
  }
  if (args.length === 1 && args[0] === "--help" && agentCommands.has(command)) {
    const { TEAM_COMMANDS } = await import("./team-cli.mjs");
    console.log(await guide(TEAM_COMMANDS.has(command) ? "teams" : "all"));
    return;
  }
  if (command === "install" || command === "uninstall") {
    const { installCommand } = await import("./install.mjs");
    console.log(JSON.stringify(await installCommand(command, args, env)));
    return;
  }
  const plugin = env.HERDR_PLUGIN_ID === ID && env.HERDR_ENV === "1";
  // Public agent commands dispatch to the enabled Herdr registration, not to
  // whichever copy of Herdgate happened to provide the command on PATH.
  // The owner's channel (herdgate-teams step 3): approvals, approve, reject, approver and the board, from outside
  // any pane (an App terminal or shell where `herdr status --json` names the running server's socket).
  // The identity is still the process ancestry: an agent's process is refused the decisions exactly as in its pane.
  if (["approvals", "approve", "reject", "approver", "team"].includes(command) && !plugin && !env.HERDR_PANE_ID && isCoreEnv(env) && !(env.HERDR_ENV === "1" && env.HERDR_SOCKET_PATH)) {
    const { ownerCommand } = await import("./team-context.mjs");
    const { state } = corePaths(env);
    const result = await ownerCommand(command, args, { state, env, via: "cli" });
    console.log(typeof result?.output === "string" && !args.includes("--json") ? result.output : JSON.stringify(result));
    if (result?.ok === false) process.exitCode = 1;
    return;
  }
  if (["approvals", "approve", "reject", "approver", "team"].includes(command) && !plugin && !env.HERDR_PANE_ID) {
    let ownerEnv = env;
    if (!ownerEnv.HERDR_SOCKET_PATH) {
      try {
        const status = JSON.parse(await herdrCli(env).text(["status", "--json"]));
        if (status?.server?.running && typeof status.server.socket === "string") ownerEnv = { ...env, HERDR_SOCKET_PATH: status.server.socket };
      } catch { /* No usable session discovered. */ }
    }
    if (!ownerEnv.HERDR_SOCKET_PATH) throw new Error("No local Herdr socket found. Start Herdr TUI and check herdr status --json, then retry from your own shell.");
    const herdr = client(ownerEnv);
    const installed = await installedAgents(herdr);
    const { state } = await paths(herdr, ownerEnv);
    const { ownerCommand } = await import(pathToFileURL(join(installed.plugin_root, "server", "team-context.mjs")));
    const result = await ownerCommand(command, args, { state, env: ownerEnv, via: "cli" });
    console.log(typeof result?.output === "string" && !args.includes("--json") ? result.output : JSON.stringify(result));
    if (result?.ok === false) process.exitCode = 1;
    return;
  }
  if (agentCommands.has(command) && !plugin) {
    // `--owner`: a read with no pane to place a result in — the herdr-app mod, a shell, a script.
    // The panes' reads answer for their pane; this one answers for the machine (owner.mjs).
    if (args.includes("--owner")) {
      const { OWNER_READS, ownerRead } = await import("./owner.mjs");
      if (!OWNER_READS.has(command)) throw new Error(`${command} changes a worker, so it needs the pane that worker reports to; \`--owner\` serves ${[...OWNER_READS].join(", ")}`);
      const result = await ownerRead(command, args.filter(a => a !== "--owner"), env);
      if (typeof result?.output === "string") console.log(result.output);
      else console.log(JSON.stringify(result));
      if (result?.ok === false || result?.online === false) process.exitCode = 1;
      return;
    }
    const pane = paneContext(env);
    let delegate;
    if (pane.environment === "core-terminal" && env.HERDR_ENV !== "1" && !env.HERDR_PANE_ID) {
      // Herdr App has no plugin registry to dispatch to: this CLI's own
      // bundle talks to herdr-core with the App terminal environment.
      ({ delegate } = await import("./delegate.mjs"));
    } else {
      if (!pane.paneEnvironment) throw new Error(describeContext(pane));
      const installed = await installedAgents(client(env));
      ({ delegate } = await import(pathToFileURL(join(installed.plugin_root, "server", "delegate.mjs"))));
    }
    const result = await delegate(command, args, env);
    // One line per worker by default; --json keeps the full record; --jq prints the one field it picked. A team
    // command's record carries its own text as `output` (before, that text was printed for `--json` too: a
    // member's `lead … --json` in its own shell read `Lead t1 started (…)`, found on real Herdr, 22/12).
    if (typeof result?.output === "string" && !(args.includes("--json") && !args.includes("--jq"))) console.log(result.output);
    else console.log(JSON.stringify(result));
    // A command may state its own exit (`verify --attach` under --json); otherwise a false `ok` or `online` is the failure.
    if (Number.isInteger(result?.exitCode)) process.exitCode = result.exitCode;
    else if (result.ok === false || result.online === false) process.exitCode = 1;
    return;
  }
  const prepare = command === "prepare";
  const scan = command === "inbox-scan";
  const hostedPanel = plugin && env.HERDR_PLUGIN_ENTRYPOINT_ID === "control";
  const action = command === "open" || Object.hasOwn(workflows, command);
  const hook = command === "event" || command === "startup";
  if (hook && (!plugin || (command === "startup" ? env.HERDR_PLUGIN_EVENT !== "startup" : !events.has(env.HERDR_PLUGIN_EVENT)))) return;
  const nativeOnly = () => new Error("The dashboard opens from a Herdgate Agents keybinding in Herdr TUI; agents use herdgate agents start");
  if ((prepare || scan) && (!plugin || env.HERDR_PLUGIN_ACTION_ID !== command || args.length)) throw nativeOnly();
  if (action && (!plugin || env.HERDR_PLUGIN_ACTION_ID !== command || args.length)) throw nativeOnly();
  if (command === "panel" && (!hostedPanel || !process.stdin.isTTY || !process.stdout.isTTY)) throw nativeOnly();
  if (!action && !prepare && !scan && !hook && !["panel", "status", "read"].includes(command)) throw new Error("Unknown command. See herdgate agents --help");
  if (env.HERDR_ENV !== "1" || (!plugin && !env.HERDR_PANE_ID)) throw new Error("Run this from inside the intended Herdr session");
  const herdr = client(env);
  if (prepare) { await paths(herdr, env, { publish: true }); return; }
  const selection = context(env, command === "panel" ? "panel" : action ? "action" : undefined);
  if (action) {
    if (selection.source !== "keybinding") throw nativeOnly();
    const { panes } = await herdr.snapshot();
    const parent = panes.find(p => p.pane_id === selection.pane && p.workspace_id === selection.workspace && p.tab_id === selection.tab);
    if (!parent?.terminal_id || !parent.tab_id) throw new Error("Open Herdgate Agents from a live Herdr pane");
    await paths(herdr, env, { publish: true });
    // Preserve the exact origin across the action → popup boundary. Herdr IDs
    // are opaque (e.g. wR:pEG), never inferred from the next focused pane.
    await herdr.json(["plugin", "pane", "open", "--plugin", ID, "--entrypoint", "control",
      ...(Object.hasOwn(workflows, command) ? ["--env", `HG_AGENTS_MODE=${command}`] : []),
      "--env", `HG_AGENTS_WORKSPACE=${parent.workspace_id}`, "--env", `HG_AGENTS_PANE=${parent.pane_id}`,
      "--env", `HG_AGENTS_PARENT_TERMINAL=${parent.terminal_id}`, "--env", `HG_AGENTS_PARENT_TAB=${parent.tab_id}`,
    ]);
    return;
  }
  if (command === "panel" && !selection.terminal) throw nativeOnly();
  const dirs = await paths(herdr, env);
  const { Store, databasePath } = await import("./state.mjs");
  const file = databasePath(dirs.state);
  if ((hook || scan) && !existsSync(file)) return;
  let data;
  if (command === "event") {
    try { data = JSON.parse(env.HERDR_PLUGIN_EVENT_JSON ?? ""); } catch { return; }
  }
  const store = new Store(file);
  try {
    const control = controller(herdr, store, dirs, selection);
    if (scan || command === "startup") { await control.reconcile(); if (hook) await watcherFor(store, file, dirs); return; }
    if (command === "event") { if (data && typeof data === "object") await control.reconcile(data); await watcherFor(store, file, dirs); return; }
    if (command === "panel") {
      const { panel } = await import("./panel.mjs");
      await panel(control, env.HG_AGENTS_MODE);
      return;
    }
    if (command === "status" && args.length < 2) console.log(JSON.stringify(await control.status(args[0])));
    else if (command === "read" && args.length === 1) console.log(JSON.stringify(await control.run(command, args[0])));
    else throw new Error("See herdgate agents help all");
  } finally { store.close(); }
}

/** Step 5 (05-risks §5 S5): Herdr has no service type, so the hooks keep the self-rescheduling watcher alive. */
async function watcherFor(store, file, dirs) {
  try {
    const { loadTeams } = await import("./teams-config.mjs");
    if (!loadTeams(store.db, dirs.state).config.enabled) return;
    const { ensureWatcher } = await import("./watcher.mjs");
    ensureWatcher(store.db, file);
  } catch { /* the next hook tries again */ }
}

try { await main(); }
catch (error) {
  console.error(`herdgate agents: ${plain(error.message)}`);
  if (!['event', 'startup'].includes(command)) process.exitCode = 1;
}
