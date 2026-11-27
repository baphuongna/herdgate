#!/usr/bin/env node
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { client, context, ID, installedAgents, paths, plain } from "./herdr.mjs";
import { controller, workflows } from "./control.mjs";

const help = `Herdgate Agents — native Herdr TUI plugin
  install [--disabled] [--with-pi]  Register the plugin; --with-pi also installs the result inbox
  uninstall             Unregister it without deleting sessions
From a parent agent inside Herdr (no popup or keybinding required):
  start <advisor|committee|handoff> --brief-file <absolute-path> [--model provider/model-id]
      [--space] [--worktree <branch> [--base <ref>]] [--keep]
      --space uses the same checkout in a dedicated Herdr Space.
      --worktree uses a separate checkout at the verified base (default HEAD) in its own Space.
      --keep never retires this workflow automatically.
  status [id] | read <id> | interrupt <id>
  report <id> [--request <request-id>]  Read a local report without opening the worker pane
  retire <id> --request <request-id>   Close an idle worker after handling this Pi callback
      Without --keep, a workflow whose results Pi accepted is retired automatically
      once idle and unfocused for autoRetireMinutes (default 10; 0 disables).
  send <id> --brief-file <absolute-path> [--replace]
      --replace starts a new request after reading the worker; it never replays a send.
A Pi parent with Herdr integration and the Herdgate inbox gets the result in a new turn.
The CLI returns submission JSON and only addresses workers of the calling terminal.
The dev.herdgate.agents.open action is an optional dashboard for the human operator.`;

const argv = process.argv.slice(2);
const command = argv[0];
const args = argv.slice(1);
const env = process.env;
const events = new Set(["pane.agent_status_changed", "pane.agent_detected", "pane.moved", "pane.exited", "pane.closed"]);
const agentCommands = new Set(["start", "status", "read", "send", "interrupt", "report", "retire"]);

async function main() {
  if (!command || command === "--help" || command === "help") { console.log(help); return; }
  if (command === "install" || command === "uninstall") {
    const { installCommand } = await import("./install.mjs");
    console.log(JSON.stringify(await installCommand(command, args, env)));
    return;
  }
  const plugin = env.HERDR_PLUGIN_ID === ID && env.HERDR_ENV === "1";
  // Public agent commands dispatch to the enabled Herdr registration, not to
  // whichever copy of Herdgate happened to provide the command on PATH.
  if (agentCommands.has(command) && !plugin) {
    if (env.HERDR_ENV !== "1" || !env.HERDR_PANE_ID || !env.HERDR_WORKSPACE_ID || !env.HERDR_TAB_ID) {
      throw new Error("Run this from inside the calling agent's Herdr pane");
    }
    const installed = await installedAgents(client(env));
    const { delegate } = await import(pathToFileURL(join(installed.plugin_root, "server", "delegate.mjs")));
    const result = await delegate(command, args, env);
    console.log(JSON.stringify(result));
    if (result.ok === false || result.online === false) process.exitCode = 1;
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
  if (!action && !prepare && !scan && !hook && !["panel", "status", "read"].includes(command)) throw nativeOnly();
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
    if (scan || command === "startup") { await control.reconcile(); return; }
    if (command === "event") { if (data && typeof data === "object") await control.reconcile(data); return; }
    if (command === "panel") {
      const { panel } = await import("./panel.mjs");
      await panel(control, env.HG_AGENTS_MODE);
      return;
    }
    if (command === "status" && args.length < 2) console.log(JSON.stringify(await control.status(args[0])));
    else if (command === "read" && args.length === 1) console.log(JSON.stringify(await control.run(command, args[0])));
    else throw new Error(help);
  } finally { store.close(); }
}

try { await main(); }
catch (error) {
  console.error(`herdgate agents: ${plain(error.message)}`);
  if (!['event', 'startup'].includes(command)) process.exitCode = 1;
}
