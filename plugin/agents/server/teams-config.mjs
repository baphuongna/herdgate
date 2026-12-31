// `<state>/teams.json` (herdgate-teams 02 §10): the owner's team settings, changed only through
// `config set`, a privileged command. Agents run as the owner's uid and could write the file, so
// the registry keeps the canonical text and hash of the last approved copy: a file whose hash
// differs (a hand edit, a deletion) is not used — the approved copy is — and the owner is alerted
// once per distinct file content. Without any approved copy the defaults apply: teams are off.
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { approvedConfig, putMessage, raiseEvent, storeApprovedConfig } from "./tables.mjs";

export const TEAMS_FILE = "teams.json";
export const OWNER = "owner";
export const SYSTEM = "system";

export const DEFAULTS = Object.freeze({
  enabled: false,
  // "owner": a privileged command typed from an agent pane waits for the owner's confirmation (02 §3);
  // "auto" (the owner's policy, 21/12/2026: "bỏ luôn cái gate"): it is pinned and recorded the same way, then run at once.
  approvals: "owner",
  live_checkouts: [],
  critical_paths: [],
  test_commands: {},
  // Guard thresholds (02 §5).
  guard: { max_hop: 3, max_queued: 20, rate_per_min: 6, unproven_minutes: 15, answer_minutes: 10, pingpong_max: 8, aging_minutes: 10, unlabeled_max: 3,
    gate_fails_max: 3, blocked_minutes: 10, pending_main_minutes: 60,
    // step 5: a Supervisor is woken at most once per wake_minutes but for what cannot wait (supervisor.mjs
    // `wakesNow`); the watcher sweeps every watch_minutes, even with no member active.
    wake_minutes: 5, watch_minutes: 5 },
  // Pane caps (02 §10): Peers per Lead, and panes of the whole machine (every member counted).
  // supervisor_leads: the Leads a Supervisor creates before each further one needs the owner (its --quota overrides).
  quotas: { peers_per_lead: 6, machine_panes: 12, supervisor_leads: 3 },
  memory: { note_max: 3_000, lesson_max: 400 },
  gc: { snapshot_days: 14, snapshot_min: 20, files_days: 30, cache_gb: 5, auto: true },
  // Models (2026-12-16): who runs on what. `allowed` bounds what a Supervisor or a Lead may choose with --model
  // (empty: any); `max_thinking` caps their --thinking. `supervisor` / `lead` / `peer` give each role's default per
  // kind, { "model": "<provider/model-id>", "thinking": "<level>" }, used when nobody types one. The owner is bound
  // by neither list nor cap: the owner sets them.
  models: { allowed: [], max_thinking: "max", supervisor: {}, lead: {}, peer: {} },
  // The agent kinds herdgate agents may launch as team members (ticket 08 C), switched from herdview's Settings.
  // A kind without a driver is listed in AGENT_KINDS but cannot be switched on.
  kinds: ["pi", "claude", "codex", "agy"],
});
/** Every kind the owner may name; DRIVEN are those herdgate can launch today (driver.mjs). */
export const AGENT_KINDS = ["pi", "claude", "codex", "opencode", "agy"];
export const DRIVEN = ["pi", "claude", "codex", "agy"];

const object = x => x && typeof x === "object" && !Array.isArray(x);
const sha256 = text => createHash("sha256").update(text).digest("hex");
const clone = value => JSON.parse(JSON.stringify(value));
const NUMBERS = { guard: [0, 10_000], quotas: [1, 64], memory: [1, 100_000], gc: [0, 10_000] };

export const CHECKOUT_POLICIES = ["notify", "ff-if-clean"];
/** The policy for a working tree that has `main` checked out: `notify` unless the owner chose otherwise for that path. */
export function checkoutPolicy(config, path) {
  const live = config?.live_checkouts;
  if (object(live)) return live[path]?.policy ?? "notify";
  return "notify";
}

