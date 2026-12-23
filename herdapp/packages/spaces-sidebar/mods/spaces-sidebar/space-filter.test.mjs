import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const { matches, tokens } = functionsFrom(new URL("./filter.js", import.meta.url), {}, ["matches", "tokens"]);
const { spaceMatches, filterTree } = functionsFrom(new URL("./space-filter.js", import.meta.url), { matches }, ["spaceMatches", "filterTree"]);

const space = (id, name) => ({ r: { w: { id, name } }, kids: [] });
const git = (name, branch) => ({ name, branch });

test("a query matches every word of the drawn name, repo or branch", () => {
  const w = { id: "s1", name: "api" };
  const g = git("herdgate", "feat/login");
  assert.equal(spaceMatches(w, g, "api"), true);
  assert.equal(spaceMatches(w, g, "api login"), true);
  assert.equal(spaceMatches(w, g, "api login missing"), false);
  assert.equal(spaceMatches(w, g, "herd"), true);
  assert.equal(spaceMatches(w, g, "Login"), true);
  assert.equal(spaceMatches(w, null, ""), true);
  assert.equal(spaceMatches(w, null, "  "), true);
  // Hide names: only the made-up names are matched, never the real ones.
  const real = { id: "s1", name: "secret-api" };
  const realGit = git("hidden-repo", "feat/login");
  const shown = { space: "acorn", repo: "quiet-app", branch: "feat/amber" };
  assert.equal(spaceMatches(real, realGit, "acorn", shown), true);
  assert.equal(spaceMatches(real, realGit, "quiet", shown), true);
  assert.equal(spaceMatches(real, realGit, "amber", shown), true);
  assert.equal(spaceMatches(real, realGit, "secret", shown), false);
  assert.equal(spaceMatches(real, realGit, "hidden", shown), false);
  assert.equal(spaceMatches(real, realGit, "login", shown), false);
  assert.deepEqual(Array.from(tokens(" Api  LOGIN ")), ["api", "login"]);
  assert.equal(matches("", []), true);
  assert.equal(matches("x", [null, "", "x"]), true);
});

test("filtering keeps folders with a match, matching spaces keep their worktrees, and empty branches go", () => {
  const main = { r: { w: { id: "s1", name: "api" } }, kids: [{ w: { id: "s2", name: "login-fix" } }] };
  const tree = [
    { f: { id: "f1", name: "Work" }, subs: [{ f: { id: "f2", name: "Empty" }, subs: [], members: [space("s3", "docs")] }], members: [main, space("s4", "web")] },
    { f: { id: "f3", name: "Other" }, subs: [], members: [space("s5", "docs")] },
  ];
  const match = (w) => spaceMatches(w, null, "login");
  const out = filterTree(tree, match);
  assert.equal(out.length, 1);
  assert.equal(out[0].f.id, "f1");
  assert.equal(out[0].subs.length, 0);
  assert.equal(out[0].members.length, 1);
  assert.equal(out[0].members[0].r.w.id, "s1");
  assert.deepEqual(Array.from(out[0].members[0].kids, (k) => k.w.id), ["s2"]);
  // A worktree matching keeps its main space; the main space's other worktrees stay too.
  const out2 = filterTree([main], (w) => w.id === "s2");
  assert.equal(out2[0].r.w.id, "s1");
  assert.equal(out2[0].kids.length, 1);
  const out3 = filterTree([main], (w) => w.id === "s1");
  assert.equal(out3[0].kids.length, 1);
  assert.deepEqual(Array.from(filterTree(tree, () => false)), []);
});
