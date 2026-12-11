// Ticket 04 lint: the kit charter (04-base-ui.md section 4) as tests. Reads the source as text, so it needs no browser.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { AUDITED_FILES, CONCEPTS } from "../src/components/kit/concepts.ts";
import { TESTID, allTestIds } from "../scripts/testids.ts";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const kitDir = join(appRoot, "src/components/kit");
const galleryDir = join(appRoot, "src/app/kit");

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
const kitFiles = readdirSync(kitDir).filter((name) => /\.(tsx?|css)$/.test(name));
const scoped = [...kitFiles.map((name) => join(kitDir, name)), ...walk(galleryDir)].filter((file) => /\.(tsx?|css)$/.test(file));
const read = (file: string): string => readFileSync(file, "utf8");
/** Source with comments removed: a comment may name a colour or a path, code may not. */
const code = (file: string): string => read(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");

test("kit and gallery hold no colour literal, no inline style, no !important", () => {
  const offenders: string[] = [];
  for (const file of scoped) {
    const text = code(file);
    const where = relative(appRoot, file);
    if (/#[0-9a-fA-F]{3,8}\b/.test(text.replace(/&#\d+;/g, ""))) offenders.push(`${where}: hex colour`);
    if (/\b(rgba?|hsla?|oklch|oklab|lab|lch|color-mix)\(/.test(text)) offenders.push(`${where}: colour function`);
    if (/\bstyle=\{/.test(text) || /\bstyle="/.test(text)) offenders.push(`${where}: inline style`);
    if (/!important/.test(text)) offenders.push(`${where}: !important`);
  }
  assert.deepEqual(offenders, []);
});

// Tailwind scale names (px-3, rounded-sm, shadow-card, text-muted) are the system's; an arbitrary value (p-[13px],
// rounded-[7px], bg-[#fff], shadow-[...]) is a spacing, radius, shadow or colour literal in a class.
const ARBITRARY = /\b(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-x|space-y|w|h|min-w|min-h|max-w|max-h|size|top|left|right|bottom|inset|rounded(?:-[a-z]+)?|shadow|ring|border|text|bg|outline|leading|tracking|opacity)-\[/;

test("kit and gallery use scale utilities only: no arbitrary spacing, radius, shadow or colour value", () => {
  const offenders = scoped.filter((file) => ARBITRARY.test(code(file))).map((file) => relative(appRoot, file));
  assert.deepEqual(offenders, []);
  assert.ok(ARBITRARY.test("p-[13px]") && ARBITRARY.test("rounded-[7px]") && ARBITRARY.test("shadow-[0_0_4px_red]") && !ARBITRARY.test("data-[active]:bg-subtle"));
});

test("every kit file starts with a comment that names the base component it adapts, or why the base has nothing", () => {
  for (const name of kitFiles.filter((file) => file !== "index.ts")) {
    const source = read(join(kitDir, name));
    const head = source.slice(0, source.indexOf("*/") + 2);
    assert.ok(head.startsWith("/*"), `${name} has no leading comment`);
    assert.ok(/@tavrix\/components\/|Base: none|NEW\. The base has no/.test(head), `${name}: the leading comment names neither a base item nor why there is none`);
  }
});

test("a kit file imports the base through @tavrix/*, never a vendor path or the old kit (D15, 04-base-ui section 5)", () => {
  for (const file of scoped) {
    const text = code(file);
    assert.doesNotMatch(text, /herdview\/vendor|vendor\/tavrix/, `${relative(appRoot, file)} imports vendor by path`);
    assert.doesNotMatch(text, /herdview\/src\/(components|styles)/, `${relative(appRoot, file)} reaches the old UI`);
  }
});

test("D24: no testid string is typed in the kit or the gallery; all come from scripts/testids.ts", () => {
  for (const file of scoped) {
    const text = code(file);
    assert.doesNotMatch(text, /data-testid="/, `${relative(appRoot, file)} types a testid`);
    assert.doesNotMatch(text, /["'`]kit-[a-z]/, `${relative(appRoot, file)} types a kit- testid string`);
  }
  const ids = allTestIds();
  assert.equal(new Set(ids).size, ids.length, "two testids share a value (across every screen's group)");
  const kitIds = Object.values(TESTID.kit);
  assert.ok(kitIds.every((id) => id.startsWith("kit-")), "a kit testid lost its kit- prefix");
  assert.ok(ids.filter((id) => id.startsWith("kit-")).length === kitIds.length, "a non-kit group uses the kit- prefix");
});

test("the concept audit matches the folder: every adapter/new names a file that exists, every kit file is audited", () => {
  const files = kitFiles.filter((file) => !["index.ts", "model.ts", "concepts.ts"].includes(file));
  assert.deepEqual([...AUDITED_FILES].sort(), [...files].sort());
  for (const row of CONCEPTS) {
    assert.equal(row.file !== undefined, row.verdict === "adapter" || row.verdict === "new", `${row.concept}: only adapter and new name a file`);
    assert.ok(row.note.length > 0 && row.base.length > 0);
  }
  const index = read(join(kitDir, "index.ts"));
  for (const name of files.filter((file) => /\.tsx?$/.test(file))) assert.ok(index.includes(`./${name}`), `index.ts does not export ${name}`);
});

test("kit size (printed): the number that keeps it from becoming a second tier", () => {
  const sizes = kitFiles.map((name) => [name, read(join(kitDir, name)).split("\n").length] as const);
  const total = sizes.reduce((sum, [, lines]) => sum + lines, 0);
  console.log(`kit: ${sizes.length} files, ${total} lines (${sizes.map(([n, l]) => `${n} ${l}`).join(", ")})`);
  assert.ok(sizes.length <= 14, "the kit grew past 14 files: re-read 04-base-ui.md section 4 before adding another");
});
