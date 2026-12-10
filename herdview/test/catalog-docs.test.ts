// The Catalog's Docs pane reads vendor/tavrix/docs.json through loadItemDoc and normalizeItemDoc (src/lib/catalog.ts),
// one item per chunk (scripts/catalog-vite.ts). Both run here through Vite's SSR transform with the build plugin's dev
// hooks in place (the catalog index plugin too, which the module imports) — the index and each item are virtual
// modules on the dev server as well — and then over the whole image.
// The build's own split (one asset per item, the index mapping) is test/catalog-imports.test.ts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import { createServer, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import { catalogIndexPlugin, tavrixDocsPlugin } from "../scripts/catalog-vite.ts";

type RawDoc = Record<string, unknown>;
const appRoot = fileURLToPath(new URL("..", import.meta.url));
const docs = JSON.parse(readFileSync(new URL("../vendor/tavrix/docs.json", import.meta.url), "utf8")) as Record<string, RawDoc>;
const catalog = JSON.parse(readFileSync(new URL("../vendor/tavrix/catalog.json", import.meta.url), "utf8")) as { id: string; name: string; section: string }[];
const lines = (value: unknown): string[] => Array.isArray(value) ? value.filter((line): line is string => typeof line === "string") : [];

let vite: ViteDevServer;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- modules loaded through Vite SSR are untyped here
let lib: Record<string, any>;
before(async () => {
  vite = await createServer({
    root: appRoot,
    configFile: false,
    plugins: [catalogIndexPlugin(appRoot.replace(/\/$/, "")), tavrixDocsPlugin(appRoot.replace(/\/$/, "")), react()],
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
  lib = await vite.ssrLoadModule("/src/lib/catalog.ts");
});
after(async () => {
  await vite?.close();
});

test("loadItemDoc answers one item's documentation — the same object twice — and null for an item the image does not document", async () => {
  const button = await lib.loadItemDoc({ section: "components", id: "button" });
  assert.deepEqual(button, docs["components/button"], "the item's own entry, whole");
  assert.equal(await lib.loadItemDoc({ section: "components", id: "button" }), button, "one read per item: the first result is kept");
  assert.notDeepEqual(button, docs["components/badge"], "another item is another file");
  assert.deepEqual(await lib.loadItemDoc({ section: "components", id: "badge" }), docs["components/badge"]);
  assert.equal(await lib.loadItemDoc({ section: "components", id: "not-in-the-image" }), null);
  assert.equal(await lib.loadItemDoc({ section: "nope", id: "button" }), null, "the key is section and id together");
  // The view asks for the index as soon as it is idle: never throws, and the next read is still the one object.
  lib.preloadItemDocIndex();
  assert.equal(await lib.loadItemDoc({ section: "components", id: "button" }), button, "one index, one read per item");
});

test("an item's file is asked for where the index says, relative to the page — a build names the index by a path, not a URL", () => {
  // A build under a base path names the index with it (`/herdview/assets/…`); the item's name is relative to that.
  assert.equal(lib.docFileUrl("/herdview/assets/tavrix-docs-index-6iKhsIbo.js", "tavrix-doc-components-button-B-fSdt9Z.js", "https://gate.example/herdview/?offline"), "https://gate.example/herdview/assets/tavrix-doc-components-button-B-fSdt9Z.js");
  assert.equal(lib.docFileUrl("/assets/tavrix-docs-index-6iKhsIbo.js", "tavrix-doc-components-button-B-fSdt9Z.js", "http://127.0.0.1:4734/?offline"), "http://127.0.0.1:4734/assets/tavrix-doc-components-button-B-fSdt9Z.js");
  assert.equal(lib.docFileUrl("http://127.0.0.1:5999/@id/__x00__virtual:tavrix-docs-index", "__x00__virtual:tavrix-doc/components/button", "http://127.0.0.1:5999/"), "http://127.0.0.1:5999/@id/__x00__virtual:tavrix-doc/components/button", "the dev server's URL");
  assert.throws(() => new URL("tavrix-doc-components-button.js", "/assets/tavrix-docs-index.js"), TypeError, "the reason the document's URL is given: a path is not a base");
});

test("the image documents every catalog item, and normalizeItemDoc keeps every field it has, without a blank line", () => {
  assert.equal(Object.keys(docs).length, catalog.length);
  const keys = new Set(catalog.map((item) => `${item.section}/${item.id}`));
  assert.deepEqual(Object.keys(docs).filter((key) => !keys.has(key)), [], "no documentation for an unknown item");
  let props = 0, links = 0;
  for (const [key, raw] of Object.entries(docs)) {
    const doc = lib.normalizeItemDoc(raw);
    for (const field of ["whenToUse", "accessibility", "keyboard", "responsive", "motion", "notesForAi"] as const) {
      assert.deepEqual(doc[field], lines(raw[field]), `${key}: ${field} as written`);
      assert.ok(doc[field].every((line: string) => line.trim() !== ""), `${key}: ${field} has no blank line`);
    }
    assert.equal(doc.usage, raw.usage, `${key}: the snippet as written`);
    assert.equal(doc.whenNotToUse.length, (raw.whenNotToUse as unknown[]).length, `${key}: every when-not-to-use line`);
    assert.equal(doc.props.length, (raw.props as unknown[]).length, `${key}: every prop`);
    props += doc.props.length;
    links += doc.whenNotToUse.filter((line: { link?: unknown }) => line.link).length;
    for (const prop of doc.props) {
      assert.equal(typeof prop.name, "string", `${key}: a prop has a name`);
      assert.ok(prop.type === null || typeof prop.type === "string", `${key}: ${prop.name} type`);
      assert.ok(prop.default === null || typeof prop.default === "string", `${key}: ${prop.name} default`);
      assert.equal(typeof prop.description, "string", `${key}: ${prop.name} description`);
    }
  }
  assert.ok(props > 2500 && links === 237, `${props} props, ${links} resolved links across the image`);
});

test("the separators upstream writes into `requirements` are gone; the requirement itself stays", () => {
  const button = lib.normalizeItemDoc(docs["components/button"]);
  assert.deepEqual(lines(docs["components/button"].requirements), ["React 19", "Related: chat-composer", "---"]);
  assert.deepEqual(button.requirements, ["React 19"]);
  for (const [key, raw] of Object.entries(docs)) {
    const doc = lib.normalizeItemDoc(raw);
    assert.deepEqual(doc.requirements.filter((line: string) => line === "---" || /^Related:/.test(line)), [], `${key}: no separator`);
    assert.equal(doc.requirements.length, lines(raw.requirements).filter((line) => line !== "---" && !/^Related:/.test(line)).length, `${key}: the rest kept`);
  }
});

test("a field the image leaves out stays an empty list — the pane draws nothing for it", () => {
  const empty = (field: string) => Object.values(docs).filter((raw) => lines(raw[field]).length === 0).length;
  assert.deepEqual({ motion: empty("motion"), related: empty("related"), keyboard: empty("keyboard"), notesForAi: empty("notesForAi") },
    { motion: 31, related: 67, keyboard: 77, notesForAi: 165 });
  for (const [key, raw] of Object.entries(docs)) {
    const doc = lib.normalizeItemDoc(raw);
    assert.equal(doc.motion.length, lines(raw.motion).length, `${key}: motion`);
    assert.equal(doc.related.length, lines(raw.related).length, `${key}: every related entry resolves`);
    assert.equal(doc.keyboard.length, lines(raw.keyboard).length, `${key}: keyboard`);
    assert.equal(doc.notesForAi.length, lines(raw.notesForAi).length, `${key}: notes for agents`);
  }
});

test("every link — an alternative under when not to use, a related item — is a catalog item, named as the catalog names it", () => {
  const byKey = new Map(catalog.map((item) => [`${item.section}/${item.id}`, item]));
  let seen = 0;
  for (const [key, raw] of Object.entries(docs)) {
    const doc = lib.normalizeItemDoc(raw);
    const refs = [...doc.whenNotToUse.flatMap((line: { link?: unknown }) => (line.link ? [line.link] : [])), ...doc.related];
    assert.deepEqual(refs.filter((ref: { key: string }) => ref.key === key), [], `${key}: an item does not point at itself`);
    for (const ref of refs) {
      const item = byKey.get(ref.key);
      assert.ok(item, `${key}: ${ref.key} is in the catalog`);
      assert.equal(ref.label, item.name, `${key}: ${ref.key} is named as the list names it`);
      assert.match(ref.key, /^[a-z]+\/[a-z0-9-]+$/, `${key}: the documentation's own key`);
      seen++;
    }
    // A "when not to use" sentence keeps its link where upstream wrote one, and nothing where it wrote none.
    assert.deepEqual(doc.whenNotToUse.map((line: { link?: unknown }) => !!line.link), (raw.whenNotToUse as unknown[]).map((line) => typeof line === "object" && line !== null && "link" in line), `${key}: links only where written`);
  }
  assert.equal(seen, 237 + Object.values(docs).reduce((n, raw) => n + lines(raw.related).length, 0));
});

test("malformed input makes empty sections, not a crash; a link that resolves nowhere is dropped and its sentence kept", () => {
  assert.deepEqual(lib.normalizeItemDoc(null), {
    whenToUse: [], whenNotToUse: [], usage: "", props: [], accessibility: [], keyboard: [], responsive: [], motion: [], requirements: [], notesForAi: [], related: [],
  });
  assert.deepEqual(lib.normalizeItemDoc("text"), lib.normalizeItemDoc(null));
  const odd = lib.normalizeItemDoc({
    whenToUse: ["", "  ", "One line", 7, null],
    whenNotToUse: [null, 5, { text: "" }, { text: "Use a link for navigation", link: { label: "Link", href: "/components/breadcrumb" } }, { text: "Keep this", link: { href: "/nowhere/nothing" } }, { text: "Bare" }],
    usage: 42,
    props: [null, "variant", { type: "string" }, { name: "size", type: 7, default: 9, description: null }, { name: "asChild", type: '"button"', default: null, description: "Render the child" }],
    accessibility: "one line",
    keyboard: ["Enter: Go", ""],
    requirements: ["---", "Related: x", "React 19"],
    related: ["components/breadcrumb", "nowhere/nothing", 3, "/components/badge"],
  });
  assert.deepEqual(odd, {
    whenToUse: ["One line"],
    whenNotToUse: [
      { text: "Use a link for navigation", link: { key: "components/breadcrumb", label: "Breadcrumb" } },
      { text: "Keep this" },
      { text: "Bare" },
    ],
    usage: "",
    props: [
      { name: "size", type: null, default: null, description: "" },
      { name: "asChild", type: '"button"', default: null, description: "Render the child" },
    ],
    accessibility: [],
    keyboard: ["Enter: Go"],
    responsive: [],
    motion: [],
    requirements: ["React 19"],
    notesForAi: [],
    related: [{ key: "components/breadcrumb", label: "Breadcrumb" }, { key: "components/badge", label: "Badge" }],
  });
});
