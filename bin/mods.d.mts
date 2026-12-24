// herdgate mods — the Herdr app mods bundled under herdapp/ (the Herdgate mods collection): list
// status and versions, install, update and remove, one package at a time; the layout in the home
// shows what is installed.
import type { Console } from "node:console";

export type Env = Record<string, string | undefined>;
/** What a mod folder holds once Herdr loads it: tests, editor stubs and tool caches stay out. */
export declare function shipped(name: string): boolean;
/** "missing" | "same" | "differs" — the bundled folder against the one in the Herdr home. */
export declare function compare(src: string, dest: string): "missing" | "same" | "differs";
/** Every mod a layout names, however it names it: blocks, link handlers, root slots. */
export declare function layoutMods(file: string): Set<string>;
/** A node of a layout tree, as Herdr reads it. */
export interface LayoutNode { id?: string; type?: string; hidden?: boolean; content?: { mod?: string; props?: unknown }; children?: LayoutNode[]; [key: string]: unknown }
/** Every node of a layout tree that has an id, by id, with its depth under the root (0) and the id of the node it is under (null at the root). */
export declare function layoutNodes(tree: unknown): Map<string, { node: LayoutNode; depth: number; parent: string | null }>;
/** Where a node names a mod: every object under it that holds a string `mod`, with the path to it (nothing under `children`). `own` when it is the node's content, what a block shows. */
export interface ModReference { path: string[]; key: string; obj: { mod: string; props?: unknown; [key: string]: unknown }; mod: string; own: boolean }
export declare function modReferences(node: unknown, path?: string[], out?: ModReference[]): ModReference[];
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
  /** By node id and path: what Herdr's own `main` layout shows where the bundled layout names a mod, for a home where Herdr has not written its layouts/main.json yet. */
  layoutFallback?: Record<string, Record<string, { mod: string; props?: unknown }>>;
  /** By node id: the bundled mod an earlier release gave a block the bundle no longer has. `herdgate mods` takes such a block out of a home's copy when it installs or updates that package. */
  layoutRetired?: Record<string, string>;
  packages: {
    name: string;
    summary: string;
    needs?: string[];
    herdr?: string;
    docs?: string;
    mods: (string | { id: string; herdr?: string })[];
    /** By keys.json section and key: the actions earlier releases bound there. A home's binding that still holds one follows the package's current keys. */
    keysRenamed?: Record<string, Record<string, string[]> | string>;
  }[];
}
/** The feature page of a package: the copy under herdapp/. */
export interface PackageDocs { file: string; rel: string }
export interface BundledTree {
  manifest: ModsManifest;
  layoutName: string;
  layoutFile: string;
  /** The bundled layout as Herdr reads it; null when the package ships without it. */
  layoutTree: LayoutNode | null;
  mods: BundledMod[];
  docs: Map<string, PackageDocs>;
  packages: string[];
  /** By node id: where the bundled layout names a bundled mod (`hidden`: the node is hidden in the bundle, `depth`: under the root). */
  references: Map<string, (ModReference & { hidden: boolean; depth: number })[]>;
  /** The bundled layout's rows, columns and stacks, with `depth` and whether the bundle hides them. */
  containers: { id: string; depth: number; hidden: boolean }[];
  /** By node id: the node the bundle has it under and its place among that node's children. */
  places: Map<string, { parent: string | null; index: number }>;
  /** `layoutRetired` from the manifest: node id → bundled mod. */
  retired: Record<string, string>;
  /** The bundled mods the layout's root names: `toast`, `terminal_menu`, and `link_handlers` in order. */
  refs: { toast: string | null; terminal_menu: string | null; link_handlers: string[] };
  /** The packages with a mod the layout names. */
  layoutPkgs: Set<string>;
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
export interface KeysMerge { added: string[]; kept: string[]; moved: string[]; changed: boolean }
/** Merges keys.json files into <home>/keys.json key by key; a binding that is set stays, unless it is one an earlier release of the same package wrote (the manifest's `keysRenamed`): that one follows the package (`moved`). */
export declare function mergeKeys(home: string, files: readonly string[], dry: boolean): KeysMerge;
/** The online-check switches the quota setup turns on when they are unset in shared.json. */
export declare const QUOTA_ONLINE_KEYS: string[];
/** What installing or updating agent-usage added to (or left in) the quota helpers its mod reads. */
export interface QuotaSetup {
  package: "agent-usage";
  claude: { file: string; state: "added" | "updated" | "same" | "kept" | "skipped"; command?: string | null; backup?: string | null; reason?: string };
  pi: { source: string; destination: string; state: "copied" | "updated" | "same" | "skipped"; backup?: string | null; reason?: string };
  online: { file: string; state: "enabled" | "same" | "skipped"; added: string[]; keptOff: string[]; same: string[]; reason?: string };
}
/** Sets up the Agent Usage quota helpers: Claude Code statusLine when none is set, the Pi extension, and the Codex/Agy/Copilot/Pi online-check switches when unset. A dry run writes nothing. */
export declare function setupQuota(home: string, ctx: Pick<BundledTree, "mods">, env?: Env, opts?: { dry?: boolean }): QuotaSetup;
/** The lines an install or an apply prints for what setupQuota did (or would do). */
export declare function quotaNotes(q: QuotaSetup | null, dry?: boolean): string[];
/** Old names earlier releases left in a Herdr home, and the current name of each. A mod mapped to the layout name is replaced by the layout itself. */
export declare const LEGACY_MODS: Record<string, string>;
export declare const LEGACY_LAYOUTS: Record<string, string>;
export declare const LEGACY_SHARED: Record<string, string>;
/** The bundled mods whose folder is in the home, as an apply leaves it: without what it removed, with the packages it installs. */
export declare function installedMods(home: string, ctx: Pick<BundledTree, "mods">, opts?: { installing?: readonly string[]; removed?: readonly string[] }): Set<string>;
/** What the person clicked in a layout, as Herdr keeps it (`layouts/.state/<layout>.json`): by node id. */
export declare function layoutState(home: string, name: string): Record<string, { hidden?: boolean; [key: string]: unknown }>;
/** What Herdr's own layout shows where the bundled layout names a mod, by node id and by path to the object that holds `mod`: the home's layouts/main.json, else what the manifest keeps of it. */
export declare function layoutFallbacks(home: string, ctx: Pick<BundledTree, "mods" | "references" | "manifest">): Map<string, Map<string, { mod: string; props?: unknown }>>;
export type LayoutChange =
  | { id: string; mod: string; change: "restored" | "shown" | "hidden" }
  | { id: string; mod: string; change: "kept-hidden" }
  /** A block the bundle has and the home's copy lacked, put where the bundle has it; one an earlier release left (the manifest's `layoutRetired`), taken out. Both for a package in `installing` only. */
  | { id: string; mod: string; change: "added" | "retired" }
  | { id: string; mod: string; change: "fallback"; fallback: string }
  | { id: string; change: "shown" | "hidden" }
  | { key: string; mod: string; change: "restored" | "dropped" }
  | { id: string; mod: string; key: string; change: "dropped"; nested: true };
/**
 * Brings the layout tree in line with what the home holds, in place and node by node; everything
 * else in the file stays as the person has it. The packages in `installing` have their blocks
 * shown again as the bundle has them; one the bundle ships hidden stays so (`kept-hidden`, said
 * for a package in `installing`, unless the person's saved clicks show it: `state`, by node id).
 * Returns what changed.
 */
export declare function deriveLayout(tree: LayoutNode, ctx: Pick<BundledTree, "mods" | "references" | "containers" | "refs" | "places" | "retired" | "layoutTree">, opts: { installed: Set<string>; installing?: readonly string[]; fallbacks?: Map<string, Map<string, { mod: string; props?: unknown }>>; state?: Record<string, { hidden?: boolean }> }): LayoutChange[];
export interface LayoutSync {
  name: string;
  file: string;
  /** "installed" (created), "updated" (brought in line with what is installed), "replaced" (the bundle's again) or "same". */
  state: "installed" | "updated" | "replaced" | "same";
  changes: LayoutChange[];
  /** Whether the layout is the one Herdr shows after this; `how`: "already", "live" (`layout.switch` in the running app), "file" (shared.json), or null when it was not switched (`out` names the layout Herdr keeps showing, or why the switch failed). */
  active: boolean | null;
  how: "already" | "live" | "file" | null;
  out: string | null;
  /** Why Herdr set the new file aside, when it did (the file as it was is back then). */
  rejected: string | null;
}
/**
 * What one command did to the layout in the home: nothing (null: the home has none and `create` is
 * off), created, brought in line with what is installed, or the bundle's again (`regenerate`).
 * `activate` is "force" (switch the running app from any layout), "default" (only from Herdr's
 * `main`) or null. A dry run writes nothing and says what would happen.
 */
export declare function syncLayout(home: string, ctx: BundledTree, opts?: { dry?: boolean; installing?: readonly string[]; removed?: readonly string[]; create?: boolean; regenerate?: boolean; activate?: "force" | "default" | null }): LayoutSync | null;
/** The layout line of the headers: the one Herdr shows, and when ours is in the home but not shown. */
export declare function layoutLabel(home: string, ctx: Pick<BundledTree, "layoutName">): string;
/** The lines the layout step adds to the notes of a command or an apply. */
export declare function layoutNotes(L: LayoutSync | null, ctx: Pick<BundledTree, "mods">, dry?: boolean): string[];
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
  what: "install" | "update" | "remove" | "layout" | "keys" | "quota" | "check";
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
  env: Env;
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
export declare function createSession(ctx: BundledTree, home: string, env?: Env): Session;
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
