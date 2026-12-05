/*
 * Mục "Herdr TUI machines" hiển thị ra sao theo trạng thái phiên — hàm thuần cho component và cho test.
 *
 * Vì sao tồn tại: đo 04/12 trên tên miền công khai (điện thoại 390 px) — vào Machines ở giây 3,9 khi phiên
 * còn "Connecting…", mục KHÔNG tồn tại; giây 9,0 phiên online → "Reading…"; giây 14,0 mới có hàng
 * `laptop … reachable`. Một lần khác hello mất hơn 20 s. Phần còn lại của trang hiện ngay (roster đã có sẵn),
 * nên với người xem mục này "không hề có". Mục chỉ được render khi backend `tui` đã online — đó là lỗi.
 *
 * Luật: mục LUÔN có mặt và nói đúng nó đang chờ gì. Chỉ ẩn khi bridge đã trả lời và Herdr không có máy nào.
 */

import { herdrMachineCount } from "./fleet-counts.ts";

/** `hidden` (Herdr không có máy nào) · `waiting` (phiên chưa online) · `offline` (bridge không nối được Herdr TUI) · `ready`. */
export type HerdrMachinesNote = "hidden" | "waiting" | "offline" | "ready";

/** Phần của trạng thái phiên mà mục này cần — cấu trúc, để component truyền thẳng snapshot của session. */
export interface HerdrMachinesSessionLike {
  status: string;
  hello: { backends: ReadonlyArray<{ backend: string; online: boolean }> } | null;
}

export interface HerdrMachinesView {
  machines: number;
  error: boolean;
  loading: boolean;
}

export function herdrMachinesNote(session: HerdrMachinesSessionLike, view: HerdrMachinesView): HerdrMachinesNote {
  if (session.status !== "online" || !session.hello) return "waiting";
  const tui = session.hello.backends.find((backend) => backend.backend === "tui");
  if (!tui?.online) return "offline";
  // Only a bridge that answered may say there is nothing: an empty list that is still loading says so elsewhere.
  if (view.machines === 0 && !view.error && !view.loading) return "hidden";
  return "ready";
}

/** What the section's first line ends with: an i18n key (the screen translates), or a confirmed count. */
export type HerdrMachinesNotice =
  | { key: "herdr.notice.waiting" | "herdr.notice.offline" | "herdr.notice.reading" | "herdr.notice.unconfirmed" }
  | { key: "herdr.notice.count"; n: number };

/**
 * "Máy SSH do Herdr lưu n" (D05): the count is confirmed only by a bridge that answered with a read that
 * did not fail and is not still loading. A failed read is "chưa xác nhận" — it used to read "None saved.",
 * a 0 nobody had measured. Zero is said only when Herdr answered with an empty list.
 */
export function herdrMachinesCount(note: HerdrMachinesNote, view: HerdrMachinesView): number | null {
  if (note !== "ready" && note !== "hidden") return null;
  return herdrMachineCount(!view.error, view.loading, view.machines);
}

/** The count/notice the section's first line ends with, in the note's terms. */
export function herdrMachinesNotice(note: HerdrMachinesNote, view: HerdrMachinesView): HerdrMachinesNotice {
  if (note === "waiting") return { key: "herdr.notice.waiting" };
  if (note === "offline") return { key: "herdr.notice.offline" };
  if (note === "ready" && view.loading && !view.error) return { key: "herdr.notice.reading" };
  const count = herdrMachinesCount(note, view);
  return count === null ? { key: "herdr.notice.unconfirmed" } : { key: "herdr.notice.count", n: count };
}
