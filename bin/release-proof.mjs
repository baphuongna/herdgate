// Release evidence, kept on the host that published (O.9 §1–§2, D12). One file per release under
// `~/.local/state/herdgate/release-proof/records/`, readable by the bridge (O9-4) and nothing else.
// Collectors must project evidence into bounded facts, never pass through unit bodies, environment
// variables, credentials, raw logs or paths. The store adds validation as a second line of defense.
//   • `pending` and `skipped` are first-class: a source that is not there yet says so with a reason;
//   • nothing here publishes, deploys, restarts or changes a pin. Steps only read.
import { closeSync, constants, existsSync, fstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { homedir, tmpdir, userInfo } from "node:os";
import { basename, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { get } from "node:http";

export const SCHEMA = "herdgate.release-proof.v1";

// Bound each record without silently truncating its history.
export const MAX_RECORD_BYTES = 256 * 1024;
export const MAX_FACTS = 40;
export const MAX_FACT_VALUE = 240;

export const STEPS = ["bump", "tag", "package", "registry", "deploy", "probe"];
export const STATUSES = ["pass", "fail", "pending", "skipped"];
export const SOURCE_KINDS = ["git", "npm", "tarball", "file", "systemd", "http", "owner", "suite"];

const COMMIT = /^[0-9a-f]{40}$/;
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const RELEASE_ID = /^rel_[0-9a-f]{7}_\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
// Environment, unit and host are the three names that end up in a DeployRecord and in an HTTP
// request header; each has one narrow shape so a value from the command line cannot become a path.
const ENVIRONMENT = /^[a-z0-9][a-z0-9-]{0,31}$/;
const UNIT = /^[A-Za-z0-9][A-Za-z0-9@._-]{0,127}\.service$/;
const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const TAG = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/;
const PACKAGE = /^(?:@[a-z0-9][a-z0-9._-]{0,63}\/)?[a-z0-9][a-z0-9._-]{0,63}$/;
const isIsoDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) && !Number.isNaN(Date.parse(value));

export class InputError extends Error {}
const fail = (message) => { throw new InputError(message); };

export const isCommit = (v) => typeof v === "string" && COMMIT.test(v);
export const isVersion = (v) => typeof v === "string" && VERSION.test(v);
export const isReleaseId = (v) => typeof v === "string" && RELEASE_ID.test(v);
export const isEnvironment = (v) => typeof v === "string" && ENVIRONMENT.test(v);
export const isUnit = (v) => typeof v === "string" && UNIT.test(v);
export const isHost = (v) => typeof v === "string" && HOST.test(v);
export const isTag = (v) => typeof v === "string" && TAG.test(v);
export const isPackage = (v) => typeof v === "string" && PACKAGE.test(v);

/** `rel_<commit 7>_<version>`: the same SHA deployed twice is one file with two `deploys[]` entries. */
export function releaseId(commit, version) {
  if (!isCommit(commit)) fail("commit must be 40 lowercase hex characters");
  if (!isVersion(version)) fail("version must be MAJOR.MINOR.PATCH");
  return `rel_${commit.slice(0, 7)}_${version}`;
}

/**
 * The host's own state directory, the rule `herdview_v2/server/device-store.ts` keeps for the
 * bridges: `XDG_STATE_HOME` (or the platform default) + `herdgate/release-proof`.
 */
export function stateDir(env = process.env, platform = process.platform, home = homedir()) {
  const base = platform === "win32" ? env.LOCALAPPDATA || join(home, "AppData", "Local")
    : platform === "darwin" ? join(home, "Library", "Application Support")
    : env.XDG_STATE_HOME || join(home, ".local", "state");
  return resolve(base, "herdgate", "release-proof");
}

export const recordsDir = (env = process.env, platform = process.platform, home = homedir()) => join(stateDir(env, platform, home), "records");
export function recordFile(id, env, platform, home) {
  if (!isReleaseId(id)) fail("releaseId must look like rel_<commit 7>_<version>");
  return join(recordsDir(env, platform, home), `${id}.json`);
}

// A value a record may keep: no path, no secret, no multi-line blob. These are stop rules, not
// filters — `store` refuses the record rather than write a shortened value it cannot vouch for.
const SECRET = /\b(?:token|bearer|password|secret|api[-_]?key|npm_[A-Za-z0-9]{16,})\b/i;
const ABSOLUTE = /(?:^|[\s"'(=,])(?:\/\S|[A-Za-z]:[/\\]|\\\\)/;
const SHA512_BASE64 = /^(?:sha512-)?[A-Za-z0-9+/]{86}==$/;

/** Text that may sit in `expected`, `observed`, a `note` or a fact value. */
export function assertText(where, value, max = MAX_FACT_VALUE) {
  if (typeof value !== "string") fail(`${where} must be a string`);
  if (value.length > max) fail(`${where} is longer than ${max} characters`);
  if (/[\u0000-\u0008\u000a-\u001f\u007f]/.test(value)) fail(`${where} carries a control character or a newline`);
  if (SECRET.test(value)) fail(`${where} would carry a secret (token/bearer/password/api key)`);
  if (ABSOLUTE.test(value) && !SHA512_BASE64.test(value)) fail(`${where} would carry an absolute path; keep a basename`);
  return value;
}

const nullableText = (where, value, max) => value === null ? null : assertText(where, value, max);

/** `facts` is a flat map of printable scalars: 40 keys at most, values short and path-free. */
export function assertFacts(where, facts) {
  if (facts === undefined || facts === null) return {};
  if (typeof facts !== "object" || Array.isArray(facts)) fail(`${where} must be an object`);
  const keys = Object.keys(facts);
  if (keys.length > MAX_FACTS) fail(`${where} has ${keys.length} keys; ${MAX_FACTS} at most`);
  const out = {};
  for (const key of keys) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key) || SECRET.test(key)) fail(`${where}: invalid fact key`);
    const value = facts[key];
    if (value === null || typeof value === "boolean" || typeof value === "number") {
      if (typeof value === "number" && !Number.isFinite(value)) fail(`${where}.${key} is not finite`);
      out[key] = value;
      continue;
    }
    out[key] = assertText(`${where}.${key}`, value);
  }
  return out;
}

/** A `StepProof`: what was compared, where it came from, how long it took, and what it concluded. */
export function assertStepProof(step) {
  if (!step || typeof step !== "object") fail("a StepProof must be an object");
  if (!STEPS.includes(step.step)) fail(`step must be one of ${STEPS.join(", ")}`);
  const where = `step ${step.step}`;
  if (!STATUSES.includes(step.status)) fail(`${where}: status must be one of ${STATUSES.join(", ")}`);
  if (!isIsoDate(step.at)) fail(`${where}: at must be an ISO 8601 timestamp`);
  if (typeof step.durationMs !== "number" || !Number.isFinite(step.durationMs) || step.durationMs < 0) fail(`${where}: durationMs must be a non-negative number`);
  const source = step.source;
  if (!source || typeof source !== "object" || !SOURCE_KINDS.includes(source.kind)) fail(`${where}: source.kind must be one of ${SOURCE_KINDS.join(", ")}`);
  const ref = source.ref;
  if (typeof ref !== "string" || ref.length === 0 || ref.length > 200) fail(`${where}: source.ref must be a string of 1–200 characters`);
  assertText(`${where}: source.ref`, ref, 200);
  const note = nullableText(`${where}: note`, step.note ?? null, 200);
  // A `skipped` or `pending` step that does not say why is a hole, not evidence. This is the one
  // rule the UI leans on ("chưa có nguồn"): the reason is what the reader is shown.
  if ((step.status === "skipped" || step.status === "pending") && !note) fail(`${where}: ${step.status} needs a note saying why`);
  return {
    step: step.step,
    status: step.status,
    at: step.at,
    durationMs: Math.round(step.durationMs),
    expected: nullableText(`${where}: expected`, step.expected ?? null, 200),
    observed: nullableText(`${where}: observed`, step.observed ?? null, 200),
    source: { kind: source.kind, ref },
    note,
    facts: assertFacts(`${where}: facts`, step.facts),
  };
}

