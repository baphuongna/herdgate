/*
 * The usage across a worker's requests (src/ui/agents/usage/usage-across.ts, learn-usage 05): the pure fold over the
 * `agents.usage` answer — the rows by model (tokens / cost / requests, the plugin's all-or-nothing rule), the sum's
 * own view in ticket 02's grammar, and the two notes (partial, incomplete). No DOM, no clock (U5). The fixtures are
 * the harness's `agents.usage` shapes (test/ui/agents-harness.mjs).
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { loadLang, translate, type MessageKey } from "../src/lib/i18n.ts";
import { formatCost, formatTokens } from "../src/lib/client/usage-format.ts";
import type { SubagentRunUsage, SubagentUsageList, SubagentUsageRow } from "../src/lib/protocol/subagents.ts";
import { usageAcross } from "../src/ui/agents/usage/usage-across.ts";

await loadLang("vi");

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;
const vi: Translate = (key, vars) => translate("vi", key, vars);
const en: Translate = (key, vars) => translate("en", key, vars);

const T0 = Date.parse("2026-12-06T03:00:00.000Z");
const at = (seconds: number): string => new Date(T0 + seconds * 1_000).toISOString();
const R1 = "aaaaaaaa-0000-4000-8000-000000000001";
const R2 = "bbbbbbbb-0000-4000-8000-000000000002";
const R3 = "dddddddd-0000-4000-8000-000000000004";

function usage(extra: Partial<SubagentRunUsage> = {}): SubagentRunUsage {
  return {
    v: 1, complete: true, model: "zai/glm-5.4", thinking: "high", turns: 2, turnsWithoutUsage: 0,
    inputTokens: 20, outputTokens: 10, cacheReadTokens: 100, cacheWriteTokens: 20, reasoningTokens: 3, totalTokens: 270,
    cost: { total: 0.0246, basis: "pi-price-table", fromProvider: false }, contextUsed: 270, contextLimit: 1_000_000,
    toolCalls: 2, toolErrors: 0, compactions: 0, startedAt: at(200), endedAt: at(290), observedAt: at(330),
    ...extra,
  };
}

function row(requestId: string, value: SubagentRunUsage | null, extra: Partial<SubagentUsageRow> = {}): SubagentUsageRow {
  return { requestId, startedAt: at(100), endedAt: at(190), usage: value, reason: value === null ? "no_proof" : null, ...extra };
}

function list(requests: SubagentUsageRow[], extra: Partial<SubagentUsageList> = {}): SubagentUsageList {
  return { workerId: "3f2a91c1-1111-4111-8111-111111111111", requests, sum: usage(), partial: null, ...extra };
}

describe("usageAcross — the rows by model", () => {
  test("a model per row, in the order the models first appear; tokens, cost and requests summed under the one rule", () => {
    const across = usageAcross(en, list([
      row(R1, usage({ totalTokens: 1_000, cost: { total: 0.02, basis: "pi-price-table", fromProvider: false } }), { startedAt: at(100), endedAt: at(190) }),
      row(R2, usage({ totalTokens: 1_000, cost: { total: 0.02, basis: "pi-price-table", fromProvider: false } }), { startedAt: at(200), endedAt: at(290) }),
      row(R3, usage({ model: "zai/glm-4.7", totalTokens: 500, cost: { total: 0.05, basis: "pi-price-table", fromProvider: false } }), { startedAt: at(300), endedAt: at(390) }),
    ]));
    assert.equal(across.state, "measured");
    assert.equal(across.rows.length, 2);
    assert.deepEqual(across.rows[0], {
      id: "zai/glm-5.4", name: "zai/glm-5.4", requests: 2, tokens: "2.0k",
      cost: { value: "0.04", basis: "pi-price-table" }, values: { tokens: 2_000, cost: 0.04, requests: 2 },
    });
    assert.deepEqual(across.rows[1], {
      id: "zai/glm-4.7", name: "zai/glm-4.7", requests: 1, tokens: "500",
      cost: { value: "0.05", basis: "pi-price-table" }, values: { tokens: 500, cost: 0.05, requests: 1 },
    });
    assert.equal(across.partial, null);
    assert.equal(across.incomplete, null, "sum.complete true draws no incomplete note");
  });

  test("a request without a model groups under the unknown word; nothing measured is dropped", () => {
    const across = usageAcross(en, list([row(R1, usage({ model: null })), row(R2, usage({ model: null }))]));
    assert.equal(across.rows.length, 1);
    assert.equal(across.rows[0]!.id, "");
    assert.equal(across.rows[0]!.name, "unknown");
    assert.equal(across.rows[0]!.requests, 2);
    assert.deepEqual(usageAcross(vi, list([row(R1, usage({ model: null }))])).rows[0]!.name, "không biết");
  });

  test("a column any request of the model lacks stays null — never 0 (U2); the measured columns keep their figures", () => {
    const sparse = usageAcross(en, list([
      row(R1, usage({ totalTokens: 270, cost: { total: 0.02, basis: "pi-price-table", fromProvider: false } })),
      row(R2, usage({ totalTokens: null, cost: { total: 0.02, basis: "pi-price-table", fromProvider: false } })),
    ]));
    assert.equal(sparse.rows.length, 1);
    assert.equal(sparse.rows[0]!.tokens, null, "one request without totalTokens: the model's token sum is unknown");
    assert.equal(sparse.rows[0]!.cost!.value, formatCost(0.04, "en"), "the cost was measured on both requests");
    assert.deepEqual(sparse.rows[0]!.values, { cost: 0.04, requests: 2 }, "the kit is never fed a 0 where the reading is unknown");

    const priceless = usageAcross(en, list([
      row(R1, usage({ totalTokens: 270, cost: null })),
      row(R2, usage({ totalTokens: 270, cost: { total: 0.02, basis: "pi-price-table", fromProvider: false } })),
    ]));
    assert.equal(priceless.rows[0]!.tokens, formatTokens(540, "en"), "the tokens were measured on both requests");
    assert.equal(priceless.rows[0]!.cost, null, "one request had no cost: the model's cost is unknown, not 0");
    assert.deepEqual(priceless.rows[0]!.values, { tokens: 540, requests: 2 });
  });

  test("one basis across the model's requests keeps it; different bases give mixed", () => {
    const mixed = usageAcross(en, list([
      row(R1, usage({ cost: { total: 0.02, basis: "pi-price-table", fromProvider: false } })),
      row(R2, usage({ cost: { total: 0.05, basis: "provider", fromProvider: true } })),
    ]));
    assert.equal(mixed.rows[0]!.cost!.basis, "mixed");
    assert.equal(mixed.rows[0]!.cost!.value, formatCost(0.02 + 0.05, "en"));
    assert.equal(mixed.rows[0]!.values.cost, 0.02 + 0.05);

    const provider = usageAcross(en, list([
      row(R1, usage({ cost: { total: 0.02, basis: "provider", fromProvider: true } })),
      row(R2, usage({ cost: { total: 0.05, basis: "provider", fromProvider: true } })),
    ]));
    assert.equal(provider.rows[0]!.cost!.basis, "provider");
  });

  test("rows of one model differ in nothing else: a request whose usage is null is no model row, only a partial", () => {
    const across = usageAcross(en, list([
      row(R1, usage()),
      row(R2, null, { reason: "no_proof" }),
    ], { sum: usage({ complete: false }), partial: { requests: 1, reason: "no_proof" } }));
    assert.equal(across.rows.length, 1);
    assert.equal(across.rows[0]!.requests, 1, "the unreadable request is not counted on any model");
  });
});

describe("usageAcross — the notes", () => {
  test("the partial note names how many of how many could not be read and why, in both languages", () => {
    const partialList = list([row(R1, usage()), row(R2, null, { reason: "no_proof" })], {
      sum: usage({ complete: false }), partial: { requests: 1, reason: "no_proof" },
    });
    assert.equal(usageAcross(en, partialList).partial, "1 of 2 request(s) could not be read — no_proof");
    assert.equal(usageAcross(vi, partialList).partial, "1 trong 2 request không đọc được — no_proof");
    const bare = list([row(R1, null, { reason: null })], { sum: null, partial: { requests: 1, reason: null } });
    assert.equal(usageAcross(en, bare).partial, "1 of 1 request(s) could not be read — unknown", "a partial with no reason word says unknown");
  });

  test("a row with the incomplete reason says a request is still running; another incomplete sum says it is not read to the end", () => {
    const running = list([
      row(R1, usage()),
      row(R2, usage({ complete: false }), { reason: "incomplete" }),
    ], { sum: usage({ complete: false }) });
    assert.equal(usageAcross(en, running).incomplete, "A request is still running — the sum will grow.");
    assert.equal(usageAcross(vi, running).incomplete, "Một request vẫn đang chạy — tổng sẽ còn tăng.");

    const cut = list([row(R1, usage())], { sum: usage({ complete: false }) });
    assert.equal(usageAcross(en, cut).incomplete, "The sum is incomplete — not every request was read to the end.");
    assert.equal(usageAcross(vi, cut).incomplete, "Tổng chưa đủ — không phải mọi request đều được đọc hết.");

    const whole = list([row(R1, usage())], { sum: usage() });
    assert.equal(usageAcross(en, whole).incomplete, null);
  });

  test("partial and incomplete can both stand: a missing read and a running request", () => {
    const across = usageAcross(en, list([
      row(R1, null, { reason: "no_report" }),
      row(R2, usage({ complete: false }), { reason: "incomplete" }),
    ], { sum: usage({ complete: false }), partial: { requests: 1, reason: "no_report" } }));
    assert.equal(across.partial, "1 of 2 request(s) could not be read — no_report");
    assert.equal(across.incomplete, "A request is still running — the sum will grow.");
  });
});

describe("usageAcross — the sum and the empty list", () => {
  test("an empty list is the none state: no rows, no notes, the none view", () => {
    const across = usageAcross(en, list([], { sum: null }));
    assert.equal(across.state, "none");
    assert.deepEqual(across.rows, []);
    assert.equal(across.partial, null);
    assert.equal(across.incomplete, null);
    assert.deepEqual(across.sum.state, { kind: "none" });
  });

  test("the sum's Cost and Context are the block's own view: the cost with its basis, the context of the last request", () => {
    const sum = usage({ totalTokens: 2_500, cost: { total: 0.09, basis: "pi-price-table", fromProvider: false }, contextUsed: 400_000, contextLimit: 1_000_000 });
    const across = usageAcross(en, list([row(R1, usage())], { sum }));
    assert.deepEqual(across.sum.cost, { value: "0.09", basis: "pi-price-table", fromProvider: false });
    assert.deepEqual(across.sum.context, { percent: "40%", used: "400.0k", limit: "1.0M", ratio: 0.4, tone: "ok" });
    assert.equal(across.sumUsage, sum, "the sum as sent, for the context meter's raw numbers");
  });

  test("a sum with no cost or context says nothing was measured; a null sum has no figures", () => {
    const across = usageAcross(en, list([row(R1, usage())], { sum: usage({ cost: null, contextUsed: null, contextLimit: null }) }));
    assert.equal(across.sum.cost, null);
    assert.equal(across.sum.context, null);
    assert.equal(usageAcross(en, list([], { sum: null })).sumUsage, null);
  });
});