/** A whole config: every key known, every value of its type; missing keys take their default. */
export function validate(value) {
  if (!object(value)) throw new Error("teams.json must be a JSON object");
  const unknown = Object.keys(value).filter(key => !Object.hasOwn(DEFAULTS, key));
  if (unknown.length) throw new Error(`teams.json: unknown key ${unknown[0]}`);
  const out = clone(DEFAULTS);
  if (value.enabled !== undefined) {
    if (typeof value.enabled !== "boolean") throw new Error("teams.json: enabled is true or false");
    out.enabled = value.enabled;
  }
  if (value.approvals !== undefined) {
    if (value.approvals !== "owner" && value.approvals !== "auto") throw new Error('teams.json: approvals is "owner" (a privileged command from an agent pane waits for the owner) or "auto" (it runs at once, recorded as approved by policy)');
    out.approvals = value.approvals;
  }
  // live_checkouts: a list of paths (policy notify), or { "<path>": { "policy": "notify" | "ff-if-clean" } } (02 §7.5).
  if (object(value.live_checkouts)) {
    for (const [path, entry] of Object.entries(value.live_checkouts)) {
      if (!isAbsolute(path) || path.length > 500) throw new Error("teams.json: live_checkouts are absolute paths");
      if (!object(entry) || Object.keys(entry).some(k => k !== "policy") || (entry.policy !== undefined && !CHECKOUT_POLICIES.includes(entry.policy))) {
        throw new Error(`teams.json: live_checkouts.<path> is { "policy": ${CHECKOUT_POLICIES.map(p => `"${p}"`).join(" | ")} }`);
      }
    }
    out.live_checkouts = clone(value.live_checkouts);
  }
  for (const key of ["live_checkouts", "critical_paths"]) {
    if (value[key] === undefined || (key === "live_checkouts" && object(value[key]))) continue;
    if (!Array.isArray(value[key]) || value[key].some(x => typeof x !== "string" || !x || x.length > 500)) throw new Error(`teams.json: ${key} is a list of strings`);
    if (key === "live_checkouts" && value[key].some(x => !isAbsolute(x))) throw new Error("teams.json: live_checkouts are absolute paths");
    out[key] = [...value[key]];
  }
  if (value.test_commands !== undefined) {
    if (!object(value.test_commands) || Object.entries(value.test_commands).some(([name, cmd]) => !/^[\w.-]{1,40}$/.test(name) || typeof cmd !== "string" || !cmd.trim() || cmd.length > 1_000)) {
      throw new Error("teams.json: test_commands maps a name ([A-Za-z0-9_.-]) to one command line");
    }
    out.test_commands = { ...value.test_commands };
  }
  if (value.models !== undefined) out.models = validModels(value.models);
  if (value.kinds !== undefined) {
    if (!Array.isArray(value.kinds) || value.kinds.some(k => !AGENT_KINDS.includes(k))) throw new Error(`teams.json: kinds is a list of ${AGENT_KINDS.join(", ")}`);
    const undriven = value.kinds.find(k => !DRIVEN.includes(k));
    if (undriven) throw new Error(`teams.json: ${undriven} has no herdgate driver yet; it cannot be switched on`);
    out.kinds = [...new Set(value.kinds)];
  }
  for (const [group, [min, max]] of Object.entries(NUMBERS)) {
    if (value[group] === undefined) continue;
    if (!object(value[group])) throw new Error(`teams.json: ${group} is an object`);
    for (const [key, number] of Object.entries(value[group])) {
      if (!Object.hasOwn(DEFAULTS[group], key)) throw new Error(`teams.json: unknown key ${group}.${key}`);
      if (typeof DEFAULTS[group][key] === "boolean") {
        if (typeof number !== "boolean") throw new Error(`teams.json: ${group}.${key} is true or false`);
        out[group][key] = number; continue;
      }
      if (!Number.isInteger(number) || number < min || number > max) throw new Error(`teams.json: ${group}.${key} is a whole number from ${min} to ${max}`);
      out[group][key] = number;
    }
  }
  return out;
}

