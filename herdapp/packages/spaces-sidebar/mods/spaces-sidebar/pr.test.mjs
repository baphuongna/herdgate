import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const PR_FIELDS = "id,number,title,url,state,isDraft,headRefName,headRepository,updatedAt,statusCheckRollup,reviewDecision,mergeStateStatus";

function load(features = null) {
  const calls = [];
  const exec = async (cmd, args, opts) => {
    calls.push({ cmd, args, opts });
    return { code: 0, stdout: "[]" };
  };
  const host = { exec, shared: (k) => (k === "herdgate.features" ? features : null) };
  const pr = functionsFrom(new URL("./pr.js", import.meta.url), host,
    ["POLL_MS", "TIMEOUT", "enabled", "githubRepository", "githubRemote", "githubRemotes", "prBinding", "prAppearance", "pickPrs", "lookup", "PRStatus"]);
  return { pr, calls };
}

test("only GitHub remotes are used, and their repositories are owner/name", () => {
  const { pr } = load();
  assert.equal(pr.githubRepository("https://github.com/munza/herdr-mods.git"), "munza/herdr-mods");
  assert.equal(pr.githubRepository("git@github.com:owner/repo"), "owner/repo");
  assert.equal(pr.githubRepository("ssh://git@github.com/owner/repo.git"), "owner/repo");
  assert.equal(pr.githubRepository("https://gitlab.com/owner/repo.git"), null);
  assert.equal(pr.githubRepository("https://github.com/owner/repo/extra"), null);
  assert.equal(pr.githubRepository("git@github.com.evil/owner/repo"), null);
  const output = [
    "remote.origin.url https://gitlab.com/team/app.git",
    "remote.upstream.url git@github.com:Team/App.git",
    "remote.fork.url git@github.com:someone/app.git",
  ].join("\n");
  assert.equal(pr.githubRemote(output), "Team/App");
  assert.equal(pr.githubRemote(""), null);
  assert.deepEqual(Array.from(pr.githubRemotes(`${output}\nremote.again.url https://github.com/team/app`)), ["Team/App", "someone/app"]);
  assert.deepEqual(Array.from(pr.githubRemotes("")), []);
});

test("branch.<branch>.herdr-pr binds an explicit PR, last value wins, malformed values are ignored", () => {
  const { pr } = load();
  assert.deepEqual({ ...pr.prBinding("branch.feat/x.herdr-pr Team/App#12", "feat/x") }, { repository: "Team/App", number: 12 });
  assert.deepEqual({ ...pr.prBinding("branch.feat/x.herdr-pr Team/App#12\nbranch.feat/x.herdr-pr Team/App#34", "feat/x") }, { repository: "Team/App", number: 34 });
  assert.equal(pr.prBinding("branch.other.herdr-pr Team/App#12", "feat/x"), null);
  assert.equal(pr.prBinding("branch.feat/x.herdr-pr Team/App#zero", "feat/x"), null);
  assert.equal(pr.prBinding("branch.feat/x.herdr-pr Team/App#0", "feat/x"), null);
  assert.equal(pr.prBinding("branch.feat/x.herdr-pr", "feat/x"), null);
  assert.equal(pr.prBinding("branch.feat/x.herdr-pr Team/App#12", "(detached)"), null);
  assert.equal(pr.prBinding("", "feat/x"), null);
});

