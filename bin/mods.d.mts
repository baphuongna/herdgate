// herdgate mods — the Herdr app mods bundled under herdapp/ (the Power Tools collection): list,
// install with or without layout and keys, uninstall, and check that they load on this Herdr.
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
  source: string;
  ref: string;
  builtFor: string;
  layout: string;
  /** Where the same page lives upstream, before the commit: `https://…/blob/`. */
  docsUrl?: string;
  packages: { name: string; summary: string; needs?: string[]; herdr?: string; docs?: string; mods: (string | { id: string; herdr?: string })[] }[];
}
/** The feature page of a package: the copy under herdapp/ and the same page upstream. */
export interface PackageDocs { file: string; rel: string; url: string | null }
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
export declare function installedState(home: string, mods: readonly BundledMod[]): (BundledMod & { status: "missing" | "same" | "differs" })[];
export interface HomeMod {
  id: string;
  /** "herdgate" (bundled here), "herdr" (in installed.json) or "other". */
  origin: "herdgate" | "herdr" | "other";
  status: "missing" | "same" | "differs" | null;
  hasMain: boolean;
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
/** One row of the live list: a package and whether every ("yes"), some ("partly"), none ("-") of its mods are installed as bundled, or a copy was changed by hand ("changed"). */
export declare function pickerRows(ctx: Pick<BundledTree, "packages" | "mods" | "docs">, home: string): { name: string; mods: string[]; needs: string[]; summary: string; herdr: string; installed: "yes" | "partly" | "changed" | "-"; docs: PackageDocs | null }[];
/** The live list's state: the rows, the cursor, a mark per package ("install" | "remove"), the two switches and the outcome of the last apply. */
export interface Session {
  home: string;
  state: (BundledMod & { status: "missing" | "same" | "differs" })[];
  rows: ReturnType<typeof pickerRows>;
  cursor: number;
  marks: Map<string, "install" | "remove">;
  /** One shot: the layout file and the mods it names come with the next apply. */
  layout: boolean;
  /** On by default: the keys of every bundled package the home holds are merged on apply. */
  keys: boolean;
  /** One shot: make the layout current on the next apply. */
  switch: boolean;
  notes: string[];
  /** What the apply is doing right now, shown while it runs; empty when idle. */
  progress: string;
  /** What `herdr-app check` last said of each mod, by mod id. */
  checks: Map<string, { result: "ok" | "fail" | "skip" | "missing"; reasons: string[] }>;
}
export declare function createSession(ctx: BundledTree, home: string): Session;
/** One key (readline's `key`: name, ctrl). Returns "apply" or "quit" when the key means that. */
export declare function press(s: Session, key: { name?: string; ctrl?: boolean } | undefined): "apply" | "quit" | null;
export interface ApplyResult { notes: string[]; fails: { id: string; reasons: string[] }[]; changed: boolean }
/** Applies the marks and the switches; the outcome goes to s.notes and back. A dry run writes nothing and keeps the marks. `onProgress` hears each step (copying, layout, keys, each `herdr-app check`). */
export declare function applySession(s: Session, ctx: BundledTree, dry?: boolean, noCheck?: boolean, onProgress?: (message: string) => void): Promise<ApplyResult>;
/** The whole screen as text. */
export declare function renderSession(s: Session, ctx: BundledTree, version: string, opts?: { color?: boolean; width?: number }): string;
/** Names as typed → the packages they mean: a package, one of its mods, a picker number, or "all". */
export declare function resolveNames(tokens: readonly string[], ctx: Pick<BundledTree, "packages" | "mods">): string[];
export declare const HELP: string;
/** The `herdgate mods` subcommand; returns the exit code. */
export declare function run(args: string[], env: Env, out: Pick<Console, "log">, opts?: { version?: string }): Promise<number>;