/** A `DeployRecord`: one restart of one unit, with the approval that allowed it and its probe. */
export function assertDeployRecord(deploy) {
  if (!deploy || typeof deploy !== "object") fail("a DeployRecord must be an object");
  if (!isEnvironment(deploy.environment)) fail("deploy.environment must be a lowercase environment name");
  const where = `deploy ${deploy.environment}`;
  if (!isUnit(deploy.unit)) fail(`${where}: unit must be a systemd unit name`);
  if (!isIsoDate(deploy.at)) fail(`${where}: at must be an ISO 8601 timestamp`);
  if (typeof deploy.deployId !== "string" || !/^[a-z0-9][a-z0-9-]{0,31}@\d+$/.test(deploy.deployId)) fail(`${where}: deployId must be <environment>@<MainPID>`);
  if (!deploy.deployId.startsWith(`${deploy.environment}@`)) fail(`${where}: deployId must start with the environment name`);
  const approval = deploy.ownerApproval;
  if (approval !== null && approval !== undefined) {
    if (typeof approval !== "object") fail(`${where}: ownerApproval must be null or an object`);
    if (typeof approval.by !== "string" || !approval.by) fail(`${where}: ownerApproval.by is required`);
    assertText(`${where}: ownerApproval.by`, approval.by, 64);
    if (!isIsoDate(approval.at)) fail(`${where}: ownerApproval.at must be an ISO 8601 timestamp`);
    assertText(`${where}: ownerApproval.note`, approval.note, 400);
  }
  if (deploy.rollbackOf !== null && deploy.rollbackOf !== undefined && !isReleaseId(deploy.rollbackOf)) fail(`${where}: rollbackOf must be a releaseId or null`);
  if (!["pass", "fail", "pending"].includes(deploy.probe)) fail(`${where}: probe must be pass, fail or pending`);
  return {
    deployId: deploy.deployId,
    environment: deploy.environment,
    at: deploy.at,
    unit: deploy.unit,
    facts: assertFacts(`${where}: facts`, deploy.facts),
    ownerApproval: approval === null || approval === undefined ? null : { by: approval.by, at: approval.at, note: approval.note },
    rollbackOf: deploy.rollbackOf ?? null,
    probe: deploy.probe,
  };
}

