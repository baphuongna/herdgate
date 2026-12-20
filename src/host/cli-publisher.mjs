// `herdgate pair --cloud <name>` and the commands that manage this machine's own TUI publisher
// (`setup`, `migrate`, `start`, `stop`, `status`, `update`).
import { mkdirSync, rmdirSync } from "node:fs";
import { join } from "node:path";
import { resolveCloud } from "../../bin/cloud-config.mjs";
import { withLatest } from "../../windows/npm-update.mjs";
import { ROOT, BIN, runNode, runInstalledTui, appHome, pairedConfig, checkCloud } from "./cli-context.mjs";

function cloudOption(args) {
  const out = [...args];
  const i = out.indexOf("--cloud");
  if (i < 0) return { options: out };
  const value = out[i + 1];
  if (!value || value.startsWith("--")) throw new Error("--cloud requires a configured name or HTTPS URL");
  out.splice(i, 2);
  if (out.includes("--cloud")) throw new Error("only one --cloud value is allowed");
  return { options: out, origin: resolveCloud(value) };
}
function pairHost(args) {
  const { options, origin } = cloudOption(args);
  if (!origin || options.length) throw new Error("usage: herdgate pair --cloud <name>");
  const { base, config } = pairedConfig();
  mkdirSync(config, { recursive: true, mode: 0o700 });
  const lock = join(config, ".pairing");
  mkdirSync(lock);
  try {
    if (checkCloud(origin)) { console.log("herdgate: already paired to this cloud"); return; }
    // Pairing is explicit and still needs approval; the room token stays in host config.
    runNode(join(ROOT, "plugin", "server", "index.mjs"), ["pair"], {
      ...process.env, HERDGATE_URL: origin,
      HERDR_PLUGIN_CONFIG_DIR: config, HERDR_PLUGIN_STATE_DIR: join(base, "state"),
    });
  } finally { rmdirSync(lock); }
}
function managePublisher(cmd, args) {
  const { origin, options } = cloudOption(args);
  if (!["setup", "migrate"].includes(cmd) && origin) throw new Error("--cloud is only used with setup, migrate or pair");
  if (["setup", "migrate"].includes(cmd) && !checkCloud(origin)) {
    throw new Error("this machine is not paired; run herdgate pair --cloud <name> first");
  }
  const win = process.platform === "win32";
  if (!win && process.platform !== "linux") throw new Error("publisher management requires Windows or Linux with systemd");
  if (cmd === "update") {
    if (options.length) throw new Error("usage: herdgate update");
    return withLatest((pkg) => runNode(join(pkg, "bin", "herdgate.mjs"), win ? ["tui", "update"] : ["home-tui", "setup"]));
  }
  if (win) {
    const flags = options.map(flag => flag === "--mobile-act" ? "--mobile-tui-act" : flag === "--mobile-read" ? "--mobile-tui" : flag);
    if (cmd === "setup" || cmd === "migrate") return runNode(join(ROOT, "windows", "setup-tui.mjs"), [cmd, ...flags]);
    // Starting must not reinstall an older globally installed npm package.
    if (cmd === "start") return runInstalledTui(["setup", ...flags], true);
    return runInstalledTui([cmd, ...flags]);
  }
  if (cmd === "migrate") {
    if (options.length) throw new Error("usage: herdgate migrate [--cloud <name>]");
    return runNode(join(BIN, "home-tui.mjs"), ["setup", "--adopt"]);
  }
  return runNode(join(BIN, "home-tui.mjs"), [cmd, ...options]);
}

export function runPair(args) {
  pairHost(args);
}

export function runPublisher(args, env, console, { command }) {
  managePublisher(command, args);
}
