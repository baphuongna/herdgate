/**
 * The provider quota behind each agent on this host — read once, by presence, and
 * authenticated against the configured quota endpoints.
 *
 * What comes back is the host's `HostQuota` document (02-spec §2 of the usage-quota
 * spec): one account per credential found, each with its windows (5-hour, weekly,
 * a token plan…) as percentages and reset times, or a status that says why nothing
 * was read. The tokens and keys it used ride along as a non-enumerable `secrets`
 * list so a printer can redact them; `JSON.stringify` never emits it.
 */
import { existsSync, openSync, readSync, closeSync, readFileSync, statSync } from "node:fs";
import { decayRateLimit, rateLimitWait, recordRateLimit } from "./quota-backoff.mjs";
import { join } from "node:path";
import { hostname, homedir } from "node:os";
import { resolveHerdr } from "./local.mjs";
import { execFile } from "node:child_process";

const URLS = {
  claude: "https://api.anthropic.com/api/oauth/usage",
  codex: "https://chatgpt.com/backend-api/wham/usage",
  zai: "https://api.z.ai/api/monitor/usage/quota/limit",
};
/** Paseo sends a desktop browser's User-Agent to the ChatGPT backend; an unknown agent is refused. */
const DESKTOP_UA = "Mozilla/5.0 (X11; Linux x86_64; rv:134.0) Gecko/20100101 Firefox/134.0";
/** How much of a Pi session file is read to learn which provider served the last message (S4). */
const TAIL_BYTES = 64 * 1024;
const ORDER = ["claude", "codex", "pi:openai-codex", "pi:zai", "pi:chiase", "pi:cliproxy", "antigravity"];
/** S3: live agents' groups first (claude, codex, pi, agy, then others by name); inside a group the serving provider first (S4). */
function orderAccounts(live, serving) {
  const group = agent => ["claude", "codex", "pi", "agy"].indexOf(agent);
  return (a, b) => {
    const ga = group(a.agent), gb = group(b.agent);
    const liveGap = Number(live.has(b.agent)) - Number(live.has(a.agent));
    if (liveGap) return liveGap;
    if (ga !== gb) return (ga === -1 ? 99 : ga) - (gb === -1 ? 99 : gb);
    const servingGap = Number(serving.has(b.source)) - Number(serving.has(a.source));
    if (servingGap) return servingGap;
    return ORDER.indexOf(a.source) - ORDER.indexOf(b.source);
  };
}
const PI_PROVIDER_SOURCE = { zai: "pi:zai", glm: "pi:zai", "openai-codex": "pi:openai-codex", chiase: "pi:chiase", cliproxy: "pi:cliproxy" };

const readJson = path => {
  try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; }
};
const isPlainObject = value => value instanceof Object && !(value instanceof Array);
const asObject = value => (isPlainObject(value) ? value : null);
const finite = value => typeof value === "number" && value === value && value !== Infinity && value !== -Infinity ? value : null;
/** Epoch seconds (Codex) or milliseconds (z.ai) for a number; an ISO string (Claude, microseconds) is parsed. */
const epochMs = value => {
  const n = finite(value);
  if (n !== null) return n > 1e12 ? n : n * 1000;
  const text = typeof value === "string" ? value : "";
  return text ? Date.parse(text) || null : null;
};
const percent = value => {
  const n = finite(value);
  return n === null ? null : n < 0 ? 0 : n > 100 ? 100 : n;
};

function windowOf(id, label, usedPct, resetsAt, windowSeconds = null) {
  return { id, label, usedPct: usedPct === undefined ? null : usedPct, resetsAt: resetsAt ?? null, windowSeconds };
}

// --- the three normalizers, one per provider, written against 03-sources.md ---

