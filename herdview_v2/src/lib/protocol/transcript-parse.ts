/*
 * Đọc transcript JSONL của pi và Claude Code thành `TranscriptEntry` (ticket 18) — thuần, không I/O.
 *
 * Pi (mỗi dòng một object, `type: "message"`, `message.role` user|assistant|toolResult, `message.content` là
 * mảng part `{type: text|thinking|toolCall}`): một lượt assistant có thể chứa nhiều part; toolResult mang
 * `toolCallId` khớp `toolCall.id`. Claude Code (`type: "assistant"|"user"`, `message.content` là mảng
 * `{type: text|tool_use|tool_result}`; `tool_result` nằm trong mục `user` và mang `tool_use_id`; `isSidechain`
 * đánh dấu lượt của subagent — bỏ).
 *
 * Luật: chỉ giữ những gì người đọc cần — lời người, lời assistant (text), MỘT dòng mỗi lượt tool (tên + tóm tắt
 * + trạng thái + input/output khi mở). Bỏ thinking, ảnh, system, entry meta (model_change, compaction, …).
 * Lời người là chuỗi hệ thống (`<system-reminder>`, `<local-command-…>`) bị bỏ: đó không phải lời người.
 */
import type { TranscriptEntry, TranscriptTool, TranscriptToolBody } from "./transcript.ts";

const MAX_TEXT = 4_000;

const isRec = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** Text hiển thị được: cắt tại MAX_TEXT, trả cả cờ. Rỗng → null. */
export function clip(text: string): { text: string; truncated: boolean } | null {
  const trimmed = text.replace(/\r\n/g, "\n");
  if (!trimmed.trim()) return null;
  if (trimmed.length <= MAX_TEXT) return { text: trimmed, truncated: false };
  return { text: trimmed.slice(0, MAX_TEXT), truncated: true };
}

/** Lời người là chuỗi hệ thống thì không phải lời người. */
export const isSystemNoise = (text: string): boolean =>
  /^\s*<(system-reminder|local-command-[a-z-]+|command-name|command-message|command-args|artifact-content|user-prompt-submit-hook)/i.test(text);

const cap = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);
const short = (p: string): string => p.split(/[\\/]/).filter(Boolean).slice(-2).join("/");

/** `+a` / `−b` từ old_string/new_string (Claude Edit), oldText/newText (pi edit), hay content (Write: +tất cả). */
export function diffCountOf(input: Record<string, unknown>): string | null {
  const lines = (s: unknown): number => (typeof s === "string" ? s.replace(/\n$/, "").split("\n").length : 0);
  const oldS = input["old_string"] ?? input["oldText"] ?? input["original"] ?? null;
  const newS = input["new_string"] ?? input["newText"] ?? input["edited"] ?? null;
  if (typeof oldS === "string" && typeof newS === "string") {
    const ol = lines(oldS), nl = lines(newS);
    if (ol === nl) return null;
    return nl > ol ? ` +${nl - ol}` : ` −${ol - nl}`;
  }
  const content = input["content"] ?? input["text"] ?? null;
  if (typeof content === "string") {
    const cl = lines(content);
    return cl > 0 ? ` +${cl}` : null;
  }
  return null;
}

/** Tóm tắt một dòng cho lượt tool, từ tên và tham số: `Edit src/a.ts +14 −9`, `Bash npm test`, `Read README.md`. */
export function summarizeTool(name: string, input: Record<string, unknown> | null): string {
  const n = name.toLowerCase();
  const inp = input ?? {};
  const path = str(inp["file_path"]) ?? str(inp["path"]) ?? str(inp["notebook_path"]);
  const arg = (key: string): string | null => (typeof inp[key] === "string" ? (inp[key] as string) : null);
  if (/^(edit|write|update|patch|multiedit|notebookedit)$/.test(n) && path) return `${cap(n)} ${short(path)}${diffCountOf(inp) ?? ""}`;
  if (/^(read|view|cat|ls|list|glob|grep|search|find|notebook_read)$/.test(n)) {
    const target = path ? short(path) : arg("pattern") ?? arg("query") ?? arg("glob") ?? "";
    return `${cap(n)} ${target}`.trim();
  }
  if (/^(bash|shell|execute|run|powershell|terminal)$/.test(n)) {
    const cmd = arg("command") ?? arg("cmd") ?? "";
    const first = cmd.split("\n")[0].trim();
    const desc = arg("description");
    return desc && !/^(run|execute|bash|command)\b/i.test(desc) ? `Bash ${desc}` : `Bash ${first.slice(0, 80)}${first.length > 80 ? "…" : ""}`;
  }
  if (/^(webfetch|web_fetch|fetch)$/.test(n)) return `Fetch ${short(arg("url") ?? "")}`;
  if (/^(websearch|web_search)$/.test(n)) return `Search ${arg("query") ?? ""}`.trim();
  if (/task|agent|subagent/.test(n)) return `${cap(n)} ${arg("description") ?? (arg("prompt") ?? "").slice(0, 50)}`.trim();
  const positional = Object.values(inp).find((v) => typeof v === "string" && v.length > 0 && v.length < 80);
  return `${cap(n)} ${typeof positional === "string" ? positional.slice(0, 60) : ""}`.trim();
}

