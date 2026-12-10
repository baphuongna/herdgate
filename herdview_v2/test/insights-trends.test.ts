// O9-6b: Insights › Trends — phần THUẦN (`src/lib/client/insights-trends.ts`). Những gì file này ghim:
//   • kỳ và `zone` theo trình duyệt, không theo UTC (17:00Z ở +420 là ngày mai);
//   • kỳ 7/30/90 đếm đủ ngày kể cả hai đầu, và `to` không bao giờ ở tương lai;
//   • bảng số mới nhất trước, `0` là số đo, `null` là "–", `complete` sai là "≥ n" theo TỪNG nguồn;
//   • tóm tắt tổng được "≥" và "n/N ngày có số", mọi ngày null thì không tổng;
//   • mẫu Pane: chỉ thêm khi `snapshotAt` đổi, tối đa 60, đổi tập host thì rỗng.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  METRICS, METRIC_UNITS, type MetricName, type SeriesDay, type SeriesSourceReport,
} from "../src/lib/protocol/series.ts";
import {
  PANE_SAMPLE_CAP, SEGMENT_METRICS, TREND_PERIODS, isTrendPeriod, paneSamples, summarize, toTrendTable, windowFor, zoneOf,
  type PaneCounts, type PaneSample, type SeriesPage,
} from "../src/lib/client/insights-trends.ts";

const HOST = "4107fb0e1a7c26d4";
/** 17:00Z: ngày 07 theo UTC, ngày 08 ở +07:00 — ranh giới ngày mà brief ghim. */
const AT_1700 = Date.parse("2026-12-07T17:00:00.000Z");

/** Một `Date` với offset trình duyệt cho trước (`getTimezoneOffset` trả phút LÙI so với UTC). */
const withOffset = (offset: number): Date => {
  const date = new Date(AT_1700);
  date.getTimezoneOffset = () => offset;
  return date;
};

const values = (over: Partial<Record<MetricName, number | null>> = {}): Record<MetricName, number | null> => {
  const all = {} as Record<MetricName, number | null>;
  for (const metric of METRICS) all[metric] = over[metric] ?? null;
  return all;
};

const oneDay = (day: string, over: Partial<Record<MetricName, number | null>>, complete = { agents: true, release: true }): SeriesDay =>
  ({ day, values: values(over), complete });

const source = (): SeriesSourceReport => ({
  agents: { rows: 348, skipped: 12, coveredFrom: "2026-11-27T01:55:40.584Z" },
  release: { rows: 11, skipped: 0, missing: 0, coveredFrom: "2026-12-07T00:32:51.000Z" },
});

const page = (days: SeriesDay[], over: { from?: string; to?: string; zone?: number } = {}): SeriesPage => ({
  ok: true,
  asOf: "2026-12-08T03:00:00.000Z",
  hostId: HOST,
  zone: over.zone ?? 420,
  from: over.from ?? days[0]?.day ?? "2026-12-08",
  to: over.to ?? days[days.length - 1]?.day ?? "2026-12-08",
  metrics: [...METRICS],
  units: { ...METRIC_UNITS },
  days,
  source: source(),
});

const counts = (over: Partial<PaneCounts> = {}): PaneCounts =>
  ({ panes: 0, working: 0, waiting: 0, done: 0, idle: 0, unknown: 0, machines: 0, ...over });

const sample = (observedAt: number, scope = "0", over: Partial<PaneCounts> = {}): PaneSample =>
  ({ observedAt, scope, counts: counts(over) });

