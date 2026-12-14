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
 * Ví dụ: device gửi rpc tui `transcript.read { pane: "wR:p1", tail: 200 }`; một trang cũ hơn:
 *   `transcript.read { pane: "wR:p1", tail: 200, before: "u:18304" }` (`before` = `nextBefore` của reply trước).
 *   → adapter hỏi agent.list → pane wR:p1 là pi, value ~/.pi/.../abc.jsonl
 *   → đọc 200 mục cuối (đã lược: bỏ thinking, entry hệ thống), tối đa 4 MiB đọc từ cuối file
 *   → { agent: "pi", entries: [...], truncated: true, totalLines: 32776 }.
 *
 * Một mục (`TranscriptEntry`) là một trong:
 *   - `user`      { text, imageCount }
 *   - `assistant` { text }
 *   - `tool`      { name, summary, status, hasBody, imageCount }   MỘT dòng gập được, mở ra xem
 * status `running` khi kết quả chưa về (assistant mới gọi tool, chưa có toolResult ở đuôi file).
 *
 * Ba phần nặng đi riêng, mỗi lần một chút, để không frame nào chạm trần 256 KiB (đo thật: 200 mục kèm thân
 * là 371 KB; một ảnh PNG của Claude `Read` là 12–526 KB base64):
 *   - `transcript.entry { pane, id }`              thân text (input/output) của MỘT mục tool
 *   - `transcript.image  { pane, id, n, offset }`   ảnh thứ n của một mục, từng đoạn base64 ≤ 128 KiB
 * Danh sách chỉ mang `imageCount`; ảnh lấy khi người đọc mở mục ấy.
 *
 * `id` của một mục là BYTE OFFSET của dòng JSONL ĐẦU của nó trong file (`t:1827345`, `u:91`, `a:402`): file
 * phiên chỉ append, nên id không đổi giữa hai lần đọc — một dòng đang mở không đóng lại khi Chat poll (4 s) —
 * và adapter đọc lại đúng một đoạn từ offset ấy khi cần, không phải giữ ảnh trong RAM.
 */

export const TRANSCRIPT_METHODS = ["transcript.read", "transcript.entry", "transcript.image"] as const;
export type TranscriptMethod = (typeof TRANSCRIPT_METHODS)[number];

const METHODS: ReadonlySet<string> = new Set(TRANSCRIPT_METHODS);
export const isTranscriptMethod = (method: string): method is TranscriptMethod => METHODS.has(method);

/** Đọc tối đa bấy nhiêu byte từ CUỐI file (phiên dài hàng chục nghìn dòng; ta chỉ cần đuôi). */
export const MAX_TRANSCRIPT_TAIL_BYTES = 4 * 1024 * 1024;
/** Trả tối đa bấy nhiêu mục. */
export const MAX_TRANSCRIPT_ENTRIES = 400;
/** Một đoạn text/args/kết quả dài hơn thì cắt, kèm `truncated: true`. */
export const MAX_TRANSCRIPT_TEXT = 4_000;
/** Trần cho MỘT câu trả lời `transcript.read` (frame trên dây là 256 KiB; một mục nhỏ, thân lớn, nên thân
 *  đi riêng). Adapter bớt mục từ đầu cho đến khi vừa; `truncated` nói vậy. */
export const MAX_TRANSCRIPT_REPLY_BYTES = 200 * 1024;
/** Một ảnh đi thành các đoạn base64 lớn bấy nhiêu (một frame 256 KiB; một ảnh đo thật tới 526 KB). Bội số của 4
 *  để mỗi đoạn tự nó là base64 hợp lệ. */
export const MAX_TRANSCRIPT_IMAGE_CHUNK = 128 * 1024;
/** Một mục có nhiều ảnh hơn thì chỉ bấy nhiêu ảnh đầu là hỏi được. */
export const MAX_TRANSCRIPT_IMAGES = 16;
/** Một ảnh lớn hơn (base64) thì bỏ, không đếm: một dòng JSONL hàng chục MB không đọc mỗi lần bấm được. */
export const MAX_TRANSCRIPT_IMAGE_BYTES = 8 * 1024 * 1024;
/** Types ảnh nhận (`<img>` vẽ được, không script). */
export const TRANSCRIPT_IMAGE_MIMES: readonly string[] = ["image/png", "image/jpeg", "image/gif", "image/webp"];

