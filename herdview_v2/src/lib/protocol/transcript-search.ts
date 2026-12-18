/*
 * Search across the session files of THIS machine (learn-orca-paseo-3 ticket 05): the wire shapes and the pure
 * matching rules the adapter and the Search page share.
 *
 * `transcript.search { q, limit? }` → SearchReply. A query is a substring after NFKC + lowercase; diacritics are
 * NOT folded ("Cà phê" finds "cà phê", never "ca phe"). A hit names one JSONL line and the entry id that holds
 * it (the parser's byte-offset id), so a click can reveal the entry. The reply is validated on the way in too:
 * an unknown shape is `null`, rows are checked one by one, and the list is cut at MAX_SEARCH_HITS.
 */
export const SEARCH_METHOD = "transcript.search";
export const SEARCH_METHODS = [SEARCH_METHOD] as const;
export type SearchMethod = (typeof SEARCH_METHODS)[number];
export const isSearchMethod = (method: string): method is SearchMethod => method === SEARCH_METHOD;

export const MIN_SEARCH_CHARS = 2;
export const MAX_SEARCH_CHARS = 200;
export const MAX_SEARCH_HITS = 200;
export const SEARCH_RADIUS = 80;
export const SEARCH_SNIPPET_MAX = 1_000;
/** Law 8's cut for one answer: 200 KiB of JSON (the frame itself is 256 KiB). */
export const MAX_SEARCH_REPLY_BYTES = 200 * 1024;
const FILE_MAX = 4_096;
const NAME_MAX = 200;
const AT_MAX = 64;
const ENTRY_ID = /^[tua]:[0-9]+$/;
const utf8 = new TextEncoder();

/** UTF-8 size of a string, in the browser and in Node alike. */
const bytesOf = (value: unknown): number => utf8.encode(JSON.stringify(value)).byteLength;

export interface SearchPane {
  readonly hostId: string;
  readonly paneKey: string;
  readonly title: string;
}

export interface SearchHit {
  readonly file: string;
  readonly agent: string | null;
  readonly pane: SearchPane | null;
  /** 1-based JSONL line number. */
  readonly line: number;
  /** The matched text ± SEARCH_RADIUS characters, the match kept whole. */
  readonly snippet: string;
  /** The entry's timestamp when the format carries one. */
  readonly at: string | null;
  /** The parser's id of the entry that holds the line (`u:` / `a:` / `t:` + byte offset), or null. */
  readonly entry: string | null;
}

export interface SearchReply {
  readonly hits: readonly SearchHit[];
  /** Files whose contents were read. */
  readonly files: number;
  /** Wall time of the answer, in ms. */
  readonly ms: number;
  /** The walk stopped early (budget, hit limit, or a file not opened). */
  readonly truncated: boolean;
  /** Files under the roots that were not opened. */
  readonly unopened: number;
  readonly roots: readonly string[];
}

export type SearchParamVerdict =
  | { readonly ok: true; readonly value: { readonly q: string; readonly limit: number } }
  | { readonly ok: false; readonly code: string; readonly error: string };

/** NFKC + lowercase, nothing else: an accent stays an accent. */
export function fold(text: string): string {
  const composed = text.normalize("NFKC");
  return composed.toLowerCase();
}

/** A plain object (not null, not an array, not a boxed primitive). */
const isRow = (candidate: unknown): candidate is Record<string, unknown> => Object.prototype.toString.call(candidate) === "[object Object]";
function nonEmpty(candidate: unknown, cap: number): string | null {
  if (typeof candidate !== "string") return null;
  if (candidate.length === 0) return null;
  return candidate.length <= cap ? candidate : null;
}

/**
 * The folded match of `query` in `text`, as offsets into the ORIGINAL string. Folding can grow a character
 * (`ﬁ` → `fi`), so the map is built per code point; the match's first and last folded units give whole original
 * character bounds.
 */
export function findMatch(text: string, query: string): { readonly at: number; readonly end: number } | null {
  const needle = fold(query);
  if (needle.length === 0) return null;
  let hay = "";
  const lo: number[] = [];
  const hi: number[] = [];
  for (const ch of text) {
    const part = fold(ch);
    if (part.length === 0) continue;
    const base = lo.length === 0 ? 0 : hi[hi.length - 1]!;
    for (let k = 0; k < part.length; k++) {
      lo.push(base);
      hi.push(base + ch.length);
    }
    hay += part;
  }
  const hit = hay.indexOf(needle);
  if (hit < 0) return null;
  return { at: lo[hit]!, end: hi[hit + needle.length - 1]! };
}

/** The snippet around a match: at most SEARCH_RADIUS characters on each side, the match kept whole. */
export function snippetAround(text: string, at: number, length: number): string {
  const start = Math.max(0, at - SEARCH_RADIUS);
  const stop = Math.min(text.length, at + Math.max(0, length) + SEARCH_RADIUS);
  return `${start > 0 ? "…" : ""}${text.slice(start, stop)}${stop < text.length ? "…" : ""}`;
}

