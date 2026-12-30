import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { TEAM_COMMANDS } from "../plugin/agents/server/team-cli.mjs";

const root = join(import.meta.dirname, "..");
const controlModule = "../plugin/agents/server/control.mjs";

test('local pipeline uses the hardened Git reader', () => {
  const pipeline = readFileSync(join(root, 'experiments/pi-spawn/pipeline.mjs'), 'utf8');
  assert.ok(pipeline.includes("gitRead(['-C', worktree, 'diff', '--stat'])"), 'the reviewer diff read goes through gitRead');
  assert.ok(pipeline.includes('env: scrubEnv()'), 'git writes run with the scrubbed env');
});

// index.mjs's allow-list is the public CLI surface; the renderer's `case "…":` labels (render.mjs) are the
// commands it can print. The two agree or a command is unreachable — read, because both are literals.

// The public CLI dispatch in `server/index.mjs` has an allow-list (`agentCommands`); a `case` added to
// `delegate.mjs` but not to that list is unreachable from `herdgate agents <cmd>` — the CLI `review` of
// O9-2 shipped that way and only a run against the real plugin showed it ("The dashboard opens from a
// Herdgate Agents keybinding…"). Every case label of the delegate's switch must be a public command.
test("CLI lint: every command the renderer has a case for is a public agent command in index.mjs", () => {
  const root = join(import.meta.dirname, "..");
  const index = readFileSync(join(root, "plugin/agents/server/index.mjs"), "utf8");
  const delegate = readFileSync(join(root, "plugin/agents/server/render.mjs"), "utf8");
  const listed = new Set([...index.match(/const agentCommands = new Set\(\[([^\]]*)\]\)/)![1].matchAll(/"([a-z-]+)"/g)].map((m) => m[1]));
  const cases = new Set([...delegate.matchAll(/^\s+case "([a-z-]+)":/gm)].map((m) => m[1]));
  assert.ok(cases.size >= 10, `parse found only ${cases.size} cases`);
  assert.deepEqual([...cases].filter((name) => !listed.has(name)), [], "renderer cases missing from index.mjs agentCommands");
});

test("approver CLI lint: index.mjs lists every team command (the commands themselves are driven in test/agents-team-approver.test.ts)", () => {
  const indexText = readFileSync(join(root, "plugin/agents/server/index.mjs"), "utf8");
  for (const cmd of TEAM_COMMANDS) assert.match(indexText, new RegExp(`"${cmd}"`), `index.mjs agentCommands must include ${cmd}`);
});


test("CLI lint: the dispatch knows nothing about milestones — the index is an adapter call, not a herdgate agents subcommand", () => {
  const root = join(import.meta.dirname, "..");
  const index = readFileSync(join(root, "plugin/agents/server/index.mjs"), "utf8");
  assert.equal(/milestone/i.test(index), false, "the plugin's CLI surface is unchanged by O9-5");
});

test("control.mjs lint: every place that sets the code sets the reason, and every place that clears the code clears the reason", async () => {
  // The pair is written and cleared together or it drifts: a worker that failed once and was then
  // launched cleanly would keep showing a `why:` for an error that is over. `control.mjs` ships no
  // declaration file, so the sites are read, not driven: a successful re-dispatch needs a whole
  // Herdr (the CLI fixture), which this file does not build.
  const source = readFileSync(new URL(controlModule, import.meta.url), "utf8");
  const sets = source.split("worker.errorDetail = errorDetailOf(error)").length - 1;
  assert.equal(sets, 2, "the two places that assign `worker.error` (the prompt, the launch) carry their reason");
  assert.equal(source.split("error: diagnostic(error), errorDetail: errorDetailOf(error)").length - 1, 1,
    "and `retire` carries it on the worker it returns");
  assert.equal(source.split("worker.error = diagnostic(error)").length - 1, 2, "two assignments, two reasons: the counts move together");
  assert.ok(source.includes("error: undefined, errorStage: undefined, errorDetail: undefined"),
    "a dispatch that goes out clears the code and the reason together");
  assert.ok(source.includes('for (const field of ["error", "errorDetail", "errorStage", "cleanup"]) delete worker[field]'),
    "a fresh launch clears them too");
  assert.ok(source.includes("delete worker.errorDetail"), "and an observation that sees the prompt land does the same");
});
