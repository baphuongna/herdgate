/*
 * Kit recipe 24 — Crumbs: where you are, from the root down (2026-12-10 rebuild, W2; 01-learn.md §5 "Files").
 * Free base: `breadcrumb` — the trail with a quiet chevron between the crumbs and the current one last, in ink
 * (`aria-current="page"`); a long trail folds its middle into a "…" button whose menu opens under it in the top
 * layer and takes the arrow keys; a long name shortens and shows in full on hover. (TerminalPane imports the
 * vendor trail directly — this recipe is the kit's door to the same item for every other screen.)
 *
 * Herdview's part: a path is a root and a list of folder names, then the file that is open. Every crumb before the
 * last is a button that opens that folder; the shell decides what opening means (Files: the tree expands to it).
 * The last crumb is the file — or the folder itself when nothing is open, so the trail names the place a new file
 * goes to. No domain logic: the shell passes names and one handler, and gets back a path relative to the root.
 */
import { Folder } from "lucide-react";
import { Breadcrumb, type BreadcrumbItem } from "@tavrix/components/breadcrumb/index";
import "@tavrix/components/breadcrumb/index.css";

export interface CrumbsProps {
  /** The root's name — a repo or worktree — as the first crumb. Its full path is the trail's tooltip. */
  root: string;
  rootTitle?: string;
  /** Folder names from the root down to the open folder. */
  folder: readonly string[];
  /** The open file's name; omit it when the folder is the current place. */
  file?: string | null;
  /** Open a folder: `""` is the root, otherwise its names joined by `/`. */
  onOpen: (rel: string) => void;
  ariaLabel: string;
  /** The most crumbs shown before the middle folds into "…" (the first and the last stay). */
  maxItems?: number;
  testId?: string;
}

/** The path of the first `depth` names, `""` for the root: the value `onOpen` receives. */
export function pathOf(names: readonly string[], depth: number): string {
  return names.slice(0, Math.max(0, depth)).join("/");
}

export function Crumbs({ root, rootTitle, folder, file, onOpen, ariaLabel, maxItems = 4, testId = "crumbs" }: CrumbsProps) {
  const items: BreadcrumbItem[] = [
    { label: root, icon: <Folder size={14} aria-hidden="true" /> },
    ...folder.map((name) => ({ label: name })),
  ];
  if (file) items.push({ label: file });
  // Every crumb but the last opens its folder; the vendor draws the last as the current page.
  items.forEach((item, index) => {
    if (index < items.length - 1) item.onClick = () => onOpen(pathOf(folder, index));
  });
  const full = [rootTitle ?? root, ...folder, ...(file ? [file] : [])].join("/");
  return <Breadcrumb className="hv-crumbs" items={items} separator="chevron" maxItems={maxItems} aria-label={ariaLabel} title={full} data-testid={testId} />;
}