export const THINKING = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];
export const MODEL_ROLES = ["supervisor", "lead", "peer"];
export const MODEL_KINDS = ["pi", "claude", "codex", "agy"];
const PROVIDER_MODEL = /^[\w.-]+\/[\w./:-]{1,160}$/;
/** Whether `model` can run on `kind`: Claude takes a Claude model only (bare, or anthropic/<name>); Pi takes provider/model. */
export function modelFitsKind(model, kind) {
  if (!model) return true;
  if (kind === "claude") return !model.includes("/") || model.startsWith("anthropic/");
  if (kind === "codex") return !model.includes("/") || /^(openai|openai-codex)\//.test(model);
  if (kind === "agy") return !model.includes("/") || /^(google|gemini|google-gemini|antigravity|anthropic|claude)\//.test(model);
  return PROVIDER_MODEL.test(model);
}

function validModels(value) {
  const shape = 'teams.json: models is { "allowed": ["<provider/model-id>", …], "max_thinking": "<level>", "supervisor"|"lead"|"peer": { "pi"|"claude"|"codex"|"agy": { "model": "<id>", "thinking": "<level>" } } }';
  if (!object(value) || Object.keys(value).some(k => !["allowed", "max_thinking", ...MODEL_ROLES].includes(k))) throw new Error(shape);
  const out = clone(DEFAULTS.models);
  if (value.allowed !== undefined) {
    if (!Array.isArray(value.allowed) || value.allowed.length > 50 || value.allowed.some(m => typeof m !== "string" || !m || m.length > 200 || /\s/.test(m))) throw new Error(`${shape} (allowed: at most 50 model ids)`);
    out.allowed = [...new Set(value.allowed)];
  }
  if (value.max_thinking !== undefined) {
    if (!THINKING.includes(value.max_thinking)) throw new Error(`teams.json: models.max_thinking is one of ${THINKING.join(", ")}`);
    out.max_thinking = value.max_thinking;
  }
  for (const role of MODEL_ROLES) {
    if (value[role] === undefined) continue;
    if (!object(value[role])) throw new Error(shape);
    for (const [kind, choice] of Object.entries(value[role])) {
      if (!MODEL_KINDS.includes(kind) || !object(choice) || Object.keys(choice).some(k => k !== "model" && k !== "thinking")) throw new Error(shape);
      if (choice.model !== undefined && (typeof choice.model !== "string" || !modelFitsKind(choice.model, kind) || choice.model.length > 200)) throw new Error(`teams.json: models.${role}.${kind}.model does not run on ${kind}`);
      if (choice.thinking !== undefined && !THINKING.includes(choice.thinking)) throw new Error(`teams.json: models.${role}.${kind}.thinking is one of ${THINKING.join(", ")}`);
      out[role][kind] = { ...(choice.model ? { model: choice.model } : {}), ...(choice.thinking ? { thinking: choice.thinking } : {}) };
    }
  }
  return out;
}

/**
 * The model and thinking a team member of `role` and `kind` launches with: what `chooser` typed, else the role's
 * default in teams.json, else nothing (the caller falls back to agents.json's Pi profile, for a Pi only). A choice
 * by a Supervisor or a Lead is held to models.allowed and models.max_thinking — by this code, not by its prompt.
 * The owner's choice is held only to fit the kind.
 */
export function pickModel(config, { role, kind = "pi", model, thinking, chooser = OWNER }) {
  const models = config?.models ?? DEFAULTS.models;
  const fallback = models[role]?.[kind] ?? {};
  if (model !== undefined && model !== null && !modelFitsKind(model, kind)) throw new Error(`${model} does not run on ${kind}: ${kind === "claude" ? "give a Claude model (anthropic/<name>)" : kind === "pi" ? "give provider/model-id" : kind === "codex" ? "give an OpenAI model (openai/<name>)" : "give an agy model (gemini-… or claude-…)"}`);
  if (chooser !== OWNER) {
    if (model && models.allowed.length && !models.allowed.includes(model)) throw new Error(`${model} is not in the owner's models.allowed: ${models.allowed.join(", ")}`);
    if (thinking && THINKING.indexOf(thinking) > THINKING.indexOf(models.max_thinking)) throw new Error(`thinking ${thinking} is above the owner's models.max_thinking (${models.max_thinking})`);
  }
  return { model: model || fallback.model || null, thinking: thinking || fallback.thinking || null, source: model || thinking ? chooser : fallback.model || fallback.thinking ? "teams.json" : null };
}