function claudeWindows(body) {
  const windows = [];
  const five = asObject(body?.five_hour);
  const week = asObject(body?.seven_day);
  if (five) windows.push(windowOf("5h", "5h", percent(five.utilization_precise ?? five.utilization), epochMs(five.resets_at)));
  if (week) windows.push(windowOf("wk", "wk", percent(week.utilization_precise ?? week.utilization), epochMs(week.resets_at)));
  for (const limit of Array.isArray(body?.limits) ? body.limits : []) {
    const entry = asObject(limit);
    if (!entry || entry.kind === "session" || entry.kind === "weekly_all") continue;
    windows.push(windowOf(String(entry.kind), String(entry.kind), percent(entry.percent_precise ?? entry.percent), epochMs(entry.resets_at)));
  }
  return windows;
}

function codexWindows(body) {
  const rate = asObject(body?.rate_limit);
  const one = (id, label, raw) => {
    const w = asObject(raw);
    if (!w) return null;
    const seconds = finite(w.limit_window_seconds);
    return windowOf(id, label, percent(w.used_percent), epochMs(w.reset_at), seconds);
  };
  return [one("5h", "5h", rate?.primary_window), one("wk", "wk", rate?.secondary_window)].filter(Boolean);
}

function zaiWindows(body) {
  const windows = [];
  for (const limit of Array.isArray(asObject(body?.data)?.limits) ? body.data.limits : []) {
    const entry = asObject(limit);
    if (!entry) continue;
    const id = entry.type === "TIME_LIMIT" ? "time" : entry.type === "TOKENS_LIMIT" ? "tokens" : String(entry.type ?? "limit").toLowerCase();
    windows.push(windowOf(id, id, percent(entry.percentage), epochMs(entry.nextResetTime)));
  }
  return windows;
}

// --- discovery by presence: names of files and fields, never their values in the document ---

function discover(home, env, secrets, now) {
  const file = (relative) => join(home, relative);
  const accounts = [];
  const take = (value) => { if (typeof value === "string" && value.length >= 8) secrets.push(value); return value; };

  // Claude Code: ~/.claude/.credentials.json → claudeAiOauth.{accessToken,expiresAt,subscriptionType}
  const claude = asObject(asObject(readJson(file(".claude/.credentials.json")))?.claudeAiOauth);
  if (claude && typeof claude.accessToken === "string") {
    const expiresAt = finite(claude.expiresAt);
    const expired = expiresAt !== null && expiresAt <= now;
    accounts.push({
      source: "claude", agent: "claude", plan: typeof claude.subscriptionType === "string" ? claude.subscriptionType : null,
      token: expired ? null : take(claude.accessToken), status: expired ? "error" : null, why: expired ? "token-expired" : null,
    });
  } else accounts.push({ source: "claude", agent: "claude", plan: null, token: null, status: "no-credential", why: null });

  // Codex CLI: $CODEX_HOME/auth.json or ~/.codex/auth.json → tokens.{access_token,account_id}
  const codexHome = env.CODEX_HOME || file(".codex");
  const codexTokens = asObject(asObject(readJson(join(codexHome, "auth.json")))?.tokens);
  if (codexTokens && typeof codexTokens.access_token === "string") {
    accounts.push({ source: "codex", agent: "codex", plan: null, token: take(codexTokens.access_token), accountId: typeof codexTokens.account_id === "string" ? codexTokens.account_id : null, status: null, why: null });
  } else accounts.push({ source: "codex", agent: "codex", plan: null, token: null, status: "no-credential", why: null });

  // Pi: ~/.pi/agent/auth.json → zai.key | glm.key; openai-codex.{access,accountId}
  const pi = asObject(readJson(file(".pi/agent/auth.json"))) ?? {};
  const zaiKey = asObject(pi.zai)?.key ?? asObject(pi.glm)?.key;
  if (typeof zaiKey === "string") accounts.push({ source: "pi:zai", agent: "pi", plan: null, token: take(zaiKey), status: null, why: null });
  else accounts.push({ source: "pi:zai", agent: "pi", plan: null, token: null, status: "no-credential", why: null });
  const viaPi = asObject(pi["openai-codex"]);
  if (viaPi && typeof viaPi.access === "string") accounts.push({ source: "pi:openai-codex", agent: "pi", plan: null, token: take(viaPi.access), accountId: typeof viaPi.accountId === "string" ? viaPi.accountId : null, status: null, why: null });
  else accounts.push({ source: "pi:openai-codex", agent: "pi", plan: null, token: null, status: "no-credential", why: null });

  // Pi providers without a quota API (03-sources §1–§2): listed when configured, never called
  const providers = asObject(asObject(readJson(file(".pi/agent/models.json")))?.providers) ?? {};
  for (const name of ["chiase", "cliproxy"]) {
    accounts.push(providers[name] ? { source: `pi:${name}`, agent: "pi", plan: null, token: null, status: "unknown-source", why: "no-quota-api" }
                                  : { source: `pi:${name}`, agent: "pi", plan: null, token: null, status: "no-credential", why: null });
  }

  // Antigravity: its CLI refuses the account until the owner verifies it in a browser (03-sources, addendum)
  const antigravity = existsSync(file(".gemini/antigravity-cli/antigravity-oauth-token"));
  accounts.push(antigravity ? { source: "antigravity", agent: "agy", plan: null, token: null, status: "error", why: "verify-account" }
                            : { source: "antigravity", agent: "agy", plan: null, token: null, status: "no-credential", why: null });
  return accounts;
}

