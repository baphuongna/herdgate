/*
 * Transcript của agent trong adapter (ticket 18): đọc file JSONL phiên của MỘT pane, không file nào khác.
 *
 * Hàng rào, chặt hơn fs.*: thiết bị chỉ gửi `pane` (`wX:pY`). Adapter hỏi Herdr `agent.list` (nhớ 3 giây),
 * tìm đúng pane, lấy `agent_session.value` Herdr đã trả — một đường dẫn tuyệt đối trên host — và chỉ đọc
 * file ấy. Không nhận path từ thiết bị, không liệt kê thư mục, không giải symlink ra ngoài: realpath của
 * file phải nằm dưới một trong các thư mục phiên được phép (`~/.pi/agent/sessions`, `~/.claude/projects`,
 * `~/.codex/sessions`, `~/.config/opencode`, …) để một `agent_session` bị giả mạo cũng không mở `/etc/shadow`.
 * Chỉ đọc CUỐI file (tối đa MAX_TRANSCRIPT_TAIL_BYTES): phiên dài hàng chục nghìn dòng, người đọc cần đuôi.
 * `transcript.read { pane, tail, before }` (ticket learn-06): `before` là id của một mục thiết bị đã có — cửa sổ
 * kết thúc đúng tại offset của mục đó, trả các mục nằm trên nó, `nextBefore` chỉ chỗ hỏi tiếp, `null` khi đã từ đầu file.
 *
 * Chỉ host cục bộ: `agent.list` của Herdr 0.9.5 không trả `agent_session` cho pane ở máy SSH — trả
 * `transcript_unavailable` và Chat view nói vậy.
 *
 * `transcript.image { pane, id, n, offset }`: một đoạn base64 của ảnh thứ n trong mục `id`. Id là byte offset
 * của dòng đầu mục trong file, nên adapter đọc lại đúng một cửa sổ từ đó — không giữ ảnh trong RAM, qua cùng
 * hàng rào. Ảnh lớn hơn 8 MB (base64) không đếm; một mục tối đa 16 ảnh.
 *
 * Lỗi luôn là AdapterError có code: invalid_params · transcript_unavailable (Herdr không biết pane, pane
 * không phải agent, hay host từ chối) · transcript_forbidden (file ngoài thư mục phiên) · transcript_not_found
 * · entry_not_found · image_not_found · transcript_failed.
 */
import { open, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname } from "node:path";
import { findEntryImages, parseTranscript, type ParsedTranscript } from "../src/lib/protocol/transcript-parse.ts";
import { MAX_TRANSCRIPT_IMAGE_CHUNK, MAX_TRANSCRIPT_REPLY_BYTES, MAX_TRANSCRIPT_TAIL_BYTES, parseTranscriptCall, TranscriptParamError, type TranscriptEntry, type TranscriptImageChunk, type TranscriptResult, type TranscriptToolBody } from "../src/lib/protocol/transcript.ts";
import { AdapterError } from "./types.ts";

const LIST_TTL_MS = 3_000;

/** Thư mục gốc dưới đó một file phiên được phép nằm (realpath). Mở rộng khi thêm agent. */
export function sessionRoots(home = homedir()): string[] {
  return [
    `${home}/.pi/agent/sessions`,
    `${home}/.claude/projects`,
    `${home}/.codex/sessions`,
    `${home}/.config/opencode`,
    `${home}/.local/share/opencode`,
    `${home}/.gemini/tmp`,
    `${home}/.config/gemini`,
  ];
}

export interface TranscriptOptions {
  /** `agent.list` của Herdr TUI (backend tự hỏi socket của nó). */
  listAgents: () => Promise<unknown>;
  /** Đường dẫn được phép (mặc định: các thư mục phiên dưới home). Test đổi lại. */
  roots?: () => string[];
  now?: () => number;
  log?: (line: string) => void;
}

const isRec = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