/** The text a config is written as; its hash is what the registry pins. */
export const configText = config => `${JSON.stringify(config, null, 2)}\n`;

function readFile(path) {
  try { return readFileSync(path, "utf8"); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

/**
 * The config in force for this state directory. `source`: `default` (nothing approved yet, and no
 * file), `approved` (the file is the approved copy), or `kept` (the file differs from the approved
 * copy or is gone: the approved copy, or the defaults, are used and the owner is alerted).
 */
export function loadTeams(db, state, { now = Date.now() } = {}) {
  const path = join(state, TEAMS_FILE);
  const text = readFile(path);
  const approved = approvedConfig(db);
  if (text === null && !approved) return { config: clone(DEFAULTS), source: "default", path };
  if (text !== null && approved && sha256(text) === approved.hash) {
    try { return { config: validate(JSON.parse(text)), source: "approved", path }; }
    catch { /* the approved text itself no longer validates: treated as an unapproved file below */ }
  }
  // A hand edit, a deletion, or a file nobody approved: the last approved copy stays in force.
  let config = clone(DEFAULTS);
  if (approved) { try { config = validate(JSON.parse(approved.body)); } catch { /* defaults */ } }
  const epoch = text === null ? "deleted" : sha256(text);
  alertOwner(db, { subject: TEAMS_FILE, epoch, reason: text === null ? "teams.json was deleted" : "teams.json was changed outside config set",
    detail: `The last approved copy stays in force${approved ? "" : " (none yet: the defaults, teams off)"}; use herdgate agents config set to change it.`, now });
  return { config, source: "kept", path, tampered: { epoch, approved: Boolean(approved) } };
}

/** An alert to the owner, raised once per (subject, epoch) however many processes notice it. */
export function alertOwner(db, { subject, epoch, reason, detail = "", now = Date.now() }) {
  if (!raiseEvent(db, { kind: "alert", subject, epoch, payload: { reason, detail }, now })) return false;
  const msgId = newMessageId();
  putMessage(db, { msgId, from: SYSTEM, to: OWNER, kind: "alert", body: `${reason}. ${detail}`.trim(), meta: { subject }, priority: 1, now });
  return true;
}

export const newMessageId = () => randomUUID().replace(/-/g, "").slice(0, 12);

/** Write an approved config: the file (atomically, owner-only) and its pinned hash in the registry. */
export function saveTeams(db, state, config, { by = OWNER, now = Date.now() } = {}) {
  const valid = validate(config);
  const text = configText(valid);
  const path = join(state, TEAMS_FILE);
  const temp = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temp, text, { flag: "wx", mode: 0o600 });
    renameSync(temp, path);
  } finally { rmSync(temp, { force: true }); }
  storeApprovedConfig(db, { body: text, hash: sha256(text), by, now });
  return valid;
}

/** `guard.max_hop` → the value at that dotted key, or `undefined`. */
export function getKey(config, key) {
  if (key === undefined || key === "") return config;
  let at = config;
  for (const part of String(key).split(".")) {
    if (!object(at) || !Object.hasOwn(at, part)) return undefined;
    at = at[part];
  }
  return at;
}

/** A new config with `key` set to `value` (JSON text, or a bare word as a string); validated whole. */
export function setKey(config, key, raw) {
  if (!/^[a-z_]+(\.[a-z_]+)?$/.test(key ?? "")) throw new Error("Give a key such as enabled or guard.max_hop");
  let value;
  try { value = JSON.parse(raw); } catch { value = raw; }
  const next = clone(config);
  const [group, leaf] = key.split(".");
  if (leaf) {
    if (!object(next[group])) throw new Error(`teams.json: ${group} has no keys`);
    next[group][leaf] = value;
  } else next[group] = value;
  return validate(next);
}
