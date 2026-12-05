/*
 * Every process the package starts, it starts hidden. The TUI publisher runs detached on Windows — no
 * console of its own — so a console child started without `windowsHide` gets a console of its own there,
 * and on Windows 11 a console is a Windows Terminal window (measured 05/12/2026: three of them when the
 * owner opened the laptop in Herdview; one per `herdr terminal session observe`). The publisher's tree
 * covers more than Herdview: the server plugin's own Herdr and git calls, the loop, agents and mirror
 * plugins. This reads the source instead of trusting a review: each `spawn`-family call in the shipped
 * code says `windowsHide`.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";

const ROOT = new URL("..", import.meta.url).pathname;
/** Where the package's code lives (the `files` of package.json, minus what cannot start a process). */
const DIRS = ["herdview/adapter", "herdview/server", "plugin", "src", "bin", "windows", "app-mod"];
/** Code for a platform that has no console window to hide, or run by a person in their own console. */
const OUTSIDE = new Set([
  "bin/home-tui.mjs", // systemctl: Linux only
  "app-mod/herdgate/main.js", // `sh -c` on Android
]);
const CALL = /(?<![A-Za-z0-9_$.])(spawn|spawnImpl|spawnSync|execFile|execFileSync|exec|execSync|fork)\s*\(/g;

function* sources(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) { if (entry !== "node_modules" && entry !== "test" && entry !== "tests") yield* sources(path); }
    else if (/\.(ts|mjs|js)$/.test(entry) && !entry.endsWith(".d.mts") && !/\.(test|spec)\./.test(entry)) yield path;
  }
}

/** The text of the call that starts at `open` (the index of its `(`), through the paren that closes it. */
function callText(source: string, open: number): string | null {
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    const c = source[i]!;
    if (c === "/" && source[i + 1] === "/") { i = source.indexOf("\n", i); if (i < 0) return null; continue; }
    if (c === "/" && source[i + 1] === "*") { i = source.indexOf("*/", i) + 1; continue; }
    if (c === "'" || c === '"' || c === "`") {
      // A quoted span is skipped as is: its parens are not the call's.
      for (let j = i + 1; j < source.length; j++) {
        if (source[j] === "\\") { j++; continue; }
        if (source[j] === c) { i = j; break; }
      }
      continue;
    }
    if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return source.slice(open, i + 1);
  }
  return null;
}

test("every spawn-family call in the shipped code passes windowsHide: a console-less publisher on Windows must not raise a window per child", () => {
  const missing: string[] = [];
  const checked: string[] = [];
  for (const dir of DIRS) {
    for (const file of sources(join(ROOT, dir))) {
      const name = relative(ROOT, file);
      if (OUTSIDE.has(name)) continue;
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(CALL)) {
        const call = match[1];
        const open = match.index! + match[0].length - 1;
        const text = callText(source, open);
        const line = source.slice(0, match.index).split("\n").length;
        const where = `${name}:${line}`;
        if (text === null) { missing.push(`${where} (${call}: the call's end was not found)`); continue; }
        checked.push(where);
        if (!/\bwindowsHide\s*:\s*true\b/.test(text)) missing.push(`${where} ${call}(… ${text.replace(/\s+/g, " ").slice(0, 90)}…)`);
      }
    }
  }
  assert.ok(checked.length >= 40, `the scan read the code: ${checked.length} calls`);
  assert.deepEqual(missing, []);
});