test("a pull request's state picks its icon, color and label", () => {
  const { pr } = load();
  const look = (patch) => pr.prAppearance({ state: "OPEN", isDraft: false, mergeStateStatus: "BLOCKED", reviewDecision: "", statusCheckRollup: [], ...patch });
  assert.equal(look({ state: "MERGED", isDraft: true }).label, "Merged");
  assert.equal(look({ state: "CLOSED" }).label, "Closed");
  assert.equal(look({ isDraft: true, mergeStateStatus: "DIRTY" }).label, "Draft");
  assert.equal(look({ mergeStateStatus: "DIRTY", statusCheckRollup: [{ conclusion: "FAILURE" }] }).label, "Conflicts");
  assert.equal(look({ statusCheckRollup: [{ status: "COMPLETED", conclusion: "TIMED_OUT" }] }).label, "Checks failed");
  assert.equal(look({ statusCheckRollup: [{ state: "ERROR" }] }).label, "Checks failed");
  assert.equal(look({ reviewDecision: "CHANGES_REQUESTED" }).label, "Changes requested");
  assert.deepEqual({ ...look({ mergeStateStatus: "CLEAN", reviewDecision: "APPROVED" }) }, { icon: "pr", color: "ansi2", label: "Ready to merge", ready: true });
  assert.deepEqual({ ...look({ mergeStateStatus: "CLEAN", reviewDecision: "" }) }, { icon: "pr", color: "ansi2", label: "Ready to merge", ready: true });
  assert.deepEqual({ ...look({}) }, { icon: "pr", color: "ansi2", label: "Open", ready: false });
});

test("a branch shows its own pull requests, never a fork's, preferring open ones", () => {
  const { pr } = load();
  const base = { headRefName: "feat/login", headRepository: { nameWithOwner: "Team/App" }, repository: "Team/App" };
  const list = [
    { ...base, id: "1", number: 1, state: "MERGED", updatedAt: "2026-01-01" },
    { ...base, id: "2", number: 2, state: "OPEN", updatedAt: "2026-01-02" },
    { ...base, id: "3", number: 3, state: "OPEN", updatedAt: "2026-01-03", headRefName: "other" },
    { ...base, id: "4", number: 4, state: "OPEN", updatedAt: "2026-01-04", headRepository: { nameWithOwner: "fork/App" } },
    { ...base, id: "2", number: 2, state: "OPEN", updatedAt: "2026-01-02" },
  ];
  assert.deepEqual(Array.from(pr.pickPrs(list, "feat/login", ["team/app"]), (x) => x.number), [2]);
  assert.deepEqual(Array.from(pr.pickPrs(list, "feat/login", ["TEAM/APP"]), (x) => x.number), [2]);
  // No open one: the newest match, not the oldest merged history.
  const closed = list.map((x) => ({ ...x, state: "MERGED" }));
  assert.deepEqual(Array.from(pr.pickPrs(closed, "feat/login", ["team/app"]), (x) => x.number), [2]);
  // Missing head repository is allowed when there is one known repository.
  const noHead = [{ id: "x", number: 7, state: "OPEN", headRefName: "feat/login", updatedAt: "2026-01-01" }];
  assert.deepEqual(Array.from(pr.pickPrs(noHead, "feat/login", ["team/app"]), (x) => x.number), [7]);
  assert.deepEqual(Array.from(pr.pickPrs(noHead, "feat/login", ["team/app", "team/other"]), (x) => x.number), [7]);
});

test("a lookup asks gh with the repository and branch and stamps the repository on each result", async () => {
  const calls = [];
  const pr = functionsFrom(new URL("./pr.js", import.meta.url), {
    exec: async (cmd, args, opts) => {
      calls.push([cmd, ...args, opts.timeout]);
      return { code: 0, stdout: JSON.stringify([
        { id: "1", number: 9, state: "OPEN", headRefName: "feat/x", headRepository: { nameWithOwner: "Team/App" }, updatedAt: "2026-01-01", title: "X", url: "https://github.com/Team/App/pull/9" },
      ]) };
    },
    shared: () => null,
  }, ["lookup", "TIMEOUT"]);
  const { prs } = await pr.lookup({ repositories: ["Team/App"], branch: "feat/x" });
  assert.equal(prs.length, 1);
  assert.equal(prs[0].repository, "Team/App");
  assert.equal(calls[0][0], "gh");
  assert.deepEqual(calls[0].slice(1, 9), ["pr", "list", "--repo", "Team/App", "--head", "feat/x", "--state", "all"]);
  assert.equal(calls[0].at(-1), 20000);
});

