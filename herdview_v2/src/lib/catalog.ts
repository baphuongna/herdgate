/*
 * STUB — not the real catalog. herdview's `src/lib/catalog.ts` imports Vite virtual modules
 * (`virtual:tavrix-docs-url`, `virtual:herdview-catalog-index`) and rewrites in ticket 10 (D6).
 * Until then this file exports the same names, inert. It is one of the two deliberate differences
 * from the copy (the other is the import line in client/hosts.ts).
 */
import type { ComponentType } from "react";
import type { ItemDocsData } from "../ui/types.ts";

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

const notYet = (name: string): never => {
  throw new Error(`catalog.${name}: stub until ticket 10`);
};

export const TAVRIX_LIBRARY: CatalogLibrary = {
  id: "tavrix", name: "TavrixUI", homepage: "https://github.com/cavaldos/TavrixUI", license: "",
  dir: "vendor/tavrix", items: 0, obtained: 0, livePreview: false, docs: false,
};
export const libraries: readonly CatalogLibrary[] = [TAVRIX_LIBRARY];
export const tavrixCatalog: readonly CatalogItem[] = [];

export const SOURCE_NOT_PACKAGED = Symbol("catalog source not packaged");
type VendorFile = string | null | typeof SOURCE_NOT_PACKAGED;

export const docFileUrl = (location: string, entry: string, base: string): string =>
  new URL(entry, new URL(location, base)).href;
export const preloadItemDocIndex = (): void => undefined;
export const loadItemDoc = (_item: Pick<CatalogItem, "section" | "id">, _retry = 0): Promise<unknown> => notYet("loadItemDoc");
export const normalizeItemDoc = (_raw: unknown): ItemDocsData => notYet("normalizeItemDoc");
export const loadLibraryItems = (_libraryId: string): Promise<readonly CatalogItem[] | typeof SOURCE_NOT_PACKAGED> => notYet("loadLibraryItems");
export const loadUpstreamMarkdown = (_libraryId: string): Promise<string | typeof SOURCE_NOT_PACKAGED> => notYet("loadUpstreamMarkdown");
export const resolveVendorSubpath = (rawPath: string | undefined): string | null =>
  rawPath?.replace(/^\/catalog\//, "").replace(/^\/+/, "") || null;
export const loadVendorFileText = (_libraryId: string, _rawPath: string | undefined): Promise<VendorFile> => notYet("loadVendorFileText");
export const importPath = (libraryId: string, item: CatalogItem): string => `${libraryId}/${item.section}/${item.id}`;
export const itemKey = (libraryId: string, item: Pick<CatalogItem, "section" | "id">): string => `${libraryId}:${item.section}/${item.id}`;
export const isUsed = (_libraryId: string, _item: Pick<CatalogItem, "section" | "id">): boolean => false;
export const usedTavrixCount = (): number => 0;
export const filterCatalog = (items: readonly CatalogItem[], _libraryId: string, _section: string, _scope: ScopeFilter, _query: string): CatalogItem[] => [...items];
export const hasDemo = (_libraryId: string, _item: CatalogItem): boolean => false;
export const hasCss = (item: CatalogItem): boolean => Boolean(item.stylePath);

export type PreviewAvailability =
  | { kind: "no-source" }
  | { kind: "unavailable"; reason: string }
  | { kind: "live"; entry: { load: () => Promise<Record<string, unknown>>; css?: () => Promise<unknown>; exportName: string; demo?: boolean; reason?: string } };

export const previewAvailability = (_item: CatalogItem): PreviewAvailability => ({ kind: "no-source" });

export interface LoadedPreview {
  Component: ComponentType;
  exportName: string;
  cssWarning?: string;
}

export const errorMessage = (error: unknown): string => error instanceof Error ? error.message : String(error);
export const loadTavrixPreview = (_availability: Extract<PreviewAvailability, { kind: "live" }>): Promise<LoadedPreview> => notYet("loadTavrixPreview");