/** One row through the door; anything that is not what it says drops the row and the rest still show. */
export function toSearchHit(raw: unknown): SearchHit | null {
  if (!isRow(raw)) return null;
  const file = nonEmpty(raw["file"], FILE_MAX);
  const line = raw["line"];
  const snippet = raw["snippet"];
  if (file === null || typeof snippet !== "string" || snippet.length > SEARCH_SNIPPET_MAX) return null;
  if (typeof line !== "number" || !Number.isInteger(line) || line < 1) return null;
  const rawAgent = raw["agent"];
  const agent = rawAgent === null || rawAgent === undefined ? null : nonEmpty(rawAgent, NAME_MAX);
  if (rawAgent !== null && rawAgent !== undefined && agent === null) return null;
  const rawAt = raw["at"];
  const at = rawAt === null || rawAt === undefined ? null : nonEmpty(rawAt, AT_MAX);
  if (rawAt !== null && rawAt !== undefined && at === null) return null;
  const rawEntry = raw["entry"];
  const entry = rawEntry === null || rawEntry === undefined ? null : typeof rawEntry === "string" && ENTRY_ID.test(rawEntry) ? rawEntry : null;
  if (rawEntry !== null && rawEntry !== undefined && entry === null) return null;
  const rawPane = raw["pane"];
  let pane: SearchPane | null = null;
  if (rawPane !== null && rawPane !== undefined) {
    if (!isRow(rawPane)) return null;
    const hostId = nonEmpty(rawPane["hostId"], NAME_MAX);
    const paneKey = nonEmpty(rawPane["paneKey"], NAME_MAX);
    const title = nonEmpty(rawPane["title"], NAME_MAX);
    if (hostId === null || paneKey === null || title === null) return null;
    pane = { hostId, paneKey, title };
  }
  return { file, agent, pane, line, snippet, at, entry };
}

/** The whole answer through the door: strict at the top, one row at a time, cut at MAX_SEARCH_HITS. */
export function toSearchReply(raw: unknown): SearchReply | null {
  if (!isRow(raw)) return null;
  const files = raw["files"];
  const ms = raw["ms"];
  const truncated = raw["truncated"];
  const unopened = raw["unopened"] === undefined ? 0 : raw["unopened"];
  if (typeof files !== "number" || !Number.isInteger(files) || files < 0) return null;
  if (typeof ms !== "number") return null;
  if (!(ms >= 0 && ms < Number.POSITIVE_INFINITY)) return null;
  if (typeof truncated !== "boolean" || typeof unopened !== "number" || !Number.isInteger(unopened) || unopened < 0) return null;
  if (!Array.isArray(raw["hits"]) || !Array.isArray(raw["roots"])) return null;
  const roots: string[] = [];
  for (const root of raw["roots"]) {
    const value = nonEmpty(root, FILE_MAX);
    if (value === null) return null;
    roots.push(value);
  }
  // The byte budget is Law 8's: the whole reply as JSON stays under MAX_SEARCH_REPLY_BYTES. Each row's
  // own size is measured, and the first row that would pass the budget ends the list (`truncated`).
  let budget = MAX_SEARCH_REPLY_BYTES - bytesOf({ hits: [], files, ms, truncated, unopened, roots });
  const hits: SearchHit[] = [];
  let over = false;
  for (const row of raw["hits"]) {
    const hit = toSearchHit(row);
    if (hit === null) continue;
    if (hits.length >= MAX_SEARCH_HITS) { over = true; break; }
    const size = bytesOf(hit) + 1;
    if (size > budget) { over = true; break; }
    budget -= size;
    hits.push(hit);
  }
  return { hits, files, ms, truncated: truncated || over, unopened, roots };
}

/** `transcript.search { q, limit? }`. A query shorter than two characters is refused in words; a host other
 * than this one is refused in words (search runs on the machine, through its own herdgate). */
export function parseSearchCall(params: unknown): SearchParamVerdict {
  if (params === undefined) return { ok: false, code: "search_query_short", error: "Type at least 2 characters to search" };
  if (!isRow(params)) return { ok: false, code: "invalid_params", error: "transcript.search takes { q, limit? }" };
  const host = params["host"];
  if (host !== undefined && (typeof host !== "string" || (host !== "local" && host !== "localhost"))) {
    return { ok: false, code: "search_remote", error: "Search runs on the machine — through its own herdgate" };
  }
  const rawQ = params["q"];
  if (typeof rawQ !== "string") return { ok: false, code: "search_query_short", error: "Type at least 2 characters to search" };
  const q = rawQ.normalize("NFKC").trim();
  if ([...q].length < MIN_SEARCH_CHARS) return { ok: false, code: "search_query_short", error: "Type at least 2 characters to search" };
  if ([...q].length > MAX_SEARCH_CHARS) return { ok: false, code: "invalid_params", error: `q is at most ${MAX_SEARCH_CHARS} characters` };
  let limit = MAX_SEARCH_HITS;
  const rawLimit = params["limit"];
  if (rawLimit !== undefined) {
    if (typeof rawLimit !== "number" || !Number.isInteger(rawLimit) || rawLimit < 1) return { ok: false, code: "invalid_params", error: "limit must be an integer of at least 1" };
    limit = Math.min(rawLimit, MAX_SEARCH_HITS);
  }
  return { ok: true, value: { q, limit } };
}

/** The words of a query cut to a snippet that can travel in one row; `null` when the text holds no match. */
export function snippetOf(text: string, query: string): string | null {
  const match = findMatch(text, query);
  if (match === null) return null;
  const snippet = snippetAround(text, match.at, match.end - match.at);
  return snippet.length > SEARCH_SNIPPET_MAX ? null : snippet;
}
