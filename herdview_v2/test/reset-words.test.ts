/*
 * Từ của lớp lỗi provider và từ của mốc đặt lại (learn-usage 03, 03-spec §5; quyết định U4, U5): mỗi lớp
 * plugin biết có một từ riêng, lớp lạ giữ câu chung; `resetLine` cho "đặt lại sau {duration} · {clock}" với
 * đồng hồ hôm nay / thứ / thứ + ngày, "đang đặt lại" trong phút trước mốc, "đã qua lúc đặt lại" khi đã qua,
 * và null khi `resetAt` null hoặc không đọc được; `requestLine` nối chúng khi có `now` và không khi thiếu.
 * Thuần: translate thật của i18n, không DOM, không đọc đồng hồ.
 */
import { test } from "node:test";
import type { Subagent, SubagentRequest } from "../src/lib/protocol/subagents.ts";
import assert from "node:assert/strict";
import { errorClassWord, resetLine } from "../src/lib/client/reset-words.ts";
import { requestLine } from "../src/lib/client/request-words.ts";
import { formatDuration } from "../src/lib/client/usage-format.ts";
import { loadLang, translate } from "../src/lib/i18n.ts";
await loadLang("vi");

const t = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate("vi", key, vars);
const te = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate("en", key, vars);

/** Local noon, 15 Dec 2026: the clock, weekday and date forms all read from local time. */
const NOW = new Date(2026, 11, 15, 12, 0, 0).getTime();
const HOUR = 3_600_000;
const DAY = 86_400_000;
const iso = (shiftMs: number): string => new Date(NOW + shiftMs).toISOString();
type Options = Parameters<typeof Intl.DateTimeFormat>[1];
const stamp = (at: number, locale: string, options: Options): string => new Intl.DateTimeFormat(locale, options).format(new Date(at));
const clock = (at: number, locale = "en"): string => stamp(at, locale, { minute: "2-digit", hour: "numeric" });
const weekday = (at: number, locale = "en"): string => stamp(at, locale, { weekday: "short" });
const date = (at: number, locale = "en"): string => stamp(at, locale, { day: "numeric", month: "short" });

function worker(overrides: Partial<Subagent> = {}, request: Partial<SubagentRequest> | null = { id: "r1", phase: "settled" }): Subagent {
  return {
    id: "aaaa1111", workflowId: "wf-1", mode: "advisor", role: "advisor", status: "idle", paneId: "w1-2", tabId: null, workspaceId: null,
    parentPaneId: "w1-1", parentTabId: null, createdAt: 1000, model: null, thinking: null, modelSource: null, profileModel: null, branch: null,
    worktree: null, hold: null, keep: false, attention: null, error: null, errorStage: null, stale: false, evidence: null, takesOver: null,
    handedOff: null,
    request: request && {
      id: "r1", phase: "settled", startedAt: null, outcome: null, errorClass: null, resetAt: null, model: null, delivery: null, waiting: null,
      retirement: null, retiredBy: null, autoRetireAt: null, autoRetireHeld: null, retry: null, verdict: null, ...request,
    },
    ...overrides,
  };
}

test("mỗi lớp lỗi plugin biết có một từ riêng; lớp lạ giữ câu chung với tên lớp", () => {
  const en: Record<string, string> = {
    usage_limit: "Usage limit", rate_limit: "Rate limit", auth: "Sign-in needed", billing: "Billing", context_overflow: "Context overflow",
  };
  const vi: Record<string, string> = {
    usage_limit: "Hết hạn mức sử dụng", rate_limit: "Giới hạn tốc độ", auth: "Cần đăng nhập", billing: "Thanh toán", context_overflow: "Tràn ngữ cảnh",
  };
  for (const [cls, word] of Object.entries(en)) {
    assert.equal(errorClassWord(te, cls), word, `en ${cls}`);
    assert.equal(errorClassWord(t, cls), vi[cls], `vi ${cls}`);
    assert.notEqual(errorClassWord(te, cls), te("agents5.errorClass", { class: cls }), `${cls} is not the generic sentence`);
  }
  assert.equal(errorClassWord(te, "unknown"), "Model error: unknown");
  assert.equal(errorClassWord(t, "unknown"), "Lỗi model: unknown");
  assert.equal(errorClassWord(te, "some_new_class"), "Model error: some_new_class");
  assert.equal(errorClassWord(te, "toString"), "Model error: toString", "a prototype name is not a class word");
});