/** `agent.list` → { paneId → { agent, file } }. Bỏ dòng không có `agent_session.value`. */
export function sessionFilesOf(raw: unknown): Map<string, { agent: string | null; file: string }> {
  const out = new Map<string, { agent: string | null; file: string }>();
  const list = isRec(raw) && Array.isArray(raw["agents"]) ? raw["agents"] : isRec(raw) && isRec(raw["result"]) && Array.isArray(raw["result"]["agents"]) ? raw["result"]["agents"] : [];
  for (const row of list) {
    if (!isRec(row)) continue;
    const pane = str(row["pane_id"]);
    const session = isRec(row["agent_session"]) ? row["agent_session"] : null;
    const file = session ? str(session["value"]) : null;
    if (pane && file && session!["kind"] !== "command") out.set(pane, { agent: str(row["agent"]) ?? str(session?.["agent"]), file });
  }
  return out;
}

const errnoOf = (error: unknown): string | undefined => (error as { code?: unknown } | null)?.code as string | undefined;

/** Cắt từ ĐẦU danh sách (giữ mới nhất) cho đến khi reply vừa trần; `truncated` nói vậy. */
export function fitReply(entries: readonly TranscriptEntry[], maxBytes: number): { entries: readonly TranscriptEntry[]; truncated: boolean } {
  let bytes = Buffer.byteLength(JSON.stringify(entries));
  let start = 0;
  while (bytes > maxBytes && start < entries.length - 1) {
    start += 1;
    bytes -= Buffer.byteLength(JSON.stringify(entries[start - 1])) + 1;
  }
  return { entries: entries.slice(start), truncated: start > 0 };
}

/** Giữ thân của các mục vừa trả, để `transcript.entry` mở một mục mà không đọc lại file. */
const BODIES_TTL_MS = 60_000;
const BODIES_MAX = 4;

/** `end` (tuỳ chọn): offset byte mà một trang cũ hơn kết thúc tại — offset của id `before`. Thiếu: cuối file. */
async function readWindow(file: string, agent: string | null, tail: number, end?: number): Promise<{ result: TranscriptResult; bodies: ReadonlyMap<string, TranscriptToolBody> }> {
  const handle = await open(file, "r");
  try {
    const info = await handle.stat();
    if (!info.isFile()) throw new AdapterError("transcript_not_found", "That is not a transcript file");
    const totalLines = info.size === 0 ? 0 : await countLines(handle, info.size);
    // An id past the end of the file (the file was replaced or shortened): nothing is above it — an empty page, not the tail again.
    if (end !== undefined && end > info.size) return { result: { agent, entries: [], truncated: false, nextBefore: null, totalLines }, bodies: new Map() };
    const stop = end ?? info.size;
    if (stop === 0) return { result: { agent, entries: [], truncated: false, nextBefore: null, totalLines }, bodies: new Map() };
    const from = Math.max(0, stop - MAX_TRANSCRIPT_TAIL_BYTES);
    const length = stop - from;
    const buffer = Buffer.alloc(length);
    let read = 0;
    while (read < length) {
      const { bytesRead } = await handle.read(buffer, read, length - read, from + read);
      if (bytesRead === 0) break;
      read += bytesRead;
    }
    let text = buffer.subarray(0, read).toString("utf8");
    // A partial first line (we started mid-file) is dropped; so is a partial last line (the agent is writing,
    // by the parser). Ids are byte offsets in the FILE, so `base` is where `text` starts.
    let base = from;
    if (from > 0) {
      const nl = text.indexOf("\n");
      base = from + Buffer.byteLength(text.slice(0, nl + 1));
      text = text.slice(nl + 1);
    }
    // Keep the last `tail * 3` lines (an entry is ≤ 3 lines); `base` follows the cut, in BYTES.
    const kept = keepLast(text, tail * 3);
    if (kept.length !== text.length) base += Buffer.byteLength(text.slice(0, text.length - kept.length));
    const parsed: ParsedTranscript = parseTranscript(kept, base);
    const recent = parsed.entries.slice(-tail);
    const fit = fitReply(recent, MAX_TRANSCRIPT_REPLY_BYTES);
    // `nextBefore`: hỏi lại với nó làm `before` để lấy phần nằm trên mục đầu tiên được giữ; `null` chỉ khi reply
    // bắt đầu đúng từ mục đầu file. Cửa sổ không có mục nào thì trỏ vào chính đầu cửa sổ, lần hỏi sau đi xa hơn lên trên.
    const first: TranscriptEntry | undefined = fit.entries[0];
    const atFileStart = from === 0 && parsed.entries.length > 0 && first !== undefined && first.id === parsed.entries[0].id;
    const nextBefore = atFileStart ? null : first !== undefined ? first.id : from > 0 ? `t:${from}` : null;
    return {
      result: { agent, entries: fit.entries, truncated: from > 0 || parsed.entries.length > tail || fit.truncated, nextBefore, totalLines },
      bodies: parsed.bodies,
    };
  } finally {
    await handle.close();
  }
}

