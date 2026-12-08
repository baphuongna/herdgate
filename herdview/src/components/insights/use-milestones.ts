/*
 * Nối Insights › Milestones với adapter (O9-6c, Luật 1–3): MỘT lời gọi `milestone.list` cho mỗi thao tác —
 * mount, "tải thêm" (con trỏ của trang trước), và "kiểm lại" (về trang đầu). Không poll, không timer: chỉ mục
 * mốc không tự mới đi, và một lời gọi lặp lại chỉ làm bridge đọc kho vô ích.
 *
 * Trang đọc lên được đọc lại bằng `toMilestonePage` (fail-closed) rồi ghép bằng `mergeMilestonePages`: dây là
 * thứ tự keyset của protocol, KHÔNG phải thứ tự giờ đọc của máy này. Lọc theo nhóm chạy trên các dòng đã tải
 * (`filterMilestoneLines`) nên bấm một nhóm không sinh RPC nào.
 *
 * Ngoại tuyến: không gọi gì và KHÔNG xoá dây đã có — màn nói "đã quan sát lúc …" (Luật 5). Đang bận và dây
 * đang lỗi (`invalid`) cũng không mời đọc thêm: `canLoadMore` là nguồn duy nhất của câu "còn trang sau".
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHost } from "@/lib/client/hosts";
import { usePrefState } from "@/components/settings/shared";
import { toMilestonePage, DEFAULT_MILESTONE_LIMIT, type MilestoneListResult } from "@/lib/protocol/milestones";
import {
  canLoadMore, filterMilestoneLines, mergeMilestonePages, MILESTONE_GROUPS,
  type MilestoneGroup, type MilestoneLine, type MilestoneStream,
} from "@/lib/client/insights-milestones";

/** Nhóm đã chọn nhớ trên thiết bị: mở lại tab vẫn đang lọc đúng nhóm người xem đã chọn. */
export const MILESTONE_GROUP_PREF = "insights.milestonesGroup";

export type MilestonesLoad =
  | { phase: "loading" }
  | { phase: "ready"; stream: MilestoneStream }
  | { phase: "error"; message: string }
  /** Ngoại tuyến và chưa đọc được trang nào: không có dây để giữ, nên nói thế thay vì quay vòng skeleton. */
  | { phase: "offline" };

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export interface MilestonesState {
  load: MilestonesLoad;
  /** Đang đọc (một thao tác tại một thời điểm): nút "Tải thêm"/"Kiểm lại" tự khoá. */
  busy: boolean;
  /** Đọc trang kế theo `nextCursor` đã có; không làm gì khi `canLoadMore` sai, đang bận, ngoại tuyến hay lỗi. */
  loadMore: () => void;
  /** Còn trang sau để đọc (`canLoadMore` của trang cuối) — nguồn duy nhất của nút "Tải thêm". */
  more: boolean;
  /** Đọc lại từ trang đầu — dây mới, con trỏ mới. */
  reread: () => void;
  /** Các dòng ĐÃ LỌC theo `group`; mẫu số "trong N dòng đã tải" là `loaded`. */
  lines: MilestoneLine[];
  /** Số dòng đã tải (trước khi lọc) — mẫu số của nhãn nhóm. */
  loaded: number;
  group: MilestoneGroup;
  setGroup: (group: MilestoneGroup) => void;
  /** Khi của lần đọc thành công gần nhất — mốc cho câu "đã quan sát lúc …" khi mất kết nối. */
  observedAt: number | null;
}

const isGroup = (value: string): value is MilestoneGroup => (MILESTONE_GROUPS as readonly string[]).includes(value);

/**
 * Dây mốc của một host. `group` là bộ lọc CỤC BỘ: đổi nhóm không đọc lại, không gọi RPC.
 */