function stringifyInput(input: Record<string, unknown> | null): string {
  if (!input) return "";
  const keys = Object.keys(input);
  if (keys.length === 0) return "";
  if (keys.length <= 3 && keys.every((k) => typeof input[k] === "string")) return keys.map((k) => `${k}: ${(input[k] as string).trim()}`).join("\n");
  try { return JSON.stringify(input, null, 1); } catch { return ""; }
}

/** Một part chuẩn hoá; một dòng JSON cho 0..n part. */
interface Part {
  readonly role: "user" | "assistant" | "tool";
  readonly text?: string;
  readonly tool?: { id: string | null; name: string; input: Record<string, unknown> | null };
  readonly result?: { id: string | null; text: string; isError: boolean };
  readonly at: string | null;
  /** pi's own number for the call; null when the source has none (then the two timestamps give it). */
  readonly durationMs?: number | null;
}

const textOf = (content: unknown): string => {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.filter((p) => isRec(p) && p["type"] === "text").map((p) => str(p["text"]) ?? "").join("\n");
  return "";
};

function partsOf(line: unknown): Part[] {
  if (!isRec(line)) return [];
  const type = str(line["type"]);
  const at = str(line["timestamp"]);
  const msg = isRec(line["message"]) ? line["message"] : null;
  if (type === "message" && msg) {
    // pi
    const role = str(msg["role"]);
    const content = msg["content"];
    if (role === "user") {
      const text = textOf(content);
      return text.trim() && !isSystemNoise(text) ? [{ role: "user", text, at }] : [];
    }
    if (role === "assistant" && Array.isArray(content)) {
      return content.filter(isRec).flatMap((p): Part[] => {
        if (p["type"] === "text") { const t = str(p["text"]) ?? ""; return t.trim() ? [{ role: "assistant", text: t, at }] : []; }
        if (p["type"] === "toolCall") return [{ role: "tool", tool: { id: str(p["id"]), name: str(p["name"]) ?? "tool", input: isRec(p["arguments"]) ? p["arguments"] : null }, at }];
        return [];
      });
    }
    if (role === "toolResult") {
      // pi: `toolCallId`, `isError`, `durationMs` sit on the message; `content` is a list of `{ type: text|image, … }`.
      const durationMs = typeof msg["durationMs"] === "number" ? (msg["durationMs"] as number) : null;
      return [{ role: "tool", result: { id: str(msg["toolCallId"]), text: textOf(content), isError: msg["isError"] === true }, at, durationMs }];
    }
    return [];
  }
  // Claude Code
  if (line["isSidechain"] === true) return [];
  if ((type === "assistant" || type === "user") && msg && Array.isArray(msg["content"])) {
    const role: "user" | "assistant" = type === "assistant" ? "assistant" : "user";
    return msg["content"].filter(isRec).flatMap((p): Part[] => {
      if (p["type"] === "text") {
        const t = str(p["text"]) ?? "";
        if (!t.trim() || (role === "user" && isSystemNoise(t))) return [];
        return [{ role, text: t, at }];
      }
      if (p["type"] === "tool_use") return [{ role: "tool", tool: { id: str(p["id"]), name: str(p["name"]) ?? "tool", input: isRec(p["input"]) ? p["input"] : null }, at }];
      if (p["type"] === "tool_result") return [{ role: "tool", result: { id: str(p["tool_use_id"]), text: textOf(p["content"]), isError: p["is_error"] === true }, at }];
      return [];
    });
  }
  if (type === "user" && msg && typeof msg["content"] === "string") {
    return isSystemNoise(msg["content"]) ? [] : [{ role: "user", text: msg["content"], at }];
  }
  return [];
}

