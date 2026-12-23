// Pull-request status for spaces: read-only, from the `gh` program on this computer, for the
// GitHub repositories a checkout's remotes point at. Adapted from better-sidebar's git/pr-status.js
// (Apache-2.0, Copyright 2026 Tawsif Aqib) and adam-sidebar's (MIT, Copyright (c) 2026 adembilge).
// Work runs apart from rendering: `check()` asks for a refresh when a place's git is read (a new
// branch, or the fallback poll), and the row reads what was last published. Nothing here changes
// anything on GitHub.

import { exec, shared } from "herdr";

export const POLL_MS = 60000;
export const TIMEOUT = 20000;
const FIELDS = "id,number,title,url,state,isDraft,headRefName,headRepository,updatedAt,statusCheckRollup,reviewDecision,mergeStateStatus";

// The switch in Herdgate Settings → Features. On unless set to false; gh is only asked for a
// GitHub repository whose branch is not main or master, or a branch with an explicit binding.
export const enabled = () => (shared("herdgate.features") ?? {}).pr_status !== false;

// The GitHub repository of a remote URL: "owner/repo", or null for any other host or shape.
// Only github.com is supported; never pass an arbitrary remote URL to gh.
export function githubRepository(url) {
  return /^(?:https?:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(String(url ?? "").trim())?.[1] ?? null;
}

// Every GitHub repository named by `git config --get-regexp '^remote\..*\.url$'`'s output,
// in order, ignoring duplicates that differ only by case.
export function githubRemotes(text) {
  const found = [];
  const seen = new Set();
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const url = line.replace(/^remote\.[^ ]+\.url\s+/, "");
    const repo = githubRepository(url);
    if (!repo) continue;
    const key = repo.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(repo);
  }
  return found;
}

// The first GitHub repository in `git config --get-regexp '^remote\..*\.url$'`'s output.
export function githubRemote(text) {
  return githubRemotes(text)[0] ?? null;
}

// An explicit PR binding for `branch` from `git config --get-regexp '^branch\..*\.herdr-pr$'`'s
// output: `owner/repo#N` on `branch.<branch>.herdr-pr`. The last matching line wins (as Git's
// own precedence); malformed values are ignored. Null when the branch has none.
export function prBinding(text, branch) {
  if (typeof branch !== "string" || !branch || branch === "(detached)") return null;
  let found = null;
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const m = /^branch\.(.+)\.herdr-pr[ \t]+(.+?)\s*$/.exec(line);
    if (!m || m[1] !== branch) continue;
    const b = /^([\w.-]+\/[\w.-]+)#([1-9][0-9]*)$/.exec(m[2].trim());
    found = b ? { repository: b[1], number: Number(b[2]) } : null;
  }
  return found;
}

// What a row says about a pull request: the icon file, the theme color's name, the word for its
// tooltip, and whether it is ready to merge. Terminal states win over draft and CI flags left
// over from when it was open.
export function prAppearance(pr) {
  if (pr.state === "MERGED") return { icon: "pr-merged", color: "ansi5", label: "Merged", ready: false };
  if (pr.state === "CLOSED") return { icon: "pr-closed", color: "ansi1", label: "Closed", ready: false };
  if (pr.isDraft) return { icon: "pr-draft", color: "dim", label: "Draft", ready: false };
  const failed = (pr.statusCheckRollup ?? []).some((check) =>
    ["FAILURE", "ERROR", "TIMED_OUT", "ACTION_REQUIRED", "STARTUP_FAILURE"].includes(
      String(check.conclusion || check.state || check.status).toUpperCase()));
  const open = (color, label, ready = false) => ({ icon: "pr", color, label, ready });
  if (pr.mergeStateStatus === "DIRTY") return open("ansi1", "Conflicts");
  if (failed) return open("ansi1", "Checks failed");
  if (pr.reviewDecision === "CHANGES_REQUESTED") return open("ansi3", "Changes requested");
  // CLEAN is GitHub's own "mergeable now": an empty decision means no review is required.
  if (pr.mergeStateStatus === "CLEAN" && (pr.reviewDecision === "APPROVED" || !pr.reviewDecision))
    return open("ansi2", "Ready to merge", true);
  return open("ansi2", "Open");
}

// The pull requests to show for `branch` in `repositories`: only those whose head is a branch of
// one of the checkout's own GitHub remotes (branch names are not unique across forks), one copy
// of each, newest first. A branch with open pull requests shows those; a reused branch otherwise
// shows its newest (not a historical merged one). At most three, to keep the row and tooltip bounded.
export function pickPrs(prs, branch, repositories) {
  const known = new Set([...repositories].map((r) => r.toLowerCase()));
  const seen = new Set();
  const matches = [];
  for (const pr of prs ?? []) {
    if (!pr || pr.headRefName !== branch) continue;
    const owner = pr.headRepository?.nameWithOwner?.toLowerCase();
    if (owner && !known.has(owner)) continue;
    const id = pr.id ?? `${pr.repository ?? ""}#${pr.number}`;
    if (seen.has(id)) continue;
    seen.add(id);
    matches.push(pr);
  }
  matches.sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
  const open = matches.filter((pr) => pr.state === "OPEN");
  return (open.length ? open : matches.slice(0, 1)).slice(0, 3);
}

