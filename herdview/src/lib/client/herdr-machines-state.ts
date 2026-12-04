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

/** The count/notice the section's first line ends with, in the note's terms. */
export function herdrMachinesNotice(note: HerdrMachinesNote, machines: number, loading: boolean): string {
  if (note === "waiting") return "Waiting for the bridge to connect…";
  if (note === "offline") return "Needs the Herdr TUI backend, which is not connected.";
  return machines === 0 ? (loading ? "Reading…" : "None saved.") : `${machines} saved.`;
}
