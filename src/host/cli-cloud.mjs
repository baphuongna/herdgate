// `herdgate cloud …`: `cloud serve` runs the gate here, the rest manages the list of clouds.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { manageCloud } from "../../bin/cloud-config.mjs";
import { ROOT, runNodeAttached } from "./cli-context.mjs";

export async function run(args) {
  if (args.length === 1 && args[0] === "serve") {
    // The compiled cloud first: an npm install lives under node_modules, where Node refuses to
    // strip TypeScript (ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING). The .ts entry still serves
    // a checkout (`dist/` is not built there).
    const compiled = join(ROOT, "dist", "cloud-runtime", "cloud", "main.js");
    const source = join(ROOT, "src", "cloud", "main.ts");
    if (existsSync(compiled)) await runNodeAttached(compiled, []);
    else if (existsSync(source)) await runNodeAttached(source, []);
    else throw new Error("cloud serve requires the full npm package; use the Cloud archive for Docker or systemd");
  } else manageCloud(args);
}
