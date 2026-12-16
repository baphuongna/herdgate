/*
 * Số của một lượt dùng (src/lib/client/usage-format.ts, 03-spec §2) — thuần, không DOM. Mỗi luật một test
 * với đúng các mốc biên của ticket 01: token 999 / 1 000 / 1 050 / 999 960 / 1 234 567 / 1 000 000 000;
 * tiền 0 / 0.0099 / 0.01 / 1.5 / 12.345; tone 0.79 / 0.8 / 0.99 / 1.0; thời lượng 12 000 / 90 000 /
 * 3 840 000 / 90 061 000; ago 59 000 / 60 000 / 3 600 000 / 86 400 000; phần cache null/0.
 */
import { describe, test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { cacheShare, contextTone, formatAgo, formatCost, formatDuration, formatPercent, formatTokens } from "../src/lib/client/usage-format.ts";
import { loadLang, translate, type MessageKey } from "../src/lib/i18n.ts";

await loadLang("vi");

const vi = (key: MessageKey, vars?: Record<string, string | number>) => translate("vi", key, vars);
const en = (key: MessageKey, vars?: Record<string, string | number>) => translate("en", key, vars);

describe("formatTokens — đơn vị chọn từ số đã in, đúng một chữ số thập phân", () => {
  test("dưới 1 000 là số nguyên có nhóm; từ 1 000 là k/M/B", () => {
    assert.equal(formatTokens(999), "999");
    assert.equal(formatTokens(1_000), "1.0k");
    assert.equal(formatTokens(1_050), "1.1k");
    assert.equal(formatTokens(12_345), "12.3k");
    assert.equal(formatTokens(999_960), "1.0M", "999 960 in ra 1.0M, không phải 1000.0k");
    assert.equal(formatTokens(1_234_567), "1.2M");
    assert.equal(formatTokens(1_000_000_000), "1.0B");
    assert.equal(formatTokens(0), "0");
  });

  test("locale của người gọi, en khi bỏ trống", () => {
    assert.equal(formatTokens(1_000, "vi"), "1,0k");
    assert.equal(formatTokens(12_345, "vi"), "12,3k");
    assert.equal(formatTokens(999, "vi"), "999");
    assert.equal(formatTokens(1_000), formatTokens(1_000, "en"));
  });
});

describe("formatCost — không ký hiệu tiền, 4 chữ số dưới 0.01, 2 từ đó, 0 là 0", () => {
  test("các mốc biên", () => {
    assert.equal(formatCost(0), "0");
    assert.equal(formatCost(0.0099), "0.0099");
    assert.equal(formatCost(0.004), "0.0040", "bốn chữ số cố định, không bỏ số 0 cuối");
    assert.equal(formatCost(0.01), "0.01");
    assert.equal(formatCost(1.5), "1.50");
    assert.equal(formatCost(12.345), "12.35");
  });

  test("không có ký hiệu tiền ở bất kỳ mốc nào; locale đổi dấu thập phân", () => {
    for (const value of [0, 0.0099, 0.01, 1.5, 12.345]) assert.equal(/[$€£¥]/.test(formatCost(value)), false, String(value));
    assert.equal(formatCost(0.0246, "vi"), "0,02");
  });
});

describe("formatPercent — qua Intl, 0 chữ số thập phân", () => {
  test("tỉ lệ thành phần trăm", () => {
    assert.equal(formatPercent(0.271), "27%");
    assert.equal(formatPercent(1), "100%");
    assert.equal(formatPercent(0), "0%");
    assert.equal(formatPercent(0.7), "70%");
    assert.equal(formatPercent(0.004), "0%", "dưới nửa phần trăm làm tròn về 0%");
    assert.equal(formatPercent(20 / 270), "7%");
    assert.equal(formatPercent(0.271, "vi"), "27%");
  });
});

describe("formatDuration — hai đơn vị lớn nhất khác 0, làm tròn xuống", () => {
  test("các mốc biên của ticket", () => {
    assert.equal(formatDuration(12_000), "12s");
    assert.equal(formatDuration(90_000), "1m 30s");
    assert.equal(formatDuration(3_840_000), "1h 04m");
    assert.equal(formatDuration(90_061_000), "25h 01m", "ba đơn vị khác 0 → chỉ lấy hai đơn vị lớn nhất");
  });

  test("dưới một phút chỉ có giây; làm tròn xuống; đơn vị thứ hai đệm 0; 0 và âm là 0s", () => {
    assert.equal(formatDuration(59_999), "59s");
    assert.equal(formatDuration(61_000), "1m 01s");
    assert.equal(formatDuration(3_600_000), "1h");
    assert.equal(formatDuration(0), "0s");
    assert.equal(formatDuration(-5_000), "0s");
    assert.equal(formatDuration(Number.NaN), "0s");
  });
});

describe("formatAgo — vừa xong / N phút / N giờ / N ngày, qua t", () => {
  test("các mốc biên 59 000 / 60 000 / 3 600 000 / 86 400 000", () => {
    assert.equal(formatAgo(59_000, en), "just now");
    assert.equal(formatAgo(60_000, en), "1 min ago");
    assert.equal(formatAgo(3_600_000, en), "1 h ago");
    assert.equal(formatAgo(86_400_000, en), "1 d ago");
    assert.equal(formatAgo(59_000, vi), "vừa xong");
    assert.equal(formatAgo(60_000, vi), "1 phút trước");
    assert.equal(formatAgo(3_600_000, vi), "1 giờ trước");
    assert.equal(formatAgo(86_400_000, vi), "1 ngày trước");
  });

  test("làm tròn xuống và mốc âm là vừa xong", () => {
    assert.equal(formatAgo(90_000, en), "1 min ago");
    assert.equal(formatAgo(3_599_999, en), "59 min ago");
    assert.equal(formatAgo(3_600_001, en), "1 h ago");
    assert.equal(formatAgo(86_400_000 * 2 + 5_000, en), "2 d ago");
    assert.equal(formatAgo(-5_000, en), "just now");
  });
});

describe("contextTone — ngưỡng của kit", () => {
  test("0.79 ok · 0.8 warn · 0.99 warn · 1.0 limit", () => {
    assert.equal(contextTone(0.79), "ok");
    assert.equal(contextTone(0.8), "warn");
    assert.equal(contextTone(0.99), "warn");
    assert.equal(contextTone(1.0), "limit");
    assert.equal(contextTone(0), "ok");
    assert.equal(contextTone(1.25), "limit");
  });
});

describe("cacheShare — cacheRead / (input + cacheRead), null khi thiếu hoặc tổng 0", () => {
  test("một trong hai null → null; tổng 0 → null; có số thì chia", () => {
    assert.equal(cacheShare(null, 100), null);
    assert.equal(cacheShare(20, null), null);
    assert.equal(cacheShare(null, null), null);
    assert.equal(cacheShare(0, 0), null);
    assert.equal(cacheShare(20, 100), 100 / 120);
    assert.equal(cacheShare(20, 0), 0, "0 đọc cache là 0 đo được, không phải không biết");
    assert.equal(cacheShare(0, 20), 1);
  });
});

test("module không đọc đồng hồ: không có Date.now hay new Date() trong nguồn", () => {
  const source = readFileSync(new URL("../src/lib/client/usage-format.ts", import.meta.url), "utf8");
  assert.equal(/Date\.now|new Date\(\)/.test(source), false);
});
