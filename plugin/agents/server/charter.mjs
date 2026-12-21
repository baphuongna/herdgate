// Charters and briefs (herdgate-teams 03 §4.1–§4.2). A charter is the contract of one workstream: what
// its Lead owns (`scope`), shares with other workstreams (`shared`), leaves alone, must prove
// (`done_when`, `test` by name), and waits for (`after`). Code refuses a charter with a missing field,
// a test name teams.json does not define, or a scope that overlaps a running charter other than in
// shared files. Creating one is idempotent by its hash (02 §6). A brief is the same frame, smaller,
// for one Peer task: its scope must lie inside its Lead's.
import { createHash } from "node:crypto";
import { charterOfTeam, chartersIn, decisionsOf, putCharter, setCharterState } from "./tables.mjs";
import { scopesIntersect } from "./team.mjs";

export const REQUIRED = ["goal", "scope", "out_of_scope", "done_when", "test"];
export const OPTIONAL = ["shared", "after", "critical", "budget", "base"];
const LISTS = new Set(["scope", "shared", "out_of_scope", "done_when", "after"]);
const MAX_ITEMS = 50;
const MAX_TEXT = 1_000;

const sha256 = text => createHash("sha256").update(text).digest("hex");
const unquote = value => /^(["']).*\1$/.test(value) ? value.slice(1, -1) : value;

/** A flat frontmatter: `key: value`, `key: [a, b]`, or `key:` followed by `- item` lines. */
function frontmatter(text) {
  const fields = {};
  let list = null;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const item = /^\s+-\s+(.*)$/.exec(line) ?? /^-\s+(.*)$/.exec(line);
    if (item && list) { fields[list].push(unquote(item[1].trim())); continue; }
    const pair = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (!pair) throw new Error(`Charter: cannot read the line "${line.slice(0, 60)}"`);
    const [, key, value] = pair;
    if (Object.hasOwn(fields, key)) throw new Error(`Charter: ${key} is given twice`);
    if (!value) { fields[key] = []; list = key; continue; }
    list = null;
    const inline = /^\[(.*)\]$/.exec(value);
    fields[key] = inline ? inline[1].split(",").map(x => unquote(x.trim())).filter(Boolean) : unquote(value);
  }
  return fields;
}

/** `{ fields, body }` of a charter: Markdown with a `---` frontmatter, or one JSON object. */
export function parseCharter(text) {
  const source = String(text ?? "").replace(/^﻿/, "").replace(/\r\n/g, "\n");
  if (source.trim().startsWith("{")) {
    let value;
    try { value = JSON.parse(source); } catch { throw new Error("Charter: not valid JSON"); }
    const { body = "", ...fields } = value;
    return { fields, body: String(body) };
  }
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(source.trimStart());
  if (!match) throw new Error("Charter: start with a --- frontmatter block (goal, scope, out_of_scope, done_when, test …) closed by ---");
  return { fields: frontmatter(match[1]), body: match[2].trim() };
}

const asList = (key, value) => {
  const list = Array.isArray(value) ? value : typeof value === "string" && value.trim() ? [value] : [];
  if (list.some(x => typeof x !== "string" || !x.trim() || x.length > MAX_TEXT) || list.length > MAX_ITEMS) throw new Error(`Charter: ${key} is a list of up to ${MAX_ITEMS} short texts`);
  return list.map(x => x.trim());
};

/** The normalized charter, or an error naming every missing field. `config`: teams.json, for the test name. */
export function validateCharter(fields, config) {
  const unknown = Object.keys(fields).filter(key => !REQUIRED.includes(key) && !OPTIONAL.includes(key));
  if (unknown.length) throw new Error(`Charter: unknown field ${unknown.join(", ")}`);
  const missing = REQUIRED.filter(key => fields[key] === undefined || (Array.isArray(fields[key]) ? !fields[key].length : !String(fields[key]).trim()));
  if (missing.length) throw new Error(`Charter refused: missing ${missing.join(", ")}`);
  const out = {};
  for (const key of [...REQUIRED, ...OPTIONAL]) {
    if (fields[key] === undefined) continue;
    if (LISTS.has(key)) out[key] = asList(key, fields[key]);
    else if (key === "budget" && typeof fields[key] === "object" && fields[key] !== null) out[key] = fields[key];
    else {
      if (typeof fields[key] !== "string" || fields[key].length > MAX_TEXT) throw new Error(`Charter: ${key} is one short text`);
      out[key] = fields[key].trim();
    }
  }
  if (!Object.hasOwn(config?.test_commands ?? {}, out.test)) {
    throw new Error(`Charter refused: test "${out.test}" is not a name in teams.json test_commands (${Object.keys(config?.test_commands ?? {}).join(", ") || "none defined"}); a test is a name, never a command`);
  }
  if (out.scope.some(glob => glob.startsWith(".herdgate"))) throw new Error("Charter refused: .herdgate/** is never in scope");
  for (const name of out.after ?? []) if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(name)) throw new Error(`Charter: after names workstreams (team names), not ${name}`);
  return out;
}

