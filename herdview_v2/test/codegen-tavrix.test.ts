import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { LOCAL_DENY, SECTIONS, hasDefaultExport, importsOwnCss, planCodegen, writeCodegen } from "../scripts/codegen-tavrix.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const vendorDir = resolve(here, "../../herdview/vendor/tavrix");
const catalog = JSON.parse(readFileSync(join(vendorDir, "catalog.json"), "utf8")) as { id: string; section: string }[];
const broken = JSON.parse(readFileSync(join(vendorDir, "BROKEN.json"), "utf8")) as Record<string, string>;
/** Under the repo, not the OS temp dir: a relative specifier cannot cross drives on Windows. */
const scratchDir = (): string => {
  const base = join(here, "../.tmp");
  mkdirSync(base, { recursive: true });
  return mkdtempSync(join(base, "codegen-"));
};
const key = (item: { id: string; section: string }): string => `${item.section}/${item.id}`;

/** `components/button` for every emitted `<section>/<id>.tsx` path (demo files live under `demo/`). */
const emittedKeys = (files: ReadonlyMap<string, string>): string[] =>
  [...files.keys()].filter((path) => SECTIONS.includes(path.split("/")[0] ?? "")).map((path) => path.replace(/\.tsx$/, "")).sort();

test("files emitted = catalog.json ids minus the deny-list, exact set both ways", () => {
  const plan = planCodegen({ vendorDir });
  const expected = catalog.map(key).filter((id) => !(id in broken) && !LOCAL_DENY.includes(id)).sort();
  const emitted = emittedKeys(plan.files);
  assert.equal(emitted.length, 216);
  assert.deepEqual(emitted.filter((id) => !expected.includes(id)), [], "emitted but not in catalog minus deny-list");
  assert.deepEqual(expected.filter((id) => !emitted.includes(id)), [], "in catalog minus deny-list but not emitted");
});

test("no file is emitted for a denied id (BROKEN.json and the local list)", () => {
  const plan = planCodegen({ vendorDir, localDeny: ["components/button"] });
  const emitted = emittedKeys(plan.files);
  assert.ok(!emitted.includes("components/button"), "a local deny-list entry is skipped");
  for (const id of Object.keys(broken)) assert.ok(!emitted.includes(id), `${id} is in BROKEN.json`);
  assert.equal(emitted.length, 215);
});

test("the local deny-list starts empty: BROKEN.json is vendor data and the only list today", () => {
  assert.deepEqual(LOCAL_DENY, []);
});

test("codegen is idempotent: two runs write byte-identical files", () => {
  const out = scratchDir();
  try {
    const read = (): Map<string, string> => {
      const written = writeCodegen({ vendorDir, outDir: out });
      return new Map(written.map((path) => [path, readFileSync(join(out, path), "utf8")]));
    };
    const first = read();
    const second = read();
    assert.ok(first.size > 216);
    assert.deepEqual([...second.keys()], [...first.keys()]);
    for (const [path, content] of first) assert.equal(second.get(path), content, path);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("writeCodegen removes a stale file for an id that is no longer emitted", () => {
  const out = scratchDir();
  try {
    writeCodegen({ vendorDir, outDir: out });
    assert.ok(existsSync(join(out, "components/button.tsx")));
    writeCodegen({ vendorDir, outDir: out, localDeny: ["components/button"] });
    assert.ok(!existsSync(join(out, "components/button.tsx")));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("every emitted path points at a file that exists under vendor/", () => {
  const out = scratchDir();
  try {
    const written = writeCodegen({ vendorDir, outDir: out });
    let checked = 0;
    for (const path of written) {
      const source = readFileSync(join(out, path), "utf8");
      for (const [, specifier] of source.matchAll(/from "([^"]+)"/g)) {
        const target = resolve(dirname(join(out, path)), specifier as string);
        assert.ok(existsSync(target), `${path} -> ${specifier}`);
        assert.ok(target.startsWith(resolve(vendorDir)), `${path} escapes vendor/`);
        checked += 1;
      }
    }
    assert.ok(checked >= 216, `only ${checked} specifiers checked`);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("a default-only item (agent-branches) gets `export { default }` and a plain item does not", () => {
  const files = planCodegen({ vendorDir }).files;
  const agentBranches = files.get("components/agent-branches.tsx") ?? "";
  assert.match(agentBranches, /^export \* from "[^"]+agent-branches\/index\.tsx";$/m);
  assert.match(agentBranches, /^export \{ default \} from "[^"]+agent-branches\/index\.tsx";$/m);
  // Button has no default export: a `default` re-export would be a build error.
  assert.doesNotMatch(files.get("components/button.tsx") ?? "", /default/);
});

test("`export default` is detected in every form, and not inside a comment or string", () => {
  assert.equal(hasDefaultExport("export default function A() {}"), true);
  assert.equal(hasDefaultExport("const A = 1;\nexport { A as B, A as default };"), true);
  assert.equal(hasDefaultExport("export { A };"), false);
  assert.equal(hasDefaultExport("// export default nothing\nexport const A = 1;"), false);
  assert.equal(hasDefaultExport('const s = "export default x";\nexport const A = 1;'), false);
});

test("the default count over the 163 components is the one measured (86; 81 by `export default` alone)", () => {
  const files = planCodegen({ vendorDir }).files;
  const withDefault = [...files].filter(([path, text]) => path.startsWith("components/") && /export \{ default \}/.test(text));
  assert.equal(withDefault.length, 86);
});

test("previews: a demo wins over index; the item-named export is used; one odd name is taken when it is the only component", () => {
  type Preview = { key: string; kind: string; exportName?: string };
  const byKey = new Map(planCodegen({ vendorDir }).previews.map((p: Preview) => [p.key, p]));
  assert.equal(byKey.get("components/button")?.kind, "demo");
  assert.deepEqual(byKey.get("illustrations/world-map"), { key: "illustrations/world-map", kind: "index", exportName: "WorldMapContinental" });
  assert.ok([...byKey.values()].every((p) => p.kind !== "none"), "every emitted item has a preview candidate");
});

test("a component that does not import its own index.css gets the import in its re-export, one that does is left alone (ticket 04)", () => {
  const files = planCodegen({ vendorDir }).files;
  // dialog ships index.css but its index.tsx never imports it: without this line it renders unstyled.
  assert.match(files.get("components/dialog.tsx") ?? "", /^import "[^"]+dialog\/index\.css";$/m);
  // badge imports "./index.css" itself: a second import from the re-export would only double it.
  assert.doesNotMatch(files.get("components/badge.tsx") ?? "", /\.css/);
  for (const [path, text] of files) {
    if (!SECTIONS.includes(path.split("/")[0] ?? "") || path.endsWith("previews.ts")) continue;
    const css = [...text.matchAll(/^import "([^"]+\.css)";$/gm)];
    assert.ok(css.length <= 1, `${path} imports css ${css.length} times`);
    for (const [, specifier] of css) assert.ok(existsSync(resolve(dirname(join(here, "..", ".tavrix", path)), specifier as string)), `${path}: ${specifier}`);
  }
});

test("importsOwnCss reads the import, not a mention", () => {
  assert.equal(importsOwnCss('import "./index.css";\nexport const a = 1;'), true);
  assert.equal(importsOwnCss("import './index.css'"), true);
  assert.equal(importsOwnCss('// import "./index.css"\nexport const a = 1;'), false);
  assert.equal(importsOwnCss('const css = "./index.css";'), false);
});
