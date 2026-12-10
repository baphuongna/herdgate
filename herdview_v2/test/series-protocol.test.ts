// O9-6a: chuỗi số liệu theo ngày — `metric.series` phần THUẦN. Những gì file này ghim:
//   • ngày của một dòng là ngày của `at` theo `zone` (17:30Z ở +420 là ngày mai, ở 0 vẫn là hôm nay);
//   • ngày 0 được GIỮ (0 là số đo), `null` chỉ có nghĩa "nguồn chưa phủ ngày đó";
//   • `complete: false` là cận dưới: `skipped`, ngày `coveredFrom`, hôm nay;
//   • tám số liệu cố định, `dry_run`/`unbound` không phải lần chạy, `release.probed` chỉ nhận `pass`;
//   • tham số sai → `invalid`, không kẹp; trang thiết bị đọc lại sai dạng → `invalid`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { MilestoneRow, MilestoneSource } from "../src/lib/protocol/milestones.ts";
import {
  METRICS, METRIC_UNITS, MAX_SPAN_DAYS, dayKey, dayStart, isDayKey, parseSeriesCall, seriesOf, toSeriesPage,
  type SeriesCall, type SeriesResult,
} from "../src/lib/protocol/series.ts";

const HOST = "4107fb0e1a7c26d4";
const NOW = Date.parse("2026-12-08T03:00:00.000Z");
const AT_1700 = "2026-12-07T17:00:00.000Z";

const source = (over: Partial<MilestoneSource> = {}): MilestoneSource => ({
  agents: { workers: 1, reports: 10, skipped: 0, ...(over.agents ?? {}) },
  release: { records: 1, skipped: 0, missing: 0, ...(over.release ?? {}) },
});

let seq = 0;
/** Một dòng mốc đã gộp, đúng 11 khoá của §4 O9-5; `id` tăng để không dòng nào trùng. */
const row = (at: string, kind: MilestoneRow["kind"], status: string | null = null, over: Partial<MilestoneRow> = {}): MilestoneRow => {
  seq += 1;
  const base = { at, kind, status, hostId: HOST, id: `${kind}:${seq}`, workflowId: null, workerId: null,
    requestId: null, releaseId: null, sourceRef: null, label: null };
  return { ...base, ...over } as MilestoneRow;
};

const call = (over: Partial<SeriesCall> & { from: string; to: string }): SeriesCall =>
  ({ method: "metric.series", zone: 420, ...over }) as SeriesCall;

const run = (rows: MilestoneRow[], c: SeriesCall, src: MilestoneSource = source()): Extract<SeriesResult, { ok: true }> => {
  const out = seriesOf(rows, c, NOW, { hostId: HOST, source: src });
  assert.equal(out.ok, true);
  if (!out.ok) throw new Error("unreachable");
  return out;
};

const dayOf = (result: Extract<SeriesResult, { ok: true }>, day: string) => {
  const found = result.days.find((entry) => entry.day === day);
  assert.ok(found, `day ${day} is in the window`);
  return found!;
};

describe("dayKey / dayStart / isDayKey", () => {
  test("một sự kiện 17:00Z thuộc ngày mai ở +420 nhưng vẫn hôm nay ở 0", () => {
    const ms = Date.parse(AT_1700);
    assert.equal(dayKey(ms, 420), "2026-12-08", "+07:00: 17:00Z + 7h = 00:00 ngày 08");
    assert.equal(dayKey(ms, 0), "2026-12-07", "UTC: vẫn ngày 07");
    assert.equal(dayKey(ms, -420), "2026-12-07", "−07:00: 10:00 sáng ngày 07");
    // 23:30Z ở +420 là 06:30 ngày mai; ở −840 là 09:30 cùng ngày.
    assert.equal(dayKey(Date.parse("2026-12-07T23:30:00.000Z"), 420), "2026-12-08");
    assert.equal(dayKey(Date.parse("2026-12-07T01:00:00.000Z"), -840), "2026-12-06");
  });

  test("dayStart là ngược của dayKey, kể cả ở hai đầu ±840", () => {
    for (const zone of [0, 420, -300, 840, -840]) {
      const start = dayStart("2026-12-08", zone);
      assert.equal(dayKey(start, zone), "2026-12-08");
      assert.equal(dayKey(start - 1, zone), "2026-12-07", "một ms trước là ngày trước");
    }
  });

  test("ngày không có thật trên lịch bị từ chối, không tràn sang ngày khác", () => {
    assert.equal(isDayKey("2026-02-30"), false);
    assert.equal(isDayKey("2026-13-01"), false);
    assert.equal(isDayKey("2026-12-8"), false);
    assert.equal(isDayKey("2026-02-29"), false, "2026 không nhuận");
    assert.equal(isDayKey("2028-02-29"), true, "2028 nhuận");
    assert.equal(isDayKey(20261208), false);
  });
});

