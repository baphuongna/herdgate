/*
 * Từ cho một request hỏng (learn-usage 03, 03-spec §5): một từ cho mỗi lớp lỗi provider đã biết (hết hạn mức,
 * giới hạn tốc độ, cần đăng nhập, thanh toán, tràn ngữ cảnh) và dòng của mốc đặt lại — "đặt lại sau 2h 05m ·
 * 14:00" (hôm nay) / "… · Tue 14:00" (trong sáu ngày) / "… · Tue, Dec 23 14:00" (sau đó), "đang đặt lại"
 * (trong phút trước mốc), "đã qua lúc đặt lại" (đã qua). Thuần: không React, không đọc đồng hồ (`now` là
 * tham số của người gọi, U5); chữ qua `t`, giờ/thứ/ngày qua `Intl.DateTimeFormat(locale, …)`; thời lượng
 * qua đúng một formatter (`formatDuration`, ticket 01 — không có đơn vị ngày, chữ số 0 bị bỏ).
 *
 * Học (đọc để hiểu, viết lại, không chép dòng nào):
 *  - paseo/packages/app/src/usage/format.ts:58-88 — thời lượng hai đơn vị, làm tròn xuống; :118-126 — ba từ
 *    đặt lại (resets in / resetting now / reset time passed); :141-165 — đồng hồ hôm nay / thứ / thứ + ngày.
 *  - orca/src/renderer/src/components/native-chat/usage/NativeChatUsageLimitCard.tsx:113-133 — chữ đổi theo
 *    việc mốc đặt lại có phải hôm nay không.
 *  - herdview_v2/src/lib/client/usage-format.ts:63-73 — `formatDuration` hai đơn vị, làm tròn xuống (dùng chung).
 * Test: test/reset-words.test.ts.
 */
import type { MessageKey, Translator } from "../i18n.ts";
import { formatDuration } from "./usage-format.ts";

type Translate = Translator["t"];

/** Lớp lỗi plugin biết (`plugin/agents/server/policy.mjs:9`), mỗi lớp một từ; lớp khác giữ câu chung. */
export const KNOWN_ERROR_CLASSES: Readonly<Record<string, MessageKey>> = {
  usage_limit: "agents5.errorClass.usage_limit",
  rate_limit: "agents5.errorClass.rate_limit",
  auth: "agents5.errorClass.auth",
  billing: "agents5.errorClass.billing",
  context_overflow: "agents5.errorClass.context_overflow",
};

/** Từ của lớp lỗi: lớp đã biết có từ riêng, lớp khác (kể cả `unknown`) đọc nguyên trong câu chung. */
export function errorClassWord(t: Translate, errorClass: string): string {
  const key = Object.hasOwn(KNOWN_ERROR_CLASSES, errorClass) ? KNOWN_ERROR_CLASSES[errorClass] : undefined;
  return key === undefined ? t("agents5.errorClass", { class: errorClass }) : t(key);
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
/** Sáu ngày: hôm nay chỉ có đồng hồ, trong sáu ngày có thứ, sau đó có thứ và ngày. */
const WEEKDAY_DAYS = 6;

/** Nửa đêm theo giờ địa phương của `date`, đổi ra ms để đếm ngày (tránh lệch giờ mùa hè bằng `Math.round`). */
const localDayStart = (date: Date): number => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const localDaysBetween = (from: number, to: Date): number => Math.round((localDayStart(to) - localDayStart(new Date(from))) / DAY_MS);

const CLOCK: Intl.DateTimeFormatOptions = { minute: "2-digit", hour: "numeric" };
const WEEKDAY: Intl.DateTimeFormatOptions = { weekday: "short" };
const DATE: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
const stamp = (at: Date, locale: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(locale, options).format(at);
const clockOf = (at: Date, locale: string): string => stamp(at, locale, CLOCK);
const weekdayOf = (at: Date, locale: string): string => stamp(at, locale, WEEKDAY);
const dateOf = (at: Date, locale: string): string => stamp(at, locale, DATE);

/**
 * Dòng của mốc đặt lại tại `now`: null khi `resetAt` null hoặc không đọc được; "đang đặt lại" trong phút trước
 * mốc hoặc tại mốc; "đã qua lúc đặt lại" khi đã quá hơn một phút; còn lại "đặt lại sau {duration} · {clock}".
 * `locale` là ngôn ngữ của app (mặc định `en`) cho đồng hồ, thứ và ngày.
 */
export function resetLine(t: Translate, resetAt: string | null, now: number, locale: string = "en"): string | null {
  if (resetAt === null || resetAt === "") return null;
  const instant = new Date(resetAt);
  const resetMs = instant.getTime();
  if (!Number.isFinite(resetMs)) return null;
  const diff = resetMs - now;
  if (diff <= 0) return diff >= -MINUTE_MS ? t("agents5.reset.now") : t("agents5.reset.passed");
  const duration = formatDuration(diff);
  const days = localDaysBetween(now, instant);
  const time = clockOf(instant, locale);
  const clock = days === 0
    ? t("agents5.reset.clockToday", { time })
    : days <= WEEKDAY_DAYS
      ? t("agents5.reset.clockWeekday", { weekday: weekdayOf(instant, locale), time })
      : t("agents5.reset.clockDate", { weekday: weekdayOf(instant, locale), date: dateOf(instant, locale), time });
  return `${t("agents5.reset.in", { duration })} · ${clock}`;
}
