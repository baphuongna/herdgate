import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir, homedir } from "node:os";
import { createServer } from "node:http";
import { append, assertFacts, assertRecord, boundedFile, evaluateStep, exitCode, makeRunner, newRecord, normalizeOrigin, prove, read, recordFile, recordsDir, run, save, serving, write } from "../bin/release-proof.mjs";
import type { DeployRecord } from "../bin/release-proof.mjs";

const pkg = "@bom0792/herdgate", version = "1.2.3", tag = "v1.2.3";
const at = "2026-12-07T01:00:00.000Z", before = "2026-12-07T00:00:00.000Z";
const done = (stdout: unknown = "") => ({ status: 0, stdout: typeof stdout === "string" ? stdout : JSON.stringify(stdout) });
const error = (stderr: string) => ({ status: 1, stderr });
const hashes = (bytes: string) => ["sha1", "sha512"].map((a, i) => createHash(a).update(bytes).digest(i ? "base64" : "hex"));
const bytes = "fixture tarball bytes";
const [sha1, sha512] = hashes(bytes);

/** Sees every command the `fixture` runner is asked for, with the working directory it would run in. */
let onCall: ((cmd: string, args: string[], options: { cwd: string; timeout: number; scratch?: string }) => void) | null = null;

function fixture(t: TestContext, variant: { lockVersion?: string } = {}) {
  const root = mkdtempSync(join(tmpdir(), "release-proof-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: root, XDG_STATE_HOME: join(root, "state"), LANG: "C.UTF-8" };
  const git = makeRunner(env);
  const repo = join(root, "checkout"), pinned = join(root, "pin"), tgz = join(root, "artifact.tgz");
  const put = (p: string, data: string) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); };
  mkdirSync(repo);
  const g = (...args: string[]) => {
    const r = git("git", args, { cwd: repo, timeout: 5000 });
    assert.equal(r.status, 0, r.stderr); return r.stdout.trim();
  };
  g("init", "-q");
  put(join(repo, "package.json"), JSON.stringify({ name: pkg, version }));
  put(join(repo, "package-lock.json"), JSON.stringify({ version: variant.lockVersion ?? version, packages: { "": { version: variant.lockVersion ?? version } } }));
  g("add", "package.json", "package-lock.json");
  g("-c", "user.name=Fixture", "-c", "user.email=fixture@example.net", "commit", "-qm", "fixture");
  g("-c", "user.name=Fixture", "-c", "user.email=fixture@example.net", "tag", "-am", "release", tag);
  g("tag", "light");
  g("remote", "add", "origin", "git@example.net:team/repo.git");
  const commit = g("rev-parse", "HEAD");
  // A second commit under its own tag: "the tag resolves to another commit" is a case a missing tag
  // cannot produce, and it is the one that actually guards the SHA comparison.
  put(join(repo, "marker.txt"), "second");
  g("add", "marker.txt");
  g("-c", "user.name=Fixture", "-c", "user.email=fixture@example.net", "commit", "-qm", "second");
  g("tag", "moved");
  g("reset", "-q", "--hard", commit);
  put(join(repo, "package.json"), JSON.stringify({ name: pkg, version: "9.9.9" }));
  put(join(pinned, "package.json"), JSON.stringify({ version }));
  put(join(pinned, "runtime", "cloud", "main.js"), "fixture main");
  put(join(pinned, "runtime", "web", "index.html"), "fixture index");
  put(join(root, ".config", "systemd", "user", "herdgate.service.d", "pin.conf"), "Environment=SECRET=not-for-record");
  put(tgz, bytes);
  const record = newRecord({ commit, tag, version, package: pkg, at });
  const inputs = { repo, tgz, pinned, unit: "herdgate.service", host: "gate.example.net", procRoot: join(root, "proc") };
  let cwd = pinned, installed = version, smokeExit = 0, suiteFails = 0, registry = "match";
  const calls: string[][] = [];
  let tapText = "";
  let verifyReport: unknown = null;
  const runner = (cmd: string, args: string[], options: { cwd: string; timeout: number; scratch?: string }) => {
    assert.ok(options.timeout > 0); calls.push([cmd, ...args]); onCall?.(cmd, args, options);
    if (cmd === "git" && args[0] !== "archive") return git(cmd, args, options); // includes clone: the prep step is real
    if (cmd === "git") return done();
    if (cmd === "tar") return args[0] === "-tzf" ? done("package/package.json\npackage/bin/herdgate.mjs") : args[0] === "-xzOf" ? done({ name: pkg, version }) : done();
    if (cmd === "node" && args.includes("--version")) return { status: smokeExit, stdout: installed };
    if (cmd === "node" && args.includes("--test")) return done(tapText || `# tests 2\n# pass ${2 - suiteFails}\n# fail ${suiteFails}\n# skipped 0`);
    if (cmd === "node" && args[0] === "scripts/verify.mjs") {
      put(join(args[2], "report.json"), JSON.stringify(verifyReport ?? { exit: 0, jobs: [{ status: "pass" }], summary: { pass: 1, fail: 0, refused: 0, timeout: 0, skipped: 0 } }));
      return done();
    }
    if (cmd === "npm" && args[0] === "install") {
      assert.ok(args.includes("--ignore-scripts") && args.includes("--omit=dev"));
      assert.equal(readFileSync(args.at(-1)!, "utf8"), bytes);
      return done();
    }
    if (cmd === "npm" && args[0] === "ci") return done();
    if (cmd === "node" && args[0] === "scripts/codegen-tavrix.mjs") return done();
    if (cmd === "npm" && args.includes("dist.shasum")) return registry.startsWith("E") ? error(`npm error code ${registry}\nBearer must-not-be-saved`) : done({
      "dist.shasum": registry === "bad-sha1" ? "0".repeat(40) : sha1,
      "dist.integrity": `sha512-${registry === "bad-integrity" ? "A".repeat(86) + "==" : sha512}`,
      "dist.tarball": "https://registry.npmjs.org/@bom0792/herdgate/-/herdgate-1.2.3.tgz",
    });
    if (cmd === "npm" && args.includes("time")) return done({ "dist-tags.latest": version, time: { [version]: at } });
    if (cmd === "systemctl") {
      assert.deepEqual(args, ["--user", "show", inputs.unit, "-p", "MainPID", "-p", "WorkingDirectory", "-p", "ActiveEnterTimestamp", "-p", "NRestarts", "-p", "ControlGroup"]);
      return done(`MainPID=42\nWorkingDirectory=${pinned}\nActiveEnterTimestamp=Mon 2026-12-07 07:00:00 +07\nNRestarts=0\nControlGroup=/user.slice/unit`);
    }
    if (cmd === "readlink") { assert.equal(args[0], join(inputs.procRoot, "42", "cwd")); return done(cwd); }
    assert.fail(`unexpected ${cmd}`);
  };
  const p = (step: string, r = record, extra = {}) => prove({ record: r, step, runner, env, at, inputs: { ...inputs, ...extra } });
  return { root, env, record, inputs, runner, calls, p, g, cwd: (s: string) => cwd = s,
    installed: (s: string, code = 0) => { installed = s; smokeExit = code; }, tap: (s: string) => tapText = s, verifyReport: (r: unknown) => verifyReport = r,
    registry: (s: string) => registry = s, suiteFails: (n: number) => suiteFails = n };
}

