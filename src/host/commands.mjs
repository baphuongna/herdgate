// The CLI's one dispatch table, in the order the commands used to be an if-chain in bin/herdgate.mjs:
// the first entry whose names include the command and whose `when` holds runs, and a command no
// entry takes prints the help. `load` is lazy — `herdgate --version` reads one command module.

/** Windows with a Node older than 22 or without WebSocket: the commands below re-run under the pinned runtime. */
const needsPinnedNode = (args, cmd) => process.platform === "win32"
  && (Number(process.versions.node.split(".")[0]) < 22 || typeof globalThis.WebSocket !== "function")
  && (cmd !== "tui" || ["setup", "migrate", "start", "update"].includes(args[0]));

export const COMMANDS = Object.freeze([
  { names: ["setup-host"], load: () => import("./cli-setup-host.mjs").then((m) => m.run) },
  { names: ["pi-skills"], when: (args) => args.length === 0, load: () => import("./cli-skills.mjs").then((m) => m.runPiSkills) },
  { names: ["skills"], load: () => import("./cli-skills.mjs").then((m) => m.runSkills) },
  { names: ["agents"], load: () => import("./cli-agents.mjs").then((m) => m.run) },
  { names: ["cloud"], load: () => import("./cli-cloud.mjs").then((m) => m.run) },
  { names: ["connect"], load: () => import("./cli-connect.mjs").then((m) => m.run) },
  { names: ["pair"], load: () => import("./cli-publisher.mjs").then((m) => m.runPair) },
  { names: ["install", "setup", "migrate", "start", "update", "install-tui", "view", "tui"], when: needsPinnedNode, load: () => import("./cli-windows-node.mjs").then((m) => m.run) },
  { names: ["--version", "-v", "version"], load: () => import("./cli-version.mjs").then((m) => m.run) },
  { names: ["view"], load: () => import("./view.mjs").then((m) => m.runView) },
  { names: ["release"], load: () => import("./cli-release.mjs").then((m) => m.run) },
  { names: ["usage"], load: () => import("./cli-usage.mjs").then((m) => m.run) },
  { names: ["mods"], load: () => import("./cli-mods.mjs").then((m) => m.run) },
  { names: ["setup", "migrate", "start", "stop", "status", "update"], load: () => import("./cli-publisher.mjs").then((m) => m.runPublisher) },
  { names: ["home-tui"], load: () => import("./cli-tui.mjs").then((m) => m.runHomeTui) },
  { names: ["install"], load: () => import("./cli-tui.mjs").then((m) => m.runInstall) },
  { names: ["install-tui"], load: () => import("./cli-tui.mjs").then((m) => m.runInstallTui) },
  { names: ["tui"], load: () => import("./cli-tui.mjs").then((m) => m.runTui) },
]);