/** Chỉ `n` dòng cuối (mỗi mục ≤ 3 dòng: call, result, …); cắt tại ranh giới dòng. */
function keepLast(text: string, n: number): string {
  let seen = 0, i = text.length - 1;
  for (; i >= 0 && seen <= n; i--) if (text.charCodeAt(i) === 10) seen++;
  return i < 0 ? text : text.slice(i + 2);
}

async function countLines(handle: Awaited<ReturnType<typeof open>>, size: number): Promise<number> {
  let count = 0;
  const chunk = Buffer.alloc(1024 * 1024);
  let position = 0;
  while (position < size) {
    const { bytesRead } = await handle.read(chunk, 0, chunk.length, position);
    if (bytesRead === 0) break;
    for (let i = 0; i < bytesRead; i++) if (chunk[i] === 10) count++;
    position += bytesRead;
  }
  return count;
}

export function createTranscript({ listAgents, roots = sessionRoots, now = Date.now, log = () => {} }: TranscriptOptions) {
  let cached: { at: number; files: Map<string, { agent: string | null; file: string }> } | null = null;
  // Bodies of the last reads, per pane, newest first; `transcript.entry` reads from here.
  const bodies = new Map<string, { at: number; bodies: ReadonlyMap<string, TranscriptToolBody> }>();
  async function sessions(): Promise<Map<string, { agent: string | null; file: string }>> {
    if (cached && now() - cached.at < LIST_TTL_MS) return cached.files;
    let raw: unknown;
    try {
      raw = await listAgents();
    } catch (error) {
      log(`transcript: agent.list failed: ${error instanceof Error ? error.message : String(error)}`);
      throw new AdapterError("transcript_unavailable", "Herdr did not answer");
    }
    cached = { at: now(), files: sessionFilesOf(raw) };
    return cached.files;
  }

  async function read(params: Record<string, unknown>): Promise<TranscriptResult> {
    let pane: string, tail: number, before: string | undefined;
    try {
      const call = parseTranscriptCall("transcript.read", params);
      if (call.method !== "transcript.read") throw new TranscriptParamError("not a read call");
      pane = call.pane; tail = call.tail; before = call.before;
    } catch (error) {
      if (error instanceof TranscriptParamError) throw new AdapterError(error.code, error.message);
      throw error;
    }
    const { file: real, agent } = await resolveFile(pane);
    try {
      // An earlier page ends at the `before` id's own offset (the prefix only says which parser made the id).
      const { result, bodies: kept } = await readWindow(real, agent, tail, before === undefined ? undefined : Number(before.slice(2)));
      bodies.delete(pane);
      bodies.set(pane, { at: now(), bodies: kept });
      while (bodies.size > BODIES_MAX) bodies.delete(bodies.keys().next().value!);
      log(`transcript: read ${result.entries.length} entries of ${pane} (${result.totalLines} lines)${before === undefined ? "" : ` before ${before}`}`);
      return result;
    } catch (error) {
      if (error instanceof AdapterError) throw error;
      if (errnoOf(error) === "EACCES" || errnoOf(error) === "EPERM") throw new AdapterError("transcript_forbidden", "The host user cannot open the session file");
      log(`transcript: read failed: ${error instanceof Error ? error.message : String(error)}`);
      throw new AdapterError("transcript_failed", "The session file could not be read");
    }
  }

  /** Hàng rào: file của `pane` do Herdr đặt tên, realpath nằm dưới một thư mục phiên. `read` và `image` cùng đi qua đây. */
  async function resolveFile(pane: string): Promise<{ file: string; agent: string | null }> {
    const known = await sessions();
    const session = known.get(pane);
    if (!session) throw new AdapterError("transcript_unavailable", "That pane has no agent session on this host");
    let real: string;
    try {
      real = await realpath(session.file);
    } catch (error) {
      if (errnoOf(error) === "ENOENT") throw new AdapterError("transcript_not_found", "The session file is gone");
      if (errnoOf(error) === "EACCES" || errnoOf(error) === "EPERM") throw new AdapterError("transcript_forbidden", "The host user cannot open the session file");
      throw new AdapterError("transcript_failed", "The session file could not be opened");
    }
    // The folder the file sits in must be under a session root: a forged agent_session opens nothing else.
    const folder = await realpath(dirname(real)).catch(() => null);
    const rootPaths = await Promise.all(roots().map((root) => realpath(root).catch(() => null)));
    const underRoot = folder !== null && rootPaths.some((root) => root !== null && (folder === root || folder.startsWith(`${root}/`)));
    if (!underRoot) throw new AdapterError("transcript_forbidden", "That session file is not under a session folder");
    return { file: real, agent: session.agent };
  }

  /**
   * Một đoạn của ảnh thứ `n` của mục `id`: đọc từ offset của mục ấy (id) một cửa sổ, tìm ảnh, cắt chuỗi base64.
   * Không giữ ảnh trong RAM — mỗi lần hỏi là một lần đọc đúng đoạn cần, qua cùng hàng rào với `read`.
   */
  const IMAGE_WINDOW_BYTES = 4 * 1024 * 1024;
  async function image(params: Record<string, unknown>): Promise<TranscriptImageChunk> {
    let call: Extract<ReturnType<typeof parseTranscriptCall>, { method: "transcript.image" }>;
    try {
      const parsed = parseTranscriptCall("transcript.image", params);
      if (parsed.method !== "transcript.image") throw new TranscriptParamError("not an image call");
      call = parsed;
    } catch (error) {
      if (error instanceof TranscriptParamError) throw new AdapterError(error.code, error.message);
      throw error;
    }
    const { file } = await resolveFile(call.pane);
    const start = Number(call.id.slice(2));
    const handle = await open(file, "r");
    try {
      const info = await handle.stat();
      if (start >= info.size) throw new AdapterError("image_not_found", "That entry is no longer in the session file");
      const length = Math.min(IMAGE_WINDOW_BYTES, info.size - start);
      const buffer = Buffer.alloc(length);
      let read = 0;
      while (read < length) {
        const { bytesRead } = await handle.read(buffer, read, length - read, start + read);
        if (bytesRead === 0) break;
        read += bytesRead;
      }
      const images = findEntryImages(call.id, buffer.subarray(0, read).toString("utf8"));
      const found = images[call.n];
      if (!found) throw new AdapterError("image_not_found", "That entry has no such image");
      const end = Math.min(found.data.length, call.offset + MAX_TRANSCRIPT_IMAGE_CHUNK);
      return { id: call.id, n: call.n, mime: found.mime, size: found.data.length, offset: call.offset, data: found.data.slice(call.offset, end), next: end < found.data.length ? end : null };
    } catch (error) {
      if (error instanceof AdapterError) throw error;
      if (errnoOf(error) === "ENOENT") throw new AdapterError("transcript_not_found", "The session file is gone");
      if (errnoOf(error) === "EACCES" || errnoOf(error) === "EPERM") throw new AdapterError("transcript_forbidden", "The host user cannot open the session file");
      log(`transcript: image failed: ${error instanceof Error ? error.message : String(error)}`);
      throw new AdapterError("transcript_failed", "The session file could not be read");
    } finally {
      await handle.close();
    }
  }

  /** Cửa sổ đọc một mục từ offset của nó: thân của một tool call thường ≤ 3 dòng; lớn hơn thì parser đã cắt sẵn. */
  const ENTRY_WINDOW_BYTES = 1024 * 1024;

  /** Thân của mục bắt đầu đúng tại offset của `id`: đọc một cửa sổ từ đó, parse, lấy thân theo id; `null` khi không có mục nào bắt đầu ở đó. */
  async function readBodyAt(file: string, id: string): Promise<TranscriptToolBody | null> {
    const start = Number(id.slice(2));
    const handle = await open(file, "r");
    try {
      const info = await handle.stat();
      if (start >= info.size) return null;
      const length = Math.min(ENTRY_WINDOW_BYTES, info.size - start);
      const buffer = Buffer.alloc(length);
      let read = 0;
      while (read < length) {
        const { bytesRead } = await handle.read(buffer, read, length - read, start + read);
        if (bytesRead === 0) break;
        read += bytesRead;
      }
      return parseTranscript(buffer.subarray(0, read).toString("utf8"), start).bodies.get(id) ?? null;
    } finally {
      await handle.close();
    }
  }

  /**
   * Thân một mục: từ cache của lần đọc gần nhất của pane đó (60 s); không có ở đó — một trang khác vừa được đọc
   * sau lượt đọc đuôi, hoặc đã quá 60 s — thì đọc lại từ offset của chính mục đó, qua cùng hàng rào với `read`.
   * Không giữ mọi trang trong RAM; một id không phải điểm bắt đầu của mục nào là `entry_not_found`.
   */
  async function entry(params: Record<string, unknown>): Promise<TranscriptToolBody> {
    let call: ReturnType<typeof parseTranscriptCall>;
    try {
      call = parseTranscriptCall("transcript.entry", params);
    } catch (error) {
      if (error instanceof TranscriptParamError) throw new AdapterError(error.code, error.message);
      throw error;
    }
    if (call.method !== "transcript.entry") throw new AdapterError("invalid_params", "not an entry call");
    const held = bodies.get(call.pane);
    const cached = held && now() - held.at <= BODIES_TTL_MS ? held.bodies.get(call.id) : undefined;
    if (cached) return cached;
    const { file } = await resolveFile(call.pane);
    try {
      const body = await readBodyAt(file, call.id);
      if (!body) throw new AdapterError("entry_not_found", "That entry has no body here any more");
      log(`transcript: entry ${call.id} of ${call.pane} read from the file`);
      return body;
    } catch (error) {
      if (error instanceof AdapterError) throw error;
      if (errnoOf(error) === "ENOENT") throw new AdapterError("transcript_not_found", "The session file is gone");
      if (errnoOf(error) === "EACCES" || errnoOf(error) === "EPERM") throw new AdapterError("transcript_forbidden", "The host user cannot open the session file");
      log(`transcript: entry failed: ${error instanceof Error ? error.message : String(error)}`);
      throw new AdapterError("transcript_failed", "The session file could not be read");
    }
  }

  return {
    /** The pane → session-file map Herdr's agent.list gave (read fresh, 3 s cache); for `transcript.search`. */
    async files(): Promise<Map<string, { agent: string | null; file: string }>> {
      return sessions();
    },
    async call(method: string, params: Record<string, unknown>): Promise<unknown> {
      if (method === "transcript.read") return read(params);
      if (method === "transcript.entry") return entry(params);
      if (method === "transcript.image") return image(params);
      throw new AdapterError("unknown_method", method);
    },
  };
}