/** Remote URL only: no local path, SCP user prefix, userinfo, query or fragment. */
export function assertOrigin(origin) {
  if (origin === null || origin === undefined) return null;
  assertText("repo.origin", origin, 200);
  if (!/^(?:https?|ssh|git):\/\/[^/]+(?:\/.*)?$/.test(origin) || /[\s?#\\]/.test(origin)) fail("repo.origin must be a remote URL without query or fragment");
  let url;
  try { url = new URL(origin); } catch { fail("repo.origin must be a remote URL"); }
  if (!url.hostname || url.username || url.password) fail("repo.origin must carry no credentials");
  return origin;
}

/** A whole `ReleaseRecord`. Steps and deploys keep their history: a second proof is appended. */
export function assertRecord(record) {
  if (!record || typeof record !== "object") fail("a ReleaseRecord must be an object");
  if (record.schema !== SCHEMA) fail(`schema must be ${SCHEMA}`);
  if (!isReleaseId(record.releaseId)) fail("releaseId must be rel_<commit 7>_<version>");
  const repo = record.repo;
  if (!repo || typeof repo !== "object") fail("repo is required");
  const commit = repo.commit;
  if (!isCommit(commit)) fail("repo.commit must be 40 lowercase hex characters");
  const version = repo.version;
  if (!isVersion(version)) fail("repo.version must be MAJOR.MINOR.PATCH");
  if (record.releaseId !== releaseId(commit, version)) fail(`releaseId ${record.releaseId} does not match ${releaseId(commit, version)}`);
  if (!isPackage(repo.package)) fail("repo.package must be an npm package name");
  if (!isTag(repo.tag)) fail("repo.tag must be a Git tag name");
  if (!isIsoDate(record.firstRecordedAt)) fail("firstRecordedAt must be an ISO 8601 timestamp");
  if (!isIsoDate(record.updatedAt)) fail("updatedAt must be an ISO 8601 timestamp");
  if (!Array.isArray(record.steps)) fail("steps must be an array");
  if (!Array.isArray(record.deploys)) fail("deploys must be an array");
  return {
    schema: SCHEMA,
    releaseId: record.releaseId,
    repo: {
      origin: assertOrigin(repo.origin),
      commit,
      tag: repo.tag,
      package: repo.package,
      version,
    },
    firstRecordedAt: record.firstRecordedAt,
    updatedAt: record.updatedAt,
    steps: record.steps.map(assertStepProof),
    deploys: record.deploys.map(assertDeployRecord),
  };
}

export function newRecord({ origin, commit, tag, package: name, version, at }) {
  if (!at || !isIsoDate(at)) fail("a new record needs an ISO 8601 `at`");
  return assertRecord({
    schema: SCHEMA,
    releaseId: releaseId(commit, version),
    repo: { origin: origin ?? null, commit, tag, package: name, version },
    firstRecordedAt: at,
    updatedAt: at,
    steps: [],
    deploys: [],
  });
}

/**
 * The last step of a kind. History stays in `steps[]`; a reader asking "what does this record say
 * about deploy" gets the newest one, never a merge of the two.
 */
export const latestStep = (record, step) => {
  for (let i = record.steps.length - 1; i >= 0; i--) if (record.steps[i].step === step) return record.steps[i];
  return null;
};

// ── the store ───────────────────────────────────────────────────────────────────────────────────

const O_NOFOLLOW = constants.O_NOFOLLOW ?? 0;

/**
 * One record, read behind the same limits the writer keeps: a symlink, a directory or anything
 * larger than a record was never written by `store`, so it is not read as one.
 */
export function read(id, options = {}) {
  if (!isReleaseId(id)) fail("releaseId must look like rel_<commit 7>_<version>");
  const file = recordFile(id, options.env, options.platform, options.home);
  let fd;
  try {
    fd = openSync(file, constants.O_RDONLY | O_NOFOLLOW | (constants.O_NONBLOCK ?? 0));
    const stat = fstatSync(fd);
    if (!stat.isFile()) fail(`${id}: not a regular file`);
    if (stat.size > MAX_RECORD_BYTES) fail(`${id}: larger than ${MAX_RECORD_BYTES} bytes`);
    let parsed;
    try { parsed = JSON.parse(readFileSync(fd, "utf8")); } catch { fail(`${id}: cannot read record JSON`); }
    const record = assertRecord(parsed);
    if (record.releaseId !== id) fail(`${id}: record identity does not match filename`);
    return record;
  } catch (error) {
    if (error instanceof InputError) throw error;
    if (error.code === "ENOENT") return null;
    if (error.code === "ELOOP") fail(`${id}: refusing to follow a symlink`);
    fail(`${id}: ${error.message}`);
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/**
 * Write one record atomically: a temporary file in the same directory, `wx` at 0600, then a rename,
 * so a reader either sees the previous record or this one — never half of either (`report.mjs:36–55`).
 */
export function write(record, options = {}) {
  const checked = assertRecord(record);
  const text = `${JSON.stringify(checked, null, 2)}\n`;
  if (Buffer.byteLength(text) > MAX_RECORD_BYTES) fail(`${checked.releaseId}: the record would be ${Buffer.byteLength(text)} bytes; ${MAX_RECORD_BYTES} at most`);
  const dir = recordsDir(options.env, options.platform, options.home);
  const file = join(dir, `${checked.releaseId}.json`);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, text, { flag: "wx", mode: 0o600, flush: true });
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
  return file;
}

/** Add proofs to a record, appending: an earlier run's evidence is never replaced by a later one. */
export function append(id, { steps = [], deploys = [], at }, options = {}) {
  if (!isIsoDate(at)) fail("append needs an ISO 8601 `at`");
  const existing = read(id, options);
  if (!existing) fail(`${id}: no record here (run \`release record\` first)`);
  const record = {
    ...existing,
    updatedAt: at,
    steps: [...existing.steps, ...steps.map(assertStepProof)],
    deploys: [...existing.deploys, ...deploys.map(assertDeployRecord)],
  };
  return { record, file: write(record, options) };
}

/**
 * The index, newest `updatedAt` first. The ISO cursor is exclusive. A page includes the entire
 * boundary timestamp (even if this exceeds the requested limit), so ties aren't lost.
 */
export function list({ cursor = null, limit = 20 } = {}, options = {}) {
  if (cursor !== null && !isIsoDate(cursor)) fail("cursor must be an ISO 8601 timestamp");
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) fail("limit must be an integer of 1–200");
  const dir = recordsDir(options.env, options.platform, options.home);
  let names;
  try {
    names = readdirSync(dir);
  } catch (error) {
    if (error.code === "ENOENT") return { records: [], nextCursor: null };
    throw error;
  }
  const records = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const id = name.slice(0, -5);
    if (!isReleaseId(id)) continue; // a temporary file or a stray name is not an index entry
    const record = read(id, options);
    if (record) records.push(record);
  }
  const stamp = (record) => Date.parse(record.updatedAt);
  records.sort((a, b) => stamp(b) - stamp(a) || a.releaseId.localeCompare(b.releaseId));
  const older = cursor === null ? records : records.filter((record) => stamp(record) < Date.parse(cursor));
  let end = Math.min(limit, older.length);
  while (end < older.length && stamp(older[end]) === stamp(older[end - 1])) end++;
  return { records: older.slice(0, end), nextCursor: older.length > end ? older[end - 1].updatedAt : null };
}

/** Show the stored evidence, without inferring whether this release is currently serving. */
export const show = read;

/**
 * The §2 sentence, as code: a record is "serving, checked" only when steps 1–4 pass, a deploy carries
 * the owner's approval, and a probe passed *after* that deploy started. Nothing here widens that:
 * a later failed probe leaves the earlier deploy unchecked rather than undoing its history.
 */
export function serving(record) {
  if (!record) return { serving: false, why: "chưa có bản ghi" };
  const missing = ["bump", "tag", "registry"].filter((step) => latestStep(record, step)?.status !== "pass");
  if (artifact(record)?.status !== "pass" || SUITES.some(s => record.steps.findLast(p => p.source.kind === "suite" && p.source.ref === s && p.status !== "skipped")?.status !== "pass")) missing.push("package");
  if (missing.length) return { serving: false, why: `chưa đạt: ${missing.join(", ")}` };
  for (const deploy of [...record.deploys].reverse()) {
    if (!deploy.ownerApproval || deploy.probe !== "pass") continue;
    const proof = record.steps.findLast(p => p.step === "probe" && p.facts.deployId === deploy.deployId && Date.parse(p.at) > Date.parse(deploy.at));
    if (proof?.status === "pass") return { serving: true, deploy, probe: proof };
  }
  return { serving: false, why: "chưa có deploy được owner duyệt và probe đạt sau đó" };
}

// Pure projection; collectors supply bounded evidence instead of passing through command output.
export function evaluateStep(step, { at, durationMs = 0, source, expected = null, observed = null,
  matches = expected !== null && expected === observed, status = matches ? "pass" : "fail", note = null, facts = {} }) {
  return assertStepProof({ step, at, durationMs, source, expected, observed, status, note, facts });
}

export function normalizeOrigin(raw) {
  const scp = /^[-\w.]+@([\w.-]+):([\w./-]+)$/.exec(raw ?? "");
  try {
    const url = new URL(scp ? `https://${scp[1]}/${scp[2]}` : raw);
    url.username = url.password = url.search = url.hash = "";
    return assertOrigin(url.href);
  } catch { return null; } // No defensible remote mapping (e.g. local filesystem remote).
}

export function makeRunner(env = process.env) {
  const clean = { PATH: env.PATH || "/usr/bin:/bin", HOME: env.HOME || homedir(), LANG: "C.UTF-8" };
  return (cmd, args, { cwd, timeout, scratch }) => {
    // npm refuses `--userconfig=/dev/null` beside `--globalconfig=/dev/null` (it reads them as one
    // config loaded twice). A scratch npmrc of its own keeps the pane's registry auth out of the run.
    let npmrc;
    if (scratch) {
      npmrc = join(scratch, "npmrc");
      try { writeFileSync(npmrc, "audit=false\nfund=false\n", { flag: "wx", mode: 0o600 }); } catch { /* the first call in this scratch wrote it */ }
    }
    const runEnv = { ...clean, ...(scratch ? { npm_config_cache: join(scratch, "npm-cache"), npm_config_userconfig: npmrc, TMPDIR: scratch } : {}),
      // env -i cannot reach the user manager on this host. Derive only its local socket;
      // never forward the pane's bus address or publisher environment.
      ...(cmd === "systemctl" && process.getuid ? { XDG_RUNTIME_DIR: `/run/user/${process.getuid()}` } : {}) };
    return spawnSync(cmd, args, { cwd, timeout, encoding: "utf8", maxBuffer: 8 * 1024 * 1024, killSignal: "SIGKILL", windowsHide: true, env: runEnv });
  };
}

const PKG = "@bom0792/herdgate";
const ROOT = resolve(import.meta.dirname, "..");
const SUITES = ["root-unit", "herdview-unit", "verify-full"];
/** The view's package in the tree — Herdview v2, its own lock, not a workspace. `herdview/`, the first view (with the
 *  verify runner at the root), left the tree in 4f563086 (2026-12-20) and the suites kept looking there: `npm ci`
 *  in a directory that was gone, so every suite proof was `fail` and no release could be approved (0.20.0, 0.21.0). */
const VIEW = "herdview_v2";
const SHA1 = /^[a-f0-9]{40}$/;
const INTEGRITY = /^sha512-[A-Za-z0-9+/]{86}==$/;
const PROPS = ["MainPID", "WorkingDirectory", "ActiveEnterTimestamp", "NRestarts", "ControlGroup"];
const ok = (r) => r?.status === 0 && !r.error;
const output = (r) => ok(r) ? String(r.stdout ?? "").trim() : "";
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const sha = (bytes, algorithm = "sha256", encoding = "hex") => createHash(algorithm).update(bytes).digest(encoding);
const safe = (s, max = 200) => { try { return assertText("evidence", s, max); } catch { return null; } };
const count = (n) => Number.isSafeInteger(n) && n >= 0;
const iso = (ms) => new Date(ms).toISOString();
const latest = (record, step, kind) => record.steps.findLast(p => p.step === step && (!kind || p.source.kind === kind));
const artifact = (record) => latest(record, "package", "tarball");
const approval = (record, environment) => record.steps.findLast(p => p.step === "deploy" && p.source.kind === "owner" && p.source.ref === environment);
const procId = (p) => /^[1-9]\d{0,9}$/.test(p ?? "");

/**
 * Why `approve` may not record the owner's word on this record — empty means it may. The approval
 * happens *before* deploy and probe, so those two are never required here; the four steps that come
 * first are, on their newest non-suite proof. Suites are grouped by name and judged on the newest
 * proof of each: a `prove` without `--suites` appends a `skipped` suite proof, and since steps only
 * append, a rule over *every* suite proof would lock a record out after one run without the flag.
 */
export function approveBlockers(record) {
  const reasons = [];
  for (const step of ["bump", "tag", "package", "registry"]) {
    const proof = record.steps.findLast(p => p.step === step && p.source.kind !== "suite");
    if (!proof) reasons.push(`${step}: missing`);
    else if (proof.status !== "pass") reasons.push(`${step}: ${proof.status} (${proof.at})`);
  }
  const names = [...new Set(record.steps.filter(p => p.source.kind === "suite").map(p => p.source.ref))];
  if (!names.length) reasons.push("no suite: chưa có chứng từ suite nào");
  for (const name of names) {
    const proof = record.steps.findLast(p => p.source.kind === "suite" && p.source.ref === name);
    if (proof.status !== "pass") reasons.push(`suite ${name}: ${proof.status}`);
  }
  return reasons;
}

function bump(c) {
  const read = (file) => parse(output(c.cmd("git", ["show", `${c.ref.commit}:${file}`])));
  const manifest = read("package.json"), lock = read("package-lock.json");
  const versions = [manifest?.version, lock?.version, lock?.packages?.[""]?.version].map(v => isVersion(v) ? v : null);
  return { source: { kind: "git", ref: c.ref.commit }, expected: c.ref.version,
    observed: versions.map(v => v ?? "?").join(" / "), matches: versions.every(v => v === c.ref.version) && manifest?.name === c.ref.package,
    facts: { manifest: versions[0], lock: versions[1], lockRoot: versions[2] }, note: versions.includes(null) ? "Thiếu version tại commit." : null };
}

function tag(c) {
  const ref = `refs/tags/${c.ref.tag}`;
  const id = output(c.cmd("git", ["rev-parse", "--verify", `${ref}^{commit}`]));
  const type = output(c.cmd("git", ["cat-file", "-t", ref]));
  return { source: { kind: "git", ref: c.ref.tag }, expected: c.ref.commit, observed: isCommit(id) ? id : null,
    matches: id === c.ref.commit && ["tag", "commit"].includes(type), facts: { annotated: type === "tag" },
    note: id ? null : "Không giải được Git tag." };
}

function tarball(c) {
  const source = { kind: "tarball", ref: safe(basename(c.tgz || "tarball")) || "tarball" };
  if (!c.tgz) return { source, status: "skipped", note: "Không có --tgz." };
  const expected = c.ref.version;
  const bad = (note, facts = {}, observed = null) => ({ source, expected, observed, status: "fail", note, facts });
  let bytes;
  try { bytes = boundedFile(c.tgz, 64 * 1024 * 1024); } catch (e) {
    return e.code === "ENOENT" ? { source, expected, status: "pending", note: "Không tìm thấy tgz." } : bad("Không đọc được tgz trong giới hạn 64 MiB.");
  }
  // Copy exactly the bytes hashed, so a later replacement of --tgz cannot affect installation.
  const blob = join(c.scratch, "artifact.tgz");
  writeFileSync(blob, bytes, { mode: 0o600 });
  const listing = c.cmd("tar", ["-tzf", blob]);
  const manifest = parse(output(c.cmd("tar", ["-xzOf", blob, "package/package.json"])));
  const files = output(listing).split("\n").filter(n => n && !n.endsWith("/")).length;
  const facts = { sha1: sha(bytes, "sha1"), sha256: sha(bytes), sha512: sha(bytes, "sha512", "base64"), files,
    manifestVersion: isVersion(manifest?.version) ? manifest.version : null };
  if (!ok(listing) || !files || manifest?.name !== c.ref.package || manifest?.version !== expected) return bad("Manifest hoặc danh sách tgz không khớp.", facts, facts.manifestVersion);
  const install = join(c.scratch, "install");
  mkdirSync(install);
  const installed = c.cmd("npm", ["install", "--ignore-scripts", "--omit=dev", "--no-audit", "--no-fund", blob], install, 600_000);
  if (!ok(installed)) return bad("Không cài sạch được tgz.", { ...facts, exit: installed?.status ?? null });
  const result = c.cmd("node", [join(install, "node_modules", c.ref.package, "bin", "herdgate.mjs"), "--version"], install);
  const observed = output(result);
  return { source, expected, observed: isVersion(observed) ? observed : null, facts: { ...facts, exit: result?.status ?? null },
    note: observed === expected ? null : "CLI cài từ tgz không in đúng version." };
}

function registry(c) {
  const source = { kind: "npm", ref: `${c.ref.package}@${c.ref.version}` };
  const npm = (args) => c.cmd("npm", ["view", ...args, "--json", "--registry=https://registry.npmjs.org"], c.scratch, 60_000);
  const dist = npm([source.ref, "dist.shasum", "dist.integrity", "dist.tarball"]);
  const error = (r) => {
    const code = /\bE(?:404|401|403)\b/.exec(`${r?.stderr ?? ""}\n${r?.stdout ?? ""}`)?.[0];
    return { source, status: code === "E404" ? "pending" : "fail", note: code === "E404" ? "Chưa lan truyền (E404)." :
      code === "E401" || code === "E403" ? `Lỗi quyền (${code}).` : "npm view không trả chứng từ.", facts: { exit: r?.status ?? null } };
  };
  if (!ok(dist)) return error(dist);
  const data = parse(output(dist));
  const shasum = SHA1.test(data?.["dist.shasum"] ?? "") ? data["dist.shasum"] : null;
  const integrity = INTEGRITY.test(data?.["dist.integrity"] ?? "") ? data["dist.integrity"] : null;
  const tar = data?.["dist.tarball"];
  const tarName = typeof tar === "string" && /^https:\/\/registry\.npmjs\.org\/[\w@./-]+\.tgz$/.test(tar) ? safe(basename(tar)) : null;
  const metadata = npm([c.ref.package, "dist-tags.latest", "time"]);
  const meta = parse(output(metadata));
  const date = meta?.time?.[c.ref.version];
  const facts = { shasum, integrity, tarball: tarName, latest: isVersion(meta?.["dist-tags.latest"]) ? meta["dist-tags.latest"] : null,
    publishedAt: isIsoDate(date) ? date : null };
  const local = artifact(c.record)?.facts;
  if (!shasum || !integrity || !tarName) return { source, status: "fail", note: "Registry thiếu metadata dist hợp lệ.", facts };
  if (!SHA1.test(local?.sha1 ?? "") || !INTEGRITY.test(`sha512-${local?.sha512}`)) return { source, status: "pending", note: "Chưa có digest tgz để đối chiếu.", facts };
  const expected = `${local.sha1} sha512-${local.sha512}`, observed = `${shasum} ${integrity}`;
  if (expected !== observed) return { source, expected, observed, status: "fail", note: "Digest registry không khớp tgz.", facts };
  if (!ok(metadata)) return { ...error(metadata), facts };
  if (!facts.latest || !facts.publishedAt) return { source, expected, observed, status: "pending", note: "Registry thiếu latest hoặc giờ publish.", facts };
  return { source, expected, observed, facts };
}

export function boundedFile(path, max) {
  const fd = openSync(path, constants.O_RDONLY | O_NOFOLLOW | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > max) throw new Error("not a bounded regular file");
    return readFileSync(fd);
  } finally { closeSync(fd); }
}

