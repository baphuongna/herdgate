/*
 * Đọc kết quả `transcript.read` trên máy khách (ticket 18): một kết quả thô từ adapter → `TranscriptResult`
 * đã kiểm, hoặc ném lỗi mang `code` của adapter để hook phân biệt `transcript_unavailable` với lỗi khác.
 */
import type { TranscriptEntry, TranscriptResult, TranscriptToolBody } from "./transcript.ts";
export type { TranscriptEntry, TranscriptResult, TranscriptToolBody };

const isRec = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown): string | null => (typeof value === "string" ? value : null);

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
  if (kind === "user" || kind === "assistant") return text === null ? null : { kind, id, text, at };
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

export function readTranscriptResult(raw: unknown): TranscriptResult {
  if (!isRec(raw) || !Array.isArray(raw["entries"])) throw new TranscriptReadError("bad_result", "transcript.read answered an unknown shape");
  const entries = raw["entries"].map(entryOf).filter((e): e is TranscriptEntry => e !== null);
  return {
    agent: str(raw["agent"]),
    entries,
    truncated: raw["truncated"] === true,
    totalLines: typeof raw["totalLines"] === "number" ? (raw["totalLines"] as number) : 0,
  };
}

export async function readTranscript(
  session: { rpc(backend: "tui", method: string, params: Record<string, unknown>): Promise<unknown> },
  pane: string,
  tail: number,
): Promise<TranscriptResult> {
  let raw: unknown;
  try {
    raw = await session.rpc("tui", "transcript.read", { pane, tail });
  } catch (failure) {
    const code = str((failure as { code?: unknown } | null)?.code) ?? "transcript_failed";
    throw new TranscriptReadError(code, failure instanceof Error ? failure.message : String(failure));
  }
  return readTranscriptResult(raw);
}
