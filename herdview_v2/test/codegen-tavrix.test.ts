import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { LOCAL_DENY, SECTIONS, hasDefaultExport, hoistedCssOf, importsOwnCss, planCodegen, tavrixImportsOf, usedTavrixKeys, writeCodegen } from "../scripts/codegen-tavrix.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const vendorDir = resolve(here, "../../herdview/vendor/tavrix");
const catalog = JSON.parse(readFileSync(join(vendorDir, "catalog.json"), "utf8")) as { id: string; section: string }[];
const broken = JSON.parse(readFileSync(join(vendorDir, "BROKEN.json"), "utf8")) as Record<string, string>;
const srcDir = resolve(here, "../src");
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

test("files emitted = catalog.json ids minus the local deny-list, exact set both ways: all 269 (ticket 10)", () => {
  const plan = planCodegen({ vendorDir });
  const expected = catalog.map(key).filter((id) => !(id in LOCAL_DENY)).sort();
  const emitted = emittedKeys(plan.files);
  assert.equal(emitted.length, 269);
  assert.deepEqual(emitted.filter((id) => !expected.includes(id)), [], "emitted but not in catalog minus deny-list");
  assert.deepEqual(expected.filter((id) => !emitted.includes(id)), [], "in catalog minus deny-list but not emitted");
  for (const id of Object.keys(broken).filter((id) => id.startsWith("screens/"))) assert.ok(emitted.includes(id), `${id} is in BROKEN.json (the old host) and is emitted under Next`);
});

test("no file is emitted for a denied id; BROKEN.json is only honoured when asked (the old 216)", () => {
  const emitted = emittedKeys(planCodegen({ vendorDir, localDeny: { "components/button": "test" } }).files);
  assert.ok(!emitted.includes("components/button"), "a local deny-list entry is skipped");
  assert.equal(emitted.length, 268);
  const old = emittedKeys(planCodegen({ vendorDir, honourBroken: true }).files);
  assert.equal(old.length, 216);
  for (const id of Object.keys(broken)) assert.ok(!old.includes(id), `${id} is in BROKEN.json`);
});

test("the local deny-list is empty: every one of the 269 items imports and renders under Next (measured, ticket 10)", () => {
  assert.deepEqual(LOCAL_DENY, {});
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
    assert.ok(first.size > 269);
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
    for (const path of written.filter((path) => SECTIONS.includes(path.split("/")[0] ?? "") || path.startsWith("demo/"))) {
      const source = readFileSync(join(out, path), "utf8");
      for (const [, specifier] of source.matchAll(/from "([^"]+)"/g)) {
        const target = resolve(dirname(join(out, path)), specifier as string);
        assert.ok(existsSync(target), `${path} -> ${specifier}`);
        assert.ok(target.startsWith(resolve(vendorDir)), `${path} escapes vendor/`);
        checked += 1;
      }
    }
    assert.ok(checked >= 269, `only ${checked} specifiers checked`);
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
    if (!SECTIONS.includes(path.split("/")[0] ?? "")) continue;
    const css = [...text.matchAll(/^import "([^"]+\/index\.css)";$/gm)];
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

test("catalog-index (virtual:herdview-catalog-index, D6): usedKeys is what src/ imports, previews has a row for every emitted item", () => {
  const plan = planCodegen({ vendorDir, srcDir });
  assert.deepEqual(plan.usedKeys, usedTavrixKeys(srcDir));
  assert.ok(plan.usedKeys.includes("components/button") && plan.usedKeys.includes("components/dialog"), "the kit's own imports are used");
  const text = plan.files.get("catalog-index.ts") ?? "";
  assert.match(text, /export \{ usedKeys \} from "\.\/used-keys\.ts"/);
  assert.match(plan.files.get("used-keys.ts") ?? "", /"components\/button"/);
  assert.equal(plan.previews.length, 269);
});

test("tavrixImportsOf counts runtime imports, not comments, strings, or type-only imports (v1's catalog-imports test, without a parser)", () => {
  const source = [
    "// import { TreeView } from '@tavrix/components/tree-view/index';",
    "const example = \"import '@tavrix/components/tooltip/index.css'\";",
    "import { type BadgeTone } from '@tavrix/components/badge/index';",
    "import type { ReactNode } from 'react';",
    "import type { X } from '@tavrix/components/dialog';",
    "import '@tavrix/components/button/index.css';",
    "import { Button, type ButtonProps } from '@tavrix/components/button/index';",
    "import {\n  Select,\n  type SelectProps,\n} from '@tavrix/components/select';",
    "export { Thing } from '@tavrix/blocks/kpi-board';",
    "const lazy = () => import('@tavrix/screens/agents');",
  ].join("\n");
  assert.deepEqual(tavrixImportsOf(source), ["blocks/kpi-board", "components/button", "components/select", "screens/agents"]);
});

test("a hoisted <style> text becomes a stylesheet the item's re-export imports (strict style-src, O7)", () => {
  const popover = "export const P = () => <div><style href=\"ui-popover-clean\" precedence=\"default\">{css}</style></div>;\nconst css = /* css */ `\n.ui-popc { color: red }\n`;\n";
  assert.equal(hoistedCssOf(popover), ".ui-popc { color: red }\n");
  assert.equal(hoistedCssOf("<style href=\"x\" precedence=\"default\">{CSS}</style>\nconst CSS =\n  '.ui-pc { color: blue }';"), ".ui-pc { color: blue }\n", "a plain string literal");
  assert.equal(hoistedCssOf("<style href=\"x\" precedence=\"default\">{css}</style>\nconst css = `a ${b}`;"), "", "a text built at runtime is not guessed at");
  assert.equal(hoistedCssOf("export const A = () => null;"), "", "a file without one");
  const plan = planCodegen();
  const hoisted = [...plan.files.keys()].filter((name) => name.startsWith("hoisted/"));
  assert.ok(hoisted.length >= 20, `${hoisted.length} items carry a hoisted style as text`);
  for (const name of hoisted) {
    const item = name.replace(/^hoisted\//, "").replace(/\.css$/, "");
    assert.match(plan.files.get(`${item}.tsx`) ?? "", new RegExp(`import "[./]*hoisted/${item}\\.css";`), `${item}: its re-export imports the stylesheet`);
  }
});
