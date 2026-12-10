/* Tavrix has lazy live demos. The companion registries are source-only and
 * fetch their manifests and files from the local vendor endpoint on demand. */
import type { ComponentType } from "react";
import type { DocLine, DocProp, DocRef, ItemDocsData } from "@/ui/types";
import { normalizeText } from "@/lib/text";
import catalogsManifest from "../../../herdview/vendor/catalogs.json";
import tavrixCatalogJson from "../../../herdview/vendor/tavrix/catalog.json";
// v1 took these from three Vite virtual modules; under Next the codegen writes them as files (D6, scripts/codegen-tavrix.mjs).
import docsIndexLocation from "@tavrix/docs-url";
import type { DocsIndex } from "@tavrix/docs-index";
import { usedKeys, previews } from "@tavrix/catalog-index";

/**
 * No access marks. TavrixUI's `components.json` flags each item `access: "free" | "pro"`: since its
 * 2026-12-04 refresh the flag is registry membership — exactly the `free` items are packaged for
 * `npx shadcn add` with the MIT notice — and its README says the library is "free for everyone, with no
 * paid tier"; the rest are local demos with source. So `access` stays in the vendored `catalog.json` as
 * provenance and is neither shown nor filtered on here (owner, 2026-12-04).
 */
export type ScopeFilter = "all" | "used";

export interface CatalogLibrary {
  id: string;
  name: string;
  homepage: string;
  license: string;
  dir: string;
  items: number;
  obtained: number;
  livePreview: boolean;
  /** The image documents every item (when to use, props, accessibility…): the Catalog shows a Docs pane beside the item. */
  docs: boolean;
}

export interface CatalogItem {
  id: string;
  name: string;
  section: string;
  codePath?: string;
  status: string;
  stylePath?: string;
  description?: string;
  category?: string;
  license?: string;
  homepage?: string;
  sourceUrl?: string;
  sourceFiles?: string[];
  dependencies?: string[];
  registryDependencies?: string[];
}

export const TAVRIX_LIBRARY: CatalogLibrary = {
  id: "tavrix",
  name: "TavrixUI",
  homepage: "https://github.com/cavaldos/TavrixUI",
  license: "MIT notice in every file (75 in the shadcn registry) · no root license",
  dir: "vendor/tavrix",
  items: tavrixCatalogJson.length,
  /** Items with source in the image: every item since the 2026-12-10 re-pin (vendor/tavrix/NOT-OBTAINED.md is empty). */
  obtained: tavrixCatalogJson.filter((item) => item.sourceFiles?.length).length,
  livePreview: true,
  // vendor/tavrix/docs.json at 7a8b511 holds all 269 entries (test/catalog-imports.test.ts keeps it equal to catalog.json).
  docs: true,
};

export const libraries: readonly CatalogLibrary[] = [TAVRIX_LIBRARY, ...catalogsManifest.catalogs
  .filter((entry) => entry.obtained > 0)
  .map((entry) => ({ ...entry, name: entry.name.replace(/\s*\(free\)/i, ""), livePreview: false, docs: false }))];
export const tavrixCatalog: readonly CatalogItem[] = tavrixCatalogJson as CatalogItem[];

export const SOURCE_NOT_PACKAGED = Symbol("catalog source not packaged");
const libraryCache = new Map<string, Promise<readonly CatalogItem[] | typeof SOURCE_NOT_PACKAGED>>();
type VendorFile = string | null | typeof SOURCE_NOT_PACKAGED;
const sourceCache = new Map<string, Promise<VendorFile>>();

/** Share in-flight requests as well as results (including through remounts). Retry errors. */
function cached<T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
  const existing = cache.get(key);
  if (existing) return existing;
  const pending = load().catch((error: unknown) => {
    cache.delete(key);
    throw error;
  });
  cache.set(key, pending);
  return pending;
}

