#!/usr/bin/env node
// The three plugin manifests carry the package's version: they ship inside the package, and Herdr shows
// that version in its plugin list. npm's `version` script runs this and stages the manifests, so
// `npm version` cannot leave them behind (they said 0.13.3 while the package was 0.21.0).
// `--check` changes nothing and exits 1 when a manifest is behind — the test and the release run it.
import { readFileSync, writeFileSync } from "node:fs";

// Paths as URLs, not as text: a checkout under a user name with a space or an accent must work too.
const ROOT = new URL("..", import.meta.url);
const MANIFESTS = ["plugin/herdr-plugin.toml", "plugin/mirror/herdr-plugin.toml", "plugin/agents/herdr-plugin.toml"];
const { version } = JSON.parse(readFileSync(new URL("package.json", ROOT), "utf8"));

const check = process.argv.includes("--check");
const behind = [];
for (const file of MANIFESTS) {
  const path = new URL(file, ROOT);
  const before = readFileSync(path, "utf8");
  const line = before.match(/^version = "([^"]*)"/m);
  if (!line) throw new Error(`${file}: no "version = …" line`);
  if (line[1] === version) continue;
  behind.push(`${file}: ${line[1]} (package ${version})`);
  if (!check) {
    writeFileSync(path, before.replace(/^version = "[^"]*"/m, `version = "${version}"`));
    console.error(`sync-plugin-versions: ${file} ${line[1]} -> ${version}`);
  }
}
if (check && behind.length) {
  console.error(`sync-plugin-versions: behind package.json (${version}) — run: node scripts/sync-plugin-versions.mjs\n  ${behind.join("\n  ")}`);
  process.exit(1);
}
