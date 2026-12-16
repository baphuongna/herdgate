import { homedir } from "node:os";
import { join, dirname } from "node:path";
// Reads and writes of the wait book are kept apart: a read must never create the file.
import { readFileSync } from "node:fs";
import { mkdirSync, writeFileSync, renameSync, chmodSync, rmSync } from "node:fs";

export const WAIT_FLOOR_MS = [300_000, 900_000, 1_800_000, 3_600_000];
const WAIT_CAP_MS = 3_600_000;
const JITTER_SHARE = 0.2;
const JITTER_CAP_MS = 120_000;

export function backoffFilePath(home = homedir(), env = process.env) {
  const base = env?.HERDGATE_STATE_DIR || join(home || homedir(), ".local", "state", "herdgate");
  return join(base, "quota", "backoff.json");
}

function contextPath(context) {
  return backoffFilePath(context?.home, context?.env);
}

function readBook(path) {
  try {
    const raw = JSON.parse(readFileSync(path, "utf8"));
    const accounts = raw && typeof raw === "object" && raw.accounts && typeof raw.accounts === "object" ? raw.accounts : {};
    const clean = {};
    for (const [name, value] of Object.entries(accounts)) {
      const strikes = Number(value?.strikes);
      const retryAt = Number(value?.retryAt);
      if (typeof name === "string" && Number.isInteger(strikes) && strikes > 0) {
        clean[name] = { strikes: Math.min(strikes, WAIT_FLOOR_MS.length), retryAt: Number.isFinite(retryAt) ? retryAt : 0 };
      }
    }
    return { v: 1, accounts: clean };
  } catch {
    return { v: 1, accounts: {} };
  }
}

function writeBook(path, book) {
  let staged = null;
  try {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    staged = `${path}.${Date.now()}.${process.pid}.tmp`;
    writeFileSync(staged, JSON.stringify(book, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    try { chmodSync(staged, 0o600); } catch { /* best effort on filesystems without modes */ }
    renameSync(staged, path);
  } catch {
    /* quota reading must keep working when the state directory is unwritable */
  } finally {
    if (staged !== null) rmSync(staged, { force: true });
  }
}

function waitFor(account, now, context) {
  const path = contextPath(context);
  const entry = readBook(path).accounts[account];
  if (entry && entry.retryAt > now) return entry.retryAt;
  return null;
}

export function rateLimitWait(account, now = Date.now(), context = {}) {
  return waitFor(account, now, context);
}

export function assertNotRateLimited(account, now = Date.now(), context = {}) {
  const retryAt = waitFor(account, now, context);
  if (retryAt !== null) {
    const error = new Error(`quota wait active until ${retryAt}`);
    error.retryAt = retryAt;
    throw error;
  }
}

function headerWaitMs(retryAfter, now) {
  if (retryAfter === null || retryAfter === undefined) return 0;
  if (typeof retryAfter === "number") return Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 0;
  const text = String(retryAfter).trim();
  if (!text) return 0;
  const seconds = Number(text);
  if (Number.isFinite(seconds)) return seconds > 0 ? seconds * 1000 : 0;
  const at = Date.parse(text);
  return Number.isFinite(at) ? Math.max(0, at - now) : 0;
}

export function recordRateLimit(account, retryAfter, now = Date.now(), random = Math.random, context = {}) {
  const path = contextPath(context);
  const book = readBook(path);
  const previous = book.accounts[account]?.strikes ?? 0;
  const strikes = Math.min(previous + 1, WAIT_FLOOR_MS.length);
  const floor = WAIT_FLOOR_MS[strikes - 1];
  const requested = headerWaitMs(retryAfter, now);
  const base = Math.min(WAIT_CAP_MS, Math.max(floor, requested));
  const chance = Math.min(1, Math.max(0, Number.isFinite(random) ? random : 0));
  const jitter = Math.floor(Math.min(base * JITTER_SHARE, JITTER_CAP_MS) * chance);
  const retryAt = now + Math.min(WAIT_CAP_MS, base + jitter);
  book.accounts[account] = { strikes, retryAt };
  writeBook(path, book);
  return retryAt;
}

export function decayRateLimit(account, context = {}) {
  const path = contextPath(context);
  const book = readBook(path);
  const current = book.accounts[account];
  if (!current) return;
  const strikes = current.strikes - 1;
  if (strikes <= 0) delete book.accounts[account];
  else book.accounts[account] = { strikes, retryAt: 0 };
  writeBook(path, book);
}
