// docs/specs/tools/cite.py — the citation evidence checker a research Peer's task names as its test
// (herdgate-teams 03 §4.3: a test is a name in teams.json; the gate runs it on the trial merge).
// Python 3 is optional here as it is for the skill pack: without it these tests skip, nothing else moves.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";

const script = new URL("../docs/specs/tools/cite.py", import.meta.url).pathname;
const probe = spawnSync("python3", ["-c", "import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)"], { timeout: 3000 });
const skip = probe.status === 0 ? false : "Python 3.9+ is optional (docs/specs/tools/cite.py)";
const gitEnv = () => Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))) as Record<string, string>;
const ID = ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false"];

function git(cwd: string, ...args: string[]) {
  const done = spawnSync("git", ["-C", cwd, ...ID, ...args], { encoding: "utf8", env: gitEnv() });
  assert.equal(done.status, 0, `git ${args.join(" ")}:\n${done.stderr}`);
  return done.stdout.trim();
}

/** An external repository `ext` (one file, a distinctive sentence on line 12) and a document repository whose
 *  `work` branch adds docs/new.md with one citation of every kind and appends one line to docs/old.md. */
function fixture(t: TestContext) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "hg-cite-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ext = join(dir, "ext");
  mkdirSync(join(ext, "src"), { recursive: true });
  git(ext, "init", "-q", "-b", "main");
  const store = Array.from({ length: 20 }, (_, i) => (i === 11 ? "the gate runs before accept" : `line ${i + 1}`));
  writeFileSync(join(ext, "src", "store.ts"), store.join("\n") + "\n");
  git(ext, "add", "-A");
  git(ext, "commit", "-qm", "init");
  const sha = git(ext, "rev-parse", "HEAD");

  const doc = join(dir, "doc");
  mkdirSync(join(doc, "docs"), { recursive: true });
  git(doc, "init", "-q", "-b", "main");
  writeFileSync(join(doc, "docs", "old.md"), `# old\n\nHistory, never re-checked: \`ext@${sha}:src/nope.ts:1\` and \`ext@${sha}:src/store.ts:999\`\n`);
  git(doc, "add", "-A");
  git(doc, "commit", "-qm", "base");
  const base = git(doc, "rev-parse", "HEAD");
  git(doc, "checkout", "-q", "-b", "work");
  writeFileSync(join(doc, "docs", "new.md"), [
    "# new",
    `ok L1: \`ext@${sha}:src/store.ts:12\``,
    `ok L1 range: \`ext@${sha}:src/store.ts:3-5\``,
    `bad L1 beyond: \`ext@${sha}:src/store.ts:99\``,
    `bad L1 path: \`ext@${sha}:src/nope.ts:1\``,
    `ok L1 this: \`this@${base}:docs/old.md:1\``,
    `bad unknown key: \`nope@${sha}:src/store.ts:1\``,
    `bad sha not hex: \`ext@main:src/store.ts:1\``,
    `bad reversed: \`ext@${sha}:src/store.ts:5-3\``,
    `ok L2: "the gate runs before accept" (ext@${sha}:src/store.ts:12)`,
    `ok L2 within window: "the gate runs before accept" (ext@${sha}:src/store.ts:15)`,
    `warn L2 outside window: "the gate runs before accept" (ext@${sha}:src/store.ts:20)`,
    `bad L2 nowhere: "nothing like this anywhere" (ext@${sha}:src/store.ts:12)`,
    "unpinned legacy: src/store.ts:12",
    "",
  ].join("\n"));
  writeFileSync(join(doc, "docs", "old.md"), `# old\n\nHistory, never re-checked: \`ext@${sha}:src/nope.ts:1\` and \`ext@${sha}:src/store.ts:999\`\n\nAppended, so checked: \`ext@${sha}:src/store.ts:1000\`\n`);
  git(doc, "add", "-A");
  git(doc, "commit", "-qm", "work");
  const roots = join(dir, "roots.txt");
  writeFileSync(roots, `# root = where its Git objects are\next = ${ext}\ngone = ${join(dir, "not-here")}\n`);
  const run = (...args: string[]) => spawnSync("python3", ["-I", script, "--roots", roots, ...args], { cwd: doc, encoding: "utf8", timeout: 20_000 });
  return { dir, doc, ext, sha, base, roots, run };
}

test("only the lines a change added are checked: every kind of bad citation is named with its place and reason, history is left alone, the appended line is not", { skip }, t => {
  const { run } = fixture(t);
  const done = run();
  const out = done.stdout + done.stderr;
  assert.equal(done.status, 1, out);
  for (const expected of [
    "docs/new.md:4: line 99 is beyond the end of src/store.ts (20 lines at",
    "docs/new.md:5: src/nope.ts is not in",
    "docs/new.md:7: unknown root 'nope' (declare it in the roots file)",
    "docs/new.md:8: unpinned citation src/store.ts:1 (pin it: key@sha:src/store.ts:1)", // `ext@main` is no pin: not hex, so unpinned — warned, not failed
    "docs/new.md:9: range 5-3 is reversed",
    "docs/new.md:13: the quoted words are nowhere in src/store.ts at",
    "docs/old.md:5: line 1000 is beyond the end of src/store.ts (20 lines at",
  ]) assert.ok(out.includes(`  problem: ${expected}`) || out.includes(`  warning: ${expected}`), `missing: ${expected}\n${out}`);
  // History stays unchecked on the added-lines scope; the good citations are silent.
  assert.ok(!out.includes("docs/old.md:3"), out);
  const silentList = ["new.md:2:", "new.md:3:", "new.md:6:", "new.md:11:"];
  for (const silent of silentList) assert.ok(!out.includes(silent), `${silent} should pass:\n${out}`);
  assert.match(out, /^2 file\(s\), lines added since main: 12 pinned citation\(s\), 4 of them quoted; 2 unpinned$/m);
  assert.match(out, /FAIL: 6 problem\(s\)/);
});

