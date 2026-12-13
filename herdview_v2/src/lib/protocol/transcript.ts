/*
 * Bản ghi hội thoại của agent trên giao thức hv (ticket 18) — phần dùng chung server ↔ client.
 *
 * Herdr `agent.list` cho mỗi pane `agent_session{ source, agent, kind: "path", value }`, trong đó `value` là
 * đường dẫn file JSONL của phiên (pi: `~/.pi/agent/sessions/.../*.jsonl`; Claude Code:
 * `~/.claude/projects/<dir>/<session>.jsonl`). Đó là transcript có cấu trúc: lời người, lời assistant, lượt gọi
 * tool với tham số, kết quả tool. Chat view cần nó để vẽ một cuộc trò chuyện thật thay cho "không có transcript".
 *
 * Hàng rào (chặt hơn fs.*): thiết bị KHÔNG bao giờ gửi đường dẫn. Nó gửi `pane` (id pane `wX:pY`); adapter hỏi
 * Herdr `agent.list`, tìm đúng pane, lấy `agent_session.value` của pane ấy, và chỉ đọc file đó. Không liệt kê
 * thư mục, không nhận path từ trình duyệt, không đọc file nào khác. Chỉ host cục bộ: một máy SSH có file ở
 * máy kia, và `agent.list` của Herdr 0.9.5 không trả `agent_session` cho pane ở xa — adapter trả
 * `transcript_unavailable` và Chat view nói vậy.
 *
 * Cần scope `act` (cùng lý do fs.read: một transcript có thể chứa secret).
 *
 * Ví dụ: device gửi rpc tui `transcript.read { pane: "wR:p1", tail: 200 }`
 *   → adapter hỏi agent.list → pane wR:p1 là pi, value ~/.pi/.../abc.jsonl
 *   → đọc 200 mục cuối (đã lược: bỏ thinking, image, entry hệ thống), tối đa 4 MiB đọc từ cuối file
 *   → { agent: "pi", entries: [...], truncated: true, totalLines: 32776 }.
 *
 * Một mục (`TranscriptEntry`) là một trong:
 *   - `user`      { text }
 *   - `assistant` { text }                      một đoạn assistant nói
 *   - `tool`      { name, summary, status, input?, output?, isError? }   MỘT dòng gập được, mở ra xem
 * status `running` khi kết quả chưa về (assistant mới gọi tool, chưa có toolResult ở đuôi file).
 */

export const TRANSCRIPT_METHODS = ["transcript.read"] as const;
export type TranscriptMethod = (typeof TRANSCRIPT_METHODS)[number];

const METHODS: ReadonlySet<string> = new Set(TRANSCRIPT_METHODS);
export const isTranscriptMethod = (method: string): method is TranscriptMethod => METHODS.has(method);

/** Đọc tối đa bấy nhiêu byte từ CUỐI file (phiên dài hàng chục nghìn dòng; ta chỉ cần đuôi). */
export const MAX_TRANSCRIPT_TAIL_BYTES = 4 * 1024 * 1024;
/** Trả tối đa bấy nhiêu mục. */
export const MAX_TRANSCRIPT_ENTRIES = 400;
/** Một đoạn text/args/kết quả dài hơn thì cắt, kèm `truncated: true`. */
export const MAX_TRANSCRIPT_TEXT = 4_000;

export interface TranscriptUser { readonly kind: "user"; readonly text: string; readonly at: string | null }
export interface TranscriptAssistant { readonly kind: "assistant"; readonly text: string; readonly at: string | null }
export interface TranscriptTool {
  readonly kind: "tool";
  readonly name: string;
  /** Một dòng: lệnh hoặc file, đã rút gọn (`Update src/a.ts +14 −9`, `Bash npm test`). */
  readonly summary: string;
  readonly status: "ok" | "error" | "running";
  readonly input: string | null;
  readonly output: string | null;
  readonly truncated: boolean;
  readonly at: string | null;
  readonly durationMs: number | null;
}
export type TranscriptEntry = TranscriptUser | TranscriptAssistant | TranscriptTool;

export interface TranscriptResult {
  /** `agent.list`'s agent for the pane ("pi", "claude", …), or the one named by the session file's shape. */
  readonly agent: string | null;
  readonly entries: readonly TranscriptEntry[];
  /** File dài hơn phần đã đọc, hoặc nhiều mục hơn `tail`. */
  readonly truncated: boolean;
  readonly totalLines: number;
}

export class TranscriptParamError extends Error {
  readonly code = "invalid_params";
}

const PANE_ID = /^w[0-9A-Za-z]+:p[0-9A-Za-z]+$/;

export function parseTranscriptCall(method: string, raw: unknown): { method: TranscriptMethod; pane: string; tail: number } {
  const params = (raw ?? {}) as Record<string, unknown>;
  const pane = params["pane"];
  if (typeof pane !== "string" || !PANE_ID.test(pane)) throw new TranscriptParamError("pane must be a pane id (wX:pY)");
  const tailRaw = params["tail"];
  if (tailRaw !== undefined && typeof tailRaw !== "number") throw new TranscriptParamError("tail must be a number");
  const tail = tailRaw === undefined ? MAX_TRANSCRIPT_ENTRIES : (tailRaw as number);
  if (!Number.isInteger(tail) || tail < 1 || tail > MAX_TRANSCRIPT_ENTRIES) throw new TranscriptParamError(`tail must be 1..${MAX_TRANSCRIPT_ENTRIES}`);
  return { method: method as TranscriptMethod, pane, tail };
}