// --- the one call per account ---

async function callProvider(url, headers, timeoutMs, fetchImpl) {
  try {
    const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs), redirect: "error" });
    const retryAfter = response.headers.get("retry-after");
    const status = response.status;
    const text = await response.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = null; }
    return { status, retryAfter, body };
  } catch (error) {
    return { status: 0, retryAfter: null, body: null, error: error?.name === "TimeoutError" || error?.name === "AbortError" ? "timeout" : "network" };
  }
}

function requestFor(account, env) {
  const url = (key) => env[`HERDGATE_QUOTA_URL_${key.toUpperCase()}`] || URLS[key];
  const json = { Accept: "application/json" };
  if (account.source === "claude") return { url: url("claude"), headers: { ...json, Authorization: `Bearer ${account.token}`, "anthropic-beta": "oauth-2025-04-20" }, normalize: claudeWindows, plan: () => account.plan };
  if (account.source === "codex" || account.source === "pi:openai-codex") {
    const headers = { ...json, Authorization: `Bearer ${account.token}`, "User-Agent": DESKTOP_UA };
    if (account.accountId) headers["ChatGPT-Account-Id"] = account.accountId;
    return { url: url("codex"), headers, normalize: codexWindows, plan: body => (typeof body?.plan_type === "string" ? body.plan_type : null) };
  }
  return { url: url("zai"), headers: { ...json, Authorization: `Bearer ${account.token}` }, normalize: zaiWindows, plan: body => (typeof body?.data?.level === "string" ? body.data.level : null) };
}

async function readAccount(account, ctx) {
  const { now, env, fetchImpl, timeoutMs, backoff } = ctx;
  const out = { source: account.source, agent: account.agent, account: "", plan: account.plan, windows: [], status: account.status, why: account.why, retryAt: null, live: false, serving: false };
  if (account.status) return out;                                  // listed, never called (S1, S3)
  const waiting = rateLimitWait(account.source, now, backoff);
  if (waiting !== null) return { ...out, status: "rate-limited", why: "backoff", retryAt: waiting };
  const request = requestFor(account, env);
  const answer = await callProvider(request.url, request.headers, timeoutMs, fetchImpl);
  if (answer.status === 429) {
    const retryAt = recordRateLimit(account.source, answer.retryAfter, now, Math.random, backoff);
    return { ...out, status: "rate-limited", why: "http-429", retryAt };
  }
  if (answer.status === 401 || answer.status === 403) return { ...out, status: "error", why: "unauthorized" };
  if (answer.status !== 200 || !answer.body) return { ...out, status: "error", why: answer.error ?? `http-${answer.status}` };
  decayRateLimit(account.source, backoff);
  const plan = request.plan(answer.body);
  const windows = request.normalize(answer.body);
  if (windows.length === 0) return { ...out, status: "error", why: "no-windows" };
  return { ...out, status: "ok", plan, windows, why: answer.body?.rate_limit?.limit_reached ? "limit-reached" : null };
}