function toolEntry(id: string, call: Part, out: Part | undefined): { entry: TranscriptTool; body: TranscriptToolBody } {
  const inp = clip(stringifyInput(call.tool!.input));
  const outC = out ? clip(out.result!.text) : null;
  const status: TranscriptTool["status"] = !out ? "running" : out.result!.isError ? "error" : "ok";
  const byClock = out?.at && call.at ? Date.parse(out.at) - Date.parse(call.at) : null;
  const durationMs = out?.durationMs ?? byClock;
  const body: TranscriptToolBody = {
    id,
    input: inp?.text ?? null,
    output: outC?.text ?? null,
    truncated: (inp?.truncated ?? false) || (outC?.truncated ?? false),
  };
  return {
    body,
    entry: {
      kind: "tool",
      id,
      name: call.tool!.name,
      summary: summarizeTool(call.tool!.name, call.tool!.input),
      status,
      hasBody: body.input !== null || body.output !== null,
      truncated: body.truncated,
      at: call.at,
      durationMs: durationMs !== null && Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : null,
    },
  };
}

/** Đuôi file → entries (nhẹ, không thân) và thân theo id, để `transcript.entry` trả một mục khi mở. */
export interface ParsedTranscript {
  readonly entries: TranscriptEntry[];
  readonly agent: "pi" | "claude" | null;
  /** `t:<n>` (tool) → thân; user/assistant đã đủ trong entry. */
  readonly bodies: ReadonlyMap<string, TranscriptToolBody>;
}

/** Các dòng JSONL (thứ tự) → entries. Tool call và kết quả ghép theo id; call chưa có kết quả là `running`. */
export function parseTranscript(lines: readonly string[]): ParsedTranscript {
  const parts: Part[] = [];
  let sawPi = false, sawClaude = false;
  for (const line of lines) {
    let raw: unknown;
    try { raw = JSON.parse(line); } catch { continue; }
    if (!isRec(raw)) continue;
    if (str(raw["type"]) === "message" && isRec(raw["message"]) && str(raw["message"]["role"])) sawPi = true;
    else if (raw["parentUuid"] !== undefined || raw["sessionId"] !== undefined || raw["isSidechain"] !== undefined) sawClaude = true;
    parts.push(...partsOf(raw));
  }
  // Ghép tool: call theo id; kết quả đi vào call khớp (nhiều kết quả cùng id thì nối text).
  const calls = new Map<string, number>();
  const outs: Array<Part | undefined> = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.role !== "tool") continue;
    if (p.tool) { outs[i] = undefined; if (p.tool.id) calls.set(p.tool.id, i); }
    else if (p.result?.id && calls.has(p.result.id)) {
      const j = calls.get(p.result.id)!;
      const prev = outs[j];
      outs[j] = prev ? { ...prev, result: { ...prev.result!, text: `${prev.result!.text}\n${p.result.text}` } } : p;
    }
  }
  const entries: TranscriptEntry[] = [];
  const bodies = new Map<string, TranscriptToolBody>();
  let n = 0;
  for (let i = 0; i < parts.length; i++) {
    const q = parts[i];
    const id = `${q.role === "tool" ? "t" : q.role === "user" ? "u" : "a"}:${n++}`;
    if (q.role === "tool") {
      if (q.tool) {
        const { entry, body } = toolEntry(id, q, outs[i]);
        entries.push(entry);
        bodies.set(id, body);
      } else n--; // toolResult đã ghép: không chiếm một id
      continue;
    }
    const c = clip(q.text ?? "");
    if (c) entries.push(q.role === "user" ? { kind: "user", id, text: c.text, at: q.at } : { kind: "assistant", id, text: c.text, at: q.at });
    else n--;
  }
  return { entries, bodies, agent: sawPi && !sawClaude ? "pi" : sawClaude && !sawPi ? "claude" : sawPi ? "pi" : sawClaude ? "claude" : null };
}
