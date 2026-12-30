/**
 * The Herdr app mod: manifest shape, and a real `herdr-app check`.
 *
 * `herdr-app check <mod folder>` is Herdr's own validator (docs/mods.md): it loads the
 * mod once and reports what is wrong. The app is not on every machine, so that part of
 * the suite is skipped when the binary is missing — the manifest assertions are not.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync, mkdtempSync, cpSync, rmSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { homedir, tmpdir } from "node:os";

const run = promisify(execFile);
const MOD = new URL("../app-mod/herdgate/", import.meta.url).pathname;

const manifest = JSON.parse(readFileSync(join(MOD, "mod.json"), "utf8"));
const source = readFileSync(join(MOD, "main.js"), "utf8");

test("mod.json: places the panel the way Herdr expects", () => {
  assert.ok(["right", "left", "top", "bottom", "none"].includes(manifest.place), "place is one Herdr knows");
  assert.equal(typeof manifest.size, "number");
  assert.equal(manifest.title, "herdgate");
});

const herdrApp = ["herdr-app", join(homedir(), ".local/bin/herdr-app")].find((p) => existsSync(p));

test("herdr-app check: Herdr's own validator accepts the mod", { skip: !herdrApp && "herdr-app is not installed" }, async () => {
  // Herdr writes generated files (jsconfig.json, *.d.ts) into the folder it checks, so run
  // it on a copy: the source tree stays exactly what a person would copy into mods/.
  const dir = mkdtempSync(join(tmpdir(), "herdgate-appmod-"));
  try {
    const copy = join(dir, "herdgate");
    cpSync(MOD, copy, { recursive: true });
    const { stdout, stderr } = await run(herdrApp!, ["check", copy], { timeout: 120_000 });
    assert.match(`${stdout}${stderr}`, /check passed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