test("mốc đặt lại: null hoặc không đọc được không có dòng; quá khứ, trong phút, hôm nay, thứ, thứ + ngày", () => {
  assert.equal(resetLine(te, null, NOW), null);
  assert.equal(resetLine(t, null, NOW), null);
  assert.equal(resetLine(te, "", NOW), null);
  assert.equal(resetLine(te, "not a date", NOW), null);
  assert.equal(resetLine(te, "2026-12-99T00:00:00.000Z", NOW), null);

  // −2 h: đã qua hơn một phút.
  assert.equal(resetLine(te, iso(-2 * HOUR), NOW), "reset time passed");
  assert.equal(resetLine(t, iso(-2 * HOUR), NOW), "đã qua lúc đặt lại");
  // −30 s và tại mốc: trong phút trước mốc.
  assert.equal(resetLine(te, iso(-30_000), NOW), "resetting now");
  assert.equal(resetLine(t, iso(-30_000), NOW), "đang đặt lại");
  assert.equal(resetLine(te, iso(0), NOW), "resetting now");
  // Quá một phút rồi: đã qua.
  assert.equal(resetLine(te, iso(-61_000), NOW), "reset time passed");

  // +2 h: đồng hồ hôm nay (không thứ, không ngày).
  const twoHours = NOW + 2 * HOUR;
  assert.equal(formatDuration(2 * HOUR), "2h", "một formatter: giờ 0 phút bị bỏ");
  assert.equal(resetLine(te, iso(2 * HOUR), NOW), `resets in ${formatDuration(2 * HOUR)} · ${clock(twoHours)}`);
  assert.equal(resetLine(te, iso(2 * HOUR), NOW), `resets in 2h · ${clock(twoHours)}`);
  assert.equal(resetLine(t, iso(2 * HOUR), NOW, "vi"), `đặt lại sau ${formatDuration(2 * HOUR)} · ${clock(twoHours, "vi")}`);

  // +2 d: thứ trong tuần (trong sáu ngày).
  const twoDays = NOW + 2 * DAY;
  assert.equal(resetLine(te, iso(2 * DAY), NOW), `resets in ${formatDuration(2 * DAY)} · ${weekday(twoDays)} ${clock(twoDays)}`);

  // +8 d: thứ, ngày, đồng hồ.
  const eightDays = NOW + 8 * DAY;
  assert.equal(resetLine(te, iso(8 * DAY), NOW), `resets in ${formatDuration(8 * DAY)} · ${weekday(eightDays)}, ${date(eightDays)} ${clock(eightDays)}`);
  assert.equal(resetLine(t, iso(8 * DAY), NOW, "vi"), `đặt lại sau ${formatDuration(8 * DAY)} · ${weekday(eightDays, "vi")}, ${date(eightDays, "vi")} ${clock(eightDays, "vi")}`);
});

test("requestLine: lớp lỗi có từ riêng, nối mốc đặt lại khi có now, không nối khi thiếu now, giữ thứ tự cũ", () => {
  const resetAt = iso(2 * HOUR - 10_000);
  const failed = worker({}, { id: "r1", phase: "settled", outcome: "provider_error", errorClass: "usage_limit", resetAt });
  assert.equal(requestLine(te, failed), "Usage limit", "no now: the class word only, no clock");
  assert.equal(requestLine(t, failed), "Hết hạn mức sử dụng");
  const withNow = `Usage limit · resets in ${formatDuration(2 * HOUR - 10_000)} · ${clock(NOW + 2 * HOUR - 10_000)}`;
  assert.equal(requestLine(te, failed, null, NOW, "en"), withNow);
  assert.equal(requestLine(te, failed, null, NOW), withNow, "locale defaults to en");

  const strange = worker({}, { id: "r1", phase: "settled", outcome: "provider_error", errorClass: "some_new_class", resetAt });
  assert.equal(requestLine(te, strange, null, NOW, "en"), `Model error: some_new_class · resets in ${formatDuration(2 * HOUR - 10_000)} · ${clock(NOW + 2 * HOUR - 10_000)}`);
  assert.equal(requestLine(te, worker({}, { id: "r1", phase: "working", errorClass: "rate_limit" })), "Rate limit");

  // Thứ tự cũ: cờ cần chú ý > lớp lỗi > lỗi worker > kết quả > phase.
  const flagged = worker({ attention: "parent_gone" }, { id: "r1", phase: "settled", errorClass: "usage_limit", resetAt });
  assert.equal(requestLine(te, flagged, null, NOW), "Its parent pane is gone");
  const both = worker({ error: "pi exited 1" }, { id: "r1", phase: "settled", errorClass: "billing", resetAt });
  assert.equal(requestLine(te, both, null, NOW), `Billing · resets in ${formatDuration(2 * HOUR - 10_000)} · ${clock(NOW + 2 * HOUR - 10_000)}`, "class before worker error");
});
