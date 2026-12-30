import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { TREE } from "./files.mjs";

// The quota helpers the Agent Usage mod reads (agent-usage package)
//
// The mod itself reads local caches and files and never edits anyone's configuration. Installing
// or updating its package from here fills in what it needs to show limits at once: Claude Code's
// statusLine (only when the person has none), the Pi extension (in the active Pi config dir), and
// the online-check switches in shared.json (only when unset; a switch turned off stays off).

export const QUOTA_PACKAGE = "agent-usage";
export const QUOTA_ONLINE_KEYS = [
  "agent-usage.codexQuotaNetwork",
  "agent-usage.agyQuotaNetwork",
  "agent-usage.copilotQuotaNetwork",
  "agent-usage.piQuotaNetwork",
];

function osHome(env) {
  return env.HOME || env.USERPROFILE || homedir();
}

function envDir(value, home, fallback) {
  if (!value) return join(home, fallback);
  const expanded = value === "~" ? home : /^~[\\/]/.test(value) ? join(home, value.slice(2)) : value;
  return resolve(expanded);
}

// A config file that is missing reads as {}; one that exists and cannot be parsed is reported so
// the command never overwrites it with an empty object.
function readConfig(file) {
  if (!existsSync(file)) return { exists: false, ok: true, value: {} };
  try {
    const value = JSON.parse(readFileSync(file, "utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) return { exists: true, ok: false, reason: "not a JSON object" };
    return { exists: true, ok: true, value };
  } catch {
    return { exists: true, ok: false, reason: "not valid JSON" };
  }
}

function statuslineCommand(helper) {
  const windows = process.platform === "win32";
  const quoted = windows ? `"${helper.replaceAll("\\", "/")}"` : `'${helper.replaceAll("'", "'\\''")}'`;
  return `node ${quoted}`;
}

// `--app-home` scratch homes and fixtures must not take over a real Claude statusLine that already
// runs claude-statusline.mjs from another Herdr home. Installing into the default home may fix a
// stale path.
function isDefaultAppHome(home, env) {
  return resolve(home) === resolve(join(osHome(env), ".config", "herdr-app"));
}

function setupClaudeQuota(home, env, dry) {
  const dir = envDir(env.CLAUDE_CONFIG_DIR, osHome(env), ".claude");
  const file = join(dir, "settings.json");
  const helper = join(home, "mods", QUOTA_PACKAGE, "claude-statusline.mjs");
  const wanted = { type: "command", command: statuslineCommand(helper) };
  const cfg = readConfig(file);
  if (!cfg.ok) return { file, state: "skipped", reason: cfg.reason };
  const settings = cfg.value;
  const current = settings.statusLine;
  let next = null, state = "same", reason = null;
  if (current == null) {
    next = wanted;
    state = "added";
  } else {
    const command = typeof current === "object" ? current.command : null;
    if (typeof command === "string" && command.includes("claude-statusline.mjs")) {
      // A wrapped display (`... claude-statusline.mjs -- ...`) is the person's own: leave it alone.
      if (!command.includes(" -- ") && (current.type !== wanted.type || command !== wanted.command)) {
        if (isDefaultAppHome(home, env) || command.includes(helper)) {
          next = { ...current, ...wanted };
          state = "updated";
        } else {
          state = "kept";
          reason = "it runs claude-statusline.mjs from another Herdr home";
        }
      }
    } else {
      state = "kept";
      reason = "it does not run claude-statusline.mjs";
    }
  }
  const backup = `${file}.bak-herdgate`;
  let backedUp = false;
  if (next && !dry) {
    try {
      mkdirSync(dir, { recursive: true });
      if (cfg.exists && !existsSync(backup)) { copyFileSync(file, backup); backedUp = true; }
      writeFileSync(file, JSON.stringify({ ...settings, statusLine: next }, null, 2) + "\n");
    } catch (e) {
      return { file, state: "skipped", reason: e?.message ?? String(e) };
    }
  } else if (next && cfg.exists && !existsSync(backup)) backedUp = true;
  return { file, state, command: (next ?? (typeof current === "object" ? current : null))?.command ?? null, backup: backedUp ? backup : null, ...(reason ? { reason } : {}) };
}

function setupPiQuota(home, ctx, env, dry) {
  const installed = join(home, "mods", QUOTA_PACKAGE, "pi-quotas.js");
  const bundled = join(ctx.mods.find((m) => m.id === QUOTA_PACKAGE)?.dir ?? join(TREE, "packages", QUOTA_PACKAGE, "mods", QUOTA_PACKAGE), "pi-quotas.js");
  const source = existsSync(installed) ? installed : bundled;
  const dir = envDir(env.PI_CODING_AGENT_DIR, osHome(env), join(".pi", "agent"));
  const destination = join(dir, "extensions", "pi-quotas.js");
  if (!existsSync(source)) return { source, destination, state: "skipped", reason: "helper file not found" };
  const bytes = readFileSync(source);
  const existing = statSync(destination, { throwIfNoEntry: false });
  if (existing && !existing.isFile()) return { source, destination, state: "skipped", reason: "destination is not a file" };
  const current = existing ? readFileSync(destination) : null;
  if (current && current.equals(bytes)) return { source, destination, state: "same" };
  const state = current ? "updated" : "copied";
  const backup = `${destination}.bak-herdgate`;
  let backedUp = false;
  if (!dry) {
    try {
      mkdirSync(dirname(destination), { recursive: true });
      if (current && !existsSync(backup)) { copyFileSync(destination, backup); backedUp = true; }
      writeFileSync(destination, bytes);
    } catch (e) {
      return { source, destination, state: "skipped", reason: e?.message ?? String(e) };
    }
  } else if (current && !existsSync(backup)) backedUp = true;
  return { source, destination, state, backup: backedUp ? backup : null };
}

function setupOnlineQuota(home, dry) {
  const file = join(home, "shared.json");
  const cfg = readConfig(file);
  if (!cfg.ok) return { file, state: "skipped", added: [], keptOff: [], same: [], reason: `${file} is ${cfg.reason}` };
  const shared = cfg.value;
  const added = [], keptOff = [], same = [];
  for (const key of QUOTA_ONLINE_KEYS) {
    if (shared[key] === true) same.push(key);
    else if (shared[key] === false) keptOff.push(key);
    else { shared[key] = true; added.push(key); }
  }
  if (added.length && !dry) {
    try {
      mkdirSync(home, { recursive: true });
      writeFileSync(file, JSON.stringify(shared, null, 2) + "\n");
    } catch (e) {
      return { file, state: "skipped", added: [], keptOff, same, reason: e?.message ?? String(e) };
    }
  }
  return { file, state: added.length ? "enabled" : "same", added, keptOff, same };
}

// Adds or updates what the Agent Usage mod needs for quota readings. A dry run writes nothing.
export function setupQuota(home, ctx, env = process.env, { dry = false } = {}) {
  return {
    package: QUOTA_PACKAGE,
    claude: setupClaudeQuota(home, env, dry),
    pi: setupPiQuota(home, ctx, env, dry),
    online: setupOnlineQuota(home, dry),
  };
}

// The lines an install or an apply prints for what setupQuota did (or would do).
export function quotaNotes(q, dry = false) {
  if (!q) return [];
  const out = [];
  const c = q.claude;
  const backup = c.backup && !dry ? ` (backup ${c.backup})` : "";
  if (c.state === "added") out.push(`quota: Claude Code statusLine ${dry ? "would be added" : "added"} in ${c.file}${backup}`);
  else if (c.state === "updated") out.push(`quota: Claude Code statusLine ${dry ? "would be updated" : "updated"} in ${c.file}${backup}`);
  else if (c.state === "kept") out.push(`quota: kept the existing Claude Code statusLine in ${c.file} (${c.reason ?? "it does not run claude-statusline.mjs"})`);
  else if (c.state === "skipped") out.push(`quota: Kept ${c.file} as it is (${c.reason})`);
  const p = q.pi;
  const piBackup = p.backup && !dry ? ` (backup ${p.backup})` : "";
  if (p.state === "copied") out.push(`quota: Pi extension ${dry ? "would be copied" : "copied"} to ${p.destination} — run /reload in Pi${piBackup}`);
  else if (p.state === "updated") out.push(`quota: Pi extension ${dry ? "would be updated" : "updated"} at ${p.destination} — run /reload in Pi${piBackup}`);
  else if (p.state === "skipped") out.push(`quota: Pi extension not changed: ${p.reason}`);
  const o = q.online;
  if (o.added.length) out.push(`quota: online checks ${dry ? "would be enabled" : "enabled"} in shared.json: ${o.added.join(", ")}`);
  if (o.keptOff?.length) out.push(`quota: online checks kept off in shared.json: ${o.keptOff.join(", ")}`);
  if (o.state === "skipped") out.push(`quota: online checks not changed: ${o.reason}`);
  if (!out.length) out.push("quota: Claude statusLine, Pi extension and online checks already in place (nothing to change)");
  return out;
}
