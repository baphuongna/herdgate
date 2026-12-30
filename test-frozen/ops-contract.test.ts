import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { ACT_OPS, PUBLISHER_OPS, PUBLISHER_REPLIES } from "../plugin/server/ops.mjs";

// The publisher's device-channel vocabulary is one list (plugin/server/ops.mjs) and the code on both
// sides of the wire is held to it here: the chain in index.mjs is the list, the replies the server
// modules send are the list, and the PWA (src/web/app.js — plain JavaScript, which cannot import the
// plugin's module) asks only for what the publisher accepts and waits only for what it sends.
const ROOT = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const dotted = (text: string, re: RegExp) => new Set([...text.matchAll(re)].map((m) => m[1]));
const sorted = (set: Set<string>) => [...set].sort();

const INDEX = read("plugin/server/index.mjs");
const PWA = read("src/web/app.js");
// Every name the protocol of the Gate leg spells in quotes: `hello` and `frame` as much as `key.add`.
const GATE = dotted(read("src/protocol/device.ts") + read("src/protocol/envelope.ts"), /"([a-z][a-z_.-]*)"/g);
const SERVER = readdirSync(join(ROOT, "plugin/server")).filter((f) => f.endsWith(".mjs") && f !== "ops.mjs").map((f) => read(`plugin/server/${f}`)).join("\n");

test("the publisher's op list is the chain in index.mjs", () => {
  // `payload.op === "ssh.data"` (an outgoing frame's encoding) and `typeof op === "string"` are not branches.
  const handled = dotted(INDEX, /\bop === "([a-z_.-]+)"/g);
  handled.delete("string");
  handled.delete("ssh.data");
  assert.deepEqual(sorted(handled), sorted(new Set(PUBLISHER_OPS)));
});

test("the publisher's reply list is what its modules send", () => {
  const sent = dotted(SERVER, /\bop: "([a-z_.-]+)"/g);
  sent.delete("error");
  assert.deepEqual(sorted(sent), sorted(new Set(PUBLISHER_REPLIES)));
});

test("every act-gated op is in a branch that can answer requires-act, and every op a requires-act message names is gated", () => {
  assert.ok(ACT_OPS.every((op) => PUBLISHER_OPS.includes(op)));
  // Open `if (op === …)` branches, by indentation: a closer at an indentation ends the branches opened
  // at or beyond it, so an inner branch (`worker.status` answers before `worker.submit` checks the scope)
  // is not still open when the `requires-act` reply comes.
  const open: Array<{ indent: number; ops: string[] }> = [];
  const gated = new Set<string>();
  for (const line of INDEX.split("\n")) {
    const closer = line.match(/^(\s*)\}/);
    if (closer) while (open.length && open[open.length - 1].indent >= closer[1].length) open.pop();
    const start = line.match(/^(\s*)if \((.*)\) \{$/);
    if (start && start[2].includes('op === "')) {
      while (open.length && open[open.length - 1].indent >= start[1].length) open.pop();
      open.push({ indent: start[1].length, ops: [...start[2].matchAll(/op === "([a-z_.-]+)"/g)].map((m) => m[1]) });
    }
    // An attachment op is gated through attachmentMayWrite() rather than a literal `requires-act` reply.
    if (line.includes("requires-act") || /[^a-zA-Z]attachmentMayWrite\(/.test(line)) for (const o of open) for (const op of o.ops) gated.add(op);
  }
  for (const op of ACT_OPS) assert.ok(gated.has(op), `${op} is listed as act, but no branch that answers requires-act handles it`);
  for (const m of INDEX.matchAll(/requires-act", message: "([a-z_.-]+) needs an act device"/g)) {
    assert.ok(ACT_OPS.includes(m[1]), `${m[1]} answers requires-act but is not listed as act`);
  }
});

test("the PWA asks the publisher only for ops it accepts, and waits only for replies it sends", () => {
  const replies = new Set<string>(PUBLISHER_REPLIES);
  const accepted = new Set<string>(PUBLISHER_OPS);
  const sentByPwa = dotted(PWA, /\bop: "([a-z_.-]+)"/g);
  for (const op of sentByPwa) {
    if (replies.has(op) || GATE.has(op) || op === "error") continue;
    assert.ok(accepted.has(op), `the PWA sends "${op}", which the publisher does not accept`);
  }
  const listened = dotted(PWA, /(?:\.op === |case )"([a-z_.-]+)"(?=[ :])/g);
  for (const op of listened) {
    if (GATE.has(op) || op === "error") continue;
    assert.ok(replies.has(op) || accepted.has(op), `the PWA waits for "${op}", which the publisher never sends`);
  }
});