const receipt = (step: string, status = "pass", kind = "git", ref = "fixture", facts = {}, stamp = at) =>
  evaluateStep(step, { at: stamp, source: { kind, ref }, status, facts, note: "fixture evidence" });

test("a save that races another writer is refused, not written over", t => {
  const { env, record } = fixture(t);
  const path = write(record, { env });
  const stale = { ...record };
  append(record.releaseId, { at, steps: [receipt("tag")] }, { env });
  const newer = read(record.releaseId, { env });
  assert.throws(() => save(stale, { ...stale, steps: [receipt("bump")] }, { env, platform: process.platform, home: env.HOME }), /stale/);
  assert.deepEqual(read(record.releaseId, { env }), newer);
  assert.equal(readFileSync(path, "utf8"), readFileSync(path, "utf8"));
});

test("a record file under another id, and a record whose steps leave one pending", t => {
  const { env, record } = fixture(t);
  const path = write(record, { env });
  const other = join(recordsDir(env), `rel_0000000_${version}.json`);
  copyFileSync(path, other);
  assert.throws(() => read(`rel_0000000_${version}`, { env }), /identity/);
  // Every step proven, one of them pending: exit 3, not 0 — "nothing failed" is not "everything checked".
  const proven = { ...record, steps: [
    evaluateStep("bump", { at, source: { kind: "git", ref: "x" }, expected: version, observed: version }),
    evaluateStep("tag", { at, source: { kind: "git", ref: tag }, expected: version, observed: version }),
    evaluateStep("package", { at, source: { kind: "tarball", ref: "a.tgz" }, expected: version, observed: version }),
    evaluateStep("registry", { at, source: { kind: "npm", ref: `${pkg}@${version}` }, expected: "-1", observed: "-1" }),
    evaluateStep("deploy", { at, source: { kind: "systemd", ref: "herdgate.service" }, status: "pending", note: "chưa có ownerApproval" }),
    evaluateStep("probe", { at, source: { kind: "http", ref: "a.example.net" }, expected: "1", observed: "1" }),
    ...["root-unit", "herdview-unit", "verify-full"].map(name =>
      evaluateStep("package", { at, source: { kind: "suite", ref: name }, expected: "exit 0", observed: "exit 0" }))] };
  assert.equal(exitCode(proven), 3);
  assert.equal(exitCode({ ...proven, steps: proven.steps.map(s => s.status === "pending" ? { ...s, status: "pass", note: null } : s) }), 0);
});

test("store modes, atomic replacement and append history", t => {
  const { env, record } = fixture(t), opts = { env };
  const path = write(record, opts);
  assert.equal(statSync(recordsDir(env)).mode & 0o777, 0o700);
  assert.equal(statSync(path).mode & 0o777, 0o600);
  const old = openSync(path, "r");
  try {
    append(record.releaseId, { at, steps: [receipt("bump")] }, opts);
    append(record.releaseId, { at, steps: [receipt("tag")] }, opts);
    assert.deepEqual(JSON.parse(readFileSync(old, "utf8")), record);
    assert.deepEqual(read(record.releaseId, opts).steps.map(p => p.step), ["bump", "tag"]);
    assert.doesNotMatch(readFileSync(path, "utf8"), /\/tmp\/|\/home\/|token|Bearer|npm_/i);
  } finally { closeSync(old); }
});

test("schema, fact bounds, byte cap and origin rules", t => {
  const { env, record } = fixture(t);
  assert.throws(() => assertRecord({ ...record, schema: "other" }));
  assert.throws(() => assertFacts("facts", Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`k${i}`, i]))));
  assert.throws(() => assertFacts("facts", { a: "x".repeat(241) }));
  assert.throws(() => assertFacts("facts", { a: "/private/data" }));
  assert.throws(() => assertFacts("facts", { a: "Bearer abc" }));
  const large = receipt("bump", "pass", "git", "data", { a: "x".repeat(240) });
  assert.throws(() => write({ ...record, steps: Array(1000).fill(large) }, { env }), /bytes/);
  assert.equal(normalizeOrigin("git@example.net:team/repo.git"), "https://example.net/team/repo.git");
  assert.equal(normalizeOrigin("https://u:p@example.net/a?auth=abc"), "https://example.net/a");
  assert.equal(normalizeOrigin("/private/repo"), null);
  assert.throws(() => recordFile("../bad", env));
});