test("warnings do not fail: a quote found outside the window says where it is, an unpinned citation says how to pin it; --strict-unpinned makes the latter a problem", { skip }, t => {
  const { run } = fixture(t);
  const out = run().stdout;
  assert.match(out, /warning: docs\/new\.md:12: the quoted words are at src\/store\.ts:12, cited 20 \(outside the ±5 lines\)/);
  assert.match(out, /warning: docs\/new\.md:14: unpinned citation src\/store\.ts:12 \(pin it: key@sha:src\/store\.ts:12\)/);
  const strict = run("--strict-unpinned");
  assert.equal(strict.status, 1);
  assert.match(strict.stdout, /problem: docs\/new\.md:14: unpinned citation src\/store\.ts:12/);
  assert.match(strict.stdout, /problem: docs\/new\.md:8: unpinned citation src\/store\.ts:1/);
});

test("--all checks history too, and a PATH prefix narrows the added-lines scope to one file", { skip }, t => {
  const { run } = fixture(t);
  const all = run("--all", "docs");
  assert.equal(all.status, 1);
  assert.match(all.stdout, /problem: docs\/old\.md:3: src\/nope\.ts is not in/);
  assert.match(all.stdout, /problem: docs\/old\.md:3: line 999 is beyond the end/);
  const one = run("docs/new.md");
  assert.match(one.stdout, /^1 file\(s\), lines added since main: 11 pinned/m);
  assert.ok(!one.stdout.includes("docs/old.md"), one.stdout);
});

test("a root not on this machine is a problem by default and a warning with --allow-missing-roots; a clean change exits 0", { skip }, t => {
  const { run, doc, sha } = fixture(t);
  writeFileSync(join(doc, "docs", "new.md"), `# clean\n\n\`ext@${sha}:src/store.ts:12\` and "the gate runs before accept" (ext@${sha}:src/store.ts:14) and \`gone@${sha}:src/store.ts:1\`\n`);
  // History back to what main holds, so the branch adds nothing but the clean file.
  git(doc, "checkout", "main", "--", "docs/old.md");
  git(doc, "commit", "-qam", "clean");
  const strictRoot = run();
  assert.equal(strictRoot.status, 1);
  assert.match(strictRoot.stdout, /problem: docs\/new\.md:3: root 'gone' is not on this machine \(/);
  const lenient = run("--allow-missing-roots");
  assert.equal(lenient.status, 0, lenient.stdout + lenient.stderr);
  assert.match(lenient.stdout, /warning: docs\/new\.md:3: root 'gone' is not on this machine \(/);
  assert.match(lenient.stdout, /ok: every pinned citation resolves \(1 warning\(s\)\)/);
});

test("usage: an unknown option, a bad roots file, a base that is not a ref, or no repository without --all exit 2 and name the cause", { skip }, t => {
  const { run, doc, dir } = fixture(t);
  assert.equal(run("--bogus").status, 2);
  assert.match(run("--bogus").stderr, /unknown option --bogus/);
  assert.equal(run("--base", "no-such-ref").status, 2);
  assert.match(run("--base", "no-such-ref").stderr, /--base no-such-ref: not a ref in/);
  const badRoots = join(dir, "bad.txt");
  writeFileSync(badRoots, "ext is not an assignment\n");
  const bad = spawnSync("python3", ["-I", script, "--roots", badRoots], { cwd: doc, encoding: "utf8" });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /bad\.txt:1: expected `key = \/absolute\/path`/);
  mkdirSync(join(dir, "not-a-repo-yet"));
  const outside = spawnSync("python3", ["-I", script], { cwd: join(dir, "not-a-repo-yet"), encoding: "utf8" });
  assert.equal(outside.status, 2);
  assert.match(outside.stderr, /not a Git repository: .* \(use --all to check files without a diff\)/);
  // The external root must be a repository: a plain folder is refused by name, not as a missing commit.
  mkdirSync(join(dir, "plain"));
  writeFileSync(join(doc, "docs", "new.md"), "# x\n\n`plain@1234567:a.md:1`\n");
  git(doc, "commit", "-qam", "plain");
  const plainRoots = join(dir, "plain-roots.txt");
  writeFileSync(plainRoots, `plain = ${join(dir, "plain")}\n`);
  const plain = spawnSync("python3", ["-I", script, "--roots", plainRoots], { cwd: doc, encoding: "utf8" });
  assert.equal(plain.status, 1);
  assert.match(plain.stdout, /problem: docs\/new\.md:3: .*plain is not a Git repository/);
});
