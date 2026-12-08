/*
 * Chuỗi số liệu theo ngày (O9-6a, D13 `04-decisions.md:589`) — phần dùng chung server ↔ thiết bị, THUẦN
 * (không `node:*`): đếm CHÍNH các dòng mốc của `milestone.list` thành tám chuỗi cố định trên lưới ngày của
 * một múi giờ tường minh.
 *
 * Một câu: xu hướng cần số theo ngày, mà số phải nói được **"chưa biết"** (`null`) khác **"không có lần
 * nào"** (`0`), và nói được **"≥ n"** khi nguồn còn dòng không đọc được (`complete: false`) — theo đúng múi
 * giờ người xem, không theo UTC của máy chủ.
 *
 * Bốn luật cứng, mỗi luật một lý do có thật:
 *   • Một dòng mốc tính **một lần** vào **một** ngày. Ngày của dòng = ngày của `at` theo `zone`; `zone` là
 *     phút cộng thêm vào UTC, không DST — người xem ở +07:00 gọi 17:30Z là 00:30 ngày mai, và bảng số phải
 *     nói thế, không nói theo UTC.
 *   • `days` là **mọi** ngày của cửa sổ, kể cả ngày 0. Một ngày không có dòng nào là một số đo (0), không
 *     phải chỗ để bỏ trống hay nội suy.
 *   • `null` chỉ có một nghĩa: nguồn **chưa phủ** ngày đó — không có dòng nào, kho phát hành `missing`,
 *     hoặc ngày đó đứng trước `coveredFrom` của nguồn. Trước `coveredFrom` là "chưa có nguồn", KHÔNG phải
 *     "0 lần": hai câu đó khác nhau với người đọc biểu đồ.
 *   • `complete: false` nói số là **cận dưới** (≥ n), không phải số đã đủ: nguồn bỏ dòng (`skipped`), ngày
 *     của `coveredFrom` (nguồn có thể xuất hiện giữa ngày), hôm nay (ngày chưa hết). `complete` là của
 *     TỪNG nguồn: không có khoảng "đủ" chung, vì hai nguồn có lịch sử khác nhau.
 *
 * Không cursor (§5): cửa sổ tường minh, không trạng thái ẩn; lùi trang = phía gọi đổi `from`/`to`.
 * Không rò (§6): dây mang `hostId`, giờ, số, tên số liệu — không id request/worker, không `sourceRef`,
 * không đường dẫn, không tên host.
 */

import { AGENT_KINDS, isHostId, type MilestoneKind, type MilestoneRow, type MilestoneSource } from "./milestones.ts";

/** Một lệnh đọc. Không có lệnh ghi: `metric.*` chỉ có một hình dạng trả lời. */
export const SERIES_READ_METHODS = ["metric.series"] as const;
export type SeriesReadMethod = (typeof SERIES_READ_METHODS)[number];
const METHODS: ReadonlySet<string> = new Set(SERIES_READ_METHODS);
export const isSeriesMethod = (method: string): method is SeriesReadMethod => METHODS.has(method);

export type MetricUnit = "runs" | "verdicts" | "releases" | "deploys";

/** Tám số liệu, thứ tự cố định — luôn trả cả tám, mỗi ngày đủ tám khoá (§2). */
export const METRICS = [
  "verify.verified",
  "verify.failed",
  "verify.partial",
  "verdict.accept",
  "verdict.reject",
  "verdict.open",
  "release.recorded",
  "release.probed",
] as const;
export type MetricName = (typeof METRICS)[number];

export type SeriesSourceName = "agents" | "release";

/**
 * Bảng của §2: mỗi số liệu là MỘT phép đếm trên dòng mốc. `statuses: null` nghĩa là đếm mọi dòng của kind
 * đó (`release.recorded`), còn lại phải khớp đúng chuỗi — `verify` có `verified`/`failed`/`partial`, còn
 * `dry_run` và `unbound` KHÔNG phải lần chạy, nên chúng không có mặt trong bất kỳ danh sách nào ở đây.
 * `release.probed` đòi `status === "pass"` của dòng `release.deploy` (probe chưa chạy/fail không đếm), và
 * không có số liệu nào đếm tag: `release.proof` không xuất hiện trong bảng.
 */