test("a proof record the store refuses: no note on pending, and the file mode does not lean on umask", t => {
  const { env, record } = fixture(t);
  assert.throws(() => evaluateStep("deploy", { at, source: { kind: "systemd", ref: "herdgate.service" }, status: "pending" }), /note/);
  assert.throws(() => evaluateStep("package", { at, source: { kind: "suite", ref: "root-unit" }, status: "skipped" }), /note/);
  assert.doesNotThrow(() => evaluateStep("package", { at, source: { kind: "suite", ref: "root-unit" }, status: "skipped", note: "chưa chạy" }));
  const was = process.umask(0o000);
  try {
    const path = write({ ...record, steps: [receipt("bump")] }, { env });
    assert.equal(statSync(path).mode & 0o777, 0o600);
    assert.equal(statSync(recordsDir(env)).mode & 0o777, 0o700);
  } finally { process.umask(was); }
});

test("bump compares the lock, and tag compares the commit the tag resolves to", async t => {
  const stale = fixture(t, { lockVersion: "1.0.0" });
  const bump = (await stale.p("bump")).proofs[0];
  assert.equal(bump.status, "fail"); assert.equal(bump.facts.lock, "1.0.0");
  const f = fixture(t);
  const moved = { ...f.record, repo: { ...f.record.repo, tag: "moved" } };
  const proof = (await f.p("tag", moved)).proofs[0];
  assert.equal(proof.status, "fail");
  assert.notEqual(proof.observed, proof.expected);
});

test("bump reads the commit object; tag reports annotated and lightweight", async t => {
  const f = fixture(t);
  assert.equal((await f.p("bump")).proofs[0].status, "pass");
  assert.ok(f.calls.some(a => a[2] === `${f.record.repo.commit}:package-lock.json`));
  assert.equal((await f.p("tag")).proofs[0].facts.annotated, true);
  const light = { ...f.record, repo: { ...f.record.repo, tag: "light" } };
  const proof = (await f.p("tag", light)).proofs[0];
  assert.equal(proof.status, "pass"); assert.equal(proof.facts.annotated, false);
  assert.equal((await f.p("tag", { ...light, repo: { ...light.repo, tag: "missing" } })).proofs[0].status, "fail");
  assert.equal(f.record.steps.length, 0);
});

test("tarball requires installed version and skipped has a reason", async t => {
  const f = fixture(t);
  const step = (await f.p("package")).proofs[0];
  assert.equal(step.status, "pass"); assert.equal(step.facts.sha1, sha1); assert.equal(step.facts.sha512, sha512);
  assert.equal(step.facts.files, 2);
  f.installed("9.9.9");
  const wrong = (await f.p("package")).proofs[0];
  assert.equal(wrong.status, "fail"); assert.ok(wrong.note);
  f.installed(version, 1); assert.equal((await f.p("package")).proofs[0].status, "fail");
  const missing = (await f.p("package", f.record, { tgz: undefined })).proofs[0];
  assert.equal(missing.status, "skipped"); assert.ok(missing.note);
});

test("registry: propagation, permission, both digests, timestamp, missing tarball", async t => {
  const f = fixture(t), { record } = await f.p("package");
  for (const [mode, status] of [["E404", "pending"], ["E403", "fail"], ["E401", "fail"], ["bad-sha1", "fail"], ["bad-integrity", "fail"], ["match", "pass"]]) {
    f.registry(mode);
    const result = (await f.p("registry", record)).proofs[0];
    assert.equal(result.status, status, mode);
    assert.doesNotMatch(JSON.stringify(result), /Bearer/);
    if (mode === "match") assert.equal(result.facts.publishedAt, at);
  }
  assert.equal((await f.p("registry")).proofs[0].status, "pending");
});

test("suite proof cannot accept TAP with a failure even at exit zero; rerun appends just one", async t => {
  const f = fixture(t);
  f.tap("# tests 2\n# pass 1\n# fail 1\n# skipped 0");
  const counted = await f.p("package", f.record, { suites: true });
  assert.deepEqual(counted.proofs.map(p => p.status), ["pass", "fail", "fail", "pass"]);
  // A passing suite says where it ran: the proof names its checkout, so a record can never be read
  // as "ran in the working copy" by omission (the fail path names it too).
  assert.equal(counted.proofs[1]!.facts.checkout, "shared-clone");
  assert.equal(counted.proofs[3]!.facts.checkout, "shared-clone");
  // Totals that add up and say zero failures, with a failing test named below them: the name wins.
  f.tap("# tests 1\n# pass 1\n# fail 0\n# skipped 0\nnot ok 1 - a test that failed");
  const named = await f.p("package", f.record, { suites: true });
  assert.equal(named.proofs[1].status, "fail");
  assert.equal(named.proofs[1].facts.failed1, "a test that failed");
  // Counts that do not add up (pass + skipped ≠ tests) are not a pass either.
  f.tap("# tests 5\n# pass 1\n# fail 0\n# skipped 0");
  assert.equal((await f.p("package", f.record, { suites: true })).proofs[1].status, "fail");
  f.tap("# tests 2\n# pass 2\n# fail 0\n# skipped 0");
  // A verify report that contradicts itself — every job passed, the summary says one failed — is not
  // a pass: the failure count is read, not inferred from the job list.
  f.verifyReport({ exit: 0, jobs: [{ status: "pass" }, { status: "pass" }], summary: { pass: 2, fail: 1, refused: 0, timeout: 0, skipped: 0 } });
  assert.equal((await f.p("package", f.record, { suites: true })).proofs[3].status, "fail");
  f.verifyReport({ exit: 0, jobs: [{ status: "pass", rerun: true }], summary: { pass: 1, fail: 0, refused: 0, timeout: 0, skipped: 0 } });
  assert.equal((await f.p("package", f.record, { suites: true })).proofs[3].status, "fail");
  // A failing verify job is named by its `suite`: reading another key recorded "(name omitted)" and
  // the report said a suite failed without saying which.
  f.verifyReport({ exit: 1, jobs: [{ suite: "catalog", status: "fail", reason: "exit 1" }], summary: { pass: 0, fail: 1, refused: 0, timeout: 1, skipped: 0 } });
  const namedVerify = (await f.p("package", f.record, { suites: true })).proofs[3];
  assert.equal(namedVerify.status, "fail");
  assert.equal(namedVerify.facts.failed1, "catalog");
  const next = await f.p("package", named.record, { tgz: undefined, rerun: "root-unit" });
  assert.equal(next.proofs.length, 1);
  assert.equal(next.proofs[0].status, "pass");
  assert.equal(next.record.steps[1].status, "fail");
});

