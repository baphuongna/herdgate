/*
 * Slice S7b, F16 (`templates.list` + `@` file reads) and the path rule both sides of it use.
 *
 * Three things live here and nothing else does:
 *  - the `templates.list` rows and the sentence a menu may say about them;
 *  - the `@mention` token a person types, and whether a typed path may be read at all;
 *  - the `file.read` request and the shape its answer has, so the panel never guesses.
 *
 * No React, no session, no DOM: every function is pure or a request description, so the rules are
 * unit-tested in Node (`test/s7b-files.test.ts`) and the component only draws what they return.
 *
 * What the backend does *not* have is as important as what it has: herdr-core 0.1.21 (schema
 * `hc schema --json`, 32 methods) has `file.read` and `templates.list`, but **no `file.list`**. So a
 * mention cannot be completed from a directory listing, and this module never invents a tree: the
 * suggestions are the paths the person typed, each checked by one `file.read` of one line.
 */

import { getPref, setPref, subscribePrefs, type PrefValue } from "./prefs.ts";

/** F16: the per-device switch that lifts the `$HOME` rule. Off by default, and it stays off until set. */
export const ANY_PATH_PREF = "s7.anyPath";

/** F16: `file.read` answers at most 8 MB (hc schema, `file.read` description). One mention must not. */
export const MENTION_MAX_BYTES = 1024 * 1024;
/** A mention is a path, not a document: the panel shows a head of it and says how much it left out. */
export const MENTION_PREVIEW_BYTES = 4 * 1024;
/** How many characters after `@` still count as a path being typed. */
export const MENTION_MAX_PATH = 240;
/** The suggestions offered for one typed path: the path itself, and nothing that was not typed. */
export const MENTION_SUGGESTIONS = 1;

// ---- the path rule ----

/**
 * Where a typed path points, before any read. `inside` is a relative path (from the pane's `cwd`, the
 * default herdr-core uses when `cwd` is omitted) or an absolute one under `$HOME`. `outside` is an
 * absolute path that is not under `$HOME`; `home` is `null` when the caller could not learn it, and
 * then *no* absolute path is inside (the rule fails closed, never open).
 */
export type PathVerdict = "inside" | "outside" | "traversal" | "empty" | "too-long" | "not-text";

/** The `home` prefix a path has to start with to count as inside: `/home/me` or `/home/me/…`, not `/home/men`. */
function underHome(path: string, home: string): boolean {
  const root = home.replace(/[\\/]+$/, "");
  if (!root) return false;
  return path === root || path.startsWith(`${root}/`) || path.startsWith(`${root}\\`);
}

/**
 * F16's path rule, decided before a request is made so the UI can say why instead of asking the host.
 *
 * A relative path is always inside: herdr-core resolves it from `cwd` (the pane's own directory when the
 * caller passes it), and `..` is refused rather than resolved, because a silent climb out of `cwd` is
 * exactly what the rule is for. An absolute path is inside only under `$HOME`; with
 * "allow any path" on (`s7.anyPath`) the `$HOME` test is skipped and only the shape is checked.
 *
 * `home` is the person's own home directory as the *device* knows it. The backend never reports one
 * (`hc schema`: no `home` field anywhere), so a caller without it passes `null` and absolute paths stay
 * outside — the restriction is never silently dropped.
 */
export function pathVerdict(path: string, options: { home: string | null; anyPath: boolean }): PathVerdict {
  const value = path.trim();
  if (!value) return "empty";
  if (value.length > MENTION_MAX_PATH) return "too-long";
  if (/[\u0000-\u001f\u007f]/.test(value)) return "not-text";
  const absolute = value.startsWith("/") || /^[A-Za-z]:[\\/]/.test(value) || value.startsWith("\\\\");
  if (!absolute) {
    // A relative path may not climb: `..` is a segment, not a substring, so `a..b` is still a name.
    const segments = value.split(/[\\/]+/);
    return segments.includes("..") ? "traversal" : "inside";
  }
  if (options.anyPath) return "inside";
  const home = options.home;
  if (!home) return "outside";
  return underHome(value, home) ? "inside" : "outside";
}

