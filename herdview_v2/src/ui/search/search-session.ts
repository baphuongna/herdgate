/*
 * learn-orca-paseo-3 ticket 05 (N5): the session of one search, apart from React and from the RPC. The page asks it;
 * the one source there is (this machine's session files, through `transcript.search`) is handed in. The law is
 * test/search-session.test.ts; each function here says which test holds it. Bodies are the worker's to fill, one
 * test at a time: an empty body throws, so a test is red until its body is written.
 */
import { findMatch, MAX_SEARCH_HITS, toSearchReply, type SearchHit, type SearchReply } from "../../lib/protocol/transcript-search.ts";

/** A hit as the page places it: the key is `file:line`, so the same place is one row whatever asked. */
export interface SearchRow {
  readonly key: string;
  readonly hit: SearchHit;
}

/** A source that failed for one ask: which one, in words, and the code the refusal carried when it had one. */
export interface SearchErrorRow {
  readonly message: string;
  readonly source: string;
  /** The `error.code` of an RPC refusal (`search_local_only`, `search_remote`, `search_query_short`…), when it had one. */
  readonly code?: string;
}

/** What the page shows for the current ask. */
export interface SearchSnapshot {
  /** The words of the current ask, trimmed; "" before the first. */
  readonly q: string;
  /** Placed rows, oldest first: a row keeps its place while it belongs under the words. */
  readonly rows: readonly SearchRow[];
  /** Files the last landed reply read. */
  readonly files: number;
  /** Wall time of the last landed reply, in ms. */
  readonly ms: number;
  /** The last landed reply stopped early. */
  readonly truncated: boolean;
  /** Files the last landed reply did not open. */
  readonly unopened: number;
  /** An ask is out and its reply has not landed. */
  readonly pending: boolean;
  /** The current words have landed once (and stay landed while the same words are asked again). */
  readonly landed: boolean;
  /** The sources that failed for the current ask. */
  readonly errors: readonly SearchErrorRow[];
}

export interface SearchSession {
  /** Asks the source; resolves when that ask has landed or failed or was replaced by another ask. */
  ask(query: string): Promise<void>;
  snapshot(): SearchSnapshot;
}

export interface SearchSessionOptions {
  /** The source: the words (trimmed) and the hit limit; a reply, or a rejection that becomes one error row. */
  readonly search: (query: string, limit: number) => Promise<SearchReply>;
  /** How many hits at most one ask asks for; the protocol's own limit unless given. */
  readonly limit?: number;
}

/** What a raw RPC answer says: a reply through the protocol's door, or a shape the page cannot read. */
export type SearchReplyReading =
  | { readonly ok: true; readonly reply: SearchReply }
  | { readonly ok: false; readonly reason: "shape" };

/** Reads a raw `transcript.search` answer through `toSearchReply`: unknown shapes never reach the page as a reply. */
export function readSearchReply(raw: unknown): SearchReplyReading {
  const reply = toSearchReply(raw);
  if (reply === null) return { ok: false, reason: "shape" };
  return { ok: true, reply };
}

/** The key of a hit: its file and its line. */
export function rowKey(hit: Pick<SearchHit, "file" | "line">): string {
  return `${hit.file}:${hit.line}`;
}

/** Whether a placed row still belongs under these words (a new ask); the same words asked again keeps every row. */
export function stillMatches(hit: SearchHit, query: string): boolean {
  return findMatch(hit.snippet, query) !== null;
}

const IDLE: SearchSnapshot = {
  q: "",
  rows: [],
  files: 0,
  ms: 0,
  truncated: false,
  unopened: 0,
  pending: false,
  landed: false,
  errors: [],
};

export function createSearchSession(options: SearchSessionOptions): SearchSession {
  const limit = options.limit ?? MAX_SEARCH_HITS;
  let snapshot: SearchSnapshot = IDLE;
  let seq = 0;

  const settle = (next: Partial<SearchSnapshot>): void => {
    snapshot = { ...snapshot, ...next };
  };

  async function ask(raw: string): Promise<void> {
    const query = raw.trim();
    if (query.length === 0) return;
    const mine = ++seq;
    const same = query === snapshot.q;
    // The same words asked again keep the list up and stay landed; other words drop what no longer holds them.
    const kept = same ? snapshot.rows : snapshot.rows.filter((row) => stillMatches(row.hit, query));
    settle({ q: query, rows: kept, pending: true, landed: same ? snapshot.landed : false, errors: [] });
    try {
      const reply = await options.search(query, limit);
      if (mine !== seq) return;
      const placed = new Set(kept.map((row) => row.key));
      const added: SearchRow[] = [];
      for (const hit of reply.hits) {
        const key = rowKey(hit);
        if (placed.has(key)) continue;
        placed.add(key);
        added.push({ key, hit });
      }
      settle({
        rows: [...kept, ...added],
        files: reply.files,
        ms: reply.ms,
        truncated: reply.truncated,
        unopened: reply.unopened,
        pending: false,
        landed: true,
      });
    } catch (failure) {
      if (mine !== seq) return;
      const named = failure instanceof Error ? failure : null;
      const why = named === null ? String(failure) : named.message;
      const rawCode = named === null ? undefined : (named as { code?: unknown }).code;
      const code = typeof rawCode === "string" && rawCode.length > 0 ? rawCode : null;
      const row: SearchErrorRow = code === null ? { source: "local", message: why } : { source: "local", message: why, code };
      settle({ pending: false, landed: true, errors: [row] });
    }
  }

  return {
    ask,
    snapshot: () => snapshot,
  };
}
