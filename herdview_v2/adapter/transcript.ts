/*
 * Transcript của agent trong adapter (ticket 18): đọc file JSONL phiên của MỘT pane, không file nào khác.
 *
 * Hàng rào, chặt hơn fs.*: thiết bị chỉ gửi `pane` (`wX:pY`). Adapter hỏi Herdr `agent.list` (nhớ 3 giây),
 * tìm đúng pane, lấy `agent_session.value` Herdr đã trả — một đường dẫn tuyệt đối trên host — và chỉ đọc
 * file ấy. Không nhận path từ thiết bị, không liệt kê thư mục, không giải symlink ra ngoài: realpath của
 * file phải nằm dưới một trong các thư mục phiên được phép (`~/.pi/agent/sessions`, `~/.claude/projects`,
 * `~/.codex/sessions`, `~/.config/opencode`, …) để một `agent_session` bị giả mạo cũng không mở `/etc/shadow`.
 * Chỉ đọc CUỐI file (tối đa MAX_TRANSCRIPT_TAIL_BYTES): phiên dài hàng chục nghìn dòng, người đọc cần đuôi.
 *
 * Chỉ host cục bộ: `agent.list` của Herdr 0.9.5 không trả `agent_session` cho pane ở máy SSH — trả
 * `transcript_unavailable` và Chat view nói vậy.
 *
 * Lỗi luôn là AdapterError có code: invalid_params · transcript_unavailable (Herdr không biết pane, pane
 * không phải agent, hay host từ chối) · transcript_forbidden (file ngoài thư mục phiên) · transcript_not_found
 * · transcript_too_large · transcript_failed.
 */
import { open, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname } from "node:path";
import { parseTranscript } from "../src/lib/protocol/transcript-parse.ts";
import { MAX_TRANSCRIPT_TAIL_BYTES, parseTranscriptCall, TranscriptParamError, type TranscriptResult } from "../src/lib/protocol/transcript.ts";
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

async function readTail(file: string, agent: string | null, tail: number): Promise<TranscriptResult> {
  const handle = await open(file, "r");
  try {
    const info = await handle.stat();
    if (!info.isFile()) throw new AdapterError("transcript_not_found", "That is not a transcript file");
    if (info.size === 0) return { agent, entries: [], truncated: false, totalLines: 0 };
    const from = Math.max(0, info.size - MAX_TRANSCRIPT_TAIL_BYTES);
    const length = info.size - from;
    const buffer = Buffer.alloc(length);
    let read = 0;
    while (read < length) {
      const { bytesRead } = await handle.read(buffer, read, length - read, from + read);
      if (bytesRead === 0) break;
      read += bytesRead;
    }
    const text = buffer.subarray(0, read).toString("utf8");
    // A partial first line (we started mid-file) is dropped; so is a partial last line (the agent is writing).
    const lines = text.split("\n");
    if (from > 0) lines.shift();
    if (!text.endsWith("\n")) lines.pop();
    const totalLines = await countLines(handle, info.size);
    const { entries } = parseTranscript(lines.slice(-tail * 3));
    return { agent, entries: entries.slice(-tail), truncated: from > 0 || entries.length > tail, totalLines };
  } finally {
    await handle.close();
  }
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
    let pane: string, tail: number;
    try {
      ({ pane, tail } = parseTranscriptCall("transcript.read", params));
    } catch (error) {
      if (error instanceof TranscriptParamError) throw new AdapterError(error.code, error.message);
      throw error;
    }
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
    try {
      const result = await readTail(real, session.agent, tail);
      log(`transcript: read ${result.entries.length} entries of ${pane} (${result.totalLines} lines)`);
      return result;
    } catch (error) {
      if (error instanceof AdapterError) throw error;
      if (errnoOf(error) === "EACCES" || errnoOf(error) === "EPERM") throw new AdapterError("transcript_forbidden", "The host user cannot open the session file");
      log(`transcript: read failed: ${error instanceof Error ? error.message : String(error)}`);
      throw new AdapterError("transcript_failed", "The session file could not be read");
    }
  }

  return {
    async call(method: string, params: Record<string, unknown>): Promise<unknown> {
      if (method === "transcript.read") return read(params);
      throw new AdapterError("unknown_method", method);
    },
  };
}