function deploy(c) {
  const source = { kind: "systemd", ref: c.unit ?? "unit" };
  if (!c.unit || !c.pinned) return { source, status: "skipped", note: "Cần --unit và --pinned." };
  const result = c.cmd("systemctl", ["--user", "show", c.unit, ...PROPS.flatMap(p => ["-p", p])]);
  const props = Object.fromEntries(output(result).split("\n").filter(l => l.includes("=")).map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  const pending = (note, fields = {}) => ({ ...fields, source, status: "pending", note });
  if (!procId(props.MainPID) || !props.ControlGroup?.startsWith("/") || !props.WorkingDirectory) return pending("Không có đủ thuộc tính tiến trình từ user manager.");
  const cwd = output(c.cmd("readlink", [join(c.procRoot, props.MainPID, "cwd")]));
  const real = (p) => { try { return p && realpathSync(p); } catch { return null; } };
  const pin = real(c.pinned), observedCwd = real(cwd), working = real(props.WorkingDirectory);
  if (!pin || !observedCwd || !working) return pending("Không đọc được cwd hoặc thư mục ghim.");
  const digest = (p) => { try { return sha(boundedFile(p, 32 * 1024 * 1024)); } catch { return null; } };
  const version = (() => { try { return parse(boundedFile(join(pin, "package.json"), 256 * 1024))?.version; } catch { return null; } })();
  const time = props.ActiveEnterTimestamp?.replace(/ ([+-]\d{2})$/, " $1:00");
  const active = Date.parse(time);
  const restarts = /^\d+$/.test(props.NRestarts ?? "") ? Number(props.NRestarts) : null;
  const facts = { environment: c.environment, MainPID: Number(props.MainPID), WorkingDirectory: safe(basename(working)),
    ActiveEnterTimestamp: Number.isFinite(active) ? iso(active) : null, NRestarts: count(restarts) ? restarts : null,
    mainSha256: digest(join(pin, "runtime", "cloud", "main.js")),
    pinSha256: digest(join(c.configHome, "systemd", "user", `${c.unit}.d`, "pin.conf")),
    version: isVersion(version) ? version : null };
  const fields = { source, expected: `${c.ref.version} @ ${safe(basename(pin)) ?? "pinned"}`,
    observed: `${facts.version ?? "?"} @ ${safe(basename(observedCwd)) ?? "?"}`, facts };
  if (pin !== observedCwd || pin !== working || (facts.version && facts.version !== c.ref.version)) {
    return { ...fields, status: "fail", note: "Cwd hoặc version không khớp bản ghim." };
  }
  if (Object.values(facts).includes(null)) return pending("Thiếu version, timestamp hoặc hash bản ghim/pin.", fields);
  const approved = approval(c.record, c.environment);
  const entry = { deployId: `${c.environment}@${props.MainPID}`, environment: c.environment,
    at: facts.ActiveEnterTimestamp, unit: c.unit, facts, ownerApproval: approved ? { by: approved.facts.by, at: approved.at, note: approved.note } : null,
    rollbackOf: c.rollback(c.environment, facts.ActiveEnterTimestamp), probe: "pending" };
  return { ...(approved ? { ...fields, matches: true } : pending("Chưa có ownerApproval.", fields)), deploy: entry };
}

function loopback(path, host, port, limit) {
  return new Promise((resolve) => {
    const req = get({ hostname: "127.0.0.1", port, path, headers: { Host: host }, agent: false }, res => {
      const chunks = [];
      let size = 0;
      res.on("error", () => resolve(null));
      res.on("data", b => { size += b.length; if (size > limit) req.destroy(new Error("body limit")); else chunks.push(b); });
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    });
    const deadline = setTimeout(() => req.destroy(new Error("probe deadline")), 5000);
    req.on("close", () => clearTimeout(deadline));
    req.on("error", () => resolve(null));
  });
}

async function probe(c) {
  const source = { kind: "http", ref: c.host ?? "loopback" };
  if (!c.host || !c.pinned) return { source, status: "skipped", note: "Cần --host và --pinned." };
  const dir = join(c.pinned, "runtime", "web");
  let files;
  try {
    files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => !f.isDirectory());
  } catch { return { source, status: "pending", note: "Không có nguồn runtime/web." }; }
  if (!files.length) return { source, status: "pending", note: "runtime/web không có file." };
  if (files.length > 512) return { source, status: "fail", note: "runtime/web vượt giới hạn 512 file." };
  const health = await loopback("/healthz", c.host, c.port, 64);
  const healthy = health?.status === 200 && health.body.equals(Buffer.from("ok"));
  const facts = { files: files.length, matched: 0, mismatched: 0, missing: 0, healthy };
  let names = 0;
  const end = Date.now() + 30_000;
  for (const f of files) {
    const full = join(f.parentPath, f.name);
    const rel = full.slice(dir.length + 1);
    let local, remote;
    if (f.isFile() && Date.now() < end) {
      try {
        local = boundedFile(full, 16 * 1024 * 1024);
        remote = await loopback(`/${rel.split(/[\\/]/).map(encodeURIComponent).join("/")}`, c.host, c.port, local.length + 1);
      } catch { /* missing/unreadable is not a match */ }
    }
    if (remote?.status === 200 && sha(remote.body) === sha(local)) { facts.matched++; continue; }
    if (remote?.status === 200) facts.mismatched++; else facts.missing++;
    if (names < 20) facts[`file${++names}`] = safe(f.name) ?? "(name omitted)";
  }
  return { source, expected: `${files.length}/${files.length} khớp; healthz ok`,
    observed: `${facts.matched}/${files.length} khớp; healthz ${healthy ? "ok" : "fail"}`, facts,
    matches: healthy && facts.matched === files.length };
}

