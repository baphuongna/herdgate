// herdgate mods — the Herdr app mods bundled under herdapp/ (the Herdgate mods collection): list
// status and versions, install, update and remove; install and update show the layout in Herdr.
import type { Console } from "node:console";

export type Env = Record<string, string | undefined>;
/** What a mod folder holds once Herdr loads it: tests, editor stubs and tool caches stay out. */
export declare function shipped(name: string): boolean;
/** "missing" | "same" | "differs" — the bundled folder against the one in the Herdr home. */
export declare function compare(src: string, dest: string): "missing" | "same" | "differs";
/** Every mod a layout names, however it names it: blocks, link handlers, root slots. */
export declare function layoutMods(file: string): Set<string>;
/** A mod under herdapp/packages/<package>/mods/<id>/, with what the manifest says about it. */
export interface BundledMod {
  package: string;
  id: string;
  /** Absolute source folder in the bundled tree. */
  dir: string;
  title: string;
  /** The bundled version from mod.json. */
  version: string | null;
  /** false for a link handler or block helper without a view. */
  hasMain: boolean;
  /** Where it shows up: layout, link handler, toast, pane menu, palette, overlay — or "keys". */
  where: string;
  /** The oldest Herdr it is known to load on. */
  herdr: string;
  summary: string;
  needs: string[];
}
/** mods.manifest.json as shipped. */
export interface ModsManifest {
  builtFor: string;
  layout: string;
  packages: { name: string; summary: string; needs?: string[]; herdr?: string; docs?: string; mods: (string | { id: string; herdr?: string })[] }[];
}
/** The feature page of a package: the copy under herdapp/. */
export interface PackageDocs { file: string; rel: string }
export interface BundledTree {
  manifest: ModsManifest;
  layoutName: string;
  layoutFile: string;
  mods: BundledMod[];
  docs: Map<string, PackageDocs>;
  packages: string[];
}
/** The bundled tree joined with the manifest. Throws when the package ships without it. */
export declare function discover(): BundledTree;
export declare function homeDir(env: Env): string;
export declare function installedState(home: string, mods: readonly BundledMod[]): (BundledMod & {
  status: "missing" | "same" | "differs";
  installedVersion: string | null;
  installed: boolean;
  outdated: boolean;
})[];
export interface HomeMod {
  id: string;
  /** "herdgate" (bundled here), "herdr" (in installed.json) or "other". */
  origin: "herdgate" | "herdr" | "other";
  status: "missing" | "same" | "differs" | null;
  hasMain: boolean;
  version: string | null;
  title: string;
  /** Bytes of the files that would ship. */
  size: number;
}
export declare function foreignMods(home: string, bundled: readonly BundledMod[]): HomeMod[];
/** The herdr-app on PATH, or null. */
export declare function herdrVersion(): string | null;
export declare function cmpVersion(a: string, b: string): -1 | 0 | 1;
export interface CheckResult { ok: boolean; reasons: string[]; missing?: boolean }
/** `herdr-app check <dir>`; the editor stubs it drops into the folder are removed again. */
export declare function checkMod(dir: string): CheckResult;
export interface KeysMerge { added: string[]; kept: string[]; changed: boolean }
/** Merges keys.json files into <home>/keys.json key by key; a binding that is set stays. */
export declare function mergeKeys(home: string, files: readonly string[], dry: boolean): KeysMerge;
/** Old names earlier releases left in a Herdr home, and the current name of each. */
export declare const LEGACY_MODS: Record<string, string>;
export declare const LEGACY_LAYOUTS: Record<string, string>;
export declare const LEGACY_SHARED: Record<string, string>;
/** Tidies old names once their replacement is installed; returns what it did (or would do, with dry). */
export declare function cleanLegacy(home: string, ctx: Pick<BundledTree, "mods" | "layoutName">, opts?: { dry?: boolean; installing?: readonly string[]; layoutReady?: boolean }): string[];
/** One row of the live list: a package, installed ("yes" every mod present, "partly", "-" none), whether a new version is available, and the bundled and installed versions. */
export interface PickerRow {
  name: string;
  mods: string[];
  needs: string[];
  summary: string;
  herdr: string;
  installed: "yes" | "partly" | "-";
  outdated: boolean;
  newVersion: boolean;
  version: string | null;
  installedVersion: string | null;
  docs: PackageDocs | null;
}
export declare function pickerRows(ctx: Pick<BundledTree, "packages" | "mods" | "docs">, home: string): PickerRow[];
/** One row of work in an apply: a package being copied, removed or checked, the layout, the keys. */
export interface Step {
  /** The list row it is about ("git-panel"), or "layout:<name>", "keys", "check:<mod>". */
  row: string;
  /** What the progress line calls the step ("install git-panel", "layout herdgate-mods", "keys.json", "check git-panel"); only set while it runs. */
  label?: string;
  what: "install" | "update" | "remove" | "layout" | "keys" | "check";
  /** What it covers: the mods of the package, or the mod being checked. */
  detail: string;
  state: "pending" | "running" | "done" | "failed" | "skipped";
}
/** How far an apply got: the steps it planned, how many finished, and the one running now. */
export interface Progress {
  steps: Map<string, Step>;
  total: number;
  finished: number;
  current: Step | null;
}
/** The live list's state: the rows, the cursor, a mark per package ("install" | "update" | "remove") and the outcome of the last apply. */
export interface Session {
  home: string;
  state: (BundledMod & { status: "missing" | "same" | "differs"; installedVersion: string | null; installed: boolean; outdated: boolean })[];
  rows: PickerRow[];
  cursor: number;
  marks: Map<string, "install" | "update" | "remove">;
  notes: string[];
  /** The apply in progress, or the one that just ended; null before the first apply. */
  progress: Progress | null;
  /** The steps of the last apply, kept on the screen after it ends. */
  steps: Map<string, Step>;
  /** What `herdr-app check` last said of each mod, by mod id. */
  checks: Map<string, { result: "ok" | "fail" | "skip" | "missing"; reasons: string[] }>;
}
export declare function createSession(ctx: BundledTree, home: string): Session;
/** One key (readline's `key`: name, ctrl). Returns "apply" or "quit" when the key means that. */
export declare function press(s: Session, key: { name?: string; ctrl?: boolean } | undefined): "apply" | "quit" | null;
export interface ApplyResult { notes: string[]; fails: { id: string; reasons: string[] }[]; changed: boolean }
/** Applies the marks; the outcome goes to s.notes and back. A dry run writes nothing and keeps the marks. `onProgress` hears every step as it starts and ends (the progress, with the running step). */
export declare function applySession(s: Session, ctx: BundledTree, dry?: boolean, noCheck?: boolean, onProgress?: (progress: Progress) => void): Promise<ApplyResult>;
/** The whole screen as text. */
export declare function renderSession(s: Session, ctx: BundledTree, version: string, opts?: { color?: boolean; width?: number }): string;
/** Names as typed → the packages they mean: a package, one of its mods, a picker number, or "all". */
export declare function resolveNames(tokens: readonly string[], ctx: Pick<BundledTree, "packages" | "mods">): string[];
export declare const HELP: string;
/** The `herdgate mods` subcommand; returns the exit code. */
export declare function run(args: string[], env: Env, out: Pick<Console, "log">, opts?: { version?: string }): Promise<number>;
