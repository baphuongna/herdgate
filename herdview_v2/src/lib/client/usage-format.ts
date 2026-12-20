/*
 * Số của một lượt dùng — gọn, theo locale, không đoán (03-spec §2). Thuần: không React, không DOM, không
 * đọc đồng hồ (`now` là tham số của người gọi, U5). Số null không đi qua đây: chữ cho null do
 * `usage-view.ts` đặt qua `t`.
 *
 * Học (đọc để hiểu, viết lại, không chép dòng nào):
 *  - orca/src/renderer/src/components/stats/usage-formatters.ts:9-31 — chọn đơn vị từ số đã in (999 960 →
 *    "1.0M", không phải "1000.0k"); tiền 4 chữ số dưới 0.01, 2 chữ số từ đó. Bản này bỏ ký hiệu tiền (type
 *    không mang currency, run-trace.mjs:164) và đi qua `Intl.NumberFormat(locale)` thay cho `toFixed`.
 *  - paseo/packages/app/src/usage/format.ts:39-45 — phần trăm qua `Intl.NumberFormat({ style: "percent",
 *    maximumFractionDigits: 0 })`; :58-88 — hai đơn vị, làm tròn xuống; :176-204 — "vừa xong / N phút /
 *    N giờ / N ngày".
 *  - paseo/packages/app/src/usage/tone.ts:5-12 — tone suy từ tỉ lệ; ngưỡng ở đây là của kit (U3).
 *  - herdview_v2/vendor/tavrix/code/components/usage-meter/index.tsx:186, 217 — `warnAt = 0.8`, tỉ lệ ≥ 1 là
 *    `limit`.
 * Test: test/usage-format.test.ts.
 */
import type { Translator } from "../i18n.ts";

/** Bộ dịch của một ngôn ngữ, cùng chữ ký `Translate` của `request-words.ts`. */
export type Translate = Translator["t"];
export type ContextTone = "ok" | "warn" | "limit";

const ONE_DECIMAL: Intl.NumberFormatOptions = { minimumFractionDigits: 1, maximumFractionDigits: 1 };

/** `en` khi người gọi không truyền locale (02 đọc ngôn ngữ của app rồi truyền vào). */
const numberFormat = (locale: string, options?: Intl.NumberFormatOptions): Intl.NumberFormat => new Intl.NumberFormat(locale, options);

/**
 * Token: dưới 1 000 là số nguyên có nhóm; từ đó lấy đơn vị đầu tiên có **số đã in** dưới 1 000, đúng một chữ
 * số thập phân ("1.0k", "12.3k", "1.0M"): bề rộng ổn định thắng số 0 bị bỏ.
 */
export function formatTokens(value: number, locale: string = "en"): string {
  if (!Number.isFinite(value)) return "";
  if (value < 1_000) return numberFormat(locale, { maximumFractionDigits: 0 }).format(value);
  const withUnit = (scale: number): string => `${numberFormat(locale, ONE_DECIMAL).format(value / scale)}`;
  const fitsUnderKilo = (scale: number): boolean => Number((value / scale).toFixed(1)) < 1_000;
  if (fitsUnderKilo(1_000)) return `${withUnit(1_000)}k`;
  if (fitsUnderKilo(1_000_000)) return `${withUnit(1_000_000)}M`;
  return `${withUnit(1_000_000_000)}B`;
}

/** Tiền: 0 là "0"; `|x| < 0.01` bốn chữ số thập phân, còn lại hai; không bao giờ có ký hiệu tiền. */
export function formatCost(value: number, locale: string = "en"): string {
  if (!Number.isFinite(value)) return "";
  if (value === 0) return "0";
  const digits = Math.abs(value) < 0.01 ? 4 : 2;
  return numberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

/** Tỉ lệ (0.271) thành phần trăm theo locale, 0 chữ số thập phân. */
export function formatPercent(ratio: number, locale: string = "en"): string {
  if (!Number.isFinite(ratio)) return "";
  return numberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(ratio);
}

/**
 * Thời lượng: hai đơn vị lớn nhất **khác 0** của h m s, làm tròn xuống, nối bằng một dấu cách; dưới một
 * phút chỉ có giây ("12s", "1m 30s", "1h 04m"). Đơn vị thứ hai đệm 0 cho đủ hai chữ số để bề rộng không
 * nhảy ("1h 04m", "1m 05s"); đơn vị thứ nhất không đệm. 0 / âm / không hữu hạn → "0s".
 */
export function formatDuration(ms: number): string {
  const whole = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1_000) : 0;
  const marks: { count: number; mark: "h" | "m" | "s" }[] = [
    { count: Math.floor(whole / 3_600), mark: "h" },
    { count: Math.floor(whole / 60) % 60, mark: "m" },
    { count: whole % 60, mark: "s" },
  ];
  const shown = marks.filter((part) => part.count > 0).slice(0, 2);
  if (shown.length === 0) return "0s";
  return shown.map((part, index) => `${index === 0 ? part.count : String(part.count).padStart(2, "0")}${part.mark}`).join(" ");
}

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** "vừa xong" dưới 60 s, rồi N phút, N giờ, N ngày — mốc thời gian đã trôi qua (`now − observedAt`), làm tròn xuống. */
export function formatAgo(ms: number, t: Translate): string {
  const elapsed = Number.isFinite(ms) && ms > 0 ? ms : 0;
  if (elapsed < MINUTE_MS) return t("ux.usage.ago.now");
  if (elapsed < HOUR_MS) return t("ux.usage.ago.minutes", { n: Math.floor(elapsed / MINUTE_MS) });
  if (elapsed < DAY_MS) return t("ux.usage.ago.hours", { n: Math.floor(elapsed / HOUR_MS) });
  return t("ux.usage.ago.days", { n: Math.floor(elapsed / DAY_MS) });
}

/** Ngưỡng của kit: dưới 0.8 `ok`; dưới 1 `warn`; từ 1 `limit`. */
export function contextTone(ratio: number): ContextTone {
  if (ratio < 0.8) return "ok";
  if (ratio < 1) return "warn";
  return "limit";
}

/** Phần cache đọc được trên prompt: `cacheRead / (input + cacheRead)`; null khi một trong hai null hoặc tổng 0. */
export function cacheShare(input: number | null, cacheRead: number | null): number | null {
  if (input === null || cacheRead === null) return null;
  const sum = input + cacheRead;
  return sum === 0 ? null : cacheRead / sum;
}
