// D21/D22: scripts/alive-keys.mjs resolves literals and template families, and says how many dictionary keys the
// carried-over logic (`src/lib`) reaches. The numbers below were measured, not chosen (06-copy.md §2 says 135).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { aliveKeys, declaredKeys, tokensOf } from "../scripts/alive-keys.mjs";

const lib = fileURLToPath(new URL("../src/lib", import.meta.url));
const dictionary = readFileSync(new URL("../src/lib/i18n.ts", import.meta.url), "utf8");

test("tokensOf reads literals and templates, skips comments, and turns a template with a hole into a family", () => {
  const { literals, families } = tokensOf([
    '// "in.a.comment"',
    '/* "in.a.block" */',
    'const a = "plain.key"; const b = \'single.key\'; const c = `no.hole`;',
    "const d = t(`agents5.phase.${p}`); const e = `${a}px`; const f = `x.${n}.y`;",
  ].join("\n"));
  assert.deepEqual([...literals].sort(), ["no.hole", "plain.key", "single.key"]);
  assert.equal(families.length, 2);
  assert.ok(families[0]!.test("agents5.phase.working"));
  assert.ok(!families[0]!.test("agents5.outcome.working"));
});

test("declaredKeys lists every key of the English dictionary", () => {
  const keys = declaredKeys(dictionary);
  assert.equal(new Set(keys).size, keys.length, "a duplicated key");
  assert.ok(keys.includes("agents5.phase.working"));
});

test("a family reaches the declared keys it spells, and only those", () => {
  const declared = ["agents5.phase.working", "agents5.phase.blocked", "agents5.outcome.running"];
  // aliveKeys scans a directory; the family logic itself is tokensOf + the regex, exercised here on strings
  const [family] = tokensOf("t(`agents5.phase.${p}`)").families;
  assert.deepEqual(declared.filter((key) => family!.test(key)), ["agents5.phase.working", "agents5.phase.blocked"]);
});

// Re-measured at learn-01 (2026-12-14): the composer mode table (`src/lib/client/composer-mode.ts`) names three message
// keys as table rows (`composer.send`, `composer.sendPrompt`, `composer.write`), so `src/lib` reaches 141, 137 dotted.
// Re-measured at learn-12 (2026-12-15): the three form models (`new-dialog-model.ts`, the only one that names keys) carry
// the kind labels and the refusal reasons (+9); at learn-09 the Settings row registry (`src/lib/client/settings-meta.ts`) names
// every row's label key and its value summaries (+46, none a plain word) — combined, measured at the merge: 196 keys, 192 dotted.
// Re-measured at learn-usage (2026-12-15): `src/lib/client/usage-format.ts` names the four `ux.usage.ago.*` words (+4) — 200 keys, 196 dotted.
// Re-measured at learn-usage 03 (2026-12-15): `src/lib/client/reset-words.ts` names the five `agents5.errorClass.*`
// class words and the six `agents5.reset.*` words (+11) and keeps the generic `agents5.errorClass` — 211 keys, 207 dotted.
// Re-measured at herdgate-teams 08 C (2026-12-16): the Agents section's name and description in `SECTION_META` (+2) — 213 keys, 209 dotted.
// Re-measured at learn-orca-paseo-3 ticket 02 (2026-12-16): the two push rows in the Settings registry (+2) — 215 keys, 211 dotted.
// Re-measured at retire-dev-loop (2026-12-20): the LoopStatusCard and its client code left with the dev-loop plugin, and with
// them the nineteen `ux.learn.*` words only they named by plain match (−19; twenty-one keys left the dictionary) — 196 keys, 192 dotted.
test("src/lib reaches 196 keys by plain match, of which 192 have a dotted name (the 06-copy.md figure, +2 at learn-01, +9 at learn-12, +46 at learn-09, +4 at learn-usage, +11 at learn-usage 03, +2 at teams 08 C, +2 at learn-3 push, −19 at retire-dev-loop) and 21 only via families", () => {
  const { reachable, familyOnly } = aliveKeys(lib, declaredKeys(dictionary));
  assert.equal(reachable.length, 196);
  assert.deepEqual(reachable.filter((key) => !key.includes(".")).sort(), ["attach", "outcome", "replies", "unverified"]);
  assert.equal(reachable.filter((key) => key.includes(".")).length, 192);
  assert.equal(familyOnly.length, 21);
});
