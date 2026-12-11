import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { deploy, parsePort, parseWindow, plan, probe, stageBuild, swapDir, UNIT } from "../scripts/deploy.mjs";

const scratch = (t: { after: (fn: () => void) => void }): string => {
  const dir = mkdtempSync(join(tmpdir(), "hv2-deploy-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const fakeProject = (dir: string): string => {
  const project = join(dir, "project");
  mkdirSync(join(project, ".next", "shell"), { recursive: true });
  mkdirSync(join(project, "public"), { recursive: true });
  mkdirSync(join(project, "scripts"), { recursive: true });
  mkdirSync(join(project, ".next", "cache"), { recursive: true });
  writeFileSync(join(project, ".next", "cache", "big.bin"), "x");
  writeFileSync(join(project, ".next", "BUILD_ID"), "abc");
  writeFileSync(join(project, ".next", "shell", "shell.json"), JSON.stringify({ version: "s1" }));
  writeFileSync(join(project, "public", "sw.js"), "//");
  writeFileSync(join(project, "package.json"), "{}");
  writeFileSync(join(project, "next.config.ts"), "export default {};");
  writeFileSync(join(project, "scripts", "operator-run.sh"), "node server/operator-main.ts\n");
  return project;
};

test("v2 never shares v1's unit or port: its own unit name, and 7474, 7475 and 7847 are refused", () => {
  assert.equal(UNIT, "herdview-v2-operator.service");
  assert.notEqual(UNIT, "herdview-operator.service");
  for (const port of [7474, 7475, 7847]) assert.throws(() => parsePort(port), /v1 or to a direct listener/);
  assert.equal(parsePort("7485"), 7485);
  assert.throws(() => parsePort("80"), /not a usable port/);
});

test("a window is at most two hours, and resident excludes an expiry", () => {
  assert.equal(parseWindow("90m").ms, 90 * 60_000);
  assert.throws(() => parseWindow("3h"), /over the 2 h/);
  assert.throws(() => plan({ resident: true, expiry: "2h", sha: "abcdef1", checkout: "/srv/x", tmpRoot: "/nowhere" }), /mutually exclusive/);
});

test("a resident plan needs a sha and a checkout outside /tmp", () => {
  assert.throws(() => plan({ resident: true, sha: "zzz", checkout: "/srv/x" }), /needs a checkout SHA/);
  assert.throws(() => plan({ resident: true, sha: "abcdef1", checkout: join(tmpdir(), "x"), tmpRoot: tmpdir().replace(/\\/g, "/") }), /outside \/tmp/);
});

test("a dry run lists the steps, names the staged files and writes nothing", async (t) => {
  const share = join(scratch(t), "share");
  const lines: string[] = [];
  const result = await deploy({ resident: true, sha: "abcdef1", checkout: "/srv/herdview_v2", share, dryRun: true, log: (line: string) => lines.push(line), run: () => { throw new Error("a dry run runs nothing"); } });
  assert.equal(result.dryRun, true);
  assert.ok(lines.every((line) => line.startsWith("would ")));
  assert.ok(lines.some((line) => line.includes(".next, public, package.json, next.config.ts")));
  assert.ok(lines.some((line) => line.includes("v1's herdview-operator.service is not touched")));
  assert.equal(existsSync(share), false);
});

test("staging copies exactly the runtime files and refuses a build that did not finish", (t) => {
  const dir = scratch(t);
  const project = fakeProject(dir);
  const staging = join(dir, "app.new");
  stageBuild(project, staging);
  for (const name of [".next/BUILD_ID", "public/sw.js", "package.json", "next.config.ts"]) assert.ok(existsSync(join(staging, name)), name);
  assert.equal(existsSync(join(staging, "scripts")), false, "source and scripts are not staged");
  assert.equal(existsSync(join(staging, ".next", "cache")), false, "the build cache (half the size of .next) is not staged");
  rmSync(join(project, ".next", "BUILD_ID"));
  assert.throws(() => stageBuild(project, join(dir, "again")), /did not finish/);
});

test("swapDir replaces the old directory whole and leaves no .old behind", (t) => {
  const dir = scratch(t);
  const target = join(dir, "app");
  mkdirSync(target);
  writeFileSync(join(target, "old.txt"), "old");
  const staging = join(dir, "app.new");
  mkdirSync(staging);
  writeFileSync(join(staging, "new.txt"), "new");
  swapDir(target, staging);
  assert.equal(readFileSync(join(target, "new.txt"), "utf8"), "new");
  assert.equal(existsSync(join(target, "old.txt")), false);
});

test("a real deploy builds, stages, installs the run script and restarts only v2's unit", async (t) => {
  const dir = scratch(t);
  const project = fakeProject(dir);
  const share = join(dir, "share");
  const unitDir = join(dir, "units");
  const commands: string[] = [];
  const result = await deploy({
    resident: true, sha: "abcdef1", checkout: project, share, unitDir, port: 7485, tmpRoot: "/nowhere",
    log: () => {}, run: (command: string, args: string[]) => { commands.push(`${command} ${args.join(" ")}`); return { status: 0 }; },
    probeIt: async () => ({ ok: true, id: "s1" }),
  });
  assert.equal(result.port, 7485);
  assert.deepEqual(commands, ["npm run build", "systemctl --user daemon-reload", `systemctl --user restart ${UNIT}`]);
  assert.equal(readFileSync(join(share, "port"), "utf8").trim(), "7485");
  assert.equal(readFileSync(join(share, "pinned"), "utf8").trim(), "abcdef1");
  assert.ok(existsSync(join(share, "app", ".next", "BUILD_ID")));
  assert.ok(existsSync(join(share, "run.sh")));
  assert.ok(existsSync(join(unitDir, `${UNIT}.d`, "resident.conf")));
});

test("the probe passes only when the listener serves the staged shell id", async (t) => {
  const dir = scratch(t);
  const project = fakeProject(dir);
  const answer = (id: string) => async () => ({ ok: true, status: 200, json: async () => ({ version: id }) }) as unknown as Response;
  assert.deepEqual(await probe({ port: 7485, app: project, fetchImpl: answer("s1"), wait: async () => {}, attempts: 2 }), { ok: true, id: "s1" });
  await assert.rejects(probe({ port: 7485, app: project, fetchImpl: answer("old"), wait: async () => {}, attempts: 2 }), /serves shell old/);
});

test("the resident run script points the Catalog Source route at the checkout's vendored images", () => {
  const script = readFileSync(new URL("../scripts/operator-run.sh", import.meta.url), "utf8");
  assert.match(script, /HERDVIEW_V2_VENDOR/);
  assert.match(script, /\$checkout\/\.\.\/herdview\/vendor/);
});