describe("parseSeriesCall", () => {
  const ok = { from: "2026-11-27", to: "2026-12-08", zone: 420 };
  test("nhận cửa sổ hợp lệ, đúng 92 ngày là trần", () => {
    assert.deepEqual(parseSeriesCall("metric.series", ok, NOW), { method: "metric.series", ...ok });
    const wide = { from: "2026-09-08", to: "2026-12-08", zone: 0 };
    assert.equal(parseSeriesCall("metric.series", wide, NOW).from, "2026-09-08", "92 ngày: hợp lệ");
    assert.equal(MAX_SPAN_DAYS, 91);
  });

  test("từ chối: to tương lai, 93 ngày, 2026-02-30, zone 841, from > to, thiếu khoá", () => {
    const bad: unknown[] = [
      { from: "2026-11-27", to: "2026-12-09", zone: 420 },          // to = ngày mai theo +07:00
      { from: "2026-09-07", to: "2026-12-08", zone: 0 },            // 93 ngày
      { from: "2026-02-30", to: "2026-12-08", zone: 0 },
      { from: "2026-11-27", to: "2026-12-08", zone: 841 },
      { from: "2026-11-27", to: "2026-12-08", zone: -841 },
      { from: "2026-11-27", to: "2026-12-08", zone: 420.5 },
      { from: "2026-11-27", to: "2026-12-08", zone: "420" },
      { from: "2026-12-08", to: "2026-11-27", zone: 0 },            // from > to
      { from: "2026-11-27", to: "2026-12-08" },                     // thiếu zone
      { to: "2026-12-08", zone: 0 },
      {},
    ];
    for (const params of bad) {
      assert.throws(() => parseSeriesCall("metric.series", params, NOW), (error: { code?: string }) => error.code === "invalid_params", JSON.stringify(params));
    }
    // `to` = hôm nay theo zone là hợp lệ; cùng ngày đó ở zone −840 thì đã là tương lai (08/12 03:00Z = 07/12 19:00 −08:00).
    assert.equal(parseSeriesCall("metric.series", { from: "2026-12-08", to: "2026-12-08", zone: 420 }, NOW).to, "2026-12-08");
    assert.throws(() => parseSeriesCall("metric.series", { from: "2026-12-08", to: "2026-12-08", zone: -840 }, NOW),
      (error: { code?: string }) => error.code === "invalid_params", "hôm nay của máy chủ không phải hôm nay của người xem");
    assert.throws(() => parseSeriesCall("metric.list", ok, NOW), (error: { code?: string }) => error.code === "invalid_params");
  });
});

