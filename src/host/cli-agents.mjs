// `herdgate agents …`: the Agents plugin's own CLI, attached to this process. `agents install --shim`
// writes a launcher that names this entry, so the child learns it.
import { join } from "node:path";
import { ROOT, runNodeAttached } from "./cli-context.mjs";

export function run(args, env, console, { entry }) {
  // The plugin keeps its registry in `node:sqlite`, which Node 18 has not got: a machine whose
  // desktop session finds /usr/bin/node would otherwise get ERR_UNKNOWN_BUILTIN_MODULE as a raw
  // stack from the child, naming none of this. Say what is wrong in one sentence instead.
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 20)) {
    throw new Error(`herdgate agents needs Node 22.20 or newer (this is ${process.versions.node}); put a newer node first on PATH, or install one`);
  }
  // `--disable-warning=ExperimentalWarning` is what silences node:sqlite's notice; the flag arrived
  // in Node 21, so a Node that has not got it simply gets the notices.
  const nodeArgs = process.allowedNodeEnvironmentFlags.has("--disable-warning=ExperimentalWarning")
    ? ["--disable-warning=ExperimentalWarning"] : [];
  return runNodeAttached(join(ROOT, "plugin", "agents", "server", "index.mjs"), args,
    { ...env, HERDGATE_ENTRY: entry }, nodeArgs);
}
