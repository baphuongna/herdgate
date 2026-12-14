/*
 * Đọc kết quả `transcript.read` trên máy khách (ticket 18): một kết quả thô từ adapter → `TranscriptResult`
 * đã kiểm, hoặc ném lỗi mang `code` của adapter để hook phân biệt `transcript_unavailable` với lỗi khác.
 */
import type { TranscriptEntry, TranscriptImageChunk, TranscriptResult, TranscriptToolBody } from "./transcript.ts";
export type { TranscriptEntry, TranscriptImageChunk, TranscriptResult, TranscriptToolBody };

const isRec = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown): string | null => (typeof value === "string" ? value : null);
const count = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);

export class TranscriptReadError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "TranscriptReadError";
    this.code = code;
  }
}

function entryOf(raw: unknown): TranscriptEntry | null {
  if (!isRec(raw)) return null;
  const kind = str(raw["kind"]);
  const at = str(raw["at"]);
  const text = str(raw["text"]);
  const id = str(raw["id"]);
  if (id === null) return null;
  if (kind === "user") return text === null ? null : { kind, id, text, at, imageCount: count(raw["imageCount"]) };
  if (kind === "assistant") return text === null ? null : { kind, id, text, at };
  if (kind === "tool") {
    const status = raw["status"] === "error" ? "error" : raw["status"] === "running" ? "running" : "ok";
    const summary = str(raw["summary"]);
    if (summary === null) return null;
    const durationMs = typeof raw["durationMs"] === "number" ? (raw["durationMs"] as number) : null;
    return {
      kind: "tool",
      id,
      name: str(raw["name"]) ?? "tool",
      summary,
      status,
      hasBody: raw["hasBody"] === true,
      imageCount: count(raw["imageCount"]),
      truncated: raw["truncated"] === true,
      at,
      durationMs,
    };
  }
  return null;
}

export function readTranscriptBody(raw: unknown): TranscriptToolBody {
  if (!isRec(raw) || typeof raw["id"] !== "string") throw new TranscriptReadError("bad_result", "transcript.entry answered an unknown shape");
  return { id: raw["id"], input: str(raw["input"]), output: str(raw["output"]), truncated: raw["truncated"] === true };
}

export async function readTranscriptEntry(
  session: { rpc(backend: "tui", method: string, params: Record<string, unknown>): Promise<unknown> },
  pane: string,
  id: string,
): Promise<TranscriptToolBody> {
  try {
    return readTranscriptBody(await session.rpc("tui", "transcript.entry", { pane, id }));
  } catch (failure) {
    const code = str((failure as { code?: unknown } | null)?.code) ?? "transcript_failed";
    throw new TranscriptReadError(code, failure instanceof Error ? failure.message : String(failure));
  }
}

/** Một ảnh: hỏi từng đoạn (≤ 128 KiB base64) cho đến hết, ghép thành một data URL. Không giải mã, không Blob:
 *  `data:` là điều CSP của CẢ hai server (operator lẫn export qua Herdr) đã cho cho `<img>`, nên không nới chính sách
 *  ở đâu; mỗi đoạn là bội số của 4 nên chuỗi ghép vẫn là base64 hợp lệ. */
export async function readTranscriptImage(
  session: { rpc(backend: "tui", method: string, params: Record<string, unknown>): Promise<unknown> },
  pane: string,
  id: string,
  n: number,
): Promise<string> {
  const parts: string[] = [];
  let offset = 0, mime: string | null = null;
  for (let guard = 0; guard < 256; guard++) {
    let raw: unknown;
    try {
      raw = await session.rpc("tui", "transcript.image", { pane, id, n, offset });
    } catch (failure) {
      const code = str((failure as { code?: unknown } | null)?.code) ?? "transcript_failed";
      throw new TranscriptReadError(code, failure instanceof Error ? failure.message : String(failure));
    }
    const chunk = readTranscriptImageChunk(raw);
    mime ??= chunk.mime;
    parts.push(chunk.data);
    if (chunk.next === null) break;
    offset = chunk.next;
  }
  return `data:${mime ?? "image/png"};base64,${parts.join("")}`;
}

export function readTranscriptImageChunk(raw: unknown): TranscriptImageChunk {
  if (!isRec(raw) || typeof raw["id"] !== "string" || typeof raw["data"] !== "string" || typeof raw["size"] !== "number" || typeof raw["offset"] !== "number" || typeof raw["mime"] !== "string") {
    throw new TranscriptReadError("bad_result", "transcript.image answered an unknown shape");
  }
  return { id: raw["id"], n: count(raw["n"]), mime: raw["mime"], size: raw["size"], offset: raw["offset"], data: raw["data"], next: typeof raw["next"] === "number" ? raw["next"] : null };
}

export function readTranscriptResult(raw: unknown): TranscriptResult {
  if (!isRec(raw) || !Array.isArray(raw["entries"])) throw new TranscriptReadError("bad_result", "transcript.read answered an unknown shape");
  const entries = raw["entries"].map(entryOf).filter((e): e is TranscriptEntry => e !== null);
  return {
    agent: str(raw["agent"]),
    entries,
    truncated: raw["truncated"] === true,
    // An old adapter sends no `nextBefore`: the device sees `undefined` and never asks for an earlier page.
    nextBefore: typeof raw["nextBefore"] === "string" ? raw["nextBefore"] : raw["nextBefore"] === null ? null : undefined,
    totalLines: typeof raw["totalLines"] === "number" ? (raw["totalLines"] as number) : 0,
  };
}

/** The tail, or — with `before` (an entry id the device already holds, learn-06) — the page that lies above it. */
export async function readTranscript(
  session: { rpc(backend: "tui", method: string, params: Record<string, unknown>): Promise<unknown> },
  pane: string,
  tail: number,
  before?: string,
): Promise<TranscriptResult> {
  let raw: unknown;
  try {
    raw = await session.rpc("tui", "transcript.read", before === undefined ? { pane, tail } : { pane, tail, before });
  } catch (failure) {
    const code = str((failure as { code?: unknown } | null)?.code) ?? "transcript_failed";
    throw new TranscriptReadError(code, failure instanceof Error ? failure.message : String(failure));
  }
  return readTranscriptResult(raw);
}