/** The running charter (`active` or `accepted`) of another team whose scope overlaps, shared files aside. */
export function overlapping(db, team, charter) {
  for (const other of chartersIn(db)) {
    if (other.team === team) continue;
    const shared = new Set([...(charter.shared ?? []), ...(other.charter.shared ?? [])]);
    const mine = charter.scope.filter(glob => !shared.has(glob));
    const theirs = other.charter.scope.filter(glob => !shared.has(glob));
    if (scopesIntersect(mine, theirs)) return other;
  }
  return null;
}

/**
 * Store the charter of `team` from its text. The same text again is the same charter (idempotent,
 * 02 §6); a different one while the team's charter runs is refused, as is an overlap.
 */
export function createCharter(db, { team, text, config, by, now = Date.now() }) {
  if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(team ?? "")) throw new Error("Name the workstream with --name <n>: lowercase letters, digits and dashes");
  const { fields, body } = parseCharter(text);
  const charter = validateCharter(fields, config);
  const hash = sha256(JSON.stringify({ team, charter, body }));
  const current = charterOfTeam(db, team);
  if (current && current.hash === hash) return { id: current.id, created: false, charter: current.charter };
  if (current && current.state !== "merged") throw new Error(`Workstream ${team} already has charter ${current.id} (${current.state}); close it first`);
  const clash = overlapping(db, team, charter);
  if (clash) throw new Error(`Charter refused: its scope overlaps the running charter ${clash.id} of ${clash.team} outside shared files`);
  const id = `hc-${team}-${hash.slice(0, 8)}`;
  // The same charter once its workstream has ended (closed by its Lead's close): reopened, not duplicated.
  if (db.prepare("SELECT 1 FROM charters WHERE id = ?").get(id)) {
    // A new run of it, dated now: the old Lead's remains must not close it (tables `charterToEnd`).
    db.prepare("UPDATE charters SET created_at = ? WHERE id = ?").run(now, id);
    setCharterState(db, id, "active", { note: "reopened", now });
    return { id, created: true, reopened: true, charter };
  }
  putCharter(db, { id, team, charter, text: body, hash, by, now });
  return { id, created: true, charter };
}

const bullets = list => list?.length ? list.map(x => `  - ${x}`).join("\n") : "  - (none)";

/** The charter as the Lead reads it: its contract, then the free text. */
export function charterText(record) {
  const c = record.charter;
  return [
    `Charter ${record.id} (workstream ${record.team}):`,
    `Goal: ${c.goal}`,
    `Scope (yours; every Peer's scope lies inside it):\n${bullets(c.scope)}`,
    ...(c.shared?.length ? [`Shared with other workstreams (change them one at a time):\n${bullets(c.shared)}`] : []),
    `Out of scope:\n${bullets(c.out_of_scope)}`,
    `Done when:\n${bullets(c.done_when)}`,
    `Test: ${c.test} (a name in the owner's teams.json; the gates run it, you do not choose the command)`,
    ...(c.after?.length ? [`After: ${c.after.join(", ")} must be in main before merge-main.`] : []),
    ...(c.critical ? [`Critical: ${c.critical}`] : []),
    ...(c.budget ? [`Budget: ${typeof c.budget === "string" ? c.budget : JSON.stringify(c.budget)}`] : []),
    ...(record.text ? ["", record.text] : []),
  ].join("\n");
}

/** Whether every glob of `inner` lies inside `outer` (a literal prefix of an outer glob, or an exact match). */
export function scopeWithin(inner, outer) {
  const prefix = glob => glob.replace(/[*?[{].*$/, "");
  return inner.every(glob => outer.some(o => {
    if (o === glob || o === "**" || o === "**/*") return true;
    const op = prefix(o);
    if (op === o) return glob === o;
    return op === "" || prefix(glob).startsWith(op) || glob.startsWith(op);
  }));
}

/**
 * The brief a Peer reads (03 §4.2): its task card (scope, contracts, test, after), the team's latest
 * decisions, then the Lead's own words.
 */
export function briefFor(db, { team, task, scope, contracts, inputs = [], test, after, text }) {
  const decisions = decisionsOf(db, team, 10);
  return [
    `Task ${task} (team ${team}). Work on your branch only and commit there; end with CANDIDATE when the gate can check it.`,
    `Scope (the only files you may change):\n${bullets(scope)}`,
    `Contracts (read, never change):\n${bullets(contracts)}`,
    // 03 §4.2: the Lead's --inputs, listed by code as the files to read before exploring (a hint, never a fence).
    ...(inputs.length ? [`Inputs (read these first, before exploring; the brief may name more):\n${bullets(inputs)}`] : []),
    `Test: ${test ?? "(the charter's)"}, run by the gate on a trial merge; .herdgate/** is never yours to change.`,
    ...(after?.length ? [`Started after: ${after.join(", ")} (merged into the integration branch).`] : []),
    ...(decisions.length ? [`Team decisions so far:\n${decisions.map(d => `  - ${d.text.replace(/\s+/g, " ").slice(0, 300)}`).join("\n")}`] : []),
    "",
    text,
  ].join("\n");
}