/** A shared clone of the source repo at the proven commit: what a `git archive` export cannot give.
 *  The suites are repository tests, not package tests — they run `git ls-files -co`, `git rev-parse
 *  --show-toplevel` and an ignored-path check, and an export with no `.git` fails them for a reason
 *  that has nothing to do with the commit under test. `--shared` borrows the source's objects
 *  read-only and every write (checkout, index, npm ci) stays inside the scratch tree; a
 *  `git worktree add` would register itself in the source repo, so it is never used. Returns null
 *  once the tree is ready, or the note that says why it is not. */
function prepareTree(c, tree) {
  const timeout = 300_000;
  if (!ok(c.cmd("git", ["clone", "--quiet", "--shared", "--no-checkout", c.repo, tree], c.scratch, timeout))) {
    return "Không clone chia sẻ được kho để chạy suite.";
  }
  if (!ok(c.cmd("git", ["-C", tree, "checkout", "--quiet", "--detach", c.ref.commit], c.scratch, timeout))) {
    return "Không checkout được commit trong clone chia sẻ.";
  }
  // Every suite asserts about the commit under test. A tree sitting on another commit, or one
  // carrying stray files, would prove something else — fail without running rather than measure it.
  if (output(c.cmd("git", ["-C", tree, "rev-parse", "HEAD"], c.scratch, 30_000)) !== c.ref.commit) {
    return "Clone không đứng ở đúng commit; không chạy suite.";
  }
  const status = c.cmd("git", ["-C", tree, "status", "--porcelain"], c.scratch, 60_000);
  if (!ok(status) || output(status) !== "") return "Cây clone không sạch; không chạy suite.";
  // The Database Explorer engine (herdr-db) is built, never tracked: `windows-cli`'s staged-release test reads
  // `dist/database-explorer/<platform>-<arch>/herdr-db` from the tree, so a clean clone without it is red for a
  // reason that is not the release's. Built for this machine only (no --release: six platforms are the release
  // builder's job), before the installs — it needs Go, not node_modules — and only where the tree knows the
  // build (older commits; the fixture repos of release-proof.test do not).
  if (existsSync(join(tree, "scripts", "build-database-explorer.mjs")) &&
      !ok(c.cmd("node", ["scripts/build-database-explorer.mjs"], tree, 900_000))) {
    return "Không build được Database Explorer engine (herdr-db) trong clone chia sẻ; cần Go 1.24+ trên PATH.";
  }
  for (const dir of [tree, join(tree, VIEW)]) {
    if (!ok(c.cmd("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], dir, 900_000))) {
      return "Không cài được phụ thuộc (npm ci) trong clone chia sẻ.";
    }
  }
  // What `npm test` in the view runs first (`pretest`): the catalog under `.tavrix` is generated and gitignored, so
  // a clean clone has none, and the view's sources and tests import it.
  if (!ok(c.cmd("node", ["scripts/codegen-tavrix.mjs"], join(tree, VIEW), 300_000))) {
    return "Không sinh được catalog (.tavrix) trong clone chia sẻ cho test của herdview_v2.";
  }
  return null;
}

function suite(c, name) {
  const start = Date.now();
  const source = { kind: "suite", ref: name };
  const finish = (fields) => evaluateStep("package", { at: c.at, durationMs: Date.now() - start, source, ...fields });
  if (!c.suites && !c.rerun) return finish({ status: "skipped", note: "Không yêu cầu --suites; chưa thu chứng từ suite." });
  const tree = join(c.scratch, "tree");
  const view = join(tree, VIEW);
  if (c.prepared === undefined) c.prepared = prepareTree(c, tree);
  if (c.prepared !== null) return finish({ status: "fail", note: c.prepared, facts: { checkout: "shared-clone" } });
  const out = join(c.scratch, "verify");
  const verify = name === "verify-full";
  // Each suite is its package's own test command, with TAP for the counts: the root's `npm test`; the view's, which
  // loads its alias hooks first (`npm test` there); and the view's `npm run verify` — the browser gates.
  const commands = {
    "root-unit": [tree, ["--test", "--test-reporter=tap", "test/*.test.ts"]],
    "herdview-unit": [view, ["--import", "./test/loader/register.mjs", "--test", "--test-reporter=tap", "test/*.test.ts"]],
    "verify-full": [view, ["scripts/verify.mjs", "--out", out]],
  };
  const [cwd, argv] = commands[name];
  const run = c.cmd("node", argv, cwd, 2_400_000);
  const log = String(run?.stdout ?? "");
  const tap = (k) => { const value = [...log.matchAll(new RegExp(`^# ${k} (\\d+)\\r?$`, "gm"))].at(-1)?.[1]; return value === undefined ? null : Number(value); };
  let report;
  if (verify) { try { report = parse(boundedFile(join(out, "report.json"), 8 * 1024 * 1024)); } catch { /* missing is a failure */ } }
  const summary = report?.summary;
  // A verify job names itself `suite`; a TAP failure is named by its `not ok` line. Reading the wrong
  // key left every verify failure nameless ("(name omitted)") in a real run — the step still failed,
  // but the evidence did not say where.
  const failures = verify ? report?.jobs?.filter(j => j.status !== "pass" && j.status !== "skipped")?.map(j => j.suite ?? j.name) ?? [] :
    [...log.matchAll(/^not ok \d+ - (.+)$/gm)].map(m => m[1]);
  const facts = { checkout: "shared-clone", tests: verify ? report?.jobs?.length ?? null : tap("tests"), pass: verify ? summary?.pass ?? null : tap("pass"),
    fail: verify ? summary && [summary.fail, summary.timeout, summary.refused].every(count) ? summary.fail + summary.timeout + summary.refused : null : tap("fail"),
    skipped: verify ? summary?.skipped ?? null : tap("skipped"), exit: run?.status ?? null,
    durationMs: Date.now() - start, logSha256: sha(`${log}\n${run?.stderr ?? ""}`) };
  const matches = ok(run) && facts.fail === 0 && facts.pass > 0 && [facts.tests, facts.pass, facts.skipped].every(count) &&
    facts.tests === facts.pass + facts.skipped && !failures.length && (!verify || (report?.exit === 0 && !report.dryRun &&
      // `rerun` marks a suite the runner retried on a known quirk: a retry is a signal, not a pass.
      !report.jobs.some(j => j.rerun)));
  for (const [i, failure] of failures.slice(0, 20).entries()) facts[`failed${i + 1}`] = safe(failure?.slice(0, 200)) ?? "(name omitted)";
  return finish({ expected: "exit 0; 0 fail", observed: `exit ${facts.exit ?? "?"}; ${facts.fail ?? "?"} fail`, matches, facts,
    note: matches ? null : "Suite lỗi, thiếu kết quả, hoặc có retry; không tự chấp nhận flake." });
}

// ── running the six steps ──────────────────────────────────────────────────────────────────────

const USAGE = `herdgate release — release evidence on this host (read-only; nothing here publishes)

  herdgate release record  [--repo <dir>] --version X --tag T [--commit C] [--tgz <file>]
                           [--pinned <dir>] [--unit <name>] [--host <domain>]
                           [--environment <env>] [--suites] [--json]
  herdgate release prove   <step> <releaseId> [--tgz …] [--pinned …] [--unit …] [--host …]
                           [--repo <dir>] [--environment <env>] [--rerun <suite>] [--json]
  herdgate release approve <releaseId> --environment <env> --note "<owner's words>"
                           (only when bump/tag/package/registry newest pass and every suite's
                            newest proof pass; a red record: re-run prove — no skip flag)
  herdgate release show    <releaseId> [--json]
  herdgate release list    [--cursor <iso>] [--limit n] [--json]

Steps: bump, tag, package, registry, deploy, probe.
Exit: 0 pass, 1 fail, 2 input error, 3 pending or skipped (evidence incomplete).`;

const at0 = (ms) => new Date(ms).toISOString();
const fields = (argv, allowed) => {
  const out = Object.create(null);
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i];
    if (!name.startsWith("--") || !allowed.includes(name.slice(2)) || Object.hasOwn(out, name.slice(2))) fail("Unexpected or repeated option.");
    if (name === "--suites" || name === "--json") { out[name.slice(2)] = true; continue; }
    const value = argv[i + 1];
    if (!value || value.startsWith("--")) fail(`${name} needs a value`);
    out[name.slice(2)] = value;
    i++;
  }
  return out;
};