test("a lookup asks every GitHub remote, tolerates one failing repository, and throws only if all fail", async () => {
  const calls = [];
  const run = async (cmd, args) => {
    calls.push([...args]);
    const repo = args[args.indexOf("--repo") + 1];
    if (repo === "Bad/Repo") return { code: 1, stderr: "no access" };
    return { code: 0, stdout: JSON.stringify([
      { id: `${repo}#1`, number: 1, state: "OPEN", headRefName: "feat/x", headRepository: { nameWithOwner: repo }, updatedAt: "2026-01-01" },
    ]) };
  };
  const pr = functionsFrom(new URL("./pr.js", import.meta.url), { exec: run, shared: () => null }, ["lookup"]);
  const found = await pr.lookup({ repositories: ["Bad/Repo", "Team/App", "Other/App"], branch: "feat/x" }, run);
  assert.deepEqual(Array.from(found.prs, (p) => p.repository), ["Team/App", "Other/App"]);
  assert.equal(calls.filter((c) => c[1] === "list").length, 3);
  // All failing throws the first error.
  await assert.rejects(() => pr.lookup({ repositories: ["Bad/Repo"], branch: "feat/x" }, run), /no access/);
  // One success with no PRs is not an error even if another repository failed.
  const empty = await pr.lookup({ repositories: ["Bad/Repo", "Empty/Repo"], branch: "feat/x" }, async (cmd, args) => {
    const repo = args[args.indexOf("--repo") + 1];
    return repo === "Bad/Repo" ? { code: 1, stderr: "no access" } : { code: 0, stdout: "[]" };
  });
  assert.equal(empty.prs.length, 0);
});

test("an explicit binding asks gh pr view and is stamped with its repository", async () => {
  const calls = [];
  const run = async (cmd, args) => {
    calls.push([...args]);
    return { code: 0, stdout: JSON.stringify({
      id: "7", number: 12, state: "OPEN", isDraft: false, headRefName: "renamed-branch",
      headRepository: { nameWithOwner: "Team/App" }, updatedAt: "2026-01-01", title: "Bound", url: "https://github.com/Team/App/pull/12",
    }) };
  };
  const pr = functionsFrom(new URL("./pr.js", import.meta.url), { exec: run, shared: () => null }, ["lookup", "TIMEOUT"]);
  const { prs } = await pr.lookup({ repositories: ["Other/App"], branch: "main", binding: { repository: "Team/App", number: 12 } }, run);
  assert.equal(prs.length, 1);
  assert.equal(prs[0].repository, "Team/App");
  assert.equal(prs[0].number, 12);
  assert.deepEqual(calls[0].slice(0, 4), ["pr", "view", "12", "--repo"]);
  assert.equal(calls[0][4], "Team/App");
  assert.equal(calls[0][5], "--json");
  assert.equal(calls[0][6], PR_FIELDS);
  assert.equal(calls.some((c) => c[1] === "list"), false);
});

