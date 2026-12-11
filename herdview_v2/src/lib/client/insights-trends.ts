/*
 * Insights › Trends — phần THUẦN (không React): kỳ và múi giờ của người xem, bảng số theo ngày dựng từ
 * `metric.series` (O9-6a), tóm tắt một số liệu, và bộ thu mẫu Pane trong phiên.
 *
 * Ba luật cứng, mỗi luật một lý do có thật (02-design-learn.md §3.3, §4):
 *   • Kỳ tính theo MÚI CỦA TRÌNH DUYỆT, không theo UTC: 17:00Z ở +07:00 là ngày mai, và bảng phải nói thế.
 *     `zone` là số phút cộng thêm vào UTC, đúng như `metric.series` nhận.
 *   • Bảng số là nguồn thật: `0` là số đo (vẫn in), `null` là "nguồn chưa phủ ngày này" (in "–"), và
 *     `complete: false` của TỪNG NGUỒN nghĩa là số là cận dưới ("≥ n"), không phải số đã đủ.
 *   • Mẫu Pane chỉ đến từ snapshot đã xác nhận trong phiên này: không timer, không tăng clock, và đổi
 *     phạm vi host thì mẫu của phạm vi cũ không còn nghĩa gì — bỏ hết.
 *
 * Không import `insights-map.ts`: `FleetCounts` ở đó là một hình dạng, và một bản sao cấu trúc ở đây giữ
 * file này không kéo theo React/i18n (test chạy bằng node, không có alias `@/`).
 */

import { dayKey, dayStart, METRICS, type MetricName, type SeriesResult, type SeriesSourceName } from "../protocol/series.ts";

const DAY_MS = 86_400_000;

export type SeriesPage = Extract<SeriesResult, { ok: true }>;

/** Ba kỳ của bộ chọn: số ngày KỂ CẢ hai đầu. */
export const TREND_PERIODS = [7, 30, 90] as const;
export type TrendPeriod = (typeof TREND_PERIODS)[number];
export const isTrendPeriod = (value: number): value is TrendPeriod => TREND_PERIODS.includes(value as TrendPeriod);

/**
 * `zone` = số phút cộng thêm vào UTC. `getTimezoneOffset()` trả phút LÙI so với UTC (Việt Nam: −420) nên
 * đảo dấu. Không xác định được (NaN, lẻ, ngoài ±840) thì `null`: phía gọi báo lỗi và KHÔNG gọi RPC, thay
 * vì gửi một múi giờ đoán ra.
 */
export function zoneOf(date: Date): number | null {
  const offset = typeof date?.getTimezoneOffset === "function" ? date.getTimezoneOffset() : Number.NaN;
  if (!Number.isFinite(offset)) return null;
  const zone = -offset;
  if (!Number.isInteger(zone) || zone < -840 || zone > 840) return null;
  // `-0` không phải một giá trị khác: múi UTC là 0, không phải "trừ không".
  return zone === 0 ? 0 : zone;
}

/**
 * Cửa sổ của một kỳ: `to` là hôm nay theo `zone`, `from` là `to − (kỳ − 1)` ngày theo `zone`; kỳ 7 là 7
 * ngày kể cả hai đầu. `to` không bao giờ ở tương lai vì nó CHÍNH LÀ hôm nay — adapter từ chối `to` sau
 * hôm nay, nên phía này không được tự do hơn adapter.
 */
export function windowFor(period: TrendPeriod, nowMs: number, zone: number): { from: string; to: string } {
  if (!isTrendPeriod(period)) throw new RangeError(`period must be one of ${TREND_PERIODS.join(", ")}`);
  if (!Number.isFinite(nowMs)) throw new RangeError("now must be a finite time");
  const to = dayKey(nowMs, zone);
  const from = dayKey(dayStart(to, zone) - (period - 1) * DAY_MS, zone);
  return { from, to };
}

/**
 * Nguồn của từng số liệu — bản sao của bảng `RULES` trong `series.ts` (không export ở đó). Chỉ dùng để
 * đọc cờ `complete` của đúng nguồn: `complete` là của từng nguồn, không có "đủ" chung.
 */
const SOURCE_OF: Readonly<Record<MetricName, SeriesSourceName>> = Object.freeze({
  "verify.verified": "agents",
  "verify.failed": "agents",
  "verify.partial": "agents",
  "verdict.accept": "agents",
  "verdict.reject": "agents",
  "verdict.open": "agents",
  "release.recorded": "release",
  "release.probed": "release",
});