const RULES: Readonly<Record<MetricName, {
  unit: MetricUnit;
  source: SeriesSourceName;
  kinds: readonly MilestoneKind[];
  statuses: readonly string[] | null;
}>> = {
  "verify.verified": { unit: "runs", source: "agents", kinds: ["verify"], statuses: ["verified"] },
  "verify.failed": { unit: "runs", source: "agents", kinds: ["verify"], statuses: ["failed"] },
  "verify.partial": { unit: "runs", source: "agents", kinds: ["verify"], statuses: ["partial"] },
  "verdict.accept": { unit: "verdicts", source: "agents", kinds: ["verdict"], statuses: ["accept"] },
  "verdict.reject": { unit: "verdicts", source: "agents", kinds: ["verdict"], statuses: ["reject"] },
  "verdict.open": { unit: "verdicts", source: "agents", kinds: ["verdict"], statuses: ["need evidence", "defer"] },
  "release.recorded": { unit: "releases", source: "release", kinds: ["release.recorded"], statuses: null },
  "release.probed": { unit: "deploys", source: "release", kinds: ["release.deploy"], statuses: ["pass"] },
};

/** `metric` → `unit`, cùng thứ tự trong `METRICS`. Một bảng, hai dạng: đếm và nhãn đơn vị. */
export const METRIC_UNITS: Readonly<Record<MetricName, MetricUnit>> = Object.freeze(
  Object.fromEntries(METRICS.map((metric) => [metric, RULES[metric].unit])),
) as Readonly<Record<MetricName, MetricUnit>>;

const AGENT_KIND_SET: ReadonlySet<string> = new Set(AGENT_KINDS);

const DAY_MS = 86_400_000;
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/u;
/** `zone` là phút so với UTC: −14:00 … +14:00, số nguyên, không DST (§3). */
export const MIN_ZONE = -840;
export const MAX_ZONE = 840;
/** `to − from ≤ 91` → tối đa 92 ngày, kể cả hai đầu. */
export const MAX_SPAN_DAYS = 91;
/** `at` như `milestones.ts` ghi: ISO 8601 UTC, mili-giây tuỳ chọn. */
const ISO_ANY = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/u;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

// ---- ngày và múi ----

/**
 * Ngày (`YYYY-MM-DD`) của một thời khắc epoch-ms trong `zone`. Cộng phút vào UTC rồi đọc phần ngày của
 * kết quả: `zone` không có DST nên không có bảng múi nào để tra, và 17:30Z ở +420 ra ngày mai đúng như
 * người ở +07:00 đếm trên lịch.
 */
export function dayKey(ms: number, zone: number): string {
  return new Date(ms + zone * 60_000).toISOString().slice(0, 10);
}

/** Thời khắc epoch-ms bắt đầu ngày `day` trong `zone` — ngược của `dayKey`. */
export function dayStart(day: string, zone: number): number {
  return Date.parse(`${day}T00:00:00.000Z`) - zone * 60_000;
}

/**
 * `YYYY-MM-DD` **có thật**: `Date` tự tràn (`2026-02-30` → 02/03) nên phải đi vòng qua nó và so lại —
 * một ngày không có trên lịch không được nhận rồi lặng lẽ thành ngày khác.
 */
