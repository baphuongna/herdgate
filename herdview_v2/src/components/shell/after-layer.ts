/*
 * Chạy `fn` sau khi lớp (hộp thoại, tấm trượt) vừa đóng đã trả xong mục lịch sử của nó.
 *
 * Vì sao cần: `useBackLayer` giữ một mục history cho mỗi lớp mở, và đóng lớp = `history.back()` (bất đồng bộ).
 * Nếu một hành động điều hướng (`router.push`) hoặc mở lớp khác chạy NGAY khi đóng, `back()` đến sau sẽ hủy chính
 * điều hướng đó (hoặc bật mất lớp mới). Đợi `popstate` của lần back ấy rồi mới chạy thì hai việc không đạp nhau.
 *
 * Không có lớp nào mở (độ sâu 0) thì không có back nào đang chờ: chạy ngay. `FALLBACK_MS` chỉ là lưới an toàn khi
 * trình duyệt không bắn popstate.
 */
import { layerDepth } from "@/lib/client/back-layers";

const FALLBACK_MS = 400;

export function afterLayerClosed(fn: () => void): void {
  if (typeof window === "undefined" || layerDepth() === 0) { fn(); return; }
  let done = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = (): void => {
    if (done) return;
    done = true;
    window.removeEventListener("popstate", run);
    clearTimeout(timer);
    fn();
  };
  window.addEventListener("popstate", run);
  timer = setTimeout(run, FALLBACK_MS);
}