// --- which agents run here, and which provider served a Pi pane's last message (S4) ---

function panesWithAgent(node, out = []) {
  if (Array.isArray(node)) { for (const item of node) panesWithAgent(item, out); return out; }
  if (!node || typeof node !== "object") return out;
  if (typeof node.agent === "string" && node.agent_session !== undefined) out.push(node);
  for (const value of Object.values(node)) if (value && typeof value === "object") panesWithAgent(value, out);
  return out;
}

async function snapshotPanes(snapshot) {
  if (typeof snapshot === "function") return snapshot();
  const bin = resolveHerdr(process.env);
  if (!bin) return [];
  return new Promise(resolve => {
    execFile(bin, ["api", "snapshot"], { timeout: 4000, maxBuffer: 8 * 1024 * 1024, windowsHide: true }, (error, stdout) => {
      if (error) return resolve([]);
      try { resolve(panesWithAgent(JSON.parse(stdout)?.result?.snapshot)); } catch { resolve([]); }
    });
  });
}

function lastProvider(path) {
  try {
    const stat = statSync(path);
    const size = stat.size;
    if (size === 0) return null;
    const length = Math.min(size, TAIL_BYTES);
    const buffer = Buffer.alloc(length);
    const handle = openSync(path, "r");
    try { readSync(handle, buffer, 0, length, size - length); } finally { closeSync(handle); }
    const text = buffer.toString("utf8");
    let last = null;
    for (const match of text.matchAll(/"provider":"([A-Za-z0-9_.:-]+)"/g)) last = match[1];
    return last;
  } catch { return null; }
}

/**
 * Read the host's quota document.
 * @returns {Promise<HostQuota>} with a non-enumerable `secrets` list for the printer's redaction guard.
 */
export async function readHostQuota({ home = homedir(), now = Date.now(), fetch: fetchImpl = globalThis.fetch, timeoutMs = 8000, env = process.env, herdgate = "", host = hostname(), snapshot, onlySource } = {}) {
  const secrets = [];
  const backoff = { home, env };
  const found = discover(home, env, secrets, now);
  const raw = await snapshotPanes(snapshot);
  const panes = Array.isArray(raw) ? raw : panesWithAgent(raw);
  const live = new Set(panes.map(pane => pane.agent).filter(Boolean));
  const piPanes = panes.filter(pane => pane.agent === "pi" && pane.agent_session?.kind === "path" && typeof pane.agent_session.value === "string");
  const serving = new Set();
  for (const pane of piPanes) {
    const source = PI_PROVIDER_SOURCE[lastProvider(pane.agent_session.value)];
    if (source) serving.add(source);
  }
  found.sort(orderAccounts(live, serving));
  const accounts = [];
  for (const account of found) {
    // Select before both the provider request and any changes to its backoff.
    if (onlySource !== undefined && account.source !== onlySource) continue;
    const read = await readAccount(account, { now, env, fetchImpl, timeoutMs, backoff });
    accounts.push({ ...read, live: live.has(account.agent), serving: serving.has(account.source) });
  }
  const quota = { host, herdgate, readAt: now, accounts };
  Object.defineProperty(quota, "secrets", { value: secrets, enumerable: false });
  return quota;
}

/** Replaces every credential the read used with `<redacted>`; a belt over the document's labels. */
export function redactQuota(text, quota) {
  let out = String(text);
  for (const secret of quota?.secrets ?? []) out = out.split(secret).join("<redacted>");
  return out;
}
