/*
 * Cái nhìn của một lượt dùng (src/ui/agents/evidence/usage-view.ts, 03-spec §3) — thuần, không DOM, không
 * đọc đồng hồ: `now` là tham số nên kết quả là hàm của dữ liệu và của `now`, không của giờ máy. Năm trạng
 * thái và lý do của `partial`, năm điều kiện `null` (cost, context, duration, parts, freshness), phần chia
 * của tổng và trường hợp đo thật từ fixture của harness (`test/ui/agents-harness.mjs:63-65`).
 */
import { describe, test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { usageView } from "../src/ui/agents/evidence/usage-view.ts";
import type { SubagentRunUsage } from "../src/lib/protocol/subagents.ts";
import { loadLang, translate, type MessageKey } from "../src/lib/i18n.ts";

await loadLang("vi");

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;
const vi: Translate = (key, vars) => translate("vi", key, vars);
const en: Translate = (key, vars) => translate("en", key, vars);

const T0 = Date.parse("2026-12-06T03:00:00.000Z");
const at = (seconds: number): string => new Date(T0 + seconds * 1_000).toISOString();
const NOW = T0 + 400_000;

/** Đúng bản `usage` của harness (`test/ui/agents-harness.mjs:63-65`): fixture của một lượt đo trọn. */
function usage(extra: Partial<SubagentRunUsage> = {}): SubagentRunUsage {
  return {
    v: 1, complete: true, model: "zai/glm-5.4", thinking: "high", turns: 2, turnsWithoutUsage: 0,
    inputTokens: 20, outputTokens: 10, cacheReadTokens: 100, cacheWriteTokens: 20, reasoningTokens: 3, totalTokens: 270,
    cost: { total: 0.0246, basis: "pi-price-table", fromProvider: false }, contextUsed: 270, contextLimit: 1_000_000,
    toolCalls: 2, toolErrors: 0, compactions: 0, startedAt: at(200), endedAt: at(290), observedAt: at(330),
    ...extra,
  };
}

/** Sáu cột token của `SubagentRunUsage` — thứ `metricsOf` đọc để nói `unknown`. */
const NO_TOKENS: Partial<SubagentRunUsage> = {
  inputTokens: null, cacheReadTokens: null, cacheWriteTokens: null, outputTokens: null, reasoningTokens: null, totalTokens: null,
};

describe("usageView — năm trạng thái, và lý do của partial", () => {
  test("không có usage là none; không có gì bịa, mọi phần null", () => {
    assert.deepEqual(usageView(vi, null, NOW), {
      state: { kind: "none" },
      cost: null,
      context: null,
      duration: null,
      parts: null,
      reasoning: null,
      cacheShare: null,
      facts: { turns: null, toolCalls: null, toolErrors: null, compactions: null },
      freshness: null,
    });
  });

  test("complete === false là partial why running, kể cả khi cũng có lượt thiếu usage", () => {
    assert.deepEqual(usageView(vi, usage({ complete: false }), NOW).state, { kind: "partial", why: "running" });
    assert.deepEqual(usageView(vi, usage({ complete: false, turnsWithoutUsage: 1, ...NO_TOKENS, cost: null }), NOW).state, { kind: "partial", why: "running" });
  });

  test("turnsWithoutUsage > 0 là partial why turns, kèm hai số", () => {
    const view = usageView(vi, usage({ turnsWithoutUsage: 1, turns: 3, ...NO_TOKENS, cost: null }), NOW);
    assert.deepEqual(view.state, { kind: "partial", why: "turns", missing: 1, turns: 3 });
    assert.equal(view.parts, null, "tổng null → không có phần");
    assert.equal(view.reasoning, null);
    assert.equal(view.cacheShare, null);
  });

  test("mọi cột token null là unknown; một cột có số là measured", () => {
    const unknown = usageView(vi, usage({ turns: 0, turnsWithoutUsage: 0, ...NO_TOKENS, cost: null, contextUsed: null }), NOW);
    assert.deepEqual(unknown.state, { kind: "unknown" });
    assert.equal(unknown.cost, null);
    assert.equal(unknown.parts, null);
    const one = usageView(vi, usage({ turns: 0, turnsWithoutUsage: 0, ...NO_TOKENS, reasoningTokens: 5 }), NOW);
    assert.deepEqual(one.state, { kind: "measured" }, "chỉ cần một cột token khác null");
    assert.equal(one.reasoning, "5");
  });

  test("fixture của harness là measured, đủ mọi hình", () => {
    const view = usageView(vi, usage(), NOW);
    assert.deepEqual(view, {
      state: { kind: "measured" },
      cost: { value: "0.02", basis: "pi-price-table", fromProvider: false },
      context: { percent: "0%", used: "270", limit: "1.0M", ratio: 270 / 1_000_000, tone: "ok" },
      duration: { value: "1m 30s" },
      parts: [
        { key: "inputTokens", value: "20", share: "7%" },
        { key: "cacheReadTokens", value: "100", share: "37%" },
        { key: "cacheWriteTokens", value: "20", share: "7%" },
        { key: "outputTokens", value: "10", share: "4%" },
      ],
      reasoning: "3",
      cacheShare: "83%",
      facts: { turns: 2, toolCalls: 2, toolErrors: 0, compactions: 0 },
      freshness: { observedAt: at(330) },
    });
  });
});

describe("usageView — cost", () => {
  test("không có cost là null; total 0 là chữ \"0\"; cơ sở và fromProvider đi nguyên", () => {
    assert.equal(usageView(vi, usage({ cost: null }), NOW).cost, null);
    assert.deepEqual(usageView(vi, usage({ cost: { total: 0, basis: "provider", fromProvider: true } }), NOW).cost, { value: "0", basis: "provider", fromProvider: true });
    const mixed = usageView(vi, usage({ cost: { total: 12.345, basis: "mixed", fromProvider: false } }), NOW).cost;
    assert.deepEqual(mixed, { value: "12.35", basis: "mixed", fromProvider: false });
  });
});

describe("usageView — context, tone ở ngưỡng của kit", () => {
  test("chỉ có khi cả contextUsed và contextLimit đều biết và limit > 0", () => {
    assert.equal(usageView(vi, usage({ contextLimit: 0 }), NOW).context, null);
    assert.equal(usageView(vi, usage({ contextLimit: null }), NOW).context, null);
    assert.equal(usageView(vi, usage({ contextUsed: null }), NOW).context, null);
    assert.notEqual(usageView(vi, usage({ contextUsed: 0, contextLimit: 1_000 }), NOW).context, null, "0 dùng trên limit thật vẫn là một số đo");
  });

  test("tone: 0.79 ok · 0.8 warn · 0.99 warn · 1.0 limit", () => {
    const tone = (used: number, limit: number): string => usageView(vi, usage({ contextUsed: used, contextLimit: limit }), NOW).context?.tone ?? "";
    assert.equal(tone(790, 1_000), "ok");
    assert.equal(tone(800, 1_000), "warn");
    assert.equal(tone(990, 1_000), "warn");
    assert.equal(tone(1_000, 1_000), "limit");
    const atWarn = usageView(vi, usage({ contextUsed: 800, contextLimit: 1_000 }), NOW).context;
    assert.deepEqual(atWarn, { percent: "80%", used: "800", limit: "1.0k", ratio: 0.8, tone: "warn" });
  });

  test("vượt hạn mức: tỉ lệ và phần trăm là số đo thật, không kẹp; tone limit", () => {
    const over = usageView(vi, usage({ contextUsed: 1_250_000, contextLimit: 1_000_000 }), NOW).context;
    assert.deepEqual(over, { percent: "125%", used: "1.3M", limit: "1.0M", ratio: 1.25, tone: "limit" });
  });
});

describe("usageView — duration", () => {
  test("cả hai mốc → giá trị; thiếu endedAt → open; thiếu startedAt → null", () => {
    assert.deepEqual(usageView(vi, usage({ startedAt: at(200), endedAt: at(290) }), NOW).duration, { value: "1m 30s" });
    assert.deepEqual(usageView(vi, usage({ startedAt: at(200), endedAt: null }), NOW).duration, { open: true });
    assert.equal(usageView(vi, usage({ startedAt: null, endedAt: at(290) }), NOW).duration, null);
    assert.equal(usageView(vi, usage({ startedAt: null, endedAt: null }), NOW).duration, null);
  });

  test("mốc không phân tích được (NaN) tính là không có", () => {
    assert.equal(usageView(vi, usage({ startedAt: "not-an-instant", endedAt: at(290) }), NOW).duration, null);
    assert.deepEqual(usageView(vi, usage({ startedAt: at(200), endedAt: "not-an-instant" }), NOW).duration, { open: true });
    assert.equal(usageView(vi, usage({ startedAt: "not-an-instant", endedAt: "not-an-instant" }), NOW).duration, null);
  });

  test("endedAt trước startedAt là 0s, không âm", () => {
    assert.deepEqual(usageView(vi, usage({ startedAt: at(290), endedAt: at(200) }), NOW).duration, { value: "0s" });
  });
});

describe("usageView — parts, suy luận, phần cache", () => {
  test("parts null khi totalTokens null; bốn phần đúng thứ tự, chia theo tổng", () => {
    assert.equal(usageView(vi, usage({ totalTokens: null }), NOW).parts, null);
    const parts = usageView(vi, usage({ totalTokens: 270 }), NOW).parts;
    assert.deepEqual(parts?.map((part) => part.key), ["inputTokens", "cacheReadTokens", "cacheWriteTokens", "outputTokens"]);
  });

  test("share null khi tổng 0; giá trị 0 trên tổng khác 0 là 0%", () => {
    const zeroTotal = usageView(vi, usage({ totalTokens: 0 }), NOW).parts;
    assert.deepEqual(zeroTotal, [
      { key: "inputTokens", value: "20", share: null },
      { key: "cacheReadTokens", value: "100", share: null },
      { key: "cacheWriteTokens", value: "20", share: null },
      { key: "outputTokens", value: "10", share: null },
    ]);
    const zeroPart = usageView(vi, usage({ totalTokens: 100, inputTokens: 0 }), NOW).parts?.[0];
    assert.deepEqual(zeroPart, { key: "inputTokens", value: "0", share: "0%" });
  });

  test("một phần null thành chữ qua t và share null; không bịa số", () => {
    const partsVi = usageView(vi, usage({ cacheWriteTokens: null }), NOW).parts;
    assert.deepEqual(partsVi?.[2], { key: "cacheWriteTokens", value: "không biết", share: null });
    const partsEn = usageView(en, usage({ cacheWriteTokens: null }), NOW).parts;
    assert.deepEqual(partsEn?.[2], { key: "cacheWriteTokens", value: "unknown", share: null });
  });

  test("reasoning chỉ khi > 0, dạng gọn", () => {
    assert.equal(usageView(vi, usage({ reasoningTokens: 0 }), NOW).reasoning, null);
    assert.equal(usageView(vi, usage({ reasoningTokens: null }), NOW).reasoning, null);
    assert.equal(usageView(vi, usage({ reasoningTokens: 3 }), NOW).reasoning, "3");
    assert.equal(usageView(vi, usage({ reasoningTokens: 1_200 }), NOW).reasoning, "1.2k");
  });

  test("cacheShare chỉ khi cả inputTokens và cacheReadTokens đều biết; tổng 0 là null; 0 đọc cache là 0%", () => {
    assert.equal(usageView(vi, usage({ cacheReadTokens: null }), NOW).cacheShare, null);
    assert.equal(usageView(vi, usage({ inputTokens: null }), NOW).cacheShare, null);
    assert.equal(usageView(vi, usage({ inputTokens: 0, cacheReadTokens: 0 }), NOW).cacheShare, null);
    assert.equal(usageView(vi, usage({ inputTokens: 20, cacheReadTokens: 0 }), NOW).cacheShare, "0%");
    assert.equal(usageView(vi, usage({ inputTokens: 0, cacheReadTokens: 20 }), NOW).cacheShare, "100%");
  });
});

describe("usageView — facts và freshness", () => {
  test("facts đi nguyên, kể cả null và 0", () => {
    assert.deepEqual(usageView(vi, usage({ turns: null, toolCalls: 0, toolErrors: null, compactions: 3 }), NOW).facts, { turns: null, toolCalls: 0, toolErrors: null, compactions: 3 });
  });

  test("freshness là mốc khi phân tích được, null khi thiếu hoặc không phải thời điểm", () => {
    assert.deepEqual(usageView(vi, usage({ observedAt: at(330) }), NOW).freshness, { observedAt: at(330) });
    assert.equal(usageView(vi, usage({ observedAt: null }), NOW).freshness, null);
    assert.equal(usageView(vi, usage({ observedAt: "not-an-instant" }), NOW).freshness, null);
  });
});

test("locale đi vào mọi số: `vi` cho dấu phẩy thập phân, không truyền vẫn là `en`", () => {
  const view = usageView(vi, usage(), NOW, "vi");
  assert.equal(view.parts?.[1].value, "100");
  assert.equal(view.context?.limit, "1,0M");
  assert.equal(view.cacheShare, "83%");
  assert.equal(usageView(en, usage(), NOW).context?.limit, "1.0M", "mặc định là `en`");
});

test("kết quả là hàm của dữ liệu và của `now`, không của giờ máy: hai mốc now cách nhau 60 năm cho cùng một view", () => {
  assert.deepEqual(usageView(vi, usage(), 0), usageView(vi, usage(), 1_900_000_000_000));
  assert.deepEqual(usageView(vi, usage(), NOW), usageView(vi, usage(), 0));
  assert.deepEqual(usageView(vi, null, 0), usageView(vi, null, 1_900_000_000_000));
});

test("module không đọc đồng hồ: không có Date.now hay new Date() trong nguồn", () => {
  const source = readFileSync(new URL("../src/ui/agents/evidence/usage-view.ts", import.meta.url), "utf8");
  assert.equal(/Date\.now|new Date\(\)/.test(source), false);
});
