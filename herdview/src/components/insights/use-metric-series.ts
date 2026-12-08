/*
 * Nối Insights › Trends với adapter (O9-6b, Luật 1–3): MỘT lời gọi `metric.series { from, to, zone }` cho
 * mỗi lần đọc — khi tab mount, khi đổi kỳ, khi đổi host, và khi bấm "kiểm lại". Không poll, không timer:
 * số theo ngày không tự mới đi, và một lời gọi mỗi 5 giây chỉ làm bridge đọc kho vô ích.
 *
 * Kỳ và múi: `zone = zoneOf(new Date())` là số phút của TRÌNH DUYỆT, không phải của máy chủ; không xác
 * định được thì báo lỗi và KHÔNG gọi — gửi một múi giờ đoán ra là trả một bảng số của người khác.
 *
 * Ngoại tuyến: không gọi gì và KHÔNG xoá bản đã đọc (màn nói "đã quan sát lúc …", bảng §4). Câu trả lời
 * được đọc lại bằng `toSeriesPage` (fail-closed); `from`/`to`/`zone` của nó phải khớp cái đã hỏi — một
 * trang của cửa sổ khác là lỗi, không phải một trang gần đúng.
 */
import { useCallback, useEffect, useState } from "react";
import { useHost } from "@/lib/client/hosts";
import { usePrefState } from "@/components/settings/shared";
import { toSeriesPage } from "@/lib/protocol/series";
import {
  isTrendPeriod, TREND_PERIODS, windowFor, zoneOf, type SeriesPage, type TrendPeriod,
} from "@/lib/client/insights-trends";

/** Kỳ đã chọn nhớ trên thiết bị: mở lại tab vẫn đang xem đúng khoảng người xem đã chọn. */
export const PERIOD_PREF = "insights.trendsPeriod";

export type SeriesLoad =
  | { phase: "loading" }
  | { phase: "ready"; page: SeriesPage }
  | { phase: "error"; message: string }
  /** Không đọc được vì một lý do biết trước: không có múi giờ, hoặc adapter từ chối cửa sổ. */
  | { phase: "unavailable"; reason: "zone" | "invalid" };

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export interface MetricSeries {
  load: SeriesLoad;
  busy: boolean;
  reread: () => void;
  period: TrendPeriod;
  setPeriod: (period: TrendPeriod) => void;
  /** Khi của lần đọc thành công gần nhất — mốc cho câu "đã quan sát lúc …" khi mất kết nối. */
  observedAt: number | null;
}

/**
 * Chuỗi số liệu của một kỳ. `fallback` là kỳ dùng khi máy này chưa chọn gì (và khi pref cũ không có
 * trong `TREND_PERIODS`); giá trị đang dùng nằm trong pref nên phía gọi không giữ bản sao thứ hai.
 */
export function useMetricSeries(fallback: TrendPeriod, online: boolean): MetricSeries {
  const host = useHost();
  const hostId = host.id;
  const [stored, setStored] = usePrefState<number>(PERIOD_PREF, fallback);
  const period: TrendPeriod = isTrendPeriod(stored) ? stored : fallback;
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<{ key: string | null; load: SeriesLoad; observedAt: number | null }>({
    key: null, load: { phase: "loading" }, observedAt: null,
  });
  const [busy, setBusy] = useState(false);
  // Kỳ hoặc host khác là một bảng khác: hàng cũ không bao giờ được vẽ dưới tiêu đề mới (§4 `loading`).
  const key = `${hostId}|${period}`;
  useEffect(() => {
    // Ngoại tuyến: không gọi, giữ nguyên bản đã đọc — không xếp hàng đọc lại sau lưng người xem.
    if (!online) return;
    const zone = zoneOf(new Date());
    if (zone === null) {
      setState({ key, load: { phase: "unavailable", reason: "zone" }, observedAt: null });
      return;
    }
    const asked = windowFor(period, Date.now(), zone);
    let live = true;
    setBusy(true);
    setState((current) => (current.key === key ? current : { key, load: { phase: "loading" }, observedAt: null }));
    void host.rpc("tui", "metric.series", { from: asked.from, to: asked.to, zone }).then(
      (raw) => {
        if (!live) return;
        const read = toSeriesPage(raw);
        setBusy(false);
        if (!read.ok) {
          setState({ key, load: { phase: "unavailable", reason: "invalid" }, observedAt: null });
          return;
        }
        if (read.from !== asked.from || read.to !== asked.to || read.zone !== zone) {
          setState({ key, load: { phase: "error", message: "window_mismatch" }, observedAt: null });
          return;
        }
        setState({ key, load: { phase: "ready", page: read }, observedAt: Date.now() });
      },
      (error: unknown) => {
        if (!live) return;
        setBusy(false);
        setState({ key, load: { phase: "error", message: messageOf(error) }, observedAt: null });
      },
    );
    return () => { live = false; };
    // Đọc khi mount, khi đổi kỳ/host và khi bấm "kiểm lại"; mạng đổi sau đó không tự đọc lại (không poll).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, period, hostId, online, nonce]);
  const reread = useCallback(() => setNonce((n) => n + 1), []);
  const setPeriod = useCallback((next: TrendPeriod) => setStored(next), [setStored]);
  // `load` theo `key`, không theo state: trong khung hình mà kỳ/host vừa đổi nhưng state còn của khoá trước,
  // bảng cũ không được vẽ dưới tiêu đề mới (§4 `loading`) — effect chạy sau khi vẽ, nên phải tự trả *loading*.
  const current = state.key === key;
  return {
    load: current ? state.load : { phase: "loading" } as const,
    busy,
    reread,
    period,
    setPeriod,
    observedAt: current ? state.observedAt : null,
  };
}

/** Các kỳ của bộ chọn, cùng thứ tự trong `TREND_PERIODS`. */
export { TREND_PERIODS };
