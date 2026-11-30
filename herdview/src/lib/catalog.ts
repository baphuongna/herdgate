/* Confluence has lazy live demos. The companion registries are source-only and
 * fetch their manifests and files from the local vendor endpoint on demand. */
import type { ComponentType } from "react";
import { normalizeText } from "@/lib/text";
import catalogsManifest from "../../vendor/catalogs.json";
import confluenceCatalogJson from "../../vendor/confluence/catalog.json";
import { usedKeys, previews } from "virtual:herdview-catalog-index";

export type CatalogAccess = "free" | "pro";
export type ScopeFilter = "all" | CatalogAccess | "used";

export interface CatalogLibrary {
  id: string;
  name: string;
  homepage: string;
  license: string;
  dir: string;
  items: number;
  obtained: number;
  livePreview: boolean;
}

export interface CatalogItem {
  id: string;
  name: string;
  section: string;
  codePath?: string;
  access: CatalogAccess;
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

export const CONFLUENCE_LIBRARY: CatalogLibrary = {
  id: "confluence",
  name: "Confluence UI",
  homepage: "https://github.com/flohoeller/affectui",
  license: "MIT (75 free) · 193 Pro (usage rights not verified)",
  dir: "vendor/confluence",
  items: confluenceCatalogJson.length,
  obtained: 186,
  livePreview: true,
};

export const libraries: readonly CatalogLibrary[] = [CONFLUENCE_LIBRARY, ...catalogsManifest.catalogs
  .filter((entry) => entry.obtained > 0)
  .map((entry) => ({ ...entry, name: entry.name.replace(/\s*\(free\)/i, ""), livePreview: false }))];
export const confluenceCatalog: readonly CatalogItem[] = confluenceCatalogJson as CatalogItem[];

const libraryCache = new Map<string, Promise<readonly CatalogItem[]>>();
const sourceCache = new Map<string, Promise<string | null>>();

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

const vendorUrl = (libraryId: string, rel: string) => `/herdview/vendor/${encodeURIComponent(libraryId)}/${rel}`;

export function loadLibraryItems(libraryId: string): Promise<readonly CatalogItem[]> {
  if (libraryId === "confluence") return Promise.resolve(confluenceCatalog);
  return cached(libraryCache, libraryId, async () => {
    const response = await fetch(vendorUrl(libraryId, "catalog.json"));
    if (!response.ok) throw new Error(`Could not load the catalog (${response.status}).`);
    const items: unknown = await response.json();
    if (!Array.isArray(items) || items.some((item) => !item || typeof item.id !== "string"
      || typeof item.section !== "string" || typeof item.name !== "string")) {
      throw new Error("Catalog manifest is invalid.");
    }
    return items as CatalogItem[];
  });
}

export async function loadUpstreamMarkdown(libraryId: string): Promise<string> {
  return (await loadVendorFileText(libraryId, "UPSTREAM.md")) ?? "No upstream notice was found in the vendor image.";
}

export function resolveVendorSubpath(rawPath: string | undefined): string | null {
  return rawPath?.replace(/^\/catalog\//, "").replace(/^\/+/, "") || null;
}

export function loadVendorFileText(libraryId: string, rawPath: string | undefined): Promise<string | null> {
  const rel = resolveVendorSubpath(rawPath);
  if (!rel) return Promise.resolve(null);
  const url = vendorUrl(libraryId, rel);
  return cached(sourceCache, url, async () => {
    const response = await fetch(url);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Could not load ${rel} (${response.status}).`);
    return response.text();
  });
}

export function importPath(libraryId: string, item: CatalogItem): string {
  if (libraryId === "confluence") return `@confluence/${item.section}/${item.id}`;
  const sub = resolveVendorSubpath(item.codePath);
  return sub ? `vendor/${libraryId}/${sub}` : `${libraryId}/${item.section}/${item.id}`;
}

const pathKey = (item: Pick<CatalogItem, "section" | "id">): string => `${item.section}/${item.id}`;
export const itemKey = (libraryId: string, item: Pick<CatalogItem, "section" | "id">): string =>
  `${libraryId}:${pathKey(item)}`;

const usedIds = new Set<string>(usedKeys);
export const isUsed = (libraryId: string, item: Pick<CatalogItem, "section" | "id">): boolean =>
  libraryId === "confluence" && usedIds.has(pathKey(item));
export const usedConfluenceCount = (): number => usedIds.size;

export function filterCatalog(items: readonly CatalogItem[], libraryId: string, section: string, scope: ScopeFilter, query: string): CatalogItem[] {
  const needle = normalizeText(query.trim());
  return items.filter((item) => {
    if (section !== "all" && item.section !== section) return false;
    if (scope === "used" ? !isUsed(libraryId, item) : scope !== "all" && item.access !== scope) return false;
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
  libraryId === "confluence" && inventory[pathKey(item)]?.demo === true;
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

export async function loadConfluencePreview({ entry }: Extract<PreviewAvailability, { kind: "live" }>): Promise<LoadedPreview> {
  const [mod, cssWarning] = await Promise.all([
    entry.load(),
    entry.css?.().then(() => undefined, errorMessage),
    import("../catalog.css"),
  ]);
  const Component = mod[entry.exportName];
  if (typeof Component !== "function") throw new Error(`No renderable export named ${entry.exportName}.`);
  return { Component: Component as ComponentType, exportName: entry.exportName, cssWarning };
}