test("refresh asks once per branch and poll interval, keeps old PRs on error, prunes removed places", async () => {
  let answer = { code: 0, stdout: JSON.stringify([
    { id: "1", number: 9, state: "OPEN", headRefName: "feat/x", headRepository: { nameWithOwner: "Team/App" }, updatedAt: "2026-01-01" },
  ]) };
  let ghCalls = 0;
  const pr = functionsFrom(new URL("./pr.js", import.meta.url), {
    exec: async () => { ghCalls++; return answer; },
    shared: () => null,
  }, ["POLL_MS", "PRStatus"]);
  const state = new pr.PRStatus();
  const jobs = [];
  let notifies = 0;
  const cx = { spawn(fn) { jobs.push(fn(cx)); }, notify() { notifies++; } };
  const settle = async () => { while (jobs.length) await Promise.all(jobs.splice(0)); };
  const place = { machine: null, top: "/repo", branch: "feat/x", repositories: ["Team/App"] };
  assert.equal(state.refresh(place, cx, 1000), true);
  assert.equal(state.refresh(place, cx, 1000), false); // in flight: not twice
  await settle();
  assert.equal(ghCalls, 1);
  assert.equal(state.of(null, "/repo", "feat/x").prs.length, 1);
  assert.equal(notifies, 1);
  assert.equal(state.refresh(place, cx, 1000 + pr.POLL_MS - 1), false);
  // main, master and detached branches are not asked about without a binding.
  assert.equal(state.refresh({ ...place, branch: "main" }, cx, 99999), false);
  assert.equal(state.refresh({ ...place, branch: "master" }, cx, 99999), false);
  assert.equal(state.refresh({ ...place, branch: "(detached)" }, cx, 99999), false);
  // A failed refresh keeps the same branch's last good PRs and records the error.
  answer = { code: 1, stderr: "gh: not logged in" };
  assert.equal(state.refresh(place, cx, 1000 + pr.POLL_MS), true);
  await settle();
  const entry = state.of(null, "/repo", "feat/x");
  assert.equal(entry.prs.length, 1);
  assert.match(entry.error, /not logged in/);
  // A place no longer listed is forgotten, but pruning keeps the branches we know.
  state.prune([place]);
  assert.ok(state.of(null, "/repo", "feat/x"));
  state.prune([{ ...place, branch: "other" }]);
  assert.equal(state.of(null, "/repo", "feat/x"), null);
  // A binding keeps a main-branch place alive in prune(), and can be fetched on main.
  const bound = { ...place, branch: "main", binding: { repository: "Team/App", number: 12 } };
  state.prune([bound]);
  assert.equal(state.refresh(bound, cx, 1_000_000), true);
  await settle();
  state.prune([bound]);
  assert.ok(state.of(null, "/repo", "main"));
});

test("two checkouts asking the same gh question share one command within the poll interval", async () => {
  let ghCalls = 0;
  const pr = functionsFrom(new URL("./pr.js", import.meta.url), {
    exec: async (cmd, args) => {
      ghCalls++;
      if (args[0] === "view") return { code: 0, stdout: JSON.stringify({ id: "1", number: 12, state: "OPEN", headRefName: "main" }) };
      return { code: 0, stdout: JSON.stringify([
        { id: "1", number: 9, state: "OPEN", headRefName: "feat/x", headRepository: { nameWithOwner: "Team/App" }, updatedAt: "2026-01-01" },
      ]) };
    },
    shared: () => null,
  }, ["POLL_MS", "PRStatus"]);
  const state = new pr.PRStatus();
  const jobs = [];
  const cx = { spawn(fn) { jobs.push(fn(cx)); }, notify() {} };
  const settle = async () => { while (jobs.length) await Promise.all(jobs.splice(0)); };
  const a = { machine: null, top: "/repo", branch: "feat/x", repositories: ["Team/App"] };
  const b = { machine: null, top: "/repo-wt", branch: "feat/x", repositories: ["Team/App"] };
  assert.equal(state.refresh(a, cx, 1000), true);
  await settle();
  assert.equal(ghCalls, 1);
  assert.equal(state.refresh(b, cx, 1000), true);
  await settle();
  assert.equal(ghCalls, 1); // cached gh answer, no second command
  assert.equal(state.of(null, "/repo-wt", "feat/x").prs.length, 1);
  // After the poll interval the cache expires and the command runs again.
  assert.equal(state.refresh(a, cx, 1000 + pr.POLL_MS), true);
  await settle();
  assert.equal(ghCalls, 2);
});

test("the feature switch is on unless set to false", () => {
  assert.equal(load(null).pr.enabled(), true);
  assert.equal(load({}).pr.enabled(), true);
  assert.equal(load({ pr_status: false }).pr.enabled(), false);
});