export function useMilestones(online: boolean, fallbackGroup: MilestoneGroup = "all"): MilestonesState {
  const host = useHost();
  const hostId = host.id;
  const [pages, setPages] = useState<{ key: string; pages: MilestoneListResult[]; observedAt: number | null }>({
    key: "", pages: [], observedAt: null,
  });
  const [group, setStored] = usePrefState<string>(MILESTONE_GROUP_PREF, fallbackGroup);
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  // Các trang đã đọc là dữ liệu của một host: host khác là một dây khác, không vẽ dây cũ dưới tên mới.
  const key = hostId;
  const stream = useMemo(
    () => mergeMilestonePages(pages.key === key ? pages.pages : []),
    [pages, key],
  );
  // Một thao tác tại một thời điểm, và chỉ khi màn còn sống: `ref` chặn hai lần bấm dội vào nhau.
  const reading = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  /** Đọc một trang. `cursor` vắng mặt = trang đầu (mount, "kiểm lại"); có = trang kế của dây đã tải. */
  const read = useCallback(async (cursor: string | undefined): Promise<void> => {
    if (reading.current) return;
    reading.current = true;
    setBusy(true);
    try {
      const raw = await host.rpc("tui", "milestone.list", {
        ...(cursor === undefined ? {} : { cursor }),
        limit: DEFAULT_MILESTONE_LIMIT,
      });
      const page = toMilestonePage(raw);
      if (!alive.current) return;
      if (!page.ok) {
        // `invalid` không phải dây rỗng: giữ dây đã đọc và nói adapter trả lời sai dạng (Luật 1, Luật 5).
        setFailure({ key, message: "invalid" });
        return;
      }
      setFailure(null);
      setPages((current) => {
        const kept = current.key === key ? current.pages : [];
        // Trang đầu thay cả dây ("kiểm lại"); trang kế nối vào — con trỏ đã chặn phần đã đọc, khử trùng
        // trong `mergeMilestonePages` dọn nốt dòng ở góc ranh.
        const next = cursor === undefined ? [page] : [...kept, page];
        return { key, pages: next, observedAt: Date.now() };
      });
    } catch (error) {
      if (!alive.current) return;
      setFailure({ key, message: messageOf(error) });
    } finally {
      if (alive.current) setBusy(false);
      reading.current = false;
    }
  }, [host, key]);

  // Trang đầu: khi mount, khi đổi host và khi bấm "kiểm lại". Ngoại tuyến thì không gọi — dây đã đọc ở lại.
  useEffect(() => {
    if (!online) return;
    setPages((current) => (current.key === key ? current : { key, pages: [], observedAt: null }));
    setFailure((current) => (current !== null && current.key === key ? null : current));
    void read(undefined);
    // `read` đã phụ thuộc host; `nonce` là "kiểm lại". Mạng đổi sau đó không tự đọc lại (không poll).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, online, nonce]);

  const loadMore = useCallback((): void => {
    const last = pages.key === key ? pages.pages[pages.pages.length - 1] ?? null : null;
    if (!online || busy || failure !== null || !canLoadMore(last)) return;
    const cursor = last !== null && last.ok ? last.nextCursor : null;
    if (cursor === null) return;
    void read(cursor);
  }, [busy, failure, key, online, pages, read]);

  const reread = useCallback((): void => setNonce((n) => n + 1), []);
  const setGroup = useCallback((next: MilestoneGroup) => setStored(isGroup(next) ? next : "all"), [setStored]);
  // Pref cũ (hoặc bị sửa tay) không nêu nhóm nào ở đây thì về "Tất cả": một nhóm lọc không tồn tại là màn trắng.
  const activeGroup: MilestoneGroup = isGroup(group) ? group : "all";

  // `load` theo `key`: trong khung hình mà host vừa đổi nhưng state còn của host trước, dây cũ không được
  // vẽ dưới tên host mới (cùng luật §4 `loading` như Trends).
  const current = pages.key === key;
  const failed = failure !== null && failure.key === key;
  // Chưa có trang nào của host này (hoặc host vừa đổi) là *loading*, không phải dây rỗng: dây rỗng chỉ có
  // nghĩa khi một trang thật đã trả lời "không có dòng nào".
  const load: MilestonesLoad = failed
    ? { phase: "error", message: failure.message }
    : current && pages.pages.length > 0
      ? { phase: "ready", stream }
      : online ? { phase: "loading" } : { phase: "offline" };
  const lines = useMemo(
    () => (load.phase === "ready" ? filterMilestoneLines(load.stream.lines, activeGroup) : []),
    [load, activeGroup],
  );
  return {
    load,
    busy,
    loadMore,
    more: canLoadMore(current ? pages.pages[pages.pages.length - 1] ?? null : null),
    reread,
    lines,
    loaded: load.phase === "ready" ? load.stream.lines.length : 0,
    group: activeGroup,
    setGroup,
    observedAt: current ? pages.observedAt : null,
  };
}