export interface TranscriptUser {
  readonly kind: "user";
  readonly id: string;
  readonly text: string;
  readonly at: string | null;
  /** Ảnh người đính kèm (một lời người có thể chỉ là ảnh). */
  readonly imageCount: number;
}
export interface TranscriptAssistant { readonly kind: "assistant"; readonly id: string; readonly text: string; readonly at: string | null }
export interface TranscriptTool {
  readonly kind: "tool";
  /** Id để hỏi thân (`transcript.entry`) và ảnh (`transcript.image`): byte offset của dòng đầu mục này. */
  readonly id: string;
  readonly name: string;
  /** Một dòng: lệnh hoặc file, đã rút gọn (`Update src/a.ts +14 −9`, `Bash npm test`). */
  readonly summary: string;
  readonly status: "ok" | "error" | "running";
  /** Có thứ để mở hay không: thân text, hoặc ảnh (một `Read` ảnh có output text rỗng). */
  readonly hasBody: boolean;
  /** Ảnh trong kết quả (0 khi không có). Lấy từng ảnh bằng `transcript.image`. */
  readonly imageCount: number;
  readonly truncated: boolean;
  readonly at: string | null;
  readonly durationMs: number | null;
}
/** Thân của một mục tool: `transcript.entry { pane, id }`. */
export interface TranscriptToolBody {
  readonly id: string;
  readonly input: string | null;
  readonly output: string | null;
  readonly truncated: boolean;
}
export type TranscriptEntry = TranscriptUser | TranscriptAssistant | TranscriptTool;

/** Một đoạn của một ảnh: `transcript.image { pane, id, n, offset }`. Ghép các đoạn theo `offset` rồi giải base64. */
export interface TranscriptImageChunk {
  readonly id: string;
  readonly n: number;
  readonly mime: string;
  /** Độ dài toàn bộ chuỗi base64. */
  readonly size: number;
  readonly offset: number;
  /** Đoạn `[offset, offset + data.length)` của chuỗi base64. */
  readonly data: string;
  /** Offset của đoạn sau, hoặc null khi đây là đoạn cuối. */
  readonly next: number | null;
}

export interface TranscriptResult {
  /** `agent.list`'s agent for the pane ("pi", "claude", …), or the one named by the session file's shape. */
  readonly agent: string | null;
  readonly entries: readonly TranscriptEntry[];
  /** File dài hơn phần đã đọc, nhiều mục hơn `tail`, hoặc reply chạm trần byte nên bớt mục. */
  readonly truncated: boolean;
  /**
   * Id của mục ĐẦU TIÊN trong reply: hỏi lại với nó làm `before` để lấy các mục nằm trên đó. `null` khi reply
   * bắt đầu đúng từ mục đầu tiên của file. Adapter cũ không gửi trường này (thiết bị thấy `undefined`).
   */
  readonly nextBefore?: string | null;
  readonly totalLines: number;
}

export class TranscriptParamError extends Error {
  readonly code = "invalid_params";
}

const PANE_ID = /^w[0-9A-Za-z]+:p[0-9A-Za-z]+$/;

export type TranscriptCall =
  | { readonly method: "transcript.read"; readonly pane: string; readonly tail: number; readonly before?: string }
  | { readonly method: "transcript.entry"; readonly pane: string; readonly id: string }
  | { readonly method: "transcript.image"; readonly pane: string; readonly id: string; readonly n: number; readonly offset: number };

const ENTRY_ID = /^[tua]:[0-9]+$/;

export function parseTranscriptCall(method: string, raw: unknown): TranscriptCall {
  const params = (raw ?? {}) as Record<string, unknown>;
  const pane = params["pane"];
  if (typeof pane !== "string" || !PANE_ID.test(pane)) throw new TranscriptParamError("pane must be a pane id (wX:pY)");
  if (method === "transcript.entry" || method === "transcript.image") {
    const id = params["id"];
    if (typeof id !== "string" || !ENTRY_ID.test(id)) throw new TranscriptParamError("id must be an entry id (t:<offset> | u:<offset> | a:<offset>)");
    if (method === "transcript.entry") return { method, pane, id };
    const index = (value: unknown, name: string, max: number): number => {
      if (value === undefined) return 0;
      if (typeof value !== "number" || !Number.isInteger(value) || (value as number) < 0 || (value as number) > max) throw new TranscriptParamError(`${name} must be an integer between 0 and ${max}`);
      return value as number;
    };
    return { method, pane, id, n: index(params["n"], "n", MAX_TRANSCRIPT_IMAGES - 1), offset: index(params["offset"], "offset", MAX_TRANSCRIPT_IMAGE_BYTES) };
  }
  const tailRaw = params["tail"];
  if (tailRaw !== undefined && typeof tailRaw !== "number") throw new TranscriptParamError("tail must be a number");
  const tail = tailRaw === undefined ? MAX_TRANSCRIPT_ENTRIES : (tailRaw as number);
  if (!Number.isInteger(tail) || tail < 1 || tail > MAX_TRANSCRIPT_ENTRIES) throw new TranscriptParamError(`tail must be between 1 and ${MAX_TRANSCRIPT_ENTRIES}`);
  const beforeRaw = params["before"];
  if (beforeRaw === undefined) return { method: "transcript.read", pane, tail };
  if (typeof beforeRaw !== "string" || !ENTRY_ID.test(beforeRaw)) throw new TranscriptParamError("before must be an entry id (t:<offset> | u:<offset> | a:<offset>)");
  return { method: "transcript.read", pane, tail, before: beforeRaw };
}
