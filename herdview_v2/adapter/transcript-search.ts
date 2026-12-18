/*
 * Search across the session files of THIS machine (learn-orca-paseo-3 ticket 05; protocol/transcript-search.ts).
 * A live walk — no index: under the transcript adapter's session roots, `*.jsonl` files by modification time
 * newest first, read one at a time inside a 2 s budget and a 16 MiB per-file cap. Each file goes through the one
 * shared parser (`parseTranscript`), so the entries searched are the ones the Chat view draws (Pi, Claude, Codex
 * shapes) and the hit carries the entry id the reveal asks for. A file larger than the cap, an unreadable file,
 * or anything after the budget or the hit limit is counted in `unopened` and turns `truncated` on. Only regular
 * files under the allowed roots are opened: symlinks are skipped, paths never come from the device.
 *
 * A snippet never leaves the machine through the gate: the core refuses `transcript.search` on a channel that
 * is not local or the operator's. Nothing here logs the query or a snippet.
 */
import { readdir, readFile as readFileBase, realpath, stat as statFile } from "node:fs/promises";
import { parseTranscript, splitLines } from "../src/lib/protocol/transcript-parse.ts";
import { SEARCH_METHOD, fold, parseSearchCall, snippetOf, toSearchReply, type SearchHit, type SearchReply, type SearchPane, type SearchStop } from "../src/lib/protocol/transcript-search.ts";
import { sessionRoots } from "./transcript.ts";
import { AdapterError } from "./types.ts";

export const SEARCH_BUDGET_MS = 2_000;
/** The share of the budget the pane map and the titles may take: the walk keeps the rest. */
export const SEARCH_SOURCE_SHARE = 0.25;
export const MAX_SEARCH_FILE_BYTES = 16 * 1024 * 1024;

export type SessionFileMap = Map<string, { agent: string | null; file: string }>;

export interface FileInfo {
  readonly mtimeMs: number;
  readonly size: number;
  readonly isFile: boolean;
}

export interface TranscriptSearchOptions {
  /** The session roots allowed (default: the transcript adapter's own list). */
  roots?: () => string[];
  /** paneId → { agent, file }, Herdr's agent.list through the transcript adapter. */
  files?: () => Promise<SessionFileMap> | SessionFileMap;
  /** Pane titles, paneId → label (optional; a pane without one is titled by its key). */
  titles?: () => Promise<Map<string, string>> | Map<string, string>;
  readFile?: (path: string) => Promise<string>;
  stat?: (path: string) => Promise<FileInfo | null>;
  /** The parser the walk uses (test seam; default the shared `parseTranscript`). */
  parse?: typeof parseTranscript;
  now?: () => number;
  budgetMs?: number;
  maxFileBytes?: number;
  log?: (line: string) => void;
}

export interface TranscriptSearch {
  call(method: string, params?: unknown): Promise<unknown>;
  search(params: unknown): Promise<SearchReply>;
}

/** `session.snapshot` → paneId → title (`label`); [] on anything else. */
export function paneTitlesOf(raw: unknown): Map<string, string> {
  const byPane = new Map<string, string>();
  const root = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : null;
  const snapshot = root && typeof root["snapshot"] === "object" && root["snapshot"] !== null ? (root["snapshot"] as Record<string, unknown>) : root;
  const panes = snapshot && Array.isArray(snapshot["panes"]) ? snapshot["panes"] : [];
  for (const pane of panes) {
    if (typeof pane !== "object" || pane === null) continue;
    const row = pane as Record<string, unknown>;
    if (typeof row["pane_id"] === "string" && typeof row["label"] === "string" && row["label"]) byPane.set(row["pane_id"], row["label"]);
  }
  return byPane;
}

interface Candidate {
  readonly file: string;
  readonly mtimeMs: number;
  readonly size: number;
}

function describeCause(failure: unknown): string {
  return failure instanceof Error ? failure.message : `${failure}`;
}

/** A source's answer while the time lasts: `null` when it has not answered by `until`. */
async function within<T>(source: Promise<T>, until: number, now: () => number): Promise<T | null> {
  let handle: ReturnType<typeof setTimeout> | undefined;
  const unanswered = new Promise<null>((resolve) => { handle = setTimeout(() => resolve(null), Math.max(0, until - now())); });
  try {
    return await Promise.race([source, unanswered]);
  } finally {
    clearTimeout(handle);
  }
}

