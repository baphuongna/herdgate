#!/usr/bin/env node
// docs/ENVIRONMENT.md — every HERDGATE_*, HERDVIEW_* and HERDR_* name the code reads or sets, where, with
// the default the code gives on that line, and what it is for. The names, the places and the defaults come
// from the code; the "what" comes from scripts/env-descriptions.json, which must have an entry for every
// name (the test refuses a name without one, and a description whose name is gone).
//
//   node scripts/env-doc.mjs              writes docs/ENVIRONMENT.md
//   node scripts/env-doc.mjs --check      exit 1 when the document is not what the code says
//   node scripts/env-doc.mjs --skeleton   prints the names that have no description yet, with their lines
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DOC = join(ROOT, "docs", "ENVIRONMENT.md");
const DESCRIPTIONS = join(ROOT, "scripts", "env-descriptions.json");
const NAME = /\b(HERDGATE_[A-Z0-9_]+|HERDVIEW_[A-Z0-9_]+|HERDR_[A-Z0-9_]+)/g;

// Where a name is seen, by the directory that decides who reads it. The CLI's command modules live in
// src/host/ (cli-*.mjs, commands.mjs, the two skills modules) and are read by the CLI, as bin/ is.
const AREA = [
  ["src/host/cli-", "cli"], ["src/host/commands.mjs", "cli"], ["src/host/skills.mjs", "cli"], ["src/host/pi-skills.mjs", "cli"],
  ["src/cloud/", "gate"], ["src/protocol/", "protocol"], ["src/agent/", "host"], ["src/host/", "host"],
  ["src/web/", "pwa"], ["src/dev/", "dev"], ["plugin/server/", "publisher"], ["plugin/agents/", "agents"],
  ["plugin/mirror/", "mirror"], ["bin/", "cli"], ["windows/", "windows"], ["scripts/", "scripts"],
  ["templates/", "templates"], ["app-mod/", "app-mod"], ["experiments/", "experiments"],
  ["herdview_v2/", "herdview"],
];
const CODE = /\.(ts|tsx|mts|mjs|js|sh|service|toml|yml|example|Dockerfile)$|Dockerfile$/;
const SKIP = /(^|\/)(test|tests|fixtures|vendor|node_modules|docs|herdapp|out-pkg|\.next)\//;

function areaOf(file) {
  return AREA.find(([prefix]) => file.startsWith(prefix))?.[1] ?? null;
}