/** The commit a tag resolves to, read from the repo's object database (never the working copy). */
function resolveCommit(run, repo, commit, tag) {
  if (commit !== undefined) {
    if (!isCommit(commit)) fail("--commit must be 40 lowercase hex characters");
    return commit;
  }
  const result = output(run("git", ["rev-parse", "--verify", `${refs(tag)}^{commit}`], { cwd: repo, timeout: 30_000 }));
  if (!isCommit(result)) fail(`cannot resolve ${tag} to a commit in this repo`);
  return result;
}

const refs = (tag) => (isTag(tag) ? `refs/tags/${tag}` : fail("tag must be a Git tag name"));

function gitOrigin(run, repo) {
  const raw = output(run("git", ["config", "--get", "remote.origin.url"], { cwd: repo, timeout: 30_000 }));
  // A local remote is a path; the record keeps no path, so an unmappable origin is null, not a monster.
  return normalizeOrigin(raw);
}


const collectors = { bump, tag, package: tarball, registry, deploy, probe };
const flags = ["repo", "tgz", "pinned", "unit", "host", "environment", "json"];
function checkInputs(inputs, step) {
  for (const [key, validate] of Object.entries({ unit: isUnit, host: isHost, environment: isEnvironment })) {
    if (inputs[key] !== undefined && !validate(inputs[key])) fail(`Invalid --${key}.`);
  }
  if (inputs.rerun !== undefined && (step !== "package" || !SUITES.includes(inputs.rerun) || inputs.tgz)) {
    fail(`--rerun requires prove package, no --tgz, and one of: ${SUITES.join(", ")}`);
  }
}

