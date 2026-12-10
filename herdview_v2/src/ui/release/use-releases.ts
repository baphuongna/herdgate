/*
 * Nối màn phát hành với adapter (O9-4): `release.list` đọc một lần khi khối History mount, và
 * `release.read` đọc đúng MỘT release khi sheet mở. Không poll, không timer: chỉ mount và nút "kiểm lại"
 * (đọc lại một lần) — D12 "RPC đọc: bridge đọc kho … không có RPC chạy".
 *
 * Mất kết nối thì KHÔNG gọi gì và KHÔNG xoá dữ liệu đã đọc: khối giữ bản đã quan sát (màn tự nói "đã
 * quan sát lúc …" và gỡ nhãn "đang phục vụ"), đúng bảng trạng thái §4.
 */
import { useCallback, useEffect, useState } from "react";
import { useHost, useSession } from "@/lib/client/hosts";
import { readReleaseList, readReleaseRecord, type ReleaseRecordView, type ReleaseSummary } from "@/lib/protocol/release";

export interface ReleasePage {
  records: ReleaseSummary[];
  nextCursor: string | null;
  skipped: number;
  source: "store" | "missing";
  /** Khi adapter đọc kho (epoch ms) — mốc để màn nói "đã quan sát lúc …" khi mất kết nối. */
  observedAt: number;
}

export type ReleaseLoad =
  | { phase: "loading" }
  | { phase: "ready"; page: ReleasePage }
  | { phase: "error"; message: string };

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Một trang `release.list` (mặc định 20 hàng, §3 của brief). Đọc khi mount và khi `reread()`. */
export function useReleaseList(online: boolean): { load: ReleaseLoad; busy: boolean; reread: () => void } {
  const session = useHost();
  const [nonce, setNonce] = useState(0);
  const [load, setLoad] = useState<ReleaseLoad>({ phase: "loading" });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // Ngoại tuyến: không gọi gì, giữ nguyên bản đã đọc (nếu có) — không xếp hàng đọc lại.
    if (!online) return;
    let live = true;
    setBusy(true);
    void session.rpc("tui", "release.list", { limit: 20 }).then(
      (raw) => {
        if (!live) return;
        const read = readReleaseList(raw);
        setLoad(read.ok
          ? { phase: "ready", page: { records: read.records, nextCursor: read.nextCursor, skipped: read.skipped, source: read.source, observedAt: Date.now() } }
          : { phase: "error", message: read.error });
        setBusy(false);
      },
      (error: unknown) => {
        if (!live) return;
        setLoad({ phase: "error", message: messageOf(error) });
        setBusy(false);
      },
    );
    return () => { live = false; };
    // Đọc khi khối mount và khi bấm "kiểm lại"; mạng đổi sau đó không tự đọc lại (không poll).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, session]);
  const reread = useCallback(() => setNonce((n) => n + 1), []);
  return { load, busy, reread };
}

export type ReleaseRecordLoad =
  | { phase: "loading" }
  | { phase: "ready"; record: ReleaseRecordView }
  | { phase: "missing" }
  | { phase: "error"; message: string };

/** Đúng release theo `releaseId` (không fallback bản gần nhất); đọc khi mount và khi `reread()`. */
export function useReleaseRecord(releaseId: string | null, online: boolean): { load: ReleaseRecordLoad; busy: boolean; reread: () => void } {
  const session = useHost();
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<{ key: string | null; load: ReleaseRecordLoad }>({ key: null, load: { phase: "loading" } });
  const [busy, setBusy] = useState(false);
  const setLoad = (load: ReleaseRecordLoad): void => setState({ key: releaseId, load });
  useEffect(() => {
    // Đổi release: hàng cũ không bao giờ được vẽ dưới tên release mới (§4 `loading`). Đọc lại CÙNG
    // release thì giữ sáu hàng đang có trong lúc chờ; không có gì để giữ thì là `loading`.
    setState((current) => (current.key === releaseId ? current : { key: releaseId, load: { phase: "loading" } }));
    if (releaseId === null || !online) return;
    let live = true;
    setBusy(true);
    void session.rpc("tui", "release.read", { releaseId }).then(
      (raw) => {
        if (!live) return;
        const read = readReleaseRecord(raw);
        setLoad(read.ok
          ? { phase: "ready", record: read.record }
          : read.error === "not_found" ? { phase: "missing" } : { phase: "error", message: read.error });
        setBusy(false);
      },
      (error: unknown) => {
        if (!live) return;
        setLoad({ phase: "error", message: messageOf(error) });
        setBusy(false);
      },
    );
    return () => { live = false; };
    // Đọc lại chỉ khi đổi release hoặc bấm "kiểm lại".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [releaseId, nonce, online, session]);
  const reread = useCallback(() => setNonce((n) => n + 1), []);
  const load = state.key === releaseId ? state.load : { phase: "loading" as const };
  return { load, busy, reread };
}

/** Kết nối của host đang xem — mọi thứ trong khối phát hành đọc theo nó. */
export function useReleaseOnline(): boolean {
  return useSession().status === "online";
}
