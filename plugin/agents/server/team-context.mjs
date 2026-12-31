// The context a team command runs in when it does not come through `herdgate agents` from a pane:
// the Claude hook (`/herd`), the MCP server, Pi's `/herd` command, and the owner's channel (herdview).
// The actor is always the calling process's ancestry (identity.mjs `callerOf`), never an argument,
// an environment variable or anything a message says (02 §3).
import { client, paths } from "./herdr.mjs";
import { coreHerdr, corePaths, isCoreEnv } from "./core.mjs";
import { callerOf } from "./identity.mjs";
import { databasePath, Store } from "./state.mjs";
import { actorOf } from "./team.mjs";

/**
 * Open the registry under `state` and name the caller. With `control`, also the controller (for the
 * commands that open, steer or stop panes), when a Herdr socket is reachable; else `control` is null
 * and those commands say they need a Herdr session. `close()` closes the store.
 */
export async function openTeamContext({ state, env = process.env, pid = process.pid, control = false, readStat } = {}) {
  if (typeof state !== "string" || !state) throw new Error("A team context needs herdgate's state directory");
  const store = new Store(databasePath(state));
  try {
    const actor = actorOf(store.db, callerOf(store.db, { pid, env, ...(readStat ? { readStat } : {}) }));
    let closed = false;
    const ctx = { db: store.db, state, actor, control: null, store, close: () => { if (!closed) { closed = true; store.close(); } } };
    if (control && env.HERDR_SOCKET_PATH) {
      try {
        const herdr = client(env);
        const dirs = await paths(herdr, env);
        let selection = {};
        if (env.HERDR_PANE_ID) {
          const { pane } = await herdr.json(["pane", "current", "--current"]);
          if (pane) selection = { pane: pane.pane_id, workspace: pane.workspace_id, tab: pane.tab_id, terminal: pane.terminal_id };
        }
        const { controller } = await import("./control.mjs");
        ctx.control = controller(herdr, store, { ...dirs, state }, selection, { scope: selection.terminal });
      } catch { /* no Herdr session here: commands that need one say so */ }
    } else if (control && isCoreEnv(env)) {
      try {
        const dirs = corePaths(env);
        const herdr = coreHerdr(env, { dirs });
        const term = await herdr.getTerminal(env.HC_TERMINAL_ID);
        if (term?.state === "live") {
          const selection = { pane: term.address, terminal: term.address,
            workspace: term.labels?.["herdr.space"] ?? term.labels?.["hg.workspace"] ?? "core", tab: "core" };
          const { controller } = await import("./control.mjs");
          ctx.control = controller(herdr, store, { ...dirs, state }, selection, { scope: selection.terminal });
        }
      } catch { /* Core not reachable: commands that need it say so */ }
    }
    return ctx;
  } catch (error) { store.close(); throw error; }
}

/** The owner's channel's commands (herdview, or a shell outside any pane): no pane needed, identity by ancestry. */
export const OWNER_COMMANDS = new Set(["approvals", "approve", "reject", "approver", "team"]);

/**
 * Run one of `OWNER_COMMANDS` for the owner's channel. `argv` as typed (`approvals --all`, `approvals
 * code <id>`, `approve <id>`, `approver grant --pid <pid>`, `team [<name>]`); with `--json` the stable shapes:
 * `approvals` → `ApprovalsView`, `team` → the board (team-board.d.mts), anything else the command's result. A caller
 * whose ancestry is an agent's is refused by the same rules as everywhere (team.mjs `authorize`): only the
 * owner approves, rejects or asks for a code. `via`: how the decision is recorded (`herdview` or `cli`).
 */
export async function ownerCommand(command, argv, { state, env = process.env, pid = process.pid, via = "herdview", readStat } = {}) {
  if (!OWNER_COMMANDS.has(command)) throw new Error(`Not an owner-channel command: ${command}`);
  const { parseArgs } = await import("node:util");
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    json: { type: "boolean" }, all: { type: "boolean", short: "a" }, via: { type: "string" },
    pid: { type: "string" }, hours: { type: "string" }, always: { type: "boolean" },
  } });
  const { teamCommand } = await import("./team-cli.mjs");
  const ctx = await openTeamContext({ state, env, pid, control: command === "approve", readStat });
  try {
    const result = await teamCommand(command, positionals, values, { ...ctx, via: values.via === "cli" ? "cli" : via, ...(readStat ? { readStat } : {}) });
    if (!values.json) return { ok: result.ok !== false, output: result.output ?? "" };
    if (command === "approvals" && result.view) return result.view;
    if (command === "team" && result.board) return result.board;
    return result;
  } finally { ctx.close(); }
}