const sameDeploy = (a, b) => a && b && a.deployId === b.deployId && a.at === b.at && a.unit === b.unit &&
  a.facts.mainSha256 === b.facts.mainSha256 && a.facts.pinSha256 === b.facts.pinSha256;

/** Collect and append to a new value, not the input record or the durable store. */
export async function prove({ record, releaseId: id, step, runner, at, inputs = {}, env = process.env,
  home = env.HOME || homedir(), now = Date.now, history = [] }) {
  if (!STEPS.includes(step)) fail("Unknown proof step.");
  checkInputs(inputs, step);
  const snapshot = assertRecord(record ?? read(id, { env, home }) ?? fail("Release not found."));
  const scratch = mkdtempSync(join(tmpdir(), "herdgate-release-"));
  const started = now();
  try {
    const repo = resolve(inputs.repo ?? ROOT);
    const context = { ref: snapshot.repo, record: snapshot, at: at ?? iso(started), repo, scratch,
      tgz: inputs.tgz && resolve(inputs.tgz), pinned: inputs.pinned && resolve(inputs.pinned), host: inputs.host, unit: inputs.unit,
      port: inputs.port ?? 8833, environment: inputs.environment ?? "local", configHome: env.XDG_CONFIG_HOME || join(home, ".config"),
      procRoot: inputs.procRoot ?? "/proc", suites: inputs.suites, rerun: inputs.rerun,
      cmd: (cmd, args, cwd = repo, timeout = 30_000) => runner(cmd, args, { cwd, timeout, scratch }),
      rollback(environment, before) {
        const candidates = [];
        for (const r of [...history.filter(r => r.releaseId !== snapshot.releaseId), snapshot]) {
          for (const d of r.deploys.filter(d => d.environment === environment)) {
            for (const p of r.steps) if (p.step === "probe" && p.status === "pass" && p.facts.deployId === d.deployId &&
              Date.parse(p.at) > Date.parse(d.at) && Date.parse(p.at) < Date.parse(before)) candidates.push([Date.parse(p.at), r.releaseId]);
          }
        }
        return candidates.sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
      },
    };
    let deploys = [...snapshot.deploys];
    let proofs;
    if (context.rerun) proofs = [suite(context, context.rerun)];
    else {
      const before = step === "probe" && context.unit && context.host ? deploy(context)?.deploy : null;
      const result = await collectors[step](context);
      if (result.deploy) {
        const i = deploys.findIndex(d => sameDeploy(d, result.deploy));
        if (i < 0) deploys.push(result.deploy);
        else deploys[i] = { ...result.deploy, probe: deploys[i].probe };
      }
      if (before) {
        const after = deploy(context)?.deploy;
        const i = deploys.findLastIndex(d => sameDeploy(d, before));
        if (!sameDeploy(before, after)) { result.status = "pending"; result.note = "Tiến trình hoặc pin đổi trong lúc probe."; }
        else if (i >= 0 && Date.parse(context.at) > Date.parse(before.at)) {
          result.facts = { ...result.facts, deployId: before.deployId };
          const pass = result.status === undefined ? result.matches : result.status === "pass";
          deploys[i] = { ...deploys[i], probe: pass ? "pass" : result.status === "pending" ? "pending" : "fail" };
        }
      }
      if (step === "package" && result.status === undefined) {
        const prior = latest(snapshot, "registry", "npm");
        if (prior?.facts.shasum && prior.facts.shasum !== result.facts.sha1) {
          result.status = "fail"; result.note = "SHA1 tgz lệch digest registry đã ghi.";
        }
      }
      proofs = [evaluateStep(step, { at: context.at, durationMs: Math.max(0, now() - started), ...result })];
      if (step === "package" && (inputs.suites || inputs.recording)) proofs.push(...SUITES.map(name => suite(context, name)));
    }
    const updated = assertRecord({ ...snapshot, updatedAt: at ?? iso(now()), steps: [...snapshot.steps, ...proofs], deploys });
    return { record: updated, proofs };
  } finally { rmSync(scratch, { recursive: true, force: true }); }
}

const proofExit = (proofs) => proofs.some(p => p.status === "fail") ? 1 :
  !proofs.length || proofs.some(p => p.status !== "pass") ? 3 : 0;
const primary = (record, step) => record.steps.findLast(p => p.step === step && !["suite", "owner"].includes(p.source.kind));
export function exitCode(record) {
  const required = STEPS.map(s => primary(record, s));
  const ran = SUITES.map(s => record.steps.findLast(p => p.source.kind === "suite" && p.source.ref === s && p.status !== "skipped"));
  const result = proofExit([...required, ...ran].filter(Boolean));
  return result === 0 && [...required, ...ran].some(p => !p) ? 3 : result;
}

const table = (record) => {
  const rows = STEPS.map((step) => {
    const proof = primary(record, step);
    return [step, proof?.status ?? "-", String(proof?.durationMs ?? ""), proof?.expected ?? "-", proof?.observed ?? "-", proof?.note ?? ""];
  });
  const widths = rows.reduce((acc, row) => row.map((cell, i) => Math.max(acc[i] ?? 5, cell.length)), []);
  return rows.map((row) => row.map((cell, i) => (i === 5 ? cell : cell.padEnd(widths[i]))).join("  ").trimEnd()).join("\n");
};