/** Ba đoạn của tab; Pane không có cột nào từ `metric.series` (nó đọc snapshot trong phiên). */
export type TrendSegment = "pane" | "verify" | "release";
export const TREND_SEGMENTS: readonly TrendSegment[] = ["pane", "verify", "release"];
export const SEGMENT_METRICS: Readonly<Record<TrendSegment, readonly MetricName[]>> = Object.freeze({
  pane: [],
  verify: ["verify.verified", "verify.failed", "verify.partial", "verdict.accept", "verdict.reject", "verdict.open"],
  release: ["release.recorded", "release.probed"],
});

export interface TrendCell {
  value: number | null;
  /** `complete` của nguồn sai: số này là cận dưới (≥ n). */
  lowerBound: boolean;
  /** Nguồn chưa phủ ngày này: in "–", không in 0. */
  missing: boolean;
}

export interface TrendRow {
  day: string;
  cells: Record<MetricName, TrendCell>;
}

export interface TrendTable {
  from: string;
  to: string;
  zone: number;
  asOf: string;
  hostId: string;
  /** Mới nhất trước — cùng thứ tự với biểu đồ. */
  rows: TrendRow[];
}

/** Bảng số của một trang đã đọc lại: mỗi ngày một hàng, mới nhất trước, đủ tám số liệu mỗi hàng. */
export function toTrendTable(page: SeriesPage): TrendTable {
  const rows: TrendRow[] = [];
  for (let index = page.days.length - 1; index >= 0; index -= 1) {
    const day = page.days[index]!;
    const cells = {} as Record<MetricName, TrendCell>;
    for (const metric of METRICS) {
      const value = day.values[metric];
      const complete = day.complete[SOURCE_OF[metric]];
      cells[metric] = value === null
        ? { value: null, lowerBound: false, missing: true }
        : { value, lowerBound: !complete, missing: false };
    }
    rows.push({ day: day.day, cells });
  }
  return { from: page.from, to: page.to, zone: page.zone, asOf: page.asOf, hostId: page.hostId, rows };
}

export interface TrendSummary {
  /** Tổng trong kỳ; `null` khi mọi ngày của số liệu này chưa có dữ liệu xác nhận. */
  value: number | null;
  lowerBound: boolean;
  /** Số ngày có số (không `null`) và số ngày của kỳ. */
  daysWith: number;
  days: number;
}

/** Tổng trong kỳ + "≥ n" khi có ngày chưa đủ + "n/N ngày có số". Không nội suy ngày thiếu. */
export function summarize(page: SeriesPage, metric: MetricName): TrendSummary {
  const source = SOURCE_OF[metric];
  let total = 0;
  let daysWith = 0;
  let lowerBound = false;
  for (const day of page.days) {
    const value = day.values[metric];
    if (value === null) continue;
    total += value;
    daysWith += 1;
    if (!day.complete[source]) lowerBound = true;
  }
  return { value: daysWith === 0 ? null : total, lowerBound: daysWith > 0 && lowerBound, daysWith, days: page.days.length };
}

/** Cùng bảy khoá với `FleetCounts` của `insights-map.ts`, khai lại để file này không kéo React vào. */
export interface PaneCounts {
  panes: number;
  working: number;
  waiting: number;
  done: number;
  idle: number;
  unknown: number;
  machines: number;
}

export interface PaneSample {
  observedAt: number;
  /** Chữ ký của tập host/seat đã xem: đổi chữ ký là đổi phạm vi. */
  scope: string;
  counts: PaneCounts;
}

/** Một lần `state.snapshotAt` đổi, kèm phạm vi của lần xem đó. */
export interface PaneEvent {
  observedAt: number | null;
  scope: string;
  counts: PaneCounts;
}

export const PANE_SAMPLE_CAP = 60;

/**
 * Bộ thu mẫu Pane: chỉ thêm khi `snapshotAt` ĐỔI và phạm vi không đổi; giữ 60 mẫu, bỏ cũ nhất; đổi tập
 * host là bỏ hết — mẫu của phạm vi khác không so được với phạm vi này, và một mẫu lẻ không phải một lần
 * so sánh. `observedAt` null (host chưa xác nhận gì) không thêm gì.
 */
export function paneSamples(samples: readonly PaneSample[], event: PaneEvent, cap: number = PANE_SAMPLE_CAP): readonly PaneSample[] {
  if (event.observedAt === null) return samples;
  const last = samples.length === 0 ? undefined : samples[samples.length - 1];
  if (last !== undefined && last.scope !== event.scope) return [];
  if (last !== undefined && last.observedAt === event.observedAt) return samples;
  const next: PaneSample[] = [...samples, { observedAt: event.observedAt, scope: event.scope, counts: event.counts }];
  return next.length <= cap ? next : next.slice(next.length - cap);
}
