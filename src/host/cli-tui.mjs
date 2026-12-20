// The commands that hand over to a TUI: `home-tui` (Linux), `install`/`install-tui` (the per-user
// Windows CLI) and `tui` (an installed release).
import { join } from "node:path";
import { ROOT, BIN, runNode, runInstalledTui } from "./cli-context.mjs";

export function runHomeTui(args) {
  runNode(join(BIN, "home-tui.mjs"), args);
}

export function runInstall(args) {
  if (args.length && !(args.length === 1 && args[0] === "--no-path") && !(args.length === 2 && args[0] === "--root" && args[1])) {
    throw new Error("usage: herdgate install [--no-path | --root <dir>]");
  }
  runNode(join(ROOT, "windows", "install-cli.mjs"), ["--command", ...args]);
}

export function runInstallTui(args) {
  runNode(join(ROOT, "windows", "install-cli.mjs"), args);
}

export function runTui(args) {
  if (["setup", "migrate", "update"].includes(args[0])) runNode(join(ROOT, "windows", "setup-tui.mjs"), args);
  else runInstalledTui(args);
}