/** The suites are repository tests: they need a git checkout, not an exported tarball. These cases
 *  run the real preparation step against a real temporary repo — the checkout is observable (HEAD,
 *  porcelain, no worktree registered in the source), so a runner that answers "ok" to everything
 *  would prove nothing. Only the suite run itself is faked; the two `npm ci` calls are real and
 *  fail on this fixture, so `wrap` can inspect the tree before they do. */
function repoTrees(t: TestContext, wrap: (cmd: string, args: string[], options: { cwd: string }) => void = () => {}, buildExit = 0) {
  const root = mkdtempSync(join(tmpdir(), "release-proof-clone-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: root, XDG_STATE_HOME: join(root, "state"), LANG: "C.UTF-8" };
  const git = makeRunner(env);
  const repo = join(root, "source");
  mkdirSync(repo);
  const g = (...args: string[]) => {
    const r = git("git", args, { cwd: repo, timeout: 10_000 });
    assert.equal(r.status, 0, r.stderr); return r.stdout.trim();
  };
  g("init", "-q");
  const shas: string[] = [];
  for (let i = 0; i < 2; i++) {
    writeFileSync(join(repo, `file${i}.txt`), `body ${i}\n`);
    mkdirSync(join(repo, "herdview_v2"), { recursive: true });
    writeFileSync(join(repo, "herdview_v2", "package.json"), JSON.stringify({ name: "herdview_v2", private: true }));
    g("add", "-A");
    g("-c", "user.name=Fixture", "-c", "user.email=fixture@example.net", "commit", "-qm", `c${i}`);
    shas.push(g("rev-parse", "HEAD"));
  }
  // The proof is about the earlier commit while the source has moved on: a prepare that checked out
  // the branch tip instead of the proven commit would look right in every other assertion here.
  const record = newRecord({ commit: shas[0]!, tag, version, package: pkg, at });
  const calls: string[][] = [];
  const runner = (cmd: string, args: string[], options: { cwd: string; timeout: number; scratch?: string }) => {
    assert.ok(options.timeout > 0); calls.push([cmd, ...args]); wrap(cmd, args, options);
    // Everything the preparation step does is real — clone, checkout, rev-parse, status, npm ci, git.
    if (cmd === "git" || cmd === "npm") return git(cmd, args, options);
    if (cmd === "node" && args[0] === "scripts/build-database-explorer.mjs") return { status: buildExit, stdout: "" };
    if (cmd === "node" && args.includes("--test")) return { status: 0, stdout: "# tests 1\n# pass 1\n# fail 0\n# skipped 0" };
    if (cmd === "node" && args[0] === "scripts/verify.mjs") return { status: 1, stderr: "verify not run" };
    assert.fail(`unexpected ${cmd}`);
  };
  const p = (step: string, r = record, extra = {}) => prove({ record: r, step, runner, env, at, inputs: { repo, ...extra } });
  return { root, env, repo, record, calls, p };
}

test("suite preparation uses a shared clone at the commit: HEAD matches, the tree is clean, no worktree in the source", async t => {
  // `prove` deletes its scratch tree when it returns, so the tree is observed in the one moment it
  // exists: the preparation's own `rev-parse HEAD`, which runs after the checkout and before the suite.
  let tree = "", head = "", porcelain = "";
  const f = repoTrees(t, (cmd, args) => {
    if (cmd !== "git" || args[0] !== "-C" || args[2] !== "rev-parse" || tree) return;
    tree = args[1];
    const look = (...a: string[]) => makeRunner(f.env)("git", ["-C", tree, ...a], { cwd: f.root, timeout: 10_000 }).stdout.trim();
    head = look("rev-parse", "HEAD"); porcelain = look("status", "--porcelain");
  });
  const proofs = (await f.p("package", f.record, { suites: true, tgz: undefined })).proofs;
  // tgz skipped; the unit suites could not `npm ci` on a fixture with no lock — the point here is
  // the tree they were handed, not their TAP.
  assert.deepEqual(proofs.map(p => p.status), ["skipped", "fail", "fail", "fail"]);
  const clone = f.calls.find(c => c.includes("clone"))!;
  assert.deepEqual(clone.slice(0, 5), ["git", "clone", "--quiet", "--shared", "--no-checkout"]);
  assert.equal(clone.at(-1), tree, "the clone lands in the scratch tree");
  assert.ok(f.calls.some(c => c[0] === "git" && c[1] === "-C" && c[2] === tree && c.slice(3).join(" ") === `checkout --quiet --detach ${f.record.repo.commit}`), "a detached checkout of the proven commit");
  assert.ok(!f.calls.some(c => c.includes("archive") || c.includes("worktree")), "no git archive, no worktree add");
  assert.ok(!existsSync(join(f.repo, ".git", "worktrees")), "the source repo registers no worktree");
  // The clone's own install runs no lifecycle script: a release proof never executes the tree's code.
  // (One call, not two: the fixture has no lock, so the root `npm ci` fails and the view's never
  // runs — the flag is what this asserts, not the count.)
  const installs = f.calls.filter(c => c[0] === "npm" && c[1] === "ci");
  assert.ok(installs.length >= 1);
  assert.ok(installs.every(c => c.includes("--ignore-scripts")), "every npm ci keeps --ignore-scripts");
  // The tree is a real checkout of the proven commit, and it is clean.
  assert.equal(head, f.record.repo.commit);
  assert.equal(porcelain, "");
  // The source sits on a later commit: the detach landed on the proven one, not on whatever was new.
  assert.notEqual(makeRunner(f.env)("git", ["-C", f.repo, "rev-parse", "HEAD"], { cwd: f.root, timeout: 10_000 }).stdout.trim(), f.record.repo.commit);
});

test("the suites run where the tree keeps them: the root's tests at the root, the view's in herdview_v2 behind its loader, the verify runner from herdview_v2", async t => {
  // Until 2026-12-21 they looked in `herdview/`, which left the tree the day before: `npm ci` in a directory
  // that was gone made every suite proof `fail`, and no release could be approved.
  const f = fixture(t);
  const seen: { cmd: string; args: string[]; cwd: string }[] = [];
  onCall = (cmd, args, options) => { seen.push({ cmd, args, cwd: options.cwd }); };
  t.after(() => { onCall = null; });
  const { proofs } = await f.p("package", f.record, { suites: true, tgz: undefined });
  assert.deepEqual(proofs.map(p => [p.source.kind === "suite" ? p.source.ref : p.source.kind, p.status]),
    [["tarball", "skipped"], ["root-unit", "pass"], ["herdview-unit", "pass"], ["verify-full", "pass"]]);
  const tree = seen.find(c => c.cmd === "git" && c.args[0] === "clone")!.args.at(-1)!;
  const where = (cwd: string) => (cwd === tree ? "." : cwd.slice(tree.length + 1));
  const scratch = dirname(tree);
  const line = (c: { cmd: string; args: string[]; cwd: string }) => `${c.cmd} ${c.args.map(a => (a.startsWith(tree) ? `<tree>${a.slice(tree.length)}` : a.startsWith(scratch) ? `<scratch>${a.slice(scratch.length)}` : a)).join(" ")} @ ${where(c.cwd)}`;
  assert.deepEqual(seen.filter(c => c.cmd === "npm" || (c.cmd === "node" && !c.args.includes("--version"))).map(line), [
    "npm ci --ignore-scripts --no-audit --no-fund @ .",
    "npm ci --ignore-scripts --no-audit --no-fund @ herdview_v2",
    "node scripts/codegen-tavrix.mjs @ herdview_v2",
    "node --test --test-reporter=tap test/*.test.ts @ .",
    "node --import ./test/loader/register.mjs --test --test-reporter=tap test/*.test.ts @ herdview_v2",
    "node scripts/verify.mjs --out <scratch>/verify @ herdview_v2",
  ]);
  assert.ok(!seen.some(c => c.cwd.split("/").includes("herdview")), "nothing runs in herdview/ any more");
});

test("suite preparation refuses a commit the clone cannot stand on, without running the suite", async t => {
  const f = repoTrees(t);
  const stranger = newRecord({ commit: "0".repeat(40), tag, version, package: pkg, at });
  const proof = (await f.p("package", stranger, { suites: true, tgz: undefined })).proofs[1];
  assert.equal(proof.status, "fail");
  assert.match(proof.note ?? "", /checkout/);
  assert.equal(proof.facts.checkout, "shared-clone");
  assert.ok(!f.calls.some(c => c.includes("--test")), "nothing ran against the wrong tree");
});

test("a dirty clone tree is refused before the suite runs", async t => {
  // A prepare that leaves the checkout at the right commit but carrying a change: the tree is not
  // what the commit says, so the run would prove another thing. The checkout is dirtied right after
  // it lands — the one seam, since `git checkout` itself always lands clean.
  const f = repoTrees(t, (cmd, args) => {
    if (cmd === "git" && args.includes("checkout")) writeFileSync(join(args[1], "untracked.txt"), "stray");
  });
  const proof = (await f.p("package", f.record, { suites: true, tgz: undefined })).proofs[1];
  assert.equal(proof.status, "fail");
  assert.match(proof.note ?? "", /sạch/);
  assert.ok(!f.calls.some(c => c.includes("--test")), "a dirty tree never reaches the suite");
});

test("a tree that ships the Database Explorer engine builds it in the clone before the suites; a failed build is the proof's reason", async t => {
  // `windows-cli`'s staged-release test reads dist/database-explorer/<platform>-<arch>/herdr-db from the tree, and
  // the engine is built, never tracked (0.23.5, 2026-12-23): without this step every clean clone was red there.
  // The build runs at the clone's root, for this machine only — never with --release, the six platforms are the
  // release builder's — before the installs, and only where the tree knows the build (older commits; the fixture
  // repos of the other tests here).
  let builds: { cwd: string; args: string[] }[] = [];
  const f = repoTrees(t, (cmd, args, options) => {
    if (cmd === "node" && args[0] === "scripts/build-database-explorer.mjs") builds.push({ cwd: options.cwd, args });
  });
  const older = (await f.p("package", f.record, { suites: true, tgz: undefined })).proofs[1];
  assert.equal(builds.length, 0, "no build script in the tree, no build");
  assert.equal(older.status, "fail", "the fixture's suites still fail on their own npm ci");
  // The same repo, one commit later, carrying the build: a second commit so the proven commit is the one with it.
  const repo = f.repo;
  const git = makeRunner({ PATH: process.env.PATH, HOME: repo, XDG_STATE_HOME: join(repo, "state"), LANG: "C.UTF-8" });
  const run = (...args: string[]) => { const r = git("git", args, { cwd: repo, timeout: 10_000 }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  run("checkout", "-q", f.record.repo.commit);
  mkdirSync(join(repo, "scripts"));
  writeFileSync(join(repo, "scripts", "build-database-explorer.mjs"), "// built by the runner\n");
  run("add", "-A");
  run("-c", "user.name=Fixture", "-c", "user.email=fixture@example.net", "commit", "-qm", "engine");
  const built = newRecord({ commit: run("rev-parse", "HEAD"), tag: "v-engine", version, package: pkg, at });
  const g = repoTrees(t, (cmd, args, options) => {
    if (cmd === "node" && args[0] === "scripts/build-database-explorer.mjs") builds.push({ cwd: options.cwd, args });
  });
  const second = await g.p("package", built, { suites: true, tgz: undefined, repo });
  const treeOfG = g.calls.find(c => c[0] === "git" && c[1] === "clone")?.at(-1) as string;
  assert.deepEqual(builds.map(b => [b.cwd, ...b.args]), [[treeOfG, "scripts/build-database-explorer.mjs"]], "the engine is built once, in the shared clone's root, for this machine");
  const firstInstall = second.proofs[1].facts ? g.calls.findIndex(c => c[0] === "npm" && c[1] === "ci") : -1;
  const theBuild = g.calls.findIndex(c => c[0] === "node" && c[1] === "scripts/build-database-explorer.mjs");
  assert.ok(theBuild >= 0 && theBuild < firstInstall, "the build comes before the installs: it needs Go, not node_modules");
  assert.equal(second.proofs[1].status, "fail", "the fixture's own gap (no lock) still stops its suites");
  assert.doesNotMatch(second.proofs[1].note ?? "", /herdr-db/, "the build is not what stopped them");
  // A build that fails is named: the release is not proven on a tree that could not build what it ships.
  const h = repoTrees(t, () => {}, 1);
  const failed = (await h.p("package", built, { suites: true, tgz: undefined, repo })).proofs[1];
  assert.equal(failed.status, "fail");
  assert.match(failed.note ?? "", /herdr-db/);
  assert.ok(!h.calls.some(c => c[0] === "npm" && c[1] === "ci"), "a failed build stops before the installs");
});

test("deployment requires owner and matching realpath; store only digests or basenames", async t => {
  const f = fixture(t);
  const pending = await f.p("deploy");
  assert.equal(pending.proofs[0].status, "pending");
  assert.match(pending.proofs[0].note ?? "", /ownerApproval/);
  assert.equal(pending.record.deploys[0].ownerApproval, null);
  assert.equal(pending.proofs[0].facts.WorkingDirectory, "pin");
  assert.match(String(pending.proofs[0].facts.pinSha256), /^[a-f0-9]{64}$/);
  const approved = { ...pending.record, steps: [...pending.record.steps, receipt("deploy", "pass", "owner", "local", { by: "fixture" })] };
  assert.equal((await f.p("deploy", approved)).proofs[0].status, "pass");
  const other = join(f.root, "other", "pin"); mkdirSync(other, { recursive: true }); f.cwd(other);
  assert.equal((await f.p("deploy", approved)).proofs[0].status, "fail");
});

test("loopback: Host, same-sized changed bytes, missing and exact healthz", async t => {
  const f = fixture(t);
  let page = "fixture index", health = "ok", status = 200;
  const server = createServer((req, res) => {
    if (req.headers.host !== f.inputs.host) { res.writeHead(400).end(); return; }
    if (req.url === "/healthz") res.end(health);
    else if (req.url === "/index.html") res.writeHead(status).end(page);
    else res.writeHead(404).end();
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const port = (server.address() as { port: number }).port;
  const probe = async () => (await f.p("probe", f.record, { port, unit: undefined })).proofs[0];
  assert.equal((await probe()).status, "pass");
  page = "mixture index";
  const bad = await probe(); assert.equal(bad.status, "fail"); assert.equal(bad.facts.mismatched, 1);
  status = 404; assert.equal((await probe()).facts.missing, 1);
  status = 200; page = "fixture index"; health = "ok\n";
  assert.equal((await probe()).status, "fail");
  assert.equal(f.calls.length, 0);
});

test("serving requires owner, suites and a bound passing probe after deployment", t => {
  const { record } = fixture(t), deployId = "local@42";
  const deploy: DeployRecord = { deployId, environment: "local", unit: "herdgate.service", at: before, probe: "pass", facts: {}, rollbackOf: null, ownerApproval: { at: before, by: "owner", note: "approved" } };
  const steps = [receipt("bump"), receipt("tag"), receipt("package", "pass", "tarball"), receipt("registry"),
    ...["root-unit", "herdview-unit", "verify-full"].map(s => receipt("package", "pass", "suite", s))];
  const view = (probe: ReturnType<typeof receipt>, d: DeployRecord = deploy, prefix = steps) => serving({ ...record, steps: [...prefix, probe], deploys: [d] }).serving;
  assert.equal(view(receipt("probe", "pass", "http", "gate.example.net", { deployId })), true);
  assert.equal(view(receipt("probe", "pass", "http", "gate.example.net", { deployId }, before)), false);
  assert.equal(view(receipt("probe", "pass", "http", "gate.example.net", { deployId: "other@42" })), false);
  assert.equal(view(receipt("probe", "pass", "http", "gate.example.net", { deployId }), { ...deploy, ownerApproval: null }), false);
  assert.equal(view(receipt("probe", "pass", "http", "gate.example.net", { deployId }), deploy, steps.slice(0, -1)), false);
});

test("CLI record, prove, approve, show and list; all four exit codes", async t => {
  const f = fixture(t), out: string[] = [], err: string[] = [];
  const io = { log: (s: string) => out.push(s), error: (s: string) => err.push(s) };
  const cli = (...args: string[]) => run(args, f.env, io, f.runner);
  const args = ["record", "--repo", f.inputs.repo, "--tag", tag, "--version", version, "--json"];
  const id = f.record.releaseId;
  assert.equal(await cli(...args), 3);
  assert.equal(JSON.parse(out.at(-1)!).steps.find((p: { source: { kind: string }; status: string }) => p.source.kind === "tarball").status, "skipped");
  assert.equal(await cli(...args), 3);
  assert.equal(read(id, { env: f.env }).steps.length, 18);
  assert.equal(await cli("prove", "tag", id, "--repo", f.inputs.repo), 0);
  f.registry("E403"); assert.equal(await cli("prove", "registry", id), 1);
  assert.equal(await cli("prove", "probe", id, "--host", "invalid/host"), 2);
  assert.equal(await cli("list", "--unknown", "x"), 2);
  // The record is red here (registry E403, package skipped): `approve` refuses and leaves it alone.
  const beforeApprove = readFileSync(recordFile(id, f.env), "utf8");
  assert.equal(await cli("approve", id, "--environment", "local", "--note", "approved"), 2);
  assert.match(err.at(-1)!, /registry: fail/);
  assert.equal(readFileSync(recordFile(id, f.env), "utf8"), beforeApprove);
  assert.equal(await cli("show", id, "--json"), 1);
  assert.equal(JSON.parse(out.at(-1)!).releaseId, id);
  assert.equal(await cli("list", "--json"), 0);
  assert.equal(JSON.parse(out.at(-1)!).records.length, 1);
  // A failure that is not bad input still says what went wrong: an unwritable store names its errno.
  chmodSync(recordsDir(f.env), 0o500);
  try {
    assert.equal(await cli("prove", "tag", id, "--repo", f.inputs.repo), 1);
    assert.match(err.at(-1)!, /EACCES/, err.at(-1)!);
  } finally { chmodSync(recordsDir(f.env), 0o700); }
  const bin = process.env.RELEASE_PROOF_TEST_BIN || join(import.meta.dirname, "../bin/herdgate.mjs");
  const real = spawnSync(process.execPath, [bin, "release", "list", "--json"], { env: f.env, timeout: 5000, encoding: "utf8" });
  assert.equal(real.status, 0, real.stderr);
  assert.equal(JSON.parse(real.stdout).records[0].releaseId, id);
});

test("every file a collector reads is bounded: an oversized file, a directory, a symlink or a missing one is refused", t => {
  const root = mkdtempSync(join(tmpdir(), "release-proof-bounded-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, "blob");
  writeFileSync(file, "0123456789abcdef");
  assert.equal(boundedFile(file, 16).length, 16, "exactly at the cap is read");
  assert.throws(() => boundedFile(file, 15), /bounded/, "one byte over the cap is not");
  mkdirSync(join(root, "dir"));
  assert.throws(() => boundedFile(join(root, "dir"), 16), /bounded/);
  symlinkSync(file, join(root, "link"));
  assert.throws(() => boundedFile(join(root, "link"), 16), /ELOOP/, "a symlink is not followed");
  assert.throws(() => boundedFile(join(root, "missing"), 16));
});

test("the runner hands a collector a clean environment: the publisher's variables never reach a command", t => {
  const scratch = mkdtempSync(join(tmpdir(), "release-proof-env-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const runner = makeRunner({ PATH: process.env.PATH, HOME: "/home/fixture", LANG: "C.UTF-8", HERDGATE_TOKEN: "must-not-leak", NPM_TOKEN: "must-not-leak",
    DBUS_SESSION_BUS_ADDRESS: "unix:path=/must-not-leak", npm_config_registry: "https://must-not-leak.example" });
  const listed = runner(process.execPath, ["-e", "console.log(JSON.stringify(Object.keys(process.env).sort()))"], { cwd: scratch, timeout: 10_000, scratch });
  assert.equal(listed.status, 0, listed.stderr);
  // PATH/HOME/LANG plus the scratch's own npm cache/config and TMPDIR — nothing of the pane or publisher.
  assert.deepEqual(JSON.parse(listed.stdout.trim()).filter((k: string) => !k.startsWith("npm_config_") && k !== "TMPDIR"), ["HOME", "LANG", "PATH"]);
  const other = runner("sh", ["-c", 'echo "${XDG_RUNTIME_DIR:-none}"'], { cwd: scratch, timeout: 10_000 });
  assert.equal(other.stdout.trim(), "none", "only systemctl is told where the user manager listens");
});

test("a command that hangs dies at its deadline; one that floods is cut at the buffer cap", () => {
  const runner = makeRunner({ PATH: process.env.PATH, HOME: homedir() });
  const started = Date.now();
  const hung = runner(process.execPath, ["-e", "setTimeout(() => {}, 5000)"], { cwd: tmpdir(), timeout: 300 });
  assert.ok(Date.now() - started < 4000, "the deadline ended the wait");
  assert.ok(hung.error || hung.signal === "SIGKILL", `the child was killed, not left running (${hung.signal})`);
  assert.notEqual(hung.status, 0);
  const flood = runner(process.execPath, ["-e", "process.stdout.write('x'.repeat(9 * 1024 * 1024))"], { cwd: tmpdir(), timeout: 20_000 });
  assert.ok(flood.error || flood.status !== 0, "past the 8 MiB cap the runner stops and reports");
});

/** `approve` is the owner's own act, so it may only be recorded on a record that is already green on
 *  the four steps that happen before it, and on suites that all passed. Each case below builds the
 *  record by hand (no CLI, no real state dir) and drives `approve` through `run` with a fixture env. */
function approvable(t: TestContext, steps: ReturnType<typeof receipt>[]) {
  const { env, record, runner } = fixture(t);
  const seeded = { ...record, steps };
  const path = write(seeded, { env });
  const out: string[] = [], err: string[] = [];
  const io = { log: (s: string) => out.push(s), error: (s: string) => err.push(s) };
  const approve = () => run(["approve", record.releaseId, "--environment", "local", "--note", "owner duyệt"], env, io, runner);
  return { env, record, seeded, path, out, err, approve };
}

const green = [receipt("bump"), receipt("tag"), receipt("package", "pass", "tarball"), receipt("registry")];

test("approve writes when the four pre-deploy steps and both suites are green", async t => {
  const f = approvable(t, [...green, receipt("package", "pass", "suite", "root-unit"), receipt("package", "pass", "suite", "herdview-unit")]);
  assert.equal(await f.approve(), 0);
  const saved = read(f.record.releaseId, { env: f.env });
  assert.equal(saved.steps.length, f.seeded.steps.length + 1);
  assert.equal(saved.steps.at(-1)!.source.kind, "owner");
  assert.equal(saved.steps.at(-1)!.status, "pass");
});

test("approve refuses a record whose newest package proof failed, and writes nothing", async t => {
  const f = approvable(t, [...green, receipt("package", "pass", "tarball"), receipt("package", "fail", "tarball"),
    receipt("package", "pass", "suite", "root-unit")]);
  const beforeBytes = readFileSync(f.path, "utf8");
  assert.equal(await f.approve(), 2);
  assert.match(f.err.at(-1)!, /package: fail/);
  assert.equal(readFileSync(f.path, "utf8"), beforeBytes, "a refused approval leaves the record untouched");
});

test("approve refuses a record with no registry step and names it missing", async t => {
  const f = approvable(t, [receipt("bump"), receipt("tag"), receipt("package", "pass", "tarball"),
    receipt("package", "pass", "suite", "verify-full")]);
  const beforeBytes = readFileSync(f.path, "utf8");
  assert.equal(await f.approve(), 2);
  assert.match(f.err.at(-1)!, /registry: missing/);
  assert.equal(readFileSync(f.path, "utf8"), beforeBytes);
});

test("approve refuses when one of the suites failed, and names it", async t => {
  const f = approvable(t, [...green, receipt("package", "pass", "suite", "root-unit"),
    receipt("package", "fail", "suite", "herdview-unit")]);
  const beforeBytes = readFileSync(f.path, "utf8");
  assert.equal(await f.approve(), 2);
  assert.match(f.err.at(-1)!, /suite herdview-unit: fail/);
  assert.doesNotMatch(f.err.at(-1)!, /root-unit/);
  assert.equal(readFileSync(f.path, "utf8"), beforeBytes);
});

test("approve refuses a record that carries no suite proof at all", async t => {
  const f = approvable(t, green);
  const beforeBytes = readFileSync(f.path, "utf8");
  assert.equal(await f.approve(), 2);
  assert.match(f.err.at(-1)!, /suite/i);
  assert.equal(readFileSync(f.path, "utf8"), beforeBytes);
});

test("approve still writes on a record that already carries an approval", async t => {
  const prior = receipt("deploy", "pass", "owner", "local", { by: "fixture", environment: "local" });
  const f = approvable(t, [...green, receipt("package", "pass", "suite", "root-unit"), prior]);
  assert.equal(await f.approve(), 0);
  const saved = read(f.record.releaseId, { env: f.env });
  assert.equal(saved.steps.length, f.seeded.steps.length + 1);
  assert.equal(saved.steps.at(-1)!.source.kind, "owner");
});

test("approve writes when a skipped suite was re-proven with --suites later", async t => {
  // `prove` without `--suites` still appends a `skipped` suite proof, and steps only append: "every
  // suite proof passed" would lock a record out forever. The newest proof per suite name is what counts.
  const pass = receipt("package", "pass", "suite", "root-unit", {}, "2026-12-07T02:00:00.000Z");
  const f = approvable(t, [...green, receipt("package", "skipped", "suite", "root-unit", {}, before), pass]);
  assert.equal(await f.approve(), 0);
  assert.equal(read(f.record.releaseId, { env: f.env }).steps.at(-1)!.source.kind, "owner");
});

test("approve refuses when the newest proof of a suite is skipped, and names it", async t => {
  const f = approvable(t, [...green, receipt("package", "pass", "suite", "verify-full", {}, "2026-12-07T00:00:00.000Z"),
    receipt("package", "skipped", "suite", "verify-full", {}, "2026-12-07T02:00:00.000Z")]);
  const beforeBytes = readFileSync(f.path, "utf8");
  assert.equal(await f.approve(), 2);
  assert.match(f.err.at(-1)!, /suite verify-full: skipped/);
  assert.equal(readFileSync(f.path, "utf8"), beforeBytes);
});