/** Why a path was refused, in the words the panel shows; `null` when it was not refused. */
export function pathRefusal(verdict: PathVerdict, path: string, home: string | null): string | null {
  switch (verdict) {
    case "inside":
      return null;
    case "empty":
      return "Type a path after @ first.";
    case "too-long":
      return `That path is longer than ${MENTION_MAX_PATH} characters; the backend read is for a file, not a listing.`;
    case "not-text":
      return "That path contains a control character; it is not sent to the host.";
    case "traversal":
      return "A relative path may not climb out of the pane's directory with `..`. Type a path inside it, or turn on “Cho phép mọi đường dẫn” and use an absolute one.";
    case "outside":
      return home
        ? `Only paths under ${home} are read unless “Cho phép mọi đường dẫn” is on (it is a per-device setting, off by default).`
        : "This device does not know your home directory, so only a relative path is read. Turn on “Cho phép mọi đường dẫn” for an absolute one.";
  }
}

/** F16: the stored switch. A missing or unreadable value is off. */
export function readAnyPath(): boolean {
  return getPref<boolean>(ANY_PATH_PREF, false) === true;
}

export function writeAnyPath(value: boolean): void {
  setPref<boolean>(ANY_PATH_PREF, value === true);
}

export function subscribeFilesPrefs(listener: () => void): () => void {
  return subscribePrefs(listener);
}

export const filesPref = <T extends PrefValue>(key: string, fallback: T): T => getPref(key, fallback);

// ---- the mention token ----

export interface MentionToken {
  /** What was typed after `@`, without the `@`. */
  path: string;
  /** Where it starts in the draft (the index of `@`) and where the caret is. */
  start: number;
  end: number;
}

/**
 * The `@mention` the caret is in, or null. It starts at an `@` that begins the draft or follows
 * whitespace — `mail@host` is an address, not a mention — and runs to the caret over characters a path
 * can hold. A second `@` starts it over, so `@a@b` is the token `b`.
 */
export function mentionAt(draft: string, caret: number): MentionToken | null {
  const at = Math.min(Math.max(0, caret), draft.length);
  for (let index = at - 1; index >= 0; index--) {
    const char = draft[index]!;
    if (char === "@") {
      if (index > 0 && !/[\s\n]/.test(draft[index - 1]!)) return null;
      return { path: draft.slice(index + 1, at), start: index, end: at };
    }
    if (/[\s\n]/.test(char)) return null;
    if (at - index > MENTION_MAX_PATH + 1) return null;
  }
  return null;
}

/** The draft with the mention's path replaced by `path` (the read's own spelling) and the caret after it. */
export function replaceMention(draft: string, token: MentionToken, path: string): { draft: string; caret: number } {
  const inserted = `@${path}`;
  return { draft: `${draft.slice(0, token.start)}${inserted}${draft.slice(token.end)}`, caret: token.start + inserted.length };
}

// ---- `file.read` ----

export interface FileReadResult {
  text: string;
  /** The first and last line the answer holds, and how many the file has (hc `FileReadResult`). */
  first: number;
  last: number;
  lines: number;
}

/**
 * `file.read`'s answer (`{text, first, last, lines}`), or null for a body that is not one. `first > last`
 * is the backend's own way of saying "no lines" and is kept as such rather than guessed at.
 */
export function fileReadOf(result: unknown): FileReadResult | null {
  if (typeof result !== "object" || result === null) return null;
  const record = result as Record<string, unknown>;
  if (typeof record["text"] !== "string") return null;
  const integer = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null);
  const first = integer(record["first"]);
  const last = integer(record["last"]);
  const lines = integer(record["lines"]);
  if (first === null || last === null || lines === null) return null;
  return { text: record["text"] as string, first, last, lines };
}

/**
 * F16: the request one mention makes. `cwd` is the pane's own directory when the inventory reports one
 * (Herdr's `foreground_cwd`, hc's `cwd`), so a relative path means what it means in that pane.
 *
 * The line limit is the point of the read: a suggestion only needs to know the file is readable and is
 * not a directory, so a lookup asks for one line. A mention the person confirmed asks for the head of
 * the file, and the answer's `lines` says how much of it was not shown.
 */
export function readFileParams(path: string, options: { cwd?: string | null; lookup?: boolean } = {}): Record<string, unknown> {
  const cwd = options.cwd?.trim();
  return {
    path,
    ...(cwd ? { cwd } : {}),
    ...(options.lookup ? { offset: 1, limit: 1 } : { offset: 1 }),
  };
}

/** The bytes of a file-read answer, as the frame will carry them (JSON-escaped text is what a socket sees). */
export function fileReadBytes(result: FileReadResult): number {
  return new TextEncoder().encode(result.text).byteLength;
}

