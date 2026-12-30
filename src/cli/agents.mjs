// `herdgate agents …`: the Agents plugin's own CLI, attached to this process. `agents install --shim`
// writes a launcher that names this entry, so the child learns it.
import { join } from "node:path";
import { ROOT, runNodeAttached } from "./process.mjs";

export function run(args, env, console, { entry }) {
  // `--disable-warning=ExperimentalWarning` is what silences node:sqlite's notice; the flag arrived
  // in Node 21, so a Node that has not got it simply gets the notices.
  const nodeArgs = process.allowedNodeEnvironmentFlags.has("--disable-warning=ExperimentalWarning")
    ? ["--disable-warning=ExperimentalWarning"] : [];
  return runNodeAttached(join(ROOT, "plugin", "agents", "server", "index.mjs"), args,
    { ...env, HERDGATE_ENTRY: entry }, nodeArgs);
}
