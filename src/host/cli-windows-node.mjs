// On Windows, a command that needs a modern Node re-runs this entry under the pinned runtime when the
// Node on PATH is older than 22 or has no WebSocket. The commands answered before this one in
// src/host/commands.mjs (connect, pair, the skills, agents, cloud) never get here.
import { spawnSync } from "node:child_process";
import { windowsNode } from "../../windows/node-runtime.mjs";

export function run(args, env, console, { entry, command }) {
  const node = windowsNode();
  const r = spawnSync(node, [entry, command, ...args], { stdio: "inherit", shell: false, windowsHide: true });
  if (r.error) throw r.error;
  process.exitCode = r.status ?? 1;
}