/**
 * Whether the answer may be put into a draft. Over `MENTION_MAX_BYTES` it is refused **with its size**
 * rather than truncated silently: a mention stands for "this file", and half of it would misrepresent it.
 */
export function mentionAllowed(result: FileReadResult): { ok: true; preview: string; truncated: boolean; totalLines: number } | { ok: false; reason: string } {
  const size = fileReadBytes(result);
  if (size > MENTION_MAX_BYTES) {
    return { ok: false, reason: `That file is ${formatBytes(size)}; a mention reads at most ${formatBytes(MENTION_MAX_BYTES)}.` };
  }
  const complete = result.first <= 1 && result.last >= result.lines;
  const head = complete ? result.text : `${result.text}${result.text.endsWith("\n") || result.text === "" ? "" : "\n"}`;
  const truncated = size > MENTION_PREVIEW_BYTES;
  const bytes = new TextEncoder().encode(head);
  const preview = truncated ? new TextDecoder("utf-8", { fatal: false }).decode(bytes.slice(0, MENTION_PREVIEW_BYTES)) : head;
  return { ok: true, preview, truncated, totalLines: result.lines };
}

/** A byte count the panel can print (no locale surprises: the sizes it shows are the ones it compared). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "unknown size";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MiB`;
}

/** The quiet line that says what a mention does and does not do, shown under the panel. */
export const MENTION_NOTE = "Herdr-core có `file.read` nhưng không có `file.list`, nên gợi ý chỉ là đường dẫn bạn gõ — mỗi gợi ý được kiểm bằng một lần đọc 1 dòng, không có cây thư mục.";
export const MENTION_NOTE_EN = "herdr-core has `file.read` but no `file.list`: a suggestion is the path you typed, checked by one one-line read. There is no directory tree to browse.";

// ---- `templates.list` ----

export interface CommandTemplate {
  name: string;
  description: string;
  /** The command the template runs (`--role reviewer` or a whole argv line), as hc reports it. */
  command: string;
  /** Set when hc reports the template file cannot be used; it is still listed, and not offered. */
  error?: string;
}

/**
 * `templates.list` → rows (`TemplatesResult{templates: TemplateInfo[]}`,
 * `TemplateInfo{name, description, command, error?}`). A row without a name or a command is dropped:
 * inserting it into a draft would insert nothing a person could run.
 */
export function templatesOf(result: unknown): CommandTemplate[] {
  if (typeof result !== "object" || result === null) return [];
  const rows = (result as Record<string, unknown>)["templates"];
  if (!Array.isArray(rows)) return [];
  const out: CommandTemplate[] = [];
  for (const row of rows) {
    if (typeof row !== "object" || row === null) continue;
    const record = row as Record<string, unknown>;
    const name = typeof record["name"] === "string" ? record["name"].trim() : "";
    const command = typeof record["command"] === "string" ? record["command"].trim() : "";
    if (!name || !command) continue;
    out.push({
      name,
      description: typeof record["description"] === "string" ? record["description"].trim() : "",
      command,
      ...(typeof record["error"] === "string" && record["error"].trim() ? { error: record["error"].trim() } : {}),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * What the menu inserts for a template. It is the template's own command and **not** a send: the person
 * still edits and presses Send, so a role pick is an edit of the draft (`insertIntoDraft` in the dock).
 */
export function templateInsertion(template: CommandTemplate): string {
  return template.command;
}

/** A template row a person may pick: one hc itself reports as usable. */
export function templateUsable(template: CommandTemplate): boolean {
  return !template.error;
}

/**
 * F16's honest sentence for an empty answer. herdr-core's own note is "so you can pick a role without
 * knowing its command": no template is a real state, not a failure, and the menu says so rather than
 * inventing a role list. The live fixture (`hc templates --json` against hc 0.1.21) answered exactly
 * `{"templates":[]}`.
 */
export const TEMPLATES_EMPTY = "herdr-core trả về không có template nào (`templates.list` → `{templates: []}`): không có danh sách vai trò để chọn, và Herdview không tự bịa.";
export const TEMPLATES_EMPTY_EN = "herdr-core returned no templates at all, so there is no role list to offer here.";

/** Which backend answers `templates.list`: herdr-core only (`hc schema` has it; Herdr 0.9.5 has no such method). */
export const TEMPLATES_BACKEND = "hc" as const;