/** The default the line gives the name, when it gives one in a form a reader can check. */
function defaultOf(line, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const forms = [
    new RegExp(`${esc}\\s*\\?\\?\\s*([^,;)}\\n|&]+)`), // NAME ?? "x"  (NAME || "x" is not a default)
    new RegExp(`\\{\\{\\s*${esc}\\s*:\\s*:?-\\s*([^}\\n]+)\\}\\}`), // {{{ NAME :- x }}} (a Herdr template)
    new RegExp(`${esc}=\\$\\{${esc}:-([^}]+)\\}`), // NAME=${NAME:-x}
    new RegExp(`${esc}:-([^}\\s"']+)`), // NAME:-x
  ];
  for (const form of forms) {
    const m = line.match(form);
    if (!m) continue;
    const raw = m[1].trim();
    // Only a literal a reader can check: a quoted string, a number, true/false/null, or a bare word
    // such as a hostname or a path — never a computed value (`this.settings.cloud ?? …`).
    const quotedString = /^["'].*["']$/s.test(raw);
    const bare = /^[\w.\-:/@+]+$/.test(raw) && !/^(this|env|process|options|opts|cfg|config|settings)\./.test(raw);
    const number = /^-?\d[\d_]*(\.\d+)?$|^(true|false|null)$/.test(raw);
    if (raw.length <= 60 && (quotedString || bare || number)) return raw.replace(/^["']|["']$/g, "") || null;
  }
  return null;
}

export function scan() {
  const files = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  const names = new Map(); // name -> { areas: Set, lines: string[], def: string|null, count }
  for (const file of files) {
    if (!CODE.test(file) || SKIP.test(file) || file === "docs/ENVIRONMENT.md") continue;
    const area = areaOf(file);
    if (!area) continue;
    const text = readFileSync(join(ROOT, file), "utf8");
    for (const line of text.split("\n")) {
      for (const m of line.matchAll(NAME)) {
        const name = m[1];
        // A name is read (`env.NAME`, `process.env.NAME`, `env["NAME"]`) or spelled as a string (`"NAME"`,
        // `NAME=` in a unit or a template). A TypeScript constant that merely starts with the prefix
        // (`export const HERDR_MAX_RATIO = 0.9`) is not an environment variable.
        const before = line.slice(Math.max(0, m.index - 14), m.index);
        const after = line[m.index + name.length] ?? "";
        // … or set: a key of an environment object (`{ ...env, NAME: "1" }`), an assignment in a unit, a
        // template or a shell (`NAME=`, `${NAME:-x}`, `$env:NAME`).
        const read = /(?:\benv\??\.|\bEnv\.|env\[[`'"]|process\.env\[[`'"]|\$\{|\$env:)$/.test(before);
        const quoted = /["'`]$/.test(before) && /^["'`]/.test(after);
        const assigned = /^\s*[:=?]/.test(after) && (/\benv\b|HERD/.test(line) || !/\.(ts|tsx|mts|mjs|js)$/.test(file));
        if (!read && !quoted && !assigned) continue;
        const entry = names.get(name) ?? { areas: new Set(), lines: [], def: null, count: 0 };
        entry.areas.add(area);
        entry.count++;
        if (entry.lines.length < 2) entry.lines.push(`${file}: ${line.trim().slice(0, 150)}`);
        if (entry.def === null) entry.def = defaultOf(line, name);
        names.set(name, entry);
      }
    }
  }
  return [...names].sort(([a], [b]) => a.localeCompare(b, "en"));
}

export function render(names, descriptions) {
  const out = [];
  out.push("# Environment variables");
  out.push("");
  out.push("Every `HERDGATE_*`, `HERDVIEW_*` and `HERDR_*` name the code reads or sets, where, with the default");
  out.push("the code gives on the line that reads it, and what it is for. The names, the places and the defaults");
  out.push("are read from the code by `node scripts/env-doc.mjs`; the *what* is kept in");
  out.push("`scripts/env-descriptions.json`. A test (`test/env-doc.test.ts`) keeps this file equal to what they");
  out.push("say — a name the code reads and this file does not list fails `npm test`.");
  out.push("");
  out.push("Where: **gate** `src/cloud`, **protocol** `src/protocol`, **host** the standalone host and the agent SDK,");
  out.push("**publisher** the publisher plugin, **agents** the Agents plugin, **mirror** the Mirror plugin, **herdview**");
  out.push("Herdview v2, **cli** `bin/`, **windows** the Windows installer and updater, **scripts**, **templates**,");
  out.push("**app-mod** the Herdr app mod, **pwa** `src/web`, **dev**, **experiments**. A name ending in `_` is a");
  out.push("prefix: the code builds the rest of the name at run time.");
  out.push("");
  const groups = [["HERDGATE_", "HERDGATE_*"], ["HERDVIEW_", "HERDVIEW_*"], ["HERDR_", "HERDR_*"]];
  out.push(`${names.length} names: ` + groups.map(([prefix, label]) => `${label} ${names.filter(([n]) => n.startsWith(prefix)).length}`).join(", ") + ".");
  out.push("");
  for (const [prefix, label] of groups) {
    out.push(`## ${label}`, "", "| Name | Read in | Default | What |", "| --- | --- | --- | --- |");
    for (const [name, entry] of names.filter(([n]) => n.startsWith(prefix))) {
      const what = descriptions[name]?.what ?? "";
      const def = entry.def === null ? "—" : `\`${entry.def.replace(/\|/g, "\\|")}\``;
      out.push(`| \`${name}\` | ${entry.areas ? [...entry.areas].join(", ") : ""} | ${def} | ${what.replace(/\|/g, "\\|")} |`);
    }
    out.push("");
  }
  return out.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const names = scan();
  const descriptions = existsSync(DESCRIPTIONS) ? JSON.parse(readFileSync(DESCRIPTIONS, "utf8")) : {};
  const missing = names.filter(([n]) => !descriptions[n]);
  if (process.argv.includes("--skeleton")) {
    for (const [name, entry] of missing) {
      console.log(`    "${name}": { "what": "" },`);
      for (const line of entry.lines) console.log(`          // ${line}`);
    }
    console.error(`${missing.length} of ${names.length} names have no description`);
    process.exit(0);
  }
  if (missing.length) {
    console.error(`env-doc: ${missing.length} name(s) read in the code have no entry in scripts/env-descriptions.json:\n  ${missing.map(([n]) => n).join("\n  ")}`);
    process.exit(1);
  }
  const blank = Object.entries(descriptions).filter(([, d]) => !d || typeof d.what !== "string" || !d.what.trim()).map(([n]) => n);
  if (blank.length) {
    console.error(`env-doc: descriptions with no "what":\n  ${blank.join("\n  ")}`);
    process.exit(1);
  }
  const stale = Object.keys(descriptions).filter((n) => !names.some(([m]) => m === n));
  if (stale.length) {
    console.error(`env-doc: descriptions for names the code no longer has:\n  ${stale.join("\n  ")}`);
    process.exit(1);
  }
  const text = render(names, descriptions) + "\n";
  if (process.argv.includes("--check")) {
    const current = readFileSync(DOC, "utf8");
    if (current !== text) { console.error("env-doc: docs/ENVIRONMENT.md is not what the code says — run: node scripts/env-doc.mjs"); process.exit(1); }
    console.log(`env-doc: docs/ENVIRONMENT.md is current (${names.length} names)`);
  } else {
    writeFileSync(DOC, text);
    console.log(`env-doc: wrote docs/ENVIRONMENT.md (${names.length} names)`);
  }
}
