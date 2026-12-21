#!/usr/bin/env node
// herdgate CLI — brings a machine into the herd.
//
//   npx @bom0792/herdgate setup-host --cloud https://gate.example.com
//
// Installs the herdr-app mod and the publisher into the app's home, and
// prefills the panel's settings so the only thing left is Pair → Publish.
//
// Each command is a module under src/host/ (run(args, env, console, { version, entry, command }));
// src/host/commands.mjs is the one table that names them.
import { fileURLToPath } from "node:url";
import { pkgVersion } from "../plugin/server/common.mjs";
import { COMMANDS } from "../src/host/commands.mjs";
import { runHelp } from "../src/host/cli-help.mjs";

const [cmd, ...args] = process.argv.slice(2);
try {
  const command = COMMANDS.find((c) => c.names.includes(cmd) && (!c.when || c.when(args, cmd)));
  if (!command) runHelp(cmd);
  else {
    const entry = fileURLToPath(import.meta.url);
    await (await command.load())(args, process.env, console, {
      get version() { return pkgVersion(); }, entry, command: cmd,
    });
  }
} catch (e) {
  console.error(`herdgate: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
