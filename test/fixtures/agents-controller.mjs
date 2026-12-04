// Test-only entrypoint for the controller against a disposable Herdr socket.
// Exercises controller internals and operations reserved for the dashboard.
import { parseArgs } from "node:util";
import { controller, readBrief } from "../../plugin/agents/server/control.mjs";
import { client, paths } from "../../plugin/agents/server/herdr.mjs";
import { databasePath, Store } from "../../plugin/agents/server/state.mjs";

const [command, ...args] = process.argv.slice(2);
try {
  const env = process.env;
  const herdr = client(env);
  const dirs = await paths(herdr, env, { publish: true });
  const store = new Store(databasePath(dirs.state));
  try {
    const control = controller(herdr, store, dirs, {
      pane: env.HERDR_PANE_ID, workspace: env.HERDR_WORKSPACE_ID, terminal: "term_parent", tab: "w1:t1",
    });
    const { positionals, values } = parseArgs({ args, allowPositionals: true, options: {
      "brief-file": { type: "string" }, worktree: { type: "string" }, base: { type: "string" },
      model: { type: "string" }, thinking: { type: "string" }, space: { type: "boolean" }, yes: { type: "boolean" }, replace: { type: "boolean" }, "on-error": { type: "string" }, setup: { type: "string" }, attach: { type: "string", multiple: true }, from: { type: "string" },
    } });
    const [target, ...keys] = positionals;
    const result = command === "start"
      ? await control.start(target, readBrief(values["brief-file"]), { model: values.model, thinking: values.thinking, branch: values.worktree, base: values.base, space: values.space, onError: values["on-error"], setup: values.setup, from: values.from })
      : await control.run(command, target, command === "send" ? readBrief(values["brief-file"]) : keys, { ...values, args: keys });
    console.log(JSON.stringify(result));
    if (result.ok === false) process.exitCode = 1;
  } finally { store.close(); }
} catch (error) { console.error(error.message); process.exitCode = 1; }