const docCache = new Map<string, Promise<unknown>>();
let docsIndexPromise: Promise<DocsIndex> | null = null;
/** `?retry=n` on a URL, whatever it already carries. */
const retried = (url: string, retry: number): string => (retry ? `${url}${url.includes("?") ? "&" : "?"}retry=${retry}` : url);

/**
 * An item's file as the browser should ask for it: the index names it relative to itself, and a build names the
 * index by a path with the deployment's base in it (`/herdview/assets/tavrix-docs-index-….js`) — not a URL `new
 * URL` accepts as a base, which is why the document's own URL is given too. Measured 11/12/2026: without it, every
 * item's import threw before any request, and only a build showed it (the dev server's location is a full URL).
 */
export function docFileUrl(location: string, entry: string, base: string): string {
  return new URL(entry, new URL(location, base)).href;
}

/**
 * The index (5 KB gz; 269 keys), imported once and kept. `docsIndexLocation` says where it is (scripts/catalog-docs.mjs
 * writes it to public/catalog-docs/): a URL, so a failed import is asked for again under a new query (a browser does
 * not re-fetch a module whose import failed — measured 10/12/2026, Firefox 152 and Chrome 150 alike). A failed load is not kept, and the next try — from the pane or from "Read again" — is a new URL, so one
 * failed prefetch never costs the first open its try.
 */
let docsIndexFailures = 0;
function docsIndex(): Promise<DocsIndex> {
  if (docsIndexPromise) return docsIndexPromise;
  const pending = (import(/* turbopackIgnore: true */ retried(docsIndexLocation, docsIndexFailures)) as Promise<DocsIndex>).catch((error: unknown) => {
    docsIndexPromise = null;
    docsIndexFailures += 1;
    throw error;
  });
  docsIndexPromise = pending;
  return pending;
}

/**
 * The index as soon as the Catalog view is up, off the critical path: the first item opened then costs one round
 * trip, not two (measured 11/12/2026 — see 03-catalog-docs-report.md). Never throws; a failure here is only the
 * first try, the next one is a new URL (see `docsIndex`).
 */
export function preloadItemDocIndex(): void {
  void docsIndex().catch(() => undefined);
}

/**
 * An item's documentation: vendor/tavrix/docs.json as scripts/catalog-docs.mjs splits it — the
 * index (the map from `section/id` to file) is imported when the view opens or the first item is opened, whichever
 * comes first; then one small file per item. Neither is in the entry or in this view's own chunk. `CatalogLibrary.docs`
 * says which library has them (the image at 7a8b511 documents all 269 Tavrix items; test/catalog-imports.test.ts
 * keeps the two files in step). `retry` (0 = the first try) goes into the item's URL on a build: "Read again" has
 * to ask for a new URL (see `docsIndex`). A failed load is not cached (the shared `cached` above drops it); a good
 * one is, per retry number. Resolves `null` for an item the image does not document.
 */
export function loadItemDoc(item: Pick<CatalogItem, "section" | "id">, retry = 0): Promise<unknown> {
  const key = pathKey(item);
  return cached(docCache, `${key}?retry=${retry}`, async () => {
    const entry = (await docsIndex()).docs[key];
    if (!entry) return null;
    // The index names the file, relative to itself.
    const module = await import(/* turbopackIgnore: true */ retried(docFileUrl(docsIndexLocation, entry, document.baseURI), retry)) as { default?: unknown };
    return module.default ?? null;
  });
}

/** `thinking-state`, `/components/thinking-state` or `components/thinking-state` — by id (unique across the image) or by key. */
const docRefItems = new Map<string, CatalogItem>(tavrixCatalog.flatMap((item) => [[item.id, item], [`${item.section}/${item.id}`, item]] as const));
function docRef(raw: unknown): DocRef | null {
  if (typeof raw !== "string") return null;
  const item = docRefItems.get(raw.replace(/^\/+/, ""));
  return item ? { key: `${item.section}/${item.id}`, label: item.name } : null;
}
const docLines = (value: unknown): string[] => Array.isArray(value)
  ? value.filter((line): line is string => typeof line === "string" && line.trim() !== "") : [];

