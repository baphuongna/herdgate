/*
 * Slice S7b, F16: `templates.list` and the `@` file read, and the path rule that decides what may be read.
 *
 * The rule is the interesting half. `file.read` is herdr-core's own method (`hc schema`: `path`, `cwd?`,
 * `offset?`, `limit?`, `on?`), and it reads **whatever the host's process can read** — so the panel's own
 * decision (relative to the pane's cwd, or absolute under `$HOME`, with the per-device `s7.anyPath`
 * switch off by default) is a gate the request passes *before* it exists. The backend never reports a
 * home directory (`hc schema` has no such field), so `home: null` must fail closed, and that is pinned
 * here too.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ANY_PATH_PREF,
  MENTION_MAX_BYTES,
  MENTION_PREVIEW_BYTES,
  fileReadOf,
  formatBytes,
  mentionAt,
  mentionAllowed,
  pathRefusal,
  pathVerdict,
  readFileParams,
  replaceMention,
  templateInsertion,
  templateUsable,
  templatesOf,
} from "../src/lib/client/s7-files.ts";

const HOME = "/home/demo";

test("F16: a relative path is inside, an absolute one only under $HOME, and `..` never climbs", () => {
  const rule = { home: HOME, anyPath: false };
  for (const path of ["src/App.tsx", "notes.md", "./a/b", "a..b", "a/b/c.txt"]) {
    assert.equal(pathVerdict(path, rule), "inside", path);
  }
  for (const path of ["../etc/passwd", "a/../../b", "..", "src/../../x"]) {
    assert.equal(pathVerdict(path, rule), "traversal", path);
  }
  assert.equal(pathVerdict("/home/demo/src/App.tsx", rule), "inside");
  assert.equal(pathVerdict("/home/demo", rule), "inside");
  // A prefix that is not a directory boundary is not inside.
  assert.equal(pathVerdict("/home/demolition/secret", rule), "outside");
  assert.equal(pathVerdict("/etc/shadow", rule), "outside");
  assert.equal(pathVerdict("/", rule), "outside");
  assert.equal(pathVerdict("  ", rule), "empty");
  assert.equal(pathVerdict("a\u0000b", rule), "not-text");
  assert.equal(pathVerdict("a".repeat(300), rule), "too-long");
});

test("F16: without a home directory an absolute path fails closed, never open", () => {
  assert.equal(pathVerdict("/home/demo/src/App.tsx", { home: null, anyPath: false }), "outside");
  assert.equal(pathVerdict("src/App.tsx", { home: null, anyPath: false }), "inside", "a relative path needs no home");
  assert.match(pathRefusal("outside", "/etc/shadow", null)!, /does not know your home directory/);
});

test("F16: “allow any path” lifts only the $HOME rule; the shape rules still apply", () => {
  const anyPath = { home: HOME, anyPath: true };
  assert.equal(pathVerdict("/etc/hostname", anyPath), "inside");
  assert.equal(pathVerdict("/etc/../etc/passwd", anyPath), "inside", "absolute paths are the backend's own business");
  assert.equal(pathVerdict("../x", anyPath), "traversal", "a relative climb is still refused");
  assert.equal(pathVerdict("a\u0000", anyPath), "not-text");
  assert.equal(ANY_PATH_PREF, "s7.anyPath", "the switch is a per-device preference under the s7 namespace");
  assert.match(pathRefusal("outside", "/etc/shadow", HOME)!, /Only paths under \/home\/demo are read/);
  assert.match(pathRefusal("traversal", "../x", HOME)!, /may not climb out of the pane's directory/);
  assert.equal(pathRefusal("inside", "x", HOME), null);
});

test("F16: the mention token starts at a word boundary and runs to the caret", () => {
  assert.deepEqual(mentionAt("look at @src/App", 16), { path: "src/App", start: 8, end: 16 });
  // Off by one is the difference between "the path typed" and "a name":
  assert.equal(mentionAt("look at @src/App", 15)!.path, "src/Ap");
  assert.deepEqual(mentionAt("@src", 4), { path: "src", start: 0, end: 4 });
  assert.deepEqual(mentionAt("a @b @c", 7), { path: "c", start: 5, end: 7 }, "the second @ starts it over");
  assert.equal(mentionAt("mail@host", 9), null, "an address is not a mention");
  assert.equal(mentionAt("no mention here", 15), null);
  assert.equal(mentionAt("@src/App more", 14), null, "the caret is past a space, so the token is already over");
});

test("F16: a read's spelling replaces the mention and puts the caret after it", () => {
  const draft = "check @src/App.tsx please";
  // The caret sits right after the path (index 18; `@` is index 6), so the token is the whole typed path.
  const token = mentionAt(draft, 18)!;
  assert.deepEqual(token, { path: "src/App.tsx", start: 6, end: 18 });
  assert.deepEqual(replaceMention(draft, token, "src/App.tsx"), { draft: "check @src/App.tsx please", caret: 18 },
    "the read's own spelling replaces only the typed path, and the caret lands after it");
  const partial = mentionAt("see @src/Ap", 11)!;
  assert.deepEqual(replaceMention("see @src/Ap", partial, "src/App.tsx"), { draft: "see @src/App.tsx", caret: 16 });
});

test("F16: a read asks for the pane's cwd, and a lookup asks for one line", () => {
  assert.deepEqual(readFileParams("src/App.tsx", { cwd: "/work/app", lookup: true }), { path: "src/App.tsx", cwd: "/work/app", offset: 1, limit: 1 });
  assert.deepEqual(readFileParams("src/App.tsx", {}), { path: "src/App.tsx", offset: 1 });
  assert.deepEqual(readFileParams("/etc/hostname", { cwd: "  " }), { path: "/etc/hostname", offset: 1 }, "a blank cwd is not sent");
});

test("F16: file.read's answer is shaped, and anything else is no answer at all", () => {
  assert.deepEqual(fileReadOf({ text: "hi\n", first: 1, last: 1, lines: 1 }), { text: "hi\n", first: 1, last: 1, lines: 1 });
  assert.deepEqual(fileReadOf({ text: "", first: 1, last: 0, lines: 0 }), { text: "", first: 1, last: 0, lines: 0 }, "the backend's own 'no lines'");
  for (const bad of [null, "x", {}, { text: 1, first: 1, last: 1, lines: 1 }, { text: "x", first: -1, last: 1, lines: 1 }, { text: "x", lines: 1 }]) {
    assert.equal(fileReadOf(bad), null, JSON.stringify(bad));
  }
});

test("F16: over 1 MB a mention is refused with its size; under it, a head is shown and the total said", () => {
  const small = { text: "hello\n", first: 1, last: 1, lines: 1 };
  const allowed = mentionAllowed(small);
  assert.equal(allowed.ok, true);
  if (allowed.ok) assert.deepEqual({ preview: allowed.preview, truncated: allowed.truncated, totalLines: allowed.totalLines }, { preview: "hello\n", truncated: false, totalLines: 1 });

  const big = { text: "x".repeat(MENTION_MAX_BYTES + 1), first: 1, last: 1, lines: 400_000 };
  const refused = mentionAllowed(big);
  assert.equal(refused.ok, false);
  if (!refused.ok) assert.match(refused.reason, /a mention reads at most 1\.0 MiB/);

  const wide = { text: "y".repeat(MENTION_PREVIEW_BYTES + 10), first: 1, last: 5, lines: 5 };
  const preview = mentionAllowed(wide);
  assert.equal(preview.ok, true);
  if (preview.ok) {
    assert.equal(preview.truncated, true);
    assert.equal(preview.preview.length, MENTION_PREVIEW_BYTES);
    assert.equal(preview.totalLines, 5);
  }
  // A partial answer (the head of a longer file) is not called complete by the panel.
  const head = mentionAllowed({ text: "a\nb\n", first: 1, last: 2, lines: 900 });
  assert.equal(head.ok, true);
  if (head.ok) assert.equal(head.totalLines, 900);
});

test("F16: templates map to rows in name order, and an unusable one is listed but not offered", () => {
  const rows = templatesOf({
    templates: [
      { name: "zeta", description: "last", command: "pi zeta" },
      { name: "alpha", description: "first", command: "claude --model opus", error: "file is not readable" },
      { name: "", description: "nameless", command: "x" },
      { name: "nocmd", description: "no command", command: "" },
      "not a row",
    ],
  });
  assert.deepEqual(rows.map((row) => row.name), ["alpha", "zeta"]);
  assert.equal(templateUsable(rows[0]!), false, "an error row is shown, and not pickable");
  assert.equal(templateUsable(rows[1]!), true);
  assert.equal(templateInsertion(rows[1]!), "pi zeta", "the insertion is the template's own command");
  assert.deepEqual(templatesOf({ templates: [] }), []);
  assert.deepEqual(templatesOf({}), []);
  assert.deepEqual(templatesOf(null), []);
});

test("F16: byte sizes print the ones compared, not a rounded guess", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(1023), "1023 B");
  assert.equal(formatBytes(1024), "1.0 KiB");
  assert.equal(formatBytes(MENTION_MAX_BYTES), "1.0 MiB");
  assert.equal(formatBytes(Number.NaN), "unknown size");
});
