/*
 * Kho ghi chú của Insights (D13 — "Học: ghi chú"): sự đồng ý lưu trên thiết bị, trần 200, và cửa sổ
 * chia sẻ. Thuần, không React, không đọc prefs — nơi gọi truyền giá trị pref và kết quả
 * `readShareExpiry()` vào. Test: test/notes-store.test.ts.
 *
 * Luật:
 * - Công tắc "Lưu ghi chú trên thiết bị này" MẶC ĐỊNH BẬT trong app cá nhân (O5b-2b: mặc định tắt làm ghi
 *   chú đã lưu biến mất khỏi màn hình tới khi bật). Tắt → hỏi trước khi xoá; xoá rồi thì ghi chú chỉ là
 *   nháp trong RAM (tải lại là mất).
 * - Ở cửa sổ chia sẻ (`readShareExpiry()` ≠ {kind:"none"}) LUÔN chỉ RAM: mọi người xem dùng chung một
 *   kho của origin, chưa có namespace người dùng.
 * - Đổi nhà ram → prefs (bật lại, hoặc cửa sổ chia sẻ vừa rõ là "không chia sẻ"): nháp RAM phải đi vào
 *   prefs, không mất im lặng (`carryOver`); cùng id ở cả hai kho → nháp thắng.
 * - Đủ 200 mà thêm ghi chú mới → hỏi; đồng ý mới đẩy bớt cũ nhất. Không tự cắt im lặng.
 */

import type { ShareExpiry } from "./session-expiry.ts";

/** Pref của sự đồng ý: `"1"` bật, `"0"` tắt; thiếu (chưa từng đụng) là bật. */
export const NOTES_SAVE_PREF = "insights.notes.save";
/** Trần ghi chú trên một thiết bị [T]. */
export const MAX_NOTES = 200;

export interface StoredNote {
  id: string;
  pane: string;
  text: string;
  at: number;
}

export function isNote(value: unknown): value is StoredNote {
  const note = value as Partial<StoredNote> | null;
  return !!note && typeof note.id === "string" && typeof note.pane === "string" && typeof note.text === "string" && typeof note.at === "number";
}

/** Danh sách ghi chú từ chuỗi JSON của pref; một pref sửa tay hoặc cắt cụt là rỗng, không đổ vỡ. */
export function parseNotes(raw: string | null | undefined): StoredNote[] {
  if (typeof raw !== "string" || raw === "") return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isNote) : [];
  } catch {
    return [];
  }
}

/** Thiếu pref hoặc `"1"` → bật; chỉ `"0"` là tắt. Chuỗi rỗng cũ (bản trước O5b-2b) coi như chưa đụng: bật. */
export function consentOf(stored: string | null | undefined): boolean {
  return stored !== "0";
}

/** Giá trị pref để ghi cho một vị trí công tắc. */
export function consentPref(on: boolean): "1" | "0" {
  return on ? "1" : "0";
}

/**
 * Chuyển nháp RAM vào kho đã lưu khi nhà đổi từ ram sang prefs: giữ mọi thứ đã lưu, thêm những gì chỉ có
 * ở nháp, và ở cùng một id nháp thắng (người dùng vừa viết lại). Kết quả cắt về trần, giữ thứ tự đã lưu
 * rồi đến nháp mới. Không ghi gì cả — trả về danh sách để nơi gọi lưu.
 */
export function carryOver(draft: readonly StoredNote[], stored: readonly StoredNote[], limit = MAX_NOTES): StoredNote[] {
  const kept = stored.map((note) => draft.find((item) => item.id === note.id) ?? note);
  const storedIds = new Set(stored.map((note) => note.id));
  const added = draft.filter((note) => !storedIds.has(note.id));
  return clampNotes([...kept, ...added], limit);
}

/**
 * Cùng luật cho hai kho bản ghi (đánh giá, phản ứng): khoá chỉ có ở nháp được thêm, khoá ở cả hai lấy
 * nháp; một giá trị object ở cả hai kho được gộp một tầng (phản ứng "like" của nháp không xoá "comment"
 * đã lưu của cùng thông báo).
 */
export function carryOverRecord<T extends Record<string, unknown>>(draft: T, stored: T): T {
  const out: Record<string, unknown> = { ...stored };
  for (const [key, value] of Object.entries(draft)) {
    const old = out[key];
    out[key] = value !== null && typeof value === "object" && !Array.isArray(value) && old !== null && typeof old === "object" && !Array.isArray(old)
      ? { ...(old as Record<string, unknown>), ...(value as Record<string, unknown>) }
      : value;
  }
  return out as T;
}

/** Ghi chú sống ở đâu: prefs của thiết bị, hay chỉ trong RAM. */
export type NotesHome = "prefs" | "ram";

/**
 * Cửa sổ chia sẻ thắng công tắc: luôn RAM. Ngoài đó, prefs chỉ khi đã đồng ý. Chưa biết có phải cửa sổ
 * chia sẻ không (`known: false`) → RAM, vì ghi rồi không lấy lại được.
 */
export function notesHome(saveConsent: boolean, share: ShareExpiry | null): NotesHome {
  if (share === null || share.kind !== "none") return "ram";
  return saveConsent ? "prefs" : "ram";
}

/** Là cửa sổ chia sẻ không: mọi kết quả của `readShareExpiry()` trừ `none`. */
export function isShareWindow(share: ShareExpiry): boolean {
  return share.kind !== "none";
}

export interface AddResult {
  notes: StoredNote[];
  /** Đã đủ trần: chưa thêm gì, chờ người dùng đồng ý đẩy bớt cũ nhất. */
  full: boolean;
  /** Ghi chú bị đẩy bớt, khi có. */
  evicted: StoredNote | null;
}

/** Đẩy bớt ghi chú cũ nhất (nhỏ nhất `at`; hoà theo thứ tự đang có). */
export function evictOldest(notes: readonly StoredNote[]): { kept: StoredNote[]; evicted: StoredNote | null } {
  if (notes.length === 0) return { kept: [], evicted: null };
  let oldest = 0;
  for (let index = 1; index < notes.length; index += 1) if (notes[index]!.at < notes[oldest]!.at) oldest = index;
  return { kept: notes.filter((_, index) => index !== oldest), evicted: notes[oldest]! };
}

/**
 * Thêm một ghi chú. Dưới trần: thêm vào cuối. Đủ trần: KHÔNG thêm, báo `full` — nơi gọi hỏi, rồi gọi
 * `addAfterConfirm`. Một danh sách đã vượt trần (pref cũ) thì thêm sau khi cắt về trần.
 */
export function addNote(notes: readonly StoredNote[], note: StoredNote, limit = MAX_NOTES): AddResult {
  if (notes.length >= limit) return { notes: [...notes], full: true, evicted: null };
  return { notes: [...notes, note], full: false, evicted: null };
}

/** Thêm sau khi người dùng đồng ý: đẩy đúng một ghi chú cũ nhất, rồi thêm cái mới. */
export function addAfterConfirm(notes: readonly StoredNote[], note: StoredNote, limit = MAX_NOTES): AddResult {
  const trimmed = notes.length > limit ? notes.slice(notes.length - limit) : [...notes];
  const { kept, evicted } = evictOldest(trimmed);
  return { notes: [...kept, note], full: false, evicted };
}

/** Danh sách bị cắt về trần (pref cũ vượt trần) — chỉ dùng khi đọc, không mất gì ngoài phần vượt. */
export function clampNotes(notes: readonly StoredNote[], limit = MAX_NOTES): StoredNote[] {
  return notes.length > limit ? notes.slice(notes.length - limit) : [...notes];
}
