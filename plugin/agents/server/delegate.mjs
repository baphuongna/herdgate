import { parseArgs } from "node:util";
import { client, ID, paths } from "./herdr.mjs";
import { controller, readBrief } from "./control.mjs";
import { Store, databasePath } from "./state.mjs";
import { callerSession, piSession } from "./return.mjs";

/** Called by the CLI dispatcher from the enabled bundle registered with this
 *  Herdr server. Use the caller's pane, not the TUI's current focus. */
export async function delegate(command, args, env) {
  const herdr = client(env);
  const { panes, agents } = await herdr.snapshot();
  const parent = panes.find(pane => pane.pane_id === env.HERDR_PANE_ID
    && pane.workspace_id === env.HERDR_WORKSPACE_ID && pane.tab_id === env.HERDR_TAB_ID);
  if (!parent?.terminal_id) throw new Error("Calling Herdr pane moved or closed; no subagent operation was performed");
  const agent = agents.find(agent => agent.pane_id === parent.pane_id && agent.terminal_id === parent.terminal_id);
  let session;
  if (command === "retire" || (["start", "send"].includes(command) && (agent || env.PI_SESSION_FILE || env.PI_SESSION_ID || env.PI_CODING_AGENT === "true"))) {
    const reported = piSession(agent);
    if (!reported) throw new Error("Automatic results need an identified Pi session in the calling pane; enable the Herdr Pi integration");
    session = callerSession(env, herdr.key, parent.terminal_id, reported);
    if (session?.failed) throw new Error(`The Herdgate Agents inbox could not start in this Pi conversation (${session.failed}); no prompt was sent. Check the Herdr session, then /reload Pi`);
    if (!session) throw new Error("No Herdgate Agents inbox in this Pi conversation; install agents --with-pi and /reload Pi. No prompt was sent");
  }
  const selection = { pane: parent.pane_id, workspace: parent.workspace_id, tab: parent.tab_id, terminal: parent.terminal_id, session };
  const dirs = await paths(herdr, env);
  const store = new Store(databasePath(dirs.state));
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
    if (command === "start") {
      const { positionals, values } = parseArgs({ args, allowPositionals: true, options: {
        "brief-file": { type: "string" }, model: { type: "string" }, worktree: { type: "string" }, base: { type: "string" }, space: { type: "boolean" }, keep: { type: "boolean" },
      } });
      if (positionals.length !== 1 || !values["brief-file"]) throw new Error("Use start <advisor|committee|handoff> --brief-file <absolute-path> [--space] [--worktree <branch> [--base <ref>]] [--keep]");
      if (values.worktree === "" || values.base === "") throw new Error("Worktree branch and base must be nonempty");
      return await rescan(await control.start(positionals[0], readBrief(values["brief-file"]), { model: values.model, branch: values.worktree, base: values.base, space: values.space === true, keep: values.keep === true }));
    }
    if (command === "send") {
      const { positionals, values } = parseArgs({ args, allowPositionals: true, options: { "brief-file": { type: "string" }, replace: { type: "boolean" } } });
      if (positionals.length !== 1 || !values["brief-file"]) throw new Error("Use send <id> --brief-file <absolute-path> [--replace]");
      return await rescan(await control.run(command, positionals[0], readBrief(values["brief-file"]), { replace: values.replace === true }));
    }
    if (command === "report" || command === "retire") {
      const { positionals, values } = parseArgs({ args, allowPositionals: true, options: { request: { type: "string" } } });
      if (positionals.length !== 1 || (command === "retire" && !values.request)) {
        throw new Error(command === "report" ? "Use report <id> [--request <request-id>]" : "Use retire <id> --request <request-id>");
      }
      return command === "report" ? await control.report(positionals[0], values.request) : await control.run("retire", positionals[0], values.request);
    }
    if (command === "status" && args.length < 2) return await control.status(args[0]);
    if (["read", "interrupt"].includes(command) && args.length === 1) return await control.run(command, args[0]);
    throw new Error(`Invalid Herdgate Agents command or arguments: ${command}`);
  } finally { store.close(); }
}