export function isDayKey(value: unknown): value is string {
  if (typeof value !== "string" || !DAY_KEY.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

// ---- dây ----

export interface SeriesDay {
  day: string;
  values: Record<MetricName, number | null>;
  complete: { agents: boolean; release: boolean };
}

export interface SeriesSourceReport {
  agents: { rows: number; skipped: number; coveredFrom: string | null };
  release: { rows: number; skipped: number; missing: number; coveredFrom: string | null };
}

export type SeriesResult =
  | {
    ok: true;
    asOf: string;
    hostId: string;
    zone: number;
    from: string;
    to: string;
    metrics: MetricName[];
    units: Record<MetricName, MetricUnit>;
    days: SeriesDay[];
    source: SeriesSourceReport;
  }
  | { ok: false; error: "invalid" };

// ---- tham số ở biên server ----

export class SeriesParamError extends Error {
  readonly code = "invalid_params";
}

export interface SeriesCall {
  method: SeriesReadMethod;
  from: string;
  to: string;
  zone: number;
}

/**
 * Kiểm tham số trước khi chạm nguồn: ngày không có thật, `zone` ngoài ±840 hay không nguyên, `from > to`,
 * cửa sổ quá 92 ngày, `to` ở tương lai (theo `zone`, tại `now`) — đều `invalid`, KHÔNG kẹp im lặng. Kẹp
 * `to` về hôm nay là trả một cửa sổ khác cửa sổ người gọi hỏi, và cái đó không sửa được ở phía thiết bị.
 */
export function parseSeriesCall(method: string, raw: unknown, now: number): SeriesCall {
  if (!isSeriesMethod(method)) throw new SeriesParamError(`unknown method ${method}`);
  if (!Number.isFinite(now)) throw new SeriesParamError("now must be a finite time");
  const params = isRecord(raw) ? raw : {};
  const from = params["from"];
  const to = params["to"];
  const zone = params["zone"];
  if (!isDayKey(from)) throw new SeriesParamError("from must be a real YYYY-MM-DD day");
  if (!isDayKey(to)) throw new SeriesParamError("to must be a real YYYY-MM-DD day");
  if (typeof zone !== "number" || !Number.isInteger(zone) || zone < MIN_ZONE || zone > MAX_ZONE) {
    throw new SeriesParamError(`zone must be a whole number of minutes from ${MIN_ZONE} to ${MAX_ZONE}`);
  }
  const span = (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS;
  if (span < 0) throw new SeriesParamError("from must not be after to");
  if (span > MAX_SPAN_DAYS) throw new SeriesParamError(`the window may cover at most ${MAX_SPAN_DAYS + 1} days`);
  if (to > dayKey(now, zone)) throw new SeriesParamError("to must not be after today in `zone`");
  return { method, from, to, zone };
}

// ---- đếm ----

const emptyCounts = (): Record<MetricName, number> => {
  const counts = {} as Record<MetricName, number>;
  for (const metric of METRICS) counts[metric] = 0;
  return counts;
};

const countsIn = (row: MilestoneRow, metric: MetricName): boolean => {
  const rule = RULES[metric];
  if (!rule.kinds.includes(row.kind)) return false;
  if (rule.statuses === null) return true;
  return row.status !== null && rule.statuses.includes(row.status);
};

export interface SeriesInput {
  /** `hostId` của máy đã gộp các dòng — cùng giống O9-5. */
  hostId: string;
  /** `source` của `mergeMilestones`: `skipped`/`missing` là của nguồn, không phải lỗi của chuỗi. */
  source: MilestoneSource;
}

/**
 * Dựng `days` của §3–§4 từ các dòng mốc ĐÃ gộp (`mergeMilestones`). `call` phải là kết quả của
 * `parseSeriesCall` với cùng `now` — hàm này không kiểm lại cửa sổ, nó đếm trên cửa sổ đã kiểm.
 *
 * `coveredFrom` = `at` của dòng CŨ NHẤT của từng nguồn (không phải dòng mới nhất: cận dưới là "nguồn có
 * từ đây về sau", nên mốc phủ là đáy, không phải đỉnh). Một nguồn không có dòng nào thì `coveredFrom`
 * `null` và mọi số liệu của nó là `null` — "chưa có nguồn", không phải "0 lần".
 */
export function seriesOf(rows: readonly MilestoneRow[], call: SeriesCall, now: number, input: SeriesInput): SeriesResult {
  const { hostId, source } = input;
  // Cùng luật với `mergeMilestones`: một `hostId` sai dạng là lỗi của người gọi, không phải câu trả lời.
  if (!isHostId(hostId)) throw new Error("hostId must be 16 lowercase hex digits");
  const zone = call.zone;

  const coveredMs: Record<SeriesSourceName, number | null> = { agents: null, release: null };
  const rowCount: Record<SeriesSourceName, number> = { agents: 0, release: 0 };
  const buckets = new Map<string, Record<MetricName, number>>();
  for (const row of rows) {
    const which: SeriesSourceName = AGENT_KIND_SET.has(row.kind) ? "agents" : "release";
    rowCount[which] += 1;
    const ms = Date.parse(row.at);
    const seen = coveredMs[which];
    if (seen === null || ms < seen) coveredMs[which] = ms;
    const day = dayKey(ms, zone);
    let counts = buckets.get(day);
    if (counts === undefined) {
      counts = emptyCounts();
      buckets.set(day, counts);
    }
    for (const metric of METRICS) {
      if (countsIn(row, metric)) counts[metric] += 1;
    }
  }

  const coveredDay: Record<SeriesSourceName, string | null> = {
    agents: coveredMs.agents === null ? null : dayKey(coveredMs.agents, zone),
    release: coveredMs.release === null ? null : dayKey(coveredMs.release, zone),
  };
  const skippedOf = (which: SeriesSourceName): number => (which === "agents" ? source.agents.skipped : source.release.skipped);
  const releaseMissing = source.release.missing > 0;
  const today = dayKey(now, zone);

  /** Ngày này nguồn có phủ không: có dòng, kho không `missing`, và ngày không đứng trước `coveredFrom`. */
  const measured = (which: SeriesSourceName, day: string): boolean => {
    const from = coveredDay[which];
    if (from === null) return false;
    if (which === "release" && releaseMissing) return false;
    return day >= from;
  };
  /** `complete: false` = số là cận dưới (≥ n), xem §4. Ngày không phủ thì cũng không "đủ". */
  const completeAt = (which: SeriesSourceName, day: string): boolean => {
    if (!measured(which, day)) return false;
    if (skippedOf(which) > 0) return false;
    if (day === coveredDay[which]) return false;
    return day !== today;
  };

  const first = Date.parse(`${call.from}T00:00:00.000Z`);
  const span = (Date.parse(`${call.to}T00:00:00.000Z`) - first) / DAY_MS;
  const days: SeriesDay[] = [];
  for (let index = 0; index <= span; index++) {
    const day = new Date(first + index * DAY_MS).toISOString().slice(0, 10);
    const counts = buckets.get(day);
    const values = {} as Record<MetricName, number | null>;
    for (const metric of METRICS) {
      values[metric] = measured(RULES[metric].source, day) ? (counts?.[metric] ?? 0) : null;
    }
    days.push({ day, values, complete: { agents: completeAt("agents", day), release: completeAt("release", day) } });
  }

  return {
    ok: true,
    asOf: new Date(now).toISOString(),
    hostId,
    zone,
    from: call.from,
    to: call.to,
    metrics: [...METRICS],
    units: { ...METRIC_UNITS },
    days,
    source: {
      agents: { rows: rowCount.agents, skipped: source.agents.skipped, coveredFrom: iso(coveredMs.agents) },
      release: {
        rows: rowCount.release,
        skipped: source.release.skipped,
        missing: source.release.missing,
        coveredFrom: iso(coveredMs.release),
      },
    },
  };
}

const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());

// ---- phía thiết bị: đọc lại đúng dạng adapter gửi (§7) ----

const exactKeys = (value: Record<string, unknown>, keys: readonly string[]): boolean => {
  const own = Object.keys(value);
  if (own.length !== keys.length) return false;
  const sorted = [...own].sort();
  const want = [...keys].sort();
  return sorted.every((key, index) => key === want[index]);
};

/**
 * `metric.series` như thiết bị đọc: kiểm LẠI cả hình dạng lẫn lưới ngày — `days` phải liên tiếp đúng
 * `from..to` (một trang thiếu ngày là một trang người khác dựng), mỗi ngày đúng 3 khoá, `values` đúng 8
 * khoá với `number | null` không âm và không `NaN`, `complete` đúng 2 boolean, `source` đúng bộ khoá của
 * §6. Sai bất kỳ chỗ nào → `invalid`, không vẽ nửa vời: một biểu đồ vẽ từ nửa trang là một biểu đồ sai mà
 * trông như đúng.
 */
export function toSeriesPage(raw: unknown): SeriesResult {
  if (!isRecord(raw) || raw["ok"] !== true) return { ok: false, error: "invalid" };
  // Đúng bộ khoá của §1: một khoá lạ là câu trả lời của người khác, không phải của adapter này.
  if (!exactKeys(raw, ["ok", "asOf", "hostId", "zone", "from", "to", "metrics", "units", "days", "source"])) {
    return { ok: false, error: "invalid" };
  }
  const hostId = raw["hostId"];
  if (!isHostId(hostId)) return { ok: false, error: "invalid" };
  const zone = raw["zone"];
  if (typeof zone !== "number" || !Number.isInteger(zone) || zone < MIN_ZONE || zone > MAX_ZONE) return { ok: false, error: "invalid" };
  const from = raw["from"];
  const to = raw["to"];
  if (!isDayKey(from) || !isDayKey(to)) return { ok: false, error: "invalid" };
  const first = Date.parse(`${from}T00:00:00.000Z`);
  const span = (Date.parse(`${to}T00:00:00.000Z`) - first) / DAY_MS;
  if (span < 0 || span > MAX_SPAN_DAYS) return { ok: false, error: "invalid" };
  const asOf = raw["asOf"];
  if (typeof asOf !== "string" || !ISO_ANY.test(asOf) || !Number.isFinite(Date.parse(asOf))) return { ok: false, error: "invalid" };

  const metrics = raw["metrics"];
  if (!Array.isArray(metrics) || metrics.length !== METRICS.length) return { ok: false, error: "invalid" };
  for (let index = 0; index < METRICS.length; index++) {
    if (metrics[index] !== METRICS[index]) return { ok: false, error: "invalid" };
  }
  const units = raw["units"];
  if (!isRecord(units) || !exactKeys(units, METRICS)) return { ok: false, error: "invalid" };
  for (const metric of METRICS) {
    if (units[metric] !== METRIC_UNITS[metric]) return { ok: false, error: "invalid" };
  }

  const rawDays = raw["days"];
  if (!Array.isArray(rawDays) || rawDays.length !== span + 1) return { ok: false, error: "invalid" };
  const days: SeriesDay[] = [];
  for (let index = 0; index < rawDays.length; index++) {
    const entry = rawDays[index];
    if (!isRecord(entry) || !exactKeys(entry, ["day", "values", "complete"])) return { ok: false, error: "invalid" };
    const expected = new Date(first + index * DAY_MS).toISOString().slice(0, 10);
    if (entry["day"] !== expected) return { ok: false, error: "invalid" };
    const rawValues = entry["values"];
    if (!isRecord(rawValues) || !exactKeys(rawValues, METRICS)) return { ok: false, error: "invalid" };
    const values = {} as Record<MetricName, number | null>;
    for (const metric of METRICS) {
      const value = rawValues[metric];
      if (value !== null && !isCount(value)) return { ok: false, error: "invalid" };
      values[metric] = value;
    }
    const rawComplete = entry["complete"];
    if (!isRecord(rawComplete) || !exactKeys(rawComplete, ["agents", "release"])) return { ok: false, error: "invalid" };
    const agents = rawComplete["agents"];
    const release = rawComplete["release"];
    if (typeof agents !== "boolean" || typeof release !== "boolean") return { ok: false, error: "invalid" };
    days.push({ day: expected, values, complete: { agents, release } });
  }

  const source = raw["source"];
  if (!isRecord(source) || !exactKeys(source, ["agents", "release"])) return { ok: false, error: "invalid" };
  const rawAgents = source["agents"];
  const rawRelease = source["release"];
  if (!isRecord(rawAgents) || !exactKeys(rawAgents, ["rows", "skipped", "coveredFrom"])) return { ok: false, error: "invalid" };
  if (!isRecord(rawRelease) || !exactKeys(rawRelease, ["rows", "skipped", "missing", "coveredFrom"])) return { ok: false, error: "invalid" };
  if (!isCount(rawAgents["rows"]) || !isCount(rawAgents["skipped"])) return { ok: false, error: "invalid" };
  if (!isCount(rawRelease["rows"]) || !isCount(rawRelease["skipped"]) || !isCount(rawRelease["missing"])) return { ok: false, error: "invalid" };
  const agentsFrom = rawAgents["coveredFrom"];
  const releaseFrom = rawRelease["coveredFrom"];
  if (agentsFrom !== null && (typeof agentsFrom !== "string" || !ISO_ANY.test(agentsFrom) || !Number.isFinite(Date.parse(agentsFrom)))) {
    return { ok: false, error: "invalid" };
  }
  if (releaseFrom !== null && (typeof releaseFrom !== "string" || !ISO_ANY.test(releaseFrom) || !Number.isFinite(Date.parse(releaseFrom)))) {
    return { ok: false, error: "invalid" };
  }

  return {
    ok: true,
    asOf,
    hostId,
    zone,
    from,
    to,
    metrics: [...METRICS],
    units: { ...METRIC_UNITS },
    days,
    source: {
      agents: { rows: rawAgents["rows"], skipped: rawAgents["skipped"], coveredFrom: agentsFrom },
      release: { rows: rawRelease["rows"], skipped: rawRelease["skipped"], missing: rawRelease["missing"], coveredFrom: releaseFrom },
    },
  };
}