/**
 * The vendor's documentation of one item as the kit's `ItemDocs` reads it: only what it has, no blank line, every
 * link resolved to a catalog item (an unresolved one is dropped, its sentence kept). `requirements` loses the two
 * separators upstream writes into it (`---`, and `Related: …`, which the `related` field already says).
 */
export function normalizeItemDoc(raw: unknown): ItemDocsData {
  const doc = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const text = (value: unknown): string => typeof value === "string" ? value : "";
  return {
    whenToUse: docLines(doc.whenToUse),
    whenNotToUse: (Array.isArray(doc.whenNotToUse) ? doc.whenNotToUse : []).flatMap((line: unknown): DocLine[] => {
      const entry = line && typeof line === "object" ? line as Record<string, unknown> : {};
      const sentence = text(entry.text);
      if (!sentence.trim()) return [];
      const link = docRef((entry.link as { href?: unknown } | undefined)?.href);
      return [link ? { text: sentence, link } : { text: sentence }];
    }),
    usage: text(doc.usage),
    props: (Array.isArray(doc.props) ? doc.props : []).flatMap((prop: unknown): DocProp[] => {
      const { name, type, default: fallback, description } = (prop && typeof prop === "object" ? prop : {}) as Record<string, unknown>;
      return typeof name === "string" ? [{ name, type: text(type) || null, default: text(fallback) || null, description: text(description) }] : [];
    }),
    accessibility: docLines(doc.accessibility),
    keyboard: docLines(doc.keyboard),
    responsive: docLines(doc.responsive),
    motion: docLines(doc.motion),
    requirements: docLines(doc.requirements).filter((line) => line !== "---" && !line.startsWith("Related:")),
    notesForAi: docLines(doc.notesForAi),
    related: (Array.isArray(doc.related) ? doc.related : []).map(docRef).filter((ref): ref is DocRef => ref !== null),
  };
}

const vendorUrl = (libraryId: string, rel: string) => `/herdview/vendor/${encodeURIComponent(libraryId)}/${rel}`;

// The Gateway's static server answers an unknown path with the SPA's html (200) instead of this route's 410: an html
// answer to a vendor file is the same fact, the source is not in this package.
const notPackaged = (response: Response) =>
  (response.status === 410 && response.headers.get("x-herdview-source") === "not-packaged")
  || (response.ok && (response.headers.get("content-type") ?? "").startsWith("text/html"));

export function loadLibraryItems(libraryId: string): Promise<readonly CatalogItem[] | typeof SOURCE_NOT_PACKAGED> {
  if (libraryId === "tavrix") return Promise.resolve(tavrixCatalog);
  return cached(libraryCache, libraryId, async () => {
    const response = await fetch(vendorUrl(libraryId, "catalog.json"));
    if (notPackaged(response)) return SOURCE_NOT_PACKAGED;
    if (!response.ok) throw new Error(`Could not load the catalog (${response.status}).`);
    const items: unknown = await response.json();
    if (!Array.isArray(items) || items.some((item) => !item || typeof item.id !== "string"
      || typeof item.section !== "string" || typeof item.name !== "string")) {
      throw new Error("Catalog manifest is invalid.");
    }
    return items as CatalogItem[];
  });
}

export async function loadUpstreamMarkdown(libraryId: string): Promise<string | typeof SOURCE_NOT_PACKAGED> {
  return (await loadVendorFileText(libraryId, "UPSTREAM.md")) ?? "No upstream notice was found in the vendor image.";
}