const ghFailed = (r) => new Error(String(r?.stderr ?? "").trim() || "GitHub unavailable; check gh auth login");
const parseJson = (text, fallback, message) => {
  try { return JSON.parse(text || fallback); } catch { throw new Error(message); }
};

// Asks `gh` for the pull requests to show. `target` is { repositories: ["owner/repo", ...],
// branch, binding?: { repository, number } }: an explicit binding (`branch.<branch>.herdr-pr`)
// wins over matching branch names and asks `gh pr view` for that one PR. Without a binding, each
// repository is asked with `gh pr list --head <branch>`; a repository that fails doesn't hide the
// others, and only when every lookup fails is the error thrown. `run` is exec, for tests.
export async function lookup(target, run = exec) {
  const repositories = Array.isArray(target?.repositories) ? target.repositories.filter(Boolean)
    : target?.repository ? [target.repository] : [];
  const branch = target?.branch;
  const binding = target?.binding ?? null;
  if (binding) {
    const r = await run("gh", ["pr", "view", String(binding.number), "--repo", binding.repository, "--json", FIELDS], { timeout: TIMEOUT });
    if (r.code !== 0) throw ghFailed(r);
    const pr = parseJson(r.stdout, "{}", "gh returned something unreadable");
    return { prs: pr?.number ? [{ ...pr, repository: binding.repository }] : [] };
  }
  if (!branch) return { prs: [] };
  const all = [], errors = [];
  let answered = false;
  for (const repository of repositories) {
    const r = await run("gh", ["pr", "list", "--repo", repository, "--head", branch, "--state", "all", "--limit", "100", "--json", FIELDS], { timeout: TIMEOUT });
    if (r.code !== 0) { errors.push(ghFailed(r)); continue; }
    let data;
    try { data = parseJson(r.stdout, "[]", "gh returned something unreadable"); }
    catch (e) { errors.push(e); continue; }
    answered = true;
    for (const pr of Array.isArray(data) ? data : []) all.push({ ...pr, repository });
  }
  if (!answered && errors.length) throw errors[0];
  return { prs: pickPrs(all, branch, repositories) };
}

// One per sidebar: what it last learned for each [machine, repo top, branch]. `check()` calls
// refresh() after it reads a checkout's git; a place whose branch has not changed is asked again
// only after POLL_MS. `gh` results are cached for POLL_MS too, so two checkouts asking the same
// question (same repository, branch or binding) run one command.
export class PRStatus {
  constructor() {
    this.entries = new Map(); // key -> { at, prs, error }
    this.busy = new Set();
    this.cache = new Map(); // JSON [cmd, ...args] -> { at, result }
  }

  key(machine, top, branch) {
    return JSON.stringify([machine ?? null, top, branch]);
  }

  // exec for `lookup`: reuses a successful `gh` result no older than POLL_MS.
  cachedGh(now) {
    return async (cmd, args, opts) => {
      const key = JSON.stringify([cmd, ...args]);
      const hit = this.cache.get(key);
      if (hit && now - hit.at < POLL_MS) return hit.result;
      const result = await exec(cmd, args, opts);
      if (result.code === 0) this.cache.set(key, { at: now, result });
      return result;
    };
  }

  refresh(place, cx, now = Date.now()) {
    if (!place || !place.top || !place.branch) return false;
    const binding = place.binding ?? null;
    const repositories = Array.isArray(place.repositories) ? place.repositories.filter(Boolean)
      : place.repository ? [place.repository] : [];
    if (binding && !binding.repository) return false;
    if (!binding && (!repositories.length || place.branch === "(detached)" || place.branch === "main" || place.branch === "master")) return false;
    const key = this.key(place.machine, place.top, place.branch);
    const entry = this.entries.get(key);
    if ((entry && now - entry.at < POLL_MS) || this.busy.has(key)) return false;
    for (const [k, v] of this.cache) if (now - v.at >= POLL_MS) this.cache.delete(k);
    this.busy.add(key);
    cx.spawn(async (cx) => {
      let next;
      try {
        const { prs } = await lookup({ repositories, branch: place.branch, binding }, this.cachedGh(now));
        next = { at: now, prs, error: null };
      } catch (e) {
        // Keep the last good pull requests of this same branch on a failed refresh.
        next = { at: now, prs: this.entries.get(key)?.prs ?? [], error: String(e?.message ?? e) };
      } finally {
        this.busy.delete(key);
      }
      this.entries.set(key, next);
      cx.notify();
    });
    return true;
  }

  of(machine, top, branch) {
    return this.entries.get(this.key(machine, top, branch)) ?? null;
  }

  // Forgets branches and places no longer listed: `places` are the checkouts known now.
  prune(places) {
    const keep = new Set();
    for (const p of places ?? []) {
      if (!p?.top || !p.branch) continue;
      const repositories = Array.isArray(p.repositories) ? p.repositories.filter(Boolean)
        : p.repository ? [p.repository] : [];
      const askable = Boolean(p.binding?.repository)
        || (repositories.length > 0 && p.branch !== "(detached)" && p.branch !== "main" && p.branch !== "master");
      if (askable) keep.add(this.key(p.machine, p.top, p.branch));
    }
    for (const key of [...this.entries.keys()]) if (!keep.has(key)) this.entries.delete(key);
  }
}