describe("zoneOf", () => {
  test("đảo dấu getTimezoneOffset: Việt Nam −420 → zone 420, UTC 0 → 0", () => {
    assert.equal(zoneOf(withOffset(-420)), 420, "+07:00");
    assert.equal(zoneOf(withOffset(0)), 0, "UTC");
    assert.equal(zoneOf(withOffset(180)), -180, "−03:00");
    assert.equal(Object.is(zoneOf(withOffset(0)), -0), false, "không phải −0: cùng một múi, cùng một số");
  });

  test("không xác định được thì null — không đoán một múi giờ để gửi đi", () => {
    assert.equal(zoneOf(withOffset(Number.NaN)), null);
    assert.equal(zoneOf(withOffset(-420.5)), null, "lẻ phút không phải một múi hợp lệ");
    assert.equal(zoneOf(withOffset(-900)), null, "ngoài ±840");
    assert.equal(zoneOf(withOffset(841)), null);
    assert.equal(zoneOf(withOffset(840)), -840, "hai đầu vẫn nhận");
    assert.equal(zoneOf(withOffset(-840)), 840);
  });
});

describe("windowFor", () => {
  test("kỳ 7/30/90 đếm đủ ngày KỂ CẢ hai đầu", () => {
    for (const period of TREND_PERIODS) {
      const { from, to } = windowFor(period, AT_1700, 420);
      const span = (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / 86_400_000;
      assert.equal(span, period - 1, `kỳ ${period}: ${from}…${to}`);
    }
    assert.deepEqual(windowFor(7, AT_1700, 420), { from: "2026-12-02", to: "2026-12-08" });
    assert.deepEqual(windowFor(30, AT_1700, 420), { from: "2026-11-09", to: "2026-12-08" });
    assert.deepEqual(windowFor(90, AT_1700, 420), { from: "2026-09-10", to: "2026-12-08" });
  });

  test("17:00Z ở +420 là ngày MAI; ở 0 vẫn hôm nay — kỳ theo múi, không theo UTC", () => {
    assert.deepEqual(windowFor(7, AT_1700, 420), { from: "2026-12-02", to: "2026-12-08" });
    assert.deepEqual(windowFor(7, AT_1700, 0), { from: "2026-12-01", to: "2026-12-07" });
    assert.deepEqual(windowFor(7, AT_1700, -420), { from: "2026-12-01", to: "2026-12-07" }, "−07:00: 17:00Z − 7h = 10:00 sáng ngày 07, cùng ngày với UTC nhưng khác giờ");
  });

  test("`to` là hôm nay theo `zone`, không bao giờ ở tương lai; kỳ lạ thì ném, không kẹp", () => {
    const now = Date.parse("2026-12-08T03:00:00.000Z");
    assert.equal(windowFor(7, now, 420).to, "2026-12-08");
    assert.equal(windowFor(7, now, -420).to, "2026-12-07", "−07:00: 03:00Z vẫn là hôm qua");
    assert.equal(isTrendPeriod(7), true);
    assert.equal(isTrendPeriod(14), false);
    assert.throws(() => windowFor(14 as never, now, 420), RangeError);
    assert.throws(() => windowFor(7, Number.NaN, 420), RangeError);
  });
});

describe("toTrendTable", () => {
  test("mỗi ngày một hàng, MỚI NHẤT TRƯỚC, cùng thứ tự với biểu đồ", () => {
    const table = toTrendTable(page([
      oneDay("2026-12-06", { "verify.verified": 1 }),
      oneDay("2026-12-07", { "verify.verified": 9 }),
      oneDay("2026-12-08", { "verify.verified": 13 }),
    ]));
    assert.deepEqual(table.rows.map((row) => row.day), ["2026-12-08", "2026-12-07", "2026-12-06"]);
    assert.equal(table.rows[0]!.cells["verify.verified"].value, 13);
    assert.equal(table.from, "2026-12-06");
    assert.equal(table.to, "2026-12-08");
    assert.equal(table.zone, 420);
  });

  test("0 thật KHÔNG phải null: in 0 và không phải khoảng thiếu", () => {
    const table = toTrendTable(page([oneDay("2026-12-06", { "verify.verified": 0 })], { from: "2026-12-06", to: "2026-12-06" }));
    assert.deepEqual(table.rows[0]!.cells["verify.verified"], { value: 0, lowerBound: false, missing: false });
  });

  test("null là '–' (missing), không phải 0", () => {
    const table = toTrendTable(page([oneDay("2026-12-06", { "verify.verified": null })], { from: "2026-12-06", to: "2026-12-06" }));
    assert.deepEqual(table.rows[0]!.cells["verify.verified"], { value: null, lowerBound: false, missing: true });
  });

  test("'≥' theo `complete` TỪNG NGUỒN: agents thiếu không làm release thành cận dưới", () => {
    const table = toTrendTable(page([
      oneDay("2026-12-07", { "verify.verified": 9, "release.recorded": 1 }, { agents: false, release: true }),
    ], { from: "2026-12-07", to: "2026-12-07" }));
    const cells = table.rows[0]!.cells;
    assert.deepEqual(cells["verify.verified"], { value: 9, lowerBound: true, missing: false }, "agents `complete: false` → ≥ 9");
    assert.deepEqual(cells["verdict.accept"], { value: null, lowerBound: false, missing: true }, "agents nào cũng vậy");
    assert.deepEqual(cells["release.recorded"], { value: 1, lowerBound: false, missing: false }, "release đủ thì không '≥'");
  });

  test("release `complete: false` chỉ đánh dấu hai số liệu release", () => {
    const table = toTrendTable(page([
      oneDay("2026-12-08", { "verify.failed": 3, "release.probed": 2 }, { agents: true, release: false }),
    ], { from: "2026-12-08", to: "2026-12-08" }));
    const cells = table.rows[0]!.cells;
    assert.equal(cells["verify.failed"].lowerBound, false);
    assert.deepEqual(cells["release.probed"], { value: 2, lowerBound: true, missing: false });
    assert.deepEqual(cells["release.recorded"], { value: null, lowerBound: false, missing: true });
  });

  test("hàng nào cũng đủ tám số liệu, và trang giữ nguyên from/to/zone của nó", () => {
    const p = page([oneDay("2026-12-08", {})], { from: "2026-12-02", to: "2026-12-08", zone: 0 });
    const table = toTrendTable(p);
    assert.deepEqual(Object.keys(table.rows[0]!.cells).sort(), [...METRICS].sort());
    assert.equal(table.rows.length, 1);
    assert.deepEqual({ from: table.from, to: table.to, zone: table.zone, asOf: table.asOf, hostId: table.hostId },
      { from: "2026-12-02", to: "2026-12-08", zone: 0, asOf: p.asOf, hostId: HOST });
  });
  test("ánh xạ NGUỒN của từng số liệu: release `complete: false` không làm verdict thành cận dưới, và ngược lại", () => {
    const table = toTrendTable(page([
      oneDay("2026-12-08", { "verdict.accept": 3, "release.recorded": 1 }, { agents: true, release: false }),
    ], { from: "2026-12-08", to: "2026-12-08" }));
    const cells = table.rows[0]!.cells;
    assert.equal(cells["verdict.accept"].lowerBound, false, "verdict đến từ agents, mà agents đủ");
    assert.equal(cells["verdict.accept"].value, 3);
    assert.equal(cells["release.recorded"].lowerBound, true, "release thiếu → ≥ 1");
    assert.equal(cells["release.recorded"].value, 1);
  });

  test("mọi ngày null → summarize không tổng, không '≥', 0 ngày có số", () => {
    const p = page([oneDay("2026-12-07", {}), oneDay("2026-12-08", {})]);
    const summary = summarize(p, "verdict.open");
    assert.deepEqual(summary, { value: null, lowerBound: false, daysWith: 0, days: 2 });
  });
});

describe("summarize", () => {
  test("tổng trong kỳ, số ngày có số, và '≥' khi có ngày chưa đủ", () => {
    const p = page([
      oneDay("2026-12-06", { "verify.verified": 4 }),
      oneDay("2026-12-07", { "verify.verified": 9 }, { agents: false, release: true }),
      oneDay("2026-12-08", { "verify.verified": 0 }),
    ]);
    assert.deepEqual(summarize(p, "verify.verified"), { value: 13, lowerBound: true, daysWith: 3, days: 3 });
  });

  test("mọi ngày null → không tổng, không '≥', 0/N ngày", () => {
    const p = page([oneDay("2026-12-07", {}), oneDay("2026-12-08", {})]);
    assert.deepEqual(summarize(p, "release.recorded"), { value: null, lowerBound: false, daysWith: 0, days: 2 });
  });

  test("ngày null không bị cộng như 0 và không làm '≥'", () => {
    const p = page([
      oneDay("2026-12-07", { "verdict.accept": 5 }),
      oneDay("2026-12-08", { "verdict.accept": null }, { agents: false, release: false }),
    ]);
    assert.deepEqual(summarize(p, "verdict.accept"), { value: 5, lowerBound: false, daysWith: 1, days: 2 });
  });

  test("ba đoạn: Pane không có cột nào từ metric.series; Verify sáu, Release hai", () => {
    assert.deepEqual(SEGMENT_METRICS.pane, []);
    assert.equal(SEGMENT_METRICS.verify.length, 6);
    assert.deepEqual(SEGMENT_METRICS.release, ["release.recorded", "release.probed"]);
    for (const metric of [...SEGMENT_METRICS.verify, ...SEGMENT_METRICS.release]) assert.ok(METRICS.includes(metric), metric);
  });
});

describe("paneSamples", () => {
  test("thêm một mẫu mỗi lần snapshotAt đổi, giữ nguyên thứ tự", () => {
    let rows: readonly PaneSample[] = [];
    rows = paneSamples(rows, { observedAt: 100, scope: "0", counts: counts({ panes: 2 }) });
    rows = paneSamples(rows, { observedAt: 200, scope: "0", counts: counts({ panes: 3 }) });
    assert.deepEqual(rows.map((row) => row.observedAt), [100, 200]);
    assert.equal(rows[1]!.counts.panes, 3);
  });

  test("cùng snapshotAt thì không thêm gì — không có mẫu từ lần vẽ lại", () => {
    const rows = paneSamples([sample(100)], { observedAt: 100, scope: "0", counts: counts({ panes: 9 }) });
    assert.deepEqual(rows, [sample(100)], "mẫu cũ giữ nguyên, kể cả counts");
  });

  test("61 mẫu → 60, bỏ cũ nhất", () => {
    let rows: readonly PaneSample[] = [];
    for (let index = 0; index <= PANE_SAMPLE_CAP; index += 1) {
      rows = paneSamples(rows, { observedAt: index, scope: "0", counts: counts() });
    }
    assert.equal(rows.length, PANE_SAMPLE_CAP);
    assert.equal(rows[0]!.observedAt, 1, "mẫu 0 đã bị bỏ");
    assert.equal(rows[rows.length - 1]!.observedAt, 60);
  });

  test("đổi tập host → rỗng: mẫu của phạm vi cũ không so được với phạm vi mới, và mẫu của chính lần đổi không được thêm", () => {
    const rows = paneSamples([sample(100), sample(200)], { observedAt: 300, scope: "0,1", counts: counts({ panes: 4 }) });
    assert.deepEqual(rows, [], "xóa hết, không giữ mẫu lẻ của phạm vi mới");
    const after = paneSamples(rows, { observedAt: 400, scope: "0,1", counts: counts({ panes: 5 }) });
    assert.deepEqual(after.map((row) => row.observedAt), [400], "lần xem sau trong phạm vi mới mở lại dãy");
  });

  test("snapshotAt null (host chưa xác nhận gì) không thêm mẫu, không xoá mẫu đã có", () => {
    const kept = [sample(100)];
    assert.deepEqual(paneSamples(kept, { observedAt: null, scope: "0", counts: counts() }), kept);
    assert.deepEqual(paneSamples([], { observedAt: null, scope: "0", counts: counts() }), []);
  });

  test("một mẫu: chưa so được gì (phía gọi đòi ≥ 2 mới vẽ)", () => {
    const rows = paneSamples([], { observedAt: 100, scope: "0", counts: counts() });
    assert.equal(rows.length, 1);
    assert.ok(rows.length < 2);
  });
});