const line = (record) => {
  const proof = artifact(record);
  const digest = proof?.facts?.sha256 ? String(proof.facts.sha256).slice(0, 12) : "no-tarball";
  return `${record.releaseId}  ${record.repo.version}  ${digest}  ${record.updatedAt}`;
};

const suites = (record) => record.steps.filter((proof) => proof.source.kind === "suite");

function allRecords(ctx) {
  const records = [];
  let cursor = null;
  do {
    const page = list({ cursor, limit: 200 }, ctx);
    records.push(...page.records);
    cursor = page.nextCursor;
  } while (cursor);
  return records;
}

// Collect outside the lock; refuse a stale write and ask the operator to retry rather than lose evidence.
export function save(initial, record, ctx) {
  const dir = recordsDir(ctx.env, ctx.platform, ctx.home);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lock = join(dir, `${record.releaseId}.lock`);
  mkdirSync(lock, { mode: 0o700 });
  try {
    const current = read(record.releaseId, ctx);
    if (JSON.stringify(current) !== JSON.stringify(initial)) throw new Error("stale record");
    return write(record, ctx);
  } finally { rmSync(lock, { recursive: true, force: true }); }
}

async function recordCommand(opts, { run, env, platform, home, now }) {
  const repo = resolve(opts.repo ?? ROOT);
  if (!isTag(opts.tag)) fail("--tag is required (a Git tag name)");
  if (!isVersion(opts.version)) fail("--version is required (MAJOR.MINOR.PATCH)");
  if (opts.unit !== undefined && !isUnit(opts.unit)) fail("--unit must be a systemd unit name, e.g. herdgate.service");
  if (opts.host !== undefined && !isHost(opts.host)) fail("--host must be a bare domain name");
  if (opts.environment !== undefined && !isEnvironment(opts.environment)) fail("--environment must be a lowercase name");
  const commit = resolveCommit(run, repo, opts.commit, opts.tag);
  const name = PKG;
  const at = at0(now());
  const existing = read(releaseId(commit, opts.version), { env, platform, home });
  // Recording the same release twice is not a second release: the id is the commit and version, and
  // the earlier file keeps its steps. Nothing is overwritten, so a re-record never erases evidence.
  const record = existing ?? newRecord({ origin: gitOrigin(run, repo), commit, tag: opts.tag, package: name, version: opts.version, at });
  if (existing && (existing.repo.commit !== commit || existing.repo.tag !== opts.tag)) fail("Release identity conflicts with stored record.");
  return { record, existing };
}

/** The CLI surface: `run(args, env)` keeps the process boundaries in one place, testable as is. */
export async function run(args, env = process.env, io = console, runner = makeRunner(env)) {
  const [command, ...rest] = args;
  const ctx = { run: runner, runner, env, platform: process.platform, home: env.HOME || homedir(), now: Date.now };
  try {
    if (!command || command === "--help" || command === "-h" || command === "help") { io.log(`${USAGE}\n`); return 0; }
    if (command === "record") {
      const opts = fields(rest, [...flags, "version", "tag", "commit", "suites"]);
      checkInputs(opts);
      let { record, existing } = await recordCommand(opts, ctx);
      const history = opts.unit ? allRecords(ctx) : [];
      for (const step of STEPS) ({ record } = await prove({ ...ctx, record, step, inputs: { ...opts, recording: true }, history }));
      save(existing, record, ctx);
      if (opts.json) io.log(JSON.stringify(record, null, 2));
      else io.log(`recorded ${record.releaseId} (${record.steps.length} step(s))\n${table(record)}`);
      return exitCode(record);
    }
    if (command === "prove") {
      const [step, id, ...args] = rest;
      if (!step || !id) fail("prove needs a step and a releaseId");
      const opts = fields(args, [...flags, "rerun"]);
      const initial = show(id, ctx) ?? fail("Release not found.");
      const { record, proofs } = await prove({ ...ctx, record: initial, step, inputs: opts, history: step === "deploy" && opts.unit ? allRecords(ctx) : [] });
      save(initial, record, ctx);
      if (opts.json) io.log(JSON.stringify({ record, proofs }, null, 2));
      else io.log(`${record.releaseId}\n${proofs.map(p => `${p.step}${p.source.kind === "suite" ? `/${p.source.ref}` : ""}: ${p.status} (${p.durationMs} ms)${p.note ? ` — ${p.note}` : ""}`).join("\n")}`);
      return proofExit(proofs);
    }
    if (command === "approve") {
      const [id, ...flags] = rest;
      if (!id) fail("approve needs a releaseId");
      const opts = fields(flags, ["environment", "note"]);
      if (!isEnvironment(opts.environment)) fail("--environment is required (a lowercase name)");
      if (!opts.note) fail('--note is required: the owner\'s words, not an inference');
      const at = at0(ctx.now());
      const approval = evaluateStep("deploy", { at, source: { kind: "owner", ref: opts.environment }, status: "pass",
        note: opts.note, facts: { by: userInfo().username, environment: opts.environment } });
      const initial = read(id, ctx) ?? fail("Release not found.");
      // Refused *before* `save`: a rejected approval must leave the record byte-for-byte as it was.
      const blockers = approveBlockers(initial);
      if (blockers.length) fail(`chưa đủ điều kiện duyệt — ${blockers.join("; ")}. Chạy lại \`release record\`/\`prove\` cho đúng; không có cờ bỏ qua.`);
      save(initial, { ...initial, steps: [...initial.steps, approval], updatedAt: at }, ctx);
      io.log(`approved ${id} for ${opts.environment}`);
      return 0;
    }
    if (command === "show") {
      const [id, ...flags] = rest;
      if (!id) fail("show needs a releaseId");
      const opts = fields(flags, ["json"]);
      const record = show(id, ctx);
      if (!record) fail(`${id}: no record here`);
      if (opts.json) io.log(JSON.stringify(record, null, 2));
      else {
        const proof = suites(record);
        const verdict = serving(record);
        io.log(`${line(record)}\n${table(record)}\nserving: ${verdict.serving ? "checked" : verdict.why}`);
        if (proof.length) io.log(`suites: ${proof.map((p) => `${p.source.ref}=${p.status}${p.facts.fail === undefined ? "" : `(${p.facts.fail} fail)`}`).join(" ")}`);
      }
      return exitCode(record);
    }
    if (command === "list") {
      const opts = fields(rest, ["cursor", "limit", "json"]);
      const page = list({ cursor: opts.cursor ?? null, limit: opts.limit === undefined ? 20 : Number(opts.limit) }, ctx);
      if (opts.json) io.log(JSON.stringify(page, null, 2));
      else {
        io.log(page.records.length ? page.records.map(line).join("\n") : "no records");
        if (page.nextCursor) io.log(`next: --cursor ${page.nextCursor}`);
      }
      return 0;
    }
    fail("Unknown release command; try release --help.");
  } catch (error) {
    if (error instanceof InputError) { io.error(`herdgate release: ${error.message}`); return 2; }
    // The message is this tool's own (a path, "stale record", a full disk): the operator needs it to act.
    io.error(`herdgate release: unable to read or store release evidence (${error.message}); retry if another writer was active.`);
    return 1;
  }
}
