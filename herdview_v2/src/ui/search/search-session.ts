/*
 * learn-orca-paseo-3 ticket 05 (N5): the session of one search, apart from React and from the RPC. The page asks it;
 * the one source there is (this machine's session files, through `transcript.search`) is handed in. The law is
 * test/search-session.test.ts; each function here says which test holds it. Bodies are the worker's to fill, one
 * test at a time: an empty body throws, so a test is red until its body is written.
 */
import { MAX_SEARCH_HITS, type SearchHit, type SearchReply } from "../../lib/protocol/transcript-search.ts";

/** A hit as the page places it: the key is `file:line`, so the same place is one row whatever asked. */
export interface SearchRow {
  readonly key: string;
  readonly hit: SearchHit;
}

/** A source that failed for one ask: which one, in words. */
export interface SearchErrorRow {
  readonly message: string;
  readonly source: string;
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

const notBuilt = (what: string): never => {
  throw new Error(`search-session: not built yet — ${what}`);
};

/** The key of a hit: its file and its line. */
export function rowKey(hit: Pick<SearchHit, "file" | "line">): string {
  return notBuilt("rowKey");
}

/** Whether a placed row still belongs under these words (a new ask); the same words asked again keeps every row. */
export function stillMatches(hit: SearchHit, query: string): boolean {
  return notBuilt("stillMatches");
}

export function createSearchSession(options: SearchSessionOptions): SearchSession {
  return notBuilt("createSearchSession");
}
