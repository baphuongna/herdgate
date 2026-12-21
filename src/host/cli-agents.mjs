// `herdgate agents …`: the Agents plugin's own CLI, attached to this process. `agents install --shim`
// writes a launcher that names this entry, so the child learns it.
import { join } from "node:path";
import { ROOT, runNodeAttached } from "./cli-context.mjs";

export function run(args, env, console, { entry }) {
  return runNodeAttached(join(ROOT, "plugin", "agents", "server", "index.mjs"), args,
    { ...env, HERDGATE_ENTRY: entry }, ["--disable-warning=ExperimentalWarning"]);
}
