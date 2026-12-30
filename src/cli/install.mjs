import { join } from "node:path";
import { ROOT, runNodeAttached } from "./process.mjs";

export function run(args, env) {
  if (args.length && !(args.length === 1 && args[0] === "--no-path") && !(args.length === 2 && args[0] === "--root" && args[1])) {
    throw new Error("usage: herdgate install [--no-path | --root <dir>]");
  }
  return runNodeAttached(join(ROOT, "src", "install", "windows.mjs"), args, env);
}