describe("seriesOf — đếm theo ngày", () => {
  test("một sự kiện 17:00Z nằm ở ngày mai khi zone = 420, và ở hôm nay khi zone = 0", () => {
    const rows = [row("2026-12-06T01:00:00.000Z", "verdict", "accept"), row(AT_1700, "verdict", "reject")];
    const plus7 = run(rows, call({ from: "2026-12-06", to: "2026-12-08", zone: 420 }));
    assert.equal(dayOf(plus7, "2026-12-07").values["verdict.reject"], 0, "+07:00: ngày 07 không có dòng nào — 0 thật");
    assert.equal(dayOf(plus7, "2026-12-08").values["verdict.reject"], 1, "+07:00: dòng 17:00Z rơi sang ngày 08");
    const utc = run(rows, call({ from: "2026-12-06", to: "2026-12-08", zone: 0 }));
    assert.equal(dayOf(utc, "2026-12-07").values["verdict.reject"], 1, "UTC: vẫn ngày 07");
    assert.equal(dayOf(utc, "2026-12-08").values["verdict.reject"], 0);
    // Một dòng duy nhất ở 17:00Z, ở +07:00: ngày đó là 08 — nên ngày 07 là `null` (trước coveredFrom), không phải 0.
    const alone = run([row(AT_1700, "verdict", "accept")], call({ from: "2026-12-07", to: "2026-12-08", zone: 420 }));
    assert.equal(dayOf(alone, "2026-12-07").values["verdict.accept"], null, "trước coveredFrom là `null`, không phải 0");
  });

  test("ngày 0 thật giữa khoảng được GIỮ, và không nội suy ngày nào", () => {
    const rows = [
      row("2026-12-01T02:00:00.000Z", "verify", "verified"),
      row("2026-12-03T02:00:00.000Z", "verify", "failed"),
    ];
    const out = run(rows, call({ from: "2026-12-01", to: "2026-12-04" }));
    assert.deepEqual(out.days.map((entry) => entry.day), ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
    assert.equal(dayOf(out, "2026-12-02").values["verify.verified"], 0, "ngày trống là 0, không bị bỏ");
    assert.equal(dayOf(out, "2026-12-02").values["verify.failed"], 0);
    assert.deepEqual(Object.keys(dayOf(out, "2026-12-02").values), [...METRICS], "đúng 8 khoá, đúng thứ tự");
    assert.deepEqual(Object.keys(dayOf(out, "2026-12-02").complete), ["agents", "release"]);
    assert.deepEqual(Object.keys(dayOf(out, "2026-12-02")), ["day", "values", "complete"], "đúng 3 khoá");
  });

  test("tám số liệu: dry_run/unbound không đếm, verdict.open gồm need evidence + defer, release.probed chỉ pass", () => {
    const rows = [
      row("2026-12-05T01:00:00.000Z", "verify", "verified"),
      row("2026-12-05T01:00:01.000Z", "verify", "verified"),
      row("2026-12-05T01:00:02.000Z", "verify", "partial"),
      row("2026-12-05T01:00:03.000Z", "verify", "failed"),
      row("2026-12-05T01:00:04.000Z", "verify", "dry_run"),
      row("2026-12-05T01:00:05.000Z", "verify", "unbound"),
      row("2026-12-05T01:00:06.000Z", "verify", null),
      row("2026-12-05T02:00:00.000Z", "verdict", "accept"),
      row("2026-12-05T02:00:01.000Z", "verdict", "reject"),
      row("2026-12-05T02:00:02.000Z", "verdict", "need evidence"),
      row("2026-12-05T02:00:03.000Z", "verdict", "defer"),
      row("2026-12-05T02:00:04.000Z", "verdict", "accept"),
      row("2026-12-05T03:00:00.000Z", "request", "reply"),
      row("2026-12-05T04:00:00.000Z", "release.recorded", "failed"),
      row("2026-12-05T05:00:00.000Z", "release.deploy", "pass"),
      row("2026-12-05T05:00:01.000Z", "release.deploy", "fail"),
      row("2026-12-05T05:00:02.000Z", "release.deploy", null),
      row("2026-12-05T05:00:03.000Z", "release.proof", "pass"),
      row("2026-12-05T05:00:04.000Z", "release.approval", "owner"),
      row("2026-12-05T05:00:05.000Z", "release.deploy", "pass"),
    ];
    const out = run(rows, call({ from: "2026-12-05", to: "2026-12-05" }));
    assert.deepEqual(dayOf(out, "2026-12-05").values, {
      "verify.verified": 2, "verify.failed": 1, "verify.partial": 1,
      "verdict.accept": 2, "verdict.reject": 1, "verdict.open": 2,
      "release.recorded": 1, "release.probed": 2,
    });
    assert.deepEqual(out.metrics, [...METRICS], "luôn trả cả tám, đúng thứ tự");
    assert.deepEqual(out.units, { "verify.verified": "runs", "verify.failed": "runs", "verify.partial": "runs",
      "verdict.accept": "verdicts", "verdict.reject": "verdicts", "verdict.open": "verdicts",
      "release.recorded": "releases", "release.probed": "deploys" });
    assert.deepEqual(METRIC_UNITS, out.units);
  });

  test("một dòng mốc chỉ tính một lần, vào đúng một ngày", () => {
    const rows = [row("2026-12-06T01:00:00.000Z", "verdict", "accept")];
    const out = run(rows, call({ from: "2026-12-05", to: "2026-12-07" }));
    const total = out.days.reduce((sum, entry) => sum + (entry.values["verdict.accept"] ?? 0), 0);
    assert.equal(total, 1);
  });
});

describe("seriesOf — null ≠ 0, complete là cận dưới", () => {
  test("ngày TRƯỚC coveredFrom là null, không phải 0 — của từng nguồn", () => {
    const rows = [
      row("2026-12-04T01:00:00.000Z", "verdict", "accept"),
      row("2026-12-07T01:00:00.000Z", "release.recorded", "pass"),
    ];
    const out = run(rows, call({ from: "2026-12-01", to: "2026-12-08" }));
    assert.equal(dayOf(out, "2026-12-03").values["verdict.accept"], null, "Agents chưa phủ 03/12");
    assert.equal(dayOf(out, "2026-12-03").values["release.recorded"], null, "phát hành chưa phủ 03/12");
    assert.equal(dayOf(out, "2026-12-04").values["verdict.accept"], 1, "ngày coveredFrom: đếm được");
    assert.equal(dayOf(out, "2026-12-04").values["release.recorded"], null, "phát hành vẫn chưa phủ 04/12");
    assert.equal(dayOf(out, "2026-12-06").values["release.recorded"], null, "05–06/12 vẫn chưa có nguồn phát hành");
    assert.equal(dayOf(out, "2026-12-07").values["release.recorded"], 1);
    assert.equal(out.source.agents.coveredFrom, "2026-12-04T01:00:00.000Z", "coveredFrom = dòng CŨ NHẤT");
    assert.equal(out.source.release.coveredFrom, "2026-12-07T01:00:00.000Z");
  });

  test("nguồn rỗng → mọi số liệu null và complete false; kho missing → phát hành null dù có dòng", () => {
    const out = run([], call({ from: "2026-12-07", to: "2026-12-08" }));
    for (const entry of out.days) {
      for (const metric of METRICS) assert.equal(entry.values[metric], null, `${entry.day} ${metric}`);
      assert.deepEqual(entry.complete, { agents: false, release: false });
    }
    assert.deepEqual([out.source.agents.coveredFrom, out.source.release.coveredFrom], [null, null]);
    // Kho missing: dòng phát hành vẫn có trong chỉ mục nhưng nguồn KHÔNG được coi là đã phủ.
    const missing = run([row("2026-12-07T01:00:00.000Z", "release.proof", "pass")],
      call({ from: "2026-12-07", to: "2026-12-07" }), source({ release: { records: 0, skipped: 0, missing: 1 } }));
    assert.equal(dayOf(missing, "2026-12-07").values["release.recorded"], null);
    assert.equal(dayOf(missing, "2026-12-07").complete.release, false);
    assert.equal(missing.source.release.missing, 1, "missing đi lên thành số, không im");
  });

  test("complete:false khi skipped > 0 — của nguồn nào thì chỉ nguồn đó", () => {
    const rows = [
      row("2026-12-02T01:00:00.000Z", "verdict", "accept"),
      row("2026-12-02T02:00:00.000Z", "release.recorded", "pass"),
    ];
    const skipped = run(rows, call({ from: "2026-12-02", to: "2026-12-04" }),
      source({ agents: { workers: 1, reports: 10, skipped: 12 } }));
    for (const entry of skipped.days) {
      assert.equal(entry.complete.agents, false, `${entry.day}: 12 dòng không đọc được → Agents là cận dưới`);
    }
    assert.equal(dayOf(skipped, "2026-12-03").complete.release, true, "phát hành không bị lây skipped của Agents");
    assert.equal(dayOf(skipped, "2026-12-03").values["verdict.accept"], 0, "vẫn có số: 0 kèm complete:false = ≥ 0");
    assert.equal(skipped.source.agents.skipped, 12);
    // Phát hành có skipped riêng: chỉ ngày của nó mất `complete`.
    const releaseSkipped = run(rows, call({ from: "2026-12-02", to: "2026-12-04" }),
      source({ release: { records: 2, skipped: 1, missing: 0 } }));
    assert.equal(dayOf(releaseSkipped, "2026-12-03").complete.release, false);
    assert.equal(dayOf(releaseSkipped, "2026-12-03").complete.agents, true);
  });

  test("complete:false ở ngày coveredFrom (nguồn có thể xuất hiện giữa ngày) và ở hôm nay", () => {
    const rows = [
      row("2026-12-06T05:00:00.000Z", "verdict", "accept"),
      row("2026-12-07T05:00:00.000Z", "verdict", "accept"),
    ];
    const out = run(rows, call({ from: "2026-12-06", to: "2026-12-08" }));
    assert.equal(dayOf(out, "2026-12-06").complete.agents, false, "ngày coveredFrom: nguồn có thể bắt đầu 12:00");
    assert.equal(dayOf(out, "2026-12-07").complete.agents, true, "ngày đầy đủ ở giữa: complete");
    assert.equal(dayOf(out, "2026-12-08").complete.agents, false, "hôm nay (08/12 ở +07:00) chưa hết");
    assert.equal(dayOf(out, "2026-12-08").complete.release, false, "hôm nay: cả hai nguồn");
  });

  test("cùng một now, 'hôm nay' là của zone người xem: 03:00Z ngày 08/12 là hôm nay ở +420, vẫn 07/12 ở −840", () => {
    const rows = [row("2026-12-06T01:00:00.000Z", "verdict", "accept"), row("2026-12-07T05:00:00.000Z", "verdict", "accept")];
    const plus7 = run(rows, call({ from: "2026-12-06", to: "2026-12-08", zone: 420 }));
    assert.equal(plus7.days.at(-1)!.day, "2026-12-08");
    assert.equal(dayOf(plus7, "2026-12-07").complete.agents, true, "+07:00: 07/12 đã hết, có dòng giữa ngày");
    assert.equal(dayOf(plus7, "2026-12-08").complete.agents, false, "+07:00: 08/12 là hôm nay, chưa hết");
    // Ở −14:00, 03:00Z 08/12 vẫn là 19:00 ngày 07: hôm nay lùi một ngày, và hai dòng rơi vào 05–06.
    const minus14 = run(rows, call({ from: "2026-12-05", to: "2026-12-07", zone: -840 }));
    assert.equal(minus14.days.at(-1)!.day, "2026-12-07");
    assert.equal(dayOf(minus14, "2026-12-05").complete.agents, false, "−14:00: 05/12 là ngày coveredFrom");
    assert.equal(dayOf(minus14, "2026-12-06").complete.agents, true, "−14:00: 06/12 đã hết");
    assert.equal(dayOf(minus14, "2026-12-07").complete.agents, false, "−14:00: 07/12 là hôm nay");
    assert.equal(dayOf(minus14, "2026-12-06").values["verdict.accept"], 1);
  });
});

describe("seriesOf — hình dạng câu trả lời", () => {
  test("mang hostId, zone, from, to, asOf, source; không rò id/path/tên host", () => {
    const rows = [row("2026-12-06T01:00:00.000Z", "verdict", "accept", { requestId: "3711595e-c865-431a-94aa-e63acde63758", workflowId: "wf-secret", workerId: "w-secret" })];
    const out = run(rows, call({ from: "2026-12-06", to: "2026-12-06" }), source());
    assert.equal(out.hostId, HOST);
    assert.equal(out.asOf, new Date(NOW).toISOString());
    assert.deepEqual([out.zone, out.from, out.to], [420, "2026-12-06", "2026-12-06"]);
    assert.deepEqual(out.source.agents, { rows: 1, skipped: 0, coveredFrom: "2026-12-06T01:00:00.000Z" });
    const wire = JSON.stringify(out);
    assert.doesNotMatch(wire, /3711595e|wf-secret|w-secret|\/home\/|unit-host/, "dây chỉ mang số và giờ");
  });

  test("hostId sai dạng là lỗi người gọi, không phải câu trả lời", () => {
    assert.throws(() => seriesOf([], call({ from: "2026-12-06", to: "2026-12-06" }), NOW, { hostId: "not-a-host", source: source() }),
      /16 lowercase hex/);
  });
});

describe("toSeriesPage — phía thiết bị đọc lại", () => {
  const good = () => {
    const rows = [
      row("2026-12-05T01:00:00.000Z", "verify", "verified"),
      row("2026-12-06T01:00:00.000Z", "release.recorded", "pass"),
    ];
    return run(rows, call({ from: "2026-12-05", to: "2026-12-07" }));
  };
  const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

  test("đọc lại chính câu trả lời của seriesOf", () => {
    const page = good();
    const back = toSeriesPage(clone(page));
    assert.equal(back.ok, true);
    if (!back.ok) return;
    assert.deepEqual(back, page);
  });

  test("trang rác → invalid: thiếu ngày, sai zone, số âm, NaN, thừa khoá, ngày lệch một nhịp", () => {
    const cases: ((value: Record<string, unknown>) => void)[] = [
      (value) => { value["ok"] = false; },
      (value) => { delete value["hostId"]; },
      (value) => { value["zone"] = 841; },
      (value) => { value["zone"] = 1.5; },
      (value) => { value["from"] = "2026-12-04"; },                       // from không khớp days[0]
      (value) => { value["days"] = (value["days"] as unknown[]).slice(0, 2); },
      (value) => { (value["days"] as Record<string, unknown>[]).pop(); },  // thiếu ngày cuối
      (value) => { (value["days"] as Record<string, unknown>[])[1]!["day"] = "2026-12-08"; },
      (value) => { ((value["days"] as Record<string, Record<string, unknown>>[])[0]!["values"] as Record<string, unknown>)["verify.verified"] = -1; },
      (value) => { ((value["days"] as Record<string, Record<string, unknown>>[])[0]!["values"] as Record<string, unknown>)["verify.verified"] = Number.NaN; },
      (value) => { ((value["days"] as Record<string, Record<string, unknown>>[])[0]!["values"] as Record<string, unknown>)["verify.verified"] = 1.5; },
      (value) => { ((value["days"] as Record<string, Record<string, unknown>>[])[0]!["values"] as Record<string, unknown>)["verify.extra"] = 1; },
      (value) => { delete ((value["days"] as Record<string, Record<string, unknown>>[])[0]!["values"] as Record<string, unknown>)["verdict.open"]; },
      (value) => { ((value["days"] as Record<string, unknown>[])[0]!["complete"] as Record<string, unknown>)["agents"] = "yes"; },
      (value) => { ((value["days"] as Record<string, Record<string, unknown>>[])[0]!["complete"] as Record<string, unknown>)["pane"] = true; },
      (value) => { value["extra"] = 1; },
      (value) => { value["metrics"] = [...METRICS].reverse(); },
      (value) => { (value["units"] as Record<string, unknown>)["verify.verified"] = "count"; },
      (value) => { (value["source"] as Record<string, Record<string, unknown>>)["agents"]!["coveredFrom"] = "yesterday"; },
      (value) => { delete (value["source"] as Record<string, unknown>)["release"]; },
      (value) => { value["asOf"] = "now"; },
      (value) => { (value["days"] as unknown[]).push((value["days"] as unknown[])[0]); },
    ];
    cases.forEach((mutate, index) => {
      const value = clone(good()) as unknown as Record<string, unknown>;
      mutate(value);
      assert.deepEqual(toSeriesPage(value), { ok: false, error: "invalid" }, `mutant #${index}`);
    });
    for (const rubbish of [null, undefined, 7, "series", [], { ok: true }]) {
      assert.deepEqual(toSeriesPage(rubbish), { ok: false, error: "invalid" });
    }
  });

  test("92 ngày đọc lại được; 93 ngày bị từ chối", () => {
    const wide = run([], call({ from: "2026-09-08", to: "2026-12-08", zone: 0 }));
    assert.equal(toSeriesPage(clone(wide)).ok, true);
    const tooWide = clone(wide) as unknown as Record<string, unknown>;
    (tooWide["days"] as unknown[]).push({ day: "2026-12-09", values: {}, complete: { agents: false, release: false } });
    assert.deepEqual(toSeriesPage(tooWide), { ok: false, error: "invalid" });
  });
});
