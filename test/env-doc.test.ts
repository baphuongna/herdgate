import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import test from "node:test";

// docs/ENVIRONMENT.md is written from the code by scripts/env-doc.mjs: the names, where each is read or
// set, and the default on the line that reads it; the "what" is scripts/env-descriptions.json, which
// must describe every name. `--check` fails on a name without a row, a row without a name, a description
// with no "what", or a document that is not what the code says.
test("docs/ENVIRONMENT.md lists every HERDGATE_*, HERDVIEW_* and HERDR_* name the code reads, and nothing else", () => {
  const out = execFileSync(process.execPath, [join(import.meta.dirname, "..", "scripts/env-doc.mjs"), "--check"], { encoding: "utf8" });
  assert.match(out, /docs\/ENVIRONMENT\.md is current \(\d+ names\)/);
});
