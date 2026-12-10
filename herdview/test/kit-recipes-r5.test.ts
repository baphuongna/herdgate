// Kit recipes 22–24 (2026-12-10 TavrixUI rebuild, W1–W2): the pure helpers, and one static render per recipe
// through Vite's SSR transform (the app's aliases, the vendored sources), so each recipe's contract — the words,
// the roles, what each view draws — is checked without a browser. Same harness as kit-recipes-r4.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("..", import.meta.url));
let vite: ViteDevServer;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- modules loaded through Vite SSR are untyped here
let kit: Record<string, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- modules loaded through Vite SSR are untyped here
let i18n: Record<string, any>;

before(async () => {
  vite = await createServer({
    root: appRoot,
    configFile: false,
    plugins: [react()],
    logLevel: "error",
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
    resolve: {
      alias: [
        { find: /^@tavrix\//, replacement: `${appRoot}vendor/tavrix/code/` },
        { find: /^@\//, replacement: `${appRoot}src/` },
      ],
    },
  });
  kit = await vite.ssrLoadModule("/src/components/kit/index.ts");
  i18n = await vite.ssrLoadModule("/src/lib/i18n.ts");
  await i18n.loadLang("vi");
});

after(async () => {
  await vite?.close();
});

const render = (element: ReactElement) => renderToStaticMarkup(element);
const count = (html: string, pattern: RegExp) => (html.match(pattern) ?? []).length;

describe("recipe 22 — ViewSkeleton", () => {
  const views = ["workspaces", "agents", "machines", "insights", "catalog"] as const;

  test("every view is one status region, busy, named after the view, and nothing inside it speaks", () => {
    for (const view of views) {
      const html = render(createElement(kit.ViewSkeleton, { view, label: "Agents" }));
      const root = /<div[^>]*>/.exec(html)![0];
      assert.match(root, /class="ui-sklc-loading hv-vsk"/, view);
      assert.match(root, /role="status"/, view);
      assert.match(root, /aria-busy="true"/, view);
      assert.match(root, /aria-label="Agents"/, view);
      assert.match(root, new RegExp(`data-view="${view}"`), view);
      assert.match(root, /data-testid="view-skeleton"/, view);
      // Every shape is a silent span: no role, no control, no text node inside the region.
      assert.equal(count(html, /<span class="ui-sklc(?:__line)?"(?![^>]*aria-hidden="true")/g), 0, `${view}: each shape is aria-hidden`);
      assert.ok(count(html, /class="ui-sklc"/g) >= 6, `${view}: a page's worth of shapes`);
      assert.equal(count(html, /<(button|a|input|img|img)\b|role="/g), 1, `${view}: the region's own role is the only one`);
      assert.doesNotMatch(html.replace(/<[^>]+>/g, ""), /\S/, `${view}: no text to read twice`);
    }
  });

  test("each view draws its own layout: the lanes, cards and table, tabs and numbers, list and detail, the two panes", () => {
    const shapes = (view: (typeof views)[number]) => render(createElement(kit.ViewSkeleton, { view, label: "x" }));
    const agents = shapes("agents");
    assert.equal(count(agents, /class="hv-vsk__lane"/g), 3, "Agents: three lanes");
    assert.equal(count(agents, /class="hv-vsk__agent"/g), 4, "Agents: two cards in each of the first two lanes");
    assert.equal(count(agents, /class="hv-vsk__chips"/g), 1, "Agents: the filter chips");
    const machines = shapes("machines");
    assert.equal(count(machines, /class="hv-vsk__card"/g), 3, "Machines: three cards");
    assert.equal(count(machines, /class="hv-vsk__tr hv-vsk__tr--head"/g), 1, "Machines: a table head");
    assert.equal(count(machines, /class="hv-vsk__tr"/g), 4, "Machines: four rows");
    const insights = shapes("insights");
    assert.equal(count(insights, /class="hv-vsk__kpi"/g), 7, "Insights: seven numbers");
    assert.equal(count(insights, /class="hv-vsk__panel/g), 2, "Insights: two panels");
    const catalog = shapes("catalog");
    assert.equal(count(catalog, /class="hv-vsk__item"/g), 6, "Catalog: six list rows");
    assert.equal(count(catalog, /class="hv-vsk__detail"/g), 1, "Catalog: the detail column");
    const workbench = shapes("workspaces");
    assert.equal(count(workbench, /class="hv-vsk__(explorer|pane)"/g), 2, "Workbench: the explorer and the pane");
  });

  test("the test id is the caller's", () => {
    const html = render(createElement(kit.ViewSkeleton, { view: "catalog", label: "Catalog", testId: "kit-view-skeleton" }));
    assert.match(html, /data-testid="kit-view-skeleton"/);
  });
});

describe("recipe 23 — CommitList helpers", () => {
  test("commitKind reads the conventional prefix (scoped, breaking, any case), the merge/revert words and a version bump; nothing else is a kind", () => {
    const kind = (subject: string) => kit.commitKind(subject);
    assert.deepEqual(
      [
        kind("feat: a new pane"), kind("FIX(herdview): the ring"), kind("chore(deps)!: bump"), kind("docs: A2 xong"), kind("tests: one more"),
        kind("Merge pull request #12 from x"), kind("merge branch 'main' into y"), kind("Revert \"feat: a\""), kind("release 0.17.0"), kind("Release v1.2.3"),
      ],
      ["feat", "fix", "chore", "docs", "test", "merge", "merge", "revert", "release", "release"],
    );
    assert.equal(kind("herdview: W2 …"), null, "an area prefix is a scope, not a kind");
    assert.equal(kind("o9-4: …"), null);
    assert.equal(kind("A2 xong a69c1bcf"), null);
    assert.equal(kind(""), null);
    assert.equal(kind("feature flag cleanup"), null, "a word that merely starts like a prefix is not one");
    assert.equal(kind("merged the branch by hand"), null);
  });

  test("commitScope names an unknown prefix as it was written; a known kind has no scope pill", () => {
    assert.equal(kit.commitScope("herdview: W2 …"), "herdview");
    assert.equal(kit.commitScope("o9-4: …"), "o9-4");
    assert.equal(kit.commitScope("feat(agents): …"), null);
    assert.equal(kit.commitScope("no prefix here"), null);
  });

  test("authorHue is the same for the same name, inside 0–359, and tells two people apart", () => {
    assert.equal(kit.authorHue("Bom"), kit.authorHue("Bom"));
    for (const name of ["Bom", "baphuongna", "hv-s7a worker", "", "😄"]) {
      const hue = kit.authorHue(name);
      assert.ok(Number.isInteger(hue) && hue >= 0 && hue <= 359, `${JSON.stringify(name)} → ${hue}`);
    }
    assert.notEqual(kit.authorHue("Bom"), kit.authorHue("baphuongna"));
    assert.notEqual(kit.authorHue("Bom"), kit.authorHue("bom"), "the name is taken as written, like git prints it");
  });

  test("authorInitials takes up to two word initials; an empty name gives none", () => {
    assert.equal(kit.authorInitials("Bom"), "B");
    assert.equal(kit.authorInitials("hv-s7a worker"), "HW");
    assert.equal(kit.authorInitials("  Anne  Marie  Louise "), "AM");
    assert.equal(kit.authorInitials("   "), "");
  });

  test("splitRefs separates the branch HEAD is on, the other branches and the tags, in git's order", () => {
    assert.deepEqual(kit.splitRefs(["HEAD -> main", "origin/main", "tag: v1.0.0", "tag: v0.9.0"]), { current: "main", branches: ["origin/main"], tags: ["v1.0.0", "v0.9.0"] });
    assert.deepEqual(kit.splitRefs(["HEAD"]), { current: "HEAD", branches: [], tags: [] });
    assert.deepEqual(kit.splitRefs(["origin/HEAD", "feat/x"]), { current: null, branches: ["origin/HEAD", "feat/x"], tags: [] });
    assert.deepEqual(kit.splitRefs([]), { current: null, branches: [], tags: [] });
  });
});

describe("recipe 23 — CommitList render", () => {
  const items = [
    { hash: "a1b2c3d4e5f6", subject: "feat(agents): a lane for waiting", author: "Bom", at: 1_700_000_000, refs: ["HEAD -> main", "tag: v1.0.0"] },
    { hash: "0f0e0d0c0b0a", subject: "herdview: W2 notes", author: "hv-s7a worker", at: 1_700_000_100, refs: ["origin/main"] },
    { hash: "1111111222222", subject: "docs: a page", author: "agent", agent: true, at: 1_700_000_200, refs: [] },
  ];
  const age = () => "3 hours ago";
  const list = (selected = items[0]!.hash) => render(createElement(kit.CommitList, { items, selected, onPick: () => {}, age, ariaLabel: "Commits" }));

  test("a listbox of option rows: only the open commit is selected and is the tab stop", () => {
    const html = list(items[1]!.hash);
    assert.match(html, /<div class="hv-cmt" role="listbox" aria-label="Commits" data-testid="commit-list">/);
    assert.equal(count(html, /role="option"/g), 3);
    assert.equal(count(html, /aria-selected="true"/g), 1);
    assert.equal(count(html, /tabindex="0"/g), 1);
    assert.equal(count(html, /tabindex="-1"/g), 2);
    assert.match(html, /role="option" aria-selected="true" tabindex="0" title="herdview: W2 notes" data-hash="0f0e0d0c0b0a"/);
  });

  test("a row reads: subject in full, the kind pill, author, age, short hash and the refs as chips", () => {
    const html = list();
    const first = /<button[^>]*data-hash="a1b2c3d4e5f6"(?:(?!<\/button>).)*<\/button>/s.exec(html)![0];
    assert.match(first, /<bdi class="hv-cmt__subject">feat\(agents\): a lane for waiting<\/bdi>/);
    assert.match(first, /title="feat\(agents\): a lane for waiting"/, "the whole subject on hover");
    assert.match(first, /data-tone="info"[^>]*data-kind="feat"[^>]*>.*?Feature</s);
    assert.match(first, /<span class="hv-cmt__author">Bom<\/span>/);
    assert.match(first, /3 hours ago/);
    assert.match(first, /<code class="hv-cmt__hash">a1b2c3d<\/code>/);
    assert.match(first, /class="ui-bdgc hv-cmt__ref" data-tone="info"[^>]*data-current=""[^>]*>.*?main</s, "the branch HEAD is on is the filled chip");
    assert.match(first, /aria-label="tag v1.0.0"/);
    assert.match(first, />v1\.0\.0</s);
    // A scope prefix that is not a kind gets a neutral pill of its own; no second "·" reading for an agent.
    const second = /<button[^>]*data-hash="0f0e0d0c0b0a"(?:(?!<\/button>).)*<\/button>/s.exec(html)![0];
    assert.match(second, /data-kind="scope"[^>]*>.*?herdview</s);
    assert.doesNotMatch(second, /data-kind="(feat|fix|docs)"/);
    assert.match(second, /<span class="hv-cmt__author">hv-s7a worker<\/span>/);
    const third = /<button[^>]*data-hash="1111111222222"(?:(?!<\/button>).)*<\/button>/s.exec(html)![0];
    assert.match(third, /data-agent="" aria-hidden="true"/, "an agent author shows the bot mark");
    assert.match(third, /data-hash="1111111222222" data-agent=""/);
    assert.equal(count(third, /hv-cmt__ref/g), 0, "no refs, no chips");
  });

  test("the mark is coloured from the name, and never read", () => {
    const html = list();
    assert.match(html, /<span class="hv-cmt__mark" aria-hidden="true" style="--hv-cmt-hue:\d+">B<\/span>/);
    assert.match(html, /<span class="hv-cmt__mark" aria-hidden="true" style="--hv-cmt-hue:\d+">HW<\/span>/);
    const hues = [...html.matchAll(/--hv-cmt-hue:(\d+)">([A-Z?]+)</g)].map((m) => [m[1], m[2]]);
    assert.equal(hues[0]![0], String(kit.authorHue("Bom")));
    assert.notEqual(hues[0]![0], hues[1]![0], "two authors, two colours");
  });

  test("the kind words are the kit's own strings, in both languages", () => {
    assert.equal(i18n.translate("en", "kit.commit.kind.fix", {}), "Fix");
    assert.equal(i18n.translate("vi", "kit.commit.kind.fix", {}), "Sửa lỗi");
    assert.equal(i18n.translate("vi", "kit.commit.kind.release", {}), "Phát hành");
    assert.equal(i18n.translate("vi", "kit.commit.tag", { name: "v1" }), "tag v1");
    for (const kind of ["feat", "fix", "refactor", "perf", "docs", "test", "chore", "release", "merge", "revert", "style", "ci"]) {
      assert.ok(i18n.translate("en", `kit.commit.kind.${kind}`, {}), `${kind} has an English word`);
      assert.ok(i18n.translate("vi", `kit.commit.kind.${kind}`, {}), `${kind} has a Vietnamese word`);
    }
  });
});

describe("recipe 24 — Crumbs", () => {
  test("pathOf is the root for nothing and the first names joined by / afterwards", () => {
    assert.equal(kit.pathOf(["src", "kit"], 0), "");
    assert.equal(kit.pathOf(["src", "kit"], 1), "src");
    assert.equal(kit.pathOf(["src", "kit"], 2), "src/kit");
    assert.equal(kit.pathOf(["src", "kit"], 9), "src/kit");
    assert.equal(kit.pathOf([], 3), "");
  });

  test("the trail: a named nav, the root and the folders as buttons, the file last as the current page, a chevron between each", () => {
    const html = render(createElement(kit.Crumbs, { root: "herdgate", rootTitle: "/home/bom/source/herdgate", folder: ["src", "kit"], file: "Row.tsx", onOpen: () => {}, ariaLabel: "File path", testId: "files-path" }));
    assert.match(html, /<nav[^>]*aria-label="File path"[^>]*class="ui-bcrc hv-crumbs"/);
    assert.match(html, /<nav[^>]*title="\/home\/bom\/source\/herdgate\/src\/kit\/Row\.tsx"/, "the whole path is the tooltip");
    assert.match(html, /data-testid="files-path"/);
    assert.equal(count(html, /<li class="ui-bcrc__item"/g), 4, "four crumbs, none folded at this length");
    assert.equal(count(html, /<button type="button" class="ui-bcrc__link"/g), 3, "the root and the two folders open their folder");
    assert.equal(count(html, /<span class="ui-bcrc__current" aria-current="page"/g), 1, "only the file is the current page");
    assert.match(html, /aria-current="page"[^>]*>(?:(?!<\/li>).)*Row\.tsx</s);
    assert.equal(count(html, /<li class="ui-bcrc__sep"/g), 3, "a chevron between each pair");
    assert.match(html, /<svg[^>]*class="lucide lucide-folder"/, "the root carries the folder glyph");
    assert.doesNotMatch(html, /undefined/);
  });

  test("with no file the folder itself is the current place: one button fewer", () => {
    const html = render(createElement(kit.Crumbs, { root: "herdgate", folder: ["src"], onOpen: () => {}, ariaLabel: "Folder path" }));
    assert.equal(count(html, /<button type="button" class="ui-bcrc__link"/g), 1, "only the root opens something");
    assert.match(html, /aria-current="page"[^>]*>(?:(?!<\/li>).)*src</s);
    assert.equal(count(html, /<li class="ui-bcrc__sep"/g), 1);
    assert.equal(count(render(createElement(kit.Crumbs, { root: "herdgate", folder: [], onOpen: () => {}, ariaLabel: "x" })), /<button/g), 0, "the root alone is a place, not a link");
  });

  test("a long trail folds its middle by count: the first and the last stay, the rest sit behind the …", () => {
    const html = render(createElement(kit.Crumbs, { root: "herdgate", folder: ["src", "components", "kit"], file: "Row.tsx", onOpen: () => {}, ariaLabel: "x", maxItems: 3 }));
    const labels = [...html.matchAll(/<span class="ui-bcrc__label"[^>]*>([^<]*)</g)].map((m) => m[1]);
    assert.deepEqual(labels, ["herdgate", "kit", "Row.tsx"], "two crumbs past maxItems are folded, taken after the first");
    assert.equal(count(html, /<button type="button" class="ui-bcrc__link"/g), 2, "herdgate and kit stay as links");
    assert.equal(count(html, /class="ui-bcrc__more"/g), 1, "one … holds the folded crumbs (src, components)");
    assert.equal(count(html, /aria-current="page"/g), 1);
    assert.doesNotMatch(html, /data-tight/, "not yet folded down to only the first and the last");
  });
});