export function createTranscriptSearch(options: TranscriptSearchOptions = {}): TranscriptSearch {
  const roots = options.roots ?? sessionRoots;
  const budgetMs = options.budgetMs ?? SEARCH_BUDGET_MS;
  const now = options.now ?? Date.now;
  const maxFileBytes = options.maxFileBytes ?? MAX_SEARCH_FILE_BYTES;
  const log = options.log ?? (() => {});
  const readFile = options.readFile ?? ((path: string) => readFileBase(path, "utf8"));
  const parse = options.parse ?? parseTranscript;
  const stat = options.stat ?? (async (path: string): Promise<FileInfo | null> => {
    try {
      const info = await statFile(path);
      return { mtimeMs: info.mtimeMs, size: info.size, isFile: info.isFile() };
    } catch {
      return null;
    }
  });

  /** Resolved roots (only existing directories), the candidates found before the budget ran out, and how many of them are over the cap. */
  async function collect(deadline: number): Promise<{ rootPaths: string[]; candidates: Candidate[]; cut: boolean; tooBig: number }> {
    const rootPaths: string[] = [];
    const candidates: Candidate[] = [];
    let cut = false;
    for (const root of roots()) {
      if (now() >= deadline) { cut = true; break; }
      const realRoot = await realpath(root).catch(() => null);
      if (realRoot === null) continue;
      rootPaths.push(realRoot);
      const queue: string[] = [realRoot];
      while (queue.length > 0 && !cut) {
        if (now() >= deadline) { cut = true; break; }
        const dir = queue.shift()!;
        let listed;
        try { listed = await readdir(dir, { withFileTypes: true }); } catch { continue; }
        for (const dirent of listed) {
          if (now() >= deadline) { cut = true; break; }
          // Symlinks are never followed (directories or files): only a real directory or a real .jsonl file.
          if (dirent.isSymbolicLink()) continue;
          const full = `${dir}/${dirent.name}`;
          if (dirent.isDirectory()) { queue.push(full); continue; }
          const jsonl = dirent.name.endsWith(".jsonl");
          if (!dirent.isFile() || !jsonl) continue;
          // The root is already resolved and dirents are not symlinks: `full` is a real path under it.
          const info = await stat(full);
          if (info === null || !info.isFile) continue;
          candidates.push({ file: full, mtimeMs: info.mtimeMs, size: info.size });
        }
      }
    }
    candidates.sort((left, right) => {
      const age = right.mtimeMs - left.mtimeMs;
      if (age !== 0) return age;
      return left.file.localeCompare(right.file);
    });
    // Every oversized file is too big, whether the reader reaches it or not: the count is taken over the
    // listing, so a walk stopped by the limit or the budget still reports the ones left behind.
    const tooBig = candidates.filter((candidate) => candidate.size > maxFileBytes).length;
    return { rootPaths, candidates, cut, tooBig };
  }

  async function search(params: unknown): Promise<SearchReply> {
    const parsed = parseSearchCall(params);
    if (!parsed.ok) throw new AdapterError(parsed.code, parsed.error);
    const { q, limit } = parsed.value;
    const started = now();
    const deadline = started + budgetMs;

    // The pane map and the titles are two calls to Herdr. Both start now and each has its share of the budget:
    // a source that has not answered by then is left out, and the walk keeps the rest of the time.
    const sourcesBy = started + Math.floor(budgetMs * SEARCH_SOURCE_SHARE);
    const paneMapReady = (async () => {
      const paneByReal = new Map<string, { paneKey: string; agent: string | null }>();
      const map = options.files ? await options.files() : new Map<string, { agent: string | null; file: string }>();
      for (const [paneKey, session] of map) {
        const real = await realpath(session.file).catch(() => session.file);
        paneByReal.set(real, { paneKey, agent: session.agent });
      }
      return paneByReal;
    })().catch((error: unknown) => {
      log(`transcript.search: pane map unavailable: ${describeCause(error)}`);
      return new Map<string, { paneKey: string; agent: string | null }>();
    });
    // Titles are a nicety; the pane key is the fallback.
    const noTitles = () => new Map<string, string>();
    const titlesReady = Promise.resolve(options.titles ? options.titles() : noTitles()).catch(noTitles);
    const paneByReal = (await within(paneMapReady, sourcesBy, now)) ?? new Map<string, { paneKey: string; agent: string | null }>();
    const titles = (await within(titlesReady, sourcesBy, now)) ?? new Map<string, string>();

    const { rootPaths, candidates, cut: cutDuringWalk, tooBig } = await collect(deadline);
    // The whole file text is checked for the folded words before it is parsed: parse and line offsets are the
    // expensive part and most files hold nothing. The raw file text stands in for the decoded one only where the
    // two read the same. A query holding a character JSON escapes (quote, backslash, control) is not checked on
    // the raw text. So is a file whose escapes may stand for a letter of the words: a `\uXXXX` other than a
    // control character (terminal colour codes hide nothing a query holds), and a `\/` under a query with a
    // slash. Elsewhere an ASCII query over ASCII-only text folds to toLowerCase() exactly (NFKC is identity on
    // ASCII); anything else goes through fold.
    const needle = fold(q);
    const needleAscii = /^[\x00-\x7F]*$/.test(needle);
    const rawCheckable = !/["\\\x00-\x1F]/.test(needle);
    const slashed = needle.includes("/");
    const isAscii = (text: string): boolean => /^[\x00-\x7F]*$/.test(text);
    const hidesLetter = (text: string): boolean =>
      /\\u(?!00[01][0-9a-f])[0-9a-f]{4}/i.test(text) || (slashed && /\\\//.test(text));
    const holds = (text: string): boolean => {
      if (hidesLetter(text)) return true;
      return needleAscii && isAscii(text) ? text.toLowerCase().includes(needle) : fold(text).includes(needle);
    };
    const hits: SearchHit[] = [];
    let filesRead = 0;
    // One stopper per run: the budget (time out, read timed out, listing cut), the hit limit, or only skipped
    // files (over the cap, unreadable). A walk with a stopper never also reports the other.
    let stop: SearchStop | null = cutDuringWalk ? "budget" : null;
    let stopped = false;

    for (const next of candidates) {
      if (stopped) break;
      if (now() >= deadline) { stop ??= "budget"; break; }
      if (hits.length >= limit) { stop ??= "limit"; break; }
      if (next.size > maxFileBytes) {
        // Bigger than the cap: not opened (and counted among the unopened too).
        continue;
      }
      let text: string;
      try {
        const remaining = Math.max(0, deadline - now());
        let handle: ReturnType<typeof setTimeout> | undefined;
        const stalled = new Promise<{ timedOut: true }>((resolve) => { handle = setTimeout(() => resolve({ timedOut: true }), remaining); });
        const incoming = readFile(next.file).then((value) => ({ value }), (error: unknown) => ({ error }));
        const raced = await Promise.race([incoming, stalled]);
        clearTimeout(handle);
        if ("timedOut" in raced) {
          stop ??= "budget";
          stopped = true;
          break;
        }
        if ("error" in raced) {
          // Unreadable counts as not opened; the walk goes on (the budget decides the rest).
          continue;
        }
        text = raced.value;
      } catch (error) {
        log(`transcript.search: a session file could not be read: ${describeCause(error)}`);
        continue;
      }
      filesRead += 1;
      if (rawCheckable && !holds(text)) continue;
      const parsedFile = parse(text);
      const { offsets } = splitLines(text, 0);
      const lineAt = new Map<number, number>();
      offsets.forEach((offset, lineIndex) => lineAt.set(offset, lineIndex + 1));
      const paneInfo = paneByReal.get(next.file) ?? null;
      const pane: SearchPane | null = paneInfo
        ? { hostId: "local", paneKey: paneInfo.paneKey, title: titles.get(paneInfo.paneKey) ?? paneInfo.paneKey }
        : null;
      const agent = paneInfo?.agent ?? parsedFile.agent;
      const seenLines = new Set<number>();
      let cutInFile = false;
      for (const entry of parsedFile.entries) {
        if (entry.kind === "tool") continue; // user/assistant text only
        if (now() >= deadline) { stop ??= "budget"; stopped = true; cutInFile = true; break; }
        if (hits.length >= limit) { stop ??= "limit"; stopped = true; cutInFile = true; break; }
        const line = lineAt.get(Number(entry.id.slice(2)));
        if (line === undefined || seenLines.has(line)) continue;
        const snippet = snippetOf(entry.text, q);
        if (snippet === null) continue;
        seenLines.add(line);
        hits.push({ file: next.file, agent, pane, line, snippet, at: entry.at, entry: entry.id });
      }
      if (cutInFile) break;
      if (now() >= deadline) { stop ??= "budget"; break; }
    }

    const unopened = Math.max(0, candidates.length - filesRead);
    if (stop === null && unopened > 0) stop = "files";
    const truncated = stop !== null;
    const ms = Math.max(0, now() - started);
    return toSearchReply({ hits, files: filesRead, ms, truncated, stoppedBy: stop, unopened, tooBig, roots: rootPaths })!;
  }

  return {
    search,
    async call(name: string, input?: unknown): Promise<unknown> {
      if (name === SEARCH_METHOD) return search(input);
      throw new AdapterError("unknown_method", name);
    },
  };
}
