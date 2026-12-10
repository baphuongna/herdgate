// The Catalog docs pane reads the image's docs.json through normalizeItemDoc (src/lib/catalog.ts), one item per file
// (scripts/catalog-docs.mjs splits it). The pure functions run here through test/loader (Node hooks, no bundler: vite is
// not in v2, D26) and then over the whole image; the split itself is proven by importing every file it wrote.
//   node --import ./test/loader/register.mjs --test test/catalog-docs.test.ts   (npm test passes the flag)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { planDocs } from "../scripts/catalog-docs.mjs";

type RawDoc = Record<string, unknown>;
const vendor = new URL("../../herdview/vendor/tavrix/", import.meta.url);
const docs = JSON.parse(readFileSync(new URL("docs.json", vendor), "utf8")) as Record<string, RawDoc>;
const catalog = JSON.parse(readFileSync(new URL("catalog.json", vendor), "utf8")) as { id: string; name: string; section: string }[];
const lines = (value: unknown): string[] => Array.isArray(value) ? value.filter((line): line is string => typeof line === "string") : [];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the module is loaded through the test loader, untyped here
const lib: Record<string, any> = await import("../src/lib/catalog.ts");

test("the split holds every item's entry whole, one file per item, and the index names each file", async () => {
  const plan = planDocs({ vendorDir: fileURLToPath(vendor) });
  const index = plan.publicFiles.get(plan.indexFile);
  assert.ok(index, "an index file is planned");
  const named = [...index.matchAll(/"([a-z]+\/[a-z0-9-]+)": "([^"]+)"/g)].map((m) => [m[1], m[2]] as const);
  assert.equal(named.length, catalog.length, "the index names every catalog item");
  for (const [key, file] of named) {
    const source = plan.publicFiles.get(file);
    assert.ok(source, `${key}: its file is planned`);
    assert.deepEqual(JSON.parse(source.replace(/^export default /, "").replace(/;\s*$/, "")), docs[key], `${key}: the item's own entry, whole`);
  }
  assert.equal(new Set(named.map(([, file]) => file)).size, named.length, "one file per item");
});

test("an item's file is asked for where the index says, relative to the page — a build names the index by a path, not a URL", () => {
  // A build under a base path names the index with it (`/herdview/assets/…`); the item's name is relative to that.
  assert.equal(lib.docFileUrl("/herdview/assets/tavrix-docs-index-6iKhsIbo.js", "tavrix-doc-components-button-B-fSdt9Z.js", "https://gate.example/herdview/?offline"), "https://gate.example/herdview/assets/tavrix-doc-components-button-B-fSdt9Z.js");
  assert.equal(lib.docFileUrl("/assets/tavrix-docs-index-6iKhsIbo.js", "tavrix-doc-components-button-B-fSdt9Z.js", "http://127.0.0.1:4734/?offline"), "http://127.0.0.1:4734/assets/tavrix-doc-components-button-B-fSdt9Z.js");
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