export function resolveVendorSubpath(rawPath: string | undefined): string | null {
  return rawPath?.replace(/^\/catalog\//, "").replace(/^\/+/, "") || null;
}

export function loadVendorFileText(libraryId: string, rawPath: string | undefined): Promise<VendorFile> {
  const rel = resolveVendorSubpath(rawPath);
  if (!rel) return Promise.resolve(null);
  const url = vendorUrl(libraryId, rel);
  return cached(sourceCache, url, async () => {
    const response = await fetch(url);
    if (notPackaged(response)) return SOURCE_NOT_PACKAGED;
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Could not load ${rel} (${response.status}).`);
    return response.text();
  });
}

export function importPath(libraryId: string, item: CatalogItem): string {
  if (libraryId === "tavrix") return `@tavrix/${item.section}/${item.id}`;
  const sub = resolveVendorSubpath(item.codePath);
  return sub ? `vendor/${libraryId}/${sub}` : `${libraryId}/${item.section}/${item.id}`;
}

const pathKey = (item: Pick<CatalogItem, "section" | "id">): string => `${item.section}/${item.id}`;
export const itemKey = (libraryId: string, item: Pick<CatalogItem, "section" | "id">): string =>
  `${libraryId}:${pathKey(item)}`;

const usedIds = new Set<string>(usedKeys);
export const isUsed = (libraryId: string, item: Pick<CatalogItem, "section" | "id">): boolean =>
  libraryId === "tavrix" && usedIds.has(pathKey(item));
export const usedTavrixCount = (): number => usedIds.size;

export function filterCatalog(items: readonly CatalogItem[], libraryId: string, section: string, scope: ScopeFilter, query: string): CatalogItem[] {
  const needle = normalizeText(query.trim());
  return items.filter((item) => {
    if (section !== "all" && item.section !== section) return false;
    if (scope === "used" && !isUsed(libraryId, item)) return false;
    return !needle || normalizeText([item.id, item.name, item.description, item.category,
      ...(item.dependencies ?? []), ...(item.registryDependencies ?? [])].join(" ")).includes(needle);
  });
}

interface PreviewEntry {
  load?: () => Promise<Record<string, unknown>>;
  css?: () => Promise<unknown>;
  exportName?: string;
  demo?: boolean;
  reason?: string;
}
const inventory: Readonly<Record<string, PreviewEntry>> = previews;
export const hasDemo = (libraryId: string, item: CatalogItem): boolean =>
  libraryId === "tavrix" && inventory[pathKey(item)]?.demo === true;
export const hasCss = (item: CatalogItem): boolean => Boolean(item.stylePath);

export type PreviewAvailability =
  | { kind: "no-source" }
  | { kind: "unavailable"; reason: string }
  | { kind: "live"; entry: PreviewEntry & Required<Pick<PreviewEntry, "load" | "exportName">> };

export function previewAvailability(item: CatalogItem): PreviewAvailability {
  const entry = inventory[pathKey(item)];
  if (!entry) return { kind: "no-source" };
  if (!entry.load || !entry.exportName) return {
    kind: "unavailable",
    reason: entry.reason ?? "This component has source, but no standalone demo is configured. It may need props or a parent component.",
  };
  return { kind: "live", entry: { ...entry, load: entry.load, exportName: entry.exportName } };
}

export interface LoadedPreview {
  Component: ComponentType;
  exportName: string;
  cssWarning?: string;
}

export const errorMessage = (error: unknown): string => error instanceof Error ? error.message : String(error);

export async function loadTavrixPreview({ entry }: Extract<PreviewAvailability, { kind: "live" }>): Promise<LoadedPreview> {
  // A component's own stylesheet is imported by its codegen re-export (ticket 04), and ../catalog.css died with the old CSS.
  const [mod, cssWarning] = await Promise.all([
    entry.load(),
    entry.css?.().then(() => undefined, errorMessage),
  ]);
  const Component = mod[entry.exportName];
  if (typeof Component !== "function") throw new Error(`No renderable export named ${entry.exportName}.`);
  return { Component: Component as ComponentType, exportName: entry.exportName, cssWarning };
}
