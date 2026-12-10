// Server-only reads of the vendored TavrixUI image for the /base gallery. Runs at build time (every /base route
// is prerendered), never in the browser; the vendor tree is read in place and never written.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { denied } from "@tavrix/denied";

export const SECTION_ORDER = ["components", "blocks", "screens", "illustrations", "motion"] as const;
export type Section = (typeof SECTION_ORDER)[number];

export interface CatalogEntry {
  id: string;
  name: string;
  section: Section;
  description?: string;
  status: string;
}

export interface ItemDocs {
  whenToUse?: string[];
  whenNotToUse?: { text: string }[];
  usage?: string;
  props?: { name: string; type: string; default?: string; description: string }[];
  keyboard?: string[];
  accessibility?: string[];
  motion?: string[];
  responsive?: string[];
  related?: string[];
}

/** The number of source lines shown per file; the full path is printed beside it. */
export const SOURCE_LINE_CAP = 240;

const vendorDir = resolve(process.cwd(), "../herdview/vendor/tavrix");

function readJson<T>(name: string): T {
  const file = join(vendorDir, name);
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch (error) {
    throw new Error(`/base: cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

let catalogCache: CatalogEntry[] | undefined;
let docsCache: Record<string, ItemDocs> | undefined;

export function loadCatalog(): readonly CatalogEntry[] {
  catalogCache ??= readJson<CatalogEntry[]>("catalog.json");
  return catalogCache;
}

/**
 * Why an item has no `@tavrix/*` file: this app's own deny-list (scripts/codegen-tavrix.mjs LOCAL_DENY), empty since ticket 10.
 * `BROKEN.json` is vendor data about the old Vite host and no longer decides anything.
 */
export function loadBroken(): Readonly<Record<string, string>> {
  return denied;
}

export function loadDocs(key: string): ItemDocs | undefined {
  docsCache ??= readJson<Record<string, ItemDocs>>("docs.json");
  return docsCache[key];
}

export const itemKey = (entry: Pick<CatalogEntry, "section" | "id">): string => `${entry.section}/${entry.id}`;

export interface SourceView {
  file: string;
  text: string;
  totalLines: number;
  shownLines: number;
}

/** A vendor source file, cut to SOURCE_LINE_CAP lines. `undefined` when the item does not ship that file. */
export function readSource(key: string, file: "index.tsx" | "demo.tsx"): SourceView | undefined {
  const path = join(vendorDir, "code", key, file);
  if (!existsSync(path)) return undefined;
  const lines = readFileSync(path, "utf8").split("\n");
  const shown = lines.slice(0, SOURCE_LINE_CAP);
  return { file: `herdview/vendor/tavrix/code/${key}/${file}`, text: shown.join("\n"), totalLines: lines.length, shownLines: shown.length };
}

export function groupBySection(entries: readonly CatalogEntry[]): Record<Section, CatalogEntry[]> {
  const grouped = Object.fromEntries(SECTION_ORDER.map((section) => [section, [] as CatalogEntry[]])) as Record<Section, CatalogEntry[]>;
  for (const entry of entries) grouped[entry.section]?.push(entry);
  return grouped;
}
