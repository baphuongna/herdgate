/*
 * usage-quota 04: the Usage tab's view-model — groups in the fixed agent order, two bars at most, every status in
 * one sentence (EN and VI), reset words that move with `now`, host choices. Real `translate`, no DOM, no clock read.
 */
import { test } from "node:test";
import type { MessageKey } from "../src/lib/i18n.ts";
import { loadLang, translate } from "../src/lib/i18n.ts";
import { BARS_AT_MOST, hostChoices, quotaView, statusView, windowView } from "../src/ui/usage/quota-view.ts";
import type { QuotaAccount } from "../src/lib/protocol/quota.ts";
import assert from "node:assert/strict";

type Vars = Record<string, string | number> | undefined;
const t = (key: MessageKey, vars?: Vars) => translate("en", key, vars);
const tv = (key: MessageKey, vars?: Vars) => translate("vi", key, vars);

const NOW = Date.UTC(2026, 11, 16, 4, 0, 0);
const MINUTE = 60_000;
const window = (id: string, label: string, usedPct: number | null, resetsAt: number | null) => ({ id, label, usedPct, resetsAt, windowSeconds: null });
const account = (over: Partial<QuotaAccount> & Pick<QuotaAccount, "source" | "agent" | "account">): QuotaAccount => ({
  plan: null, windows: [], status: "ok", why: null, retryAt: null, live: false, serving: false, ...over,
});
const CLAUDE = account({ source: "claude", agent: "claude", account: "bom***@mail", plan: "pro", live: true, windows: [window("five_hour", "5h", 80.8, NOW + 2 * 3_600_000), window("seven_day", "wk", 21, NOW + 2 * 86_400_000), window("month", "mo", 10, null)] });
const CODEX = account({ source: "codex", agent: "codex", account: "plus***@mail", status: "rate-limited", retryAt: NOW + 25 * MINUTE });
const ZAI = account({ source: "pi:zai", agent: "pi", account: "zai · bom", windows: [window("time", "time", 4, null), window("tokens", "tok", 5, null)] });
const CHIASE = account({ source: "pi:chiase", agent: "pi", account: "chiase", status: "unknown-source", why: "no quota api" });
const AGY = account({ source: "antigravity", agent: "agy", account: "bom", status: "no-credential" });
const document = (accounts: QuotaAccount[]) => ({ host: "lab", herdgate: "0.19.0", readAt: NOW - 2 * MINUTE, accounts });
/** The clock words depend on the process's zone; the test reads them the way the view does. */
const clock = (at: number, locale: string) => new Intl.DateTimeFormat(locale, { minute: "2-digit", hour: "numeric" }).format(new Date(at));
const vietnamese = async () => assert.equal(await loadLang("vi"), true, "VI loaded");

test("accounts are grouped by agent in the fixed order — claude, codex, pi, agy, then others by name — keeping the machine's order inside a group", () => {
  const view = quotaView(t, document([AGY, CHIASE, ZAI, CODEX, CLAUDE, account({ source: "other", agent: "zeta", account: "z" }), account({ source: "other", agent: "alpha", account: "a" })]), NOW, "en");
  assert.deepEqual(view.groups.map((group) => group.agent), ["claude", "codex", "pi", "agy", "alpha", "zeta"]);
  assert.deepEqual(view.groups[2].accounts.map((item) => item.source), ["pi:chiase", "pi:zai"], "the document's order inside pi");
  assert.equal(view.groups[0].word, "Claude");
  assert.equal(view.groups[3].word, "Antigravity");
  assert.equal(view.groups[4].word, "alpha", "an agent without a word keeps its name");
});

test("the title names the account it was read from; two bars at most, the rest are lines", () => {
  const [claude] = quotaView(t, document([CLAUDE]), NOW, "en").groups[0].accounts;
  assert.equal(claude.title, "Claude · pro · bom***@mail");
  assert.equal(claude.live, true);
  assert.equal(BARS_AT_MOST, 2);
  assert.deepEqual(claude.bars.map((item) => item.id), ["five_hour", "seven_day"]);
  assert.deepEqual(claude.lines.map((item) => item.id), ["month"]);
  assert.deepEqual(claude.bars[0], { id: "five_hour", label: "5h", percent: "81%", reset: `resets in 2h · ${clock(NOW + 2 * 3_600_000, "en")}`, tone: "warn", widthPct: 80.8 }, "80.8 % is warn (the kit's 0.8 step); the fill keeps its decimals; the label rounds");
  assert.equal(windowView(t, window("five_hour", "5h", 100, null), NOW, "en").tone, "limit");
  assert.equal(claude.bars[1].tone, "ok");
  const noPlan = quotaView(t, document([account({ source: "claude", agent: "claude", account: "bom" })]), NOW, "en").groups[0].accounts[0];
  assert.equal(noPlan.title, "Claude · bom", "no plan word, no empty part");
});

test("every status is one sentence: ok says nothing, no login, no read yet (+ why), rate limited with and without a time, error with and without a why", async () => {
  await vietnamese();
  assert.equal(statusView(t, CLAUDE, "en").line, null);
  assert.equal(statusView(t, AGY, "en").line, "No Antigravity login on this machine.");
  assert.equal(statusView(tv, AGY, "vi").line, "Chưa đăng nhập Antigravity trên máy này.");
  assert.equal(statusView(t, CHIASE, "en").line, "chiase has no quota read yet — no quota api");
  assert.equal(statusView(t, CODEX, "en").line, `Rate limited by OpenAI · retries ${clock(CODEX.retryAt!, "en")}`);
  assert.equal(statusView(tv, CODEX, "vi").line, `Bị OpenAI giới hạn tốc độ · thử lại lúc ${clock(CODEX.retryAt!, "vi")}`);
  assert.equal(statusView(t, account({ source: "codex", agent: "codex", account: "x", status: "rate-limited" }), "en").line, "Rate limited by OpenAI");
  assert.equal(statusView(t, account({ source: "pi:cliproxy", agent: "pi", account: "x", status: "error", why: "http 502" }), "en").line, "Not read: http 502");
  assert.equal(statusView(t, account({ source: "pi:cliproxy", agent: "pi", account: "x", status: "error" }), "en").line, "Not read.");
  assert.equal(statusView(t, account({ source: "pi:zai", agent: "pi", account: "x", status: "unknown-source" }), "en").line, "z.ai has no quota read yet");
});

test("the reset words move with now: resets in … → resetting now → reset time passed; an unknown percent says so and draws no fill", () => {
  const at = NOW + 20_000;
  const before = windowView(t, window("five_hour", "5h", 68, at), NOW, "en");
  const during = windowView(t, window("five_hour", "5h", 68, at), at, "en");
  const after = windowView(t, window("five_hour", "5h", 68, at), at + 2 * MINUTE, "en");
  assert.equal(before.reset, `resets in 20s · ${clock(at, "en")}`);
  assert.equal(during.reset, "resetting now");
  assert.equal(after.reset, "reset time passed");
  assert.equal(before.percent, "68%");
  const unknown = windowView(t, window("five_hour", "5h", null, null), NOW, "en");
  assert.equal(unknown.percent, null);
  assert.equal(unknown.reset, null);
  assert.equal(unknown.widthPct, null);
  assert.equal(unknown.tone, "ok");
});

test("the read line says how long ago; host choices name every host as the Explorer does", () => {
  assert.equal(quotaView(t, document([]), NOW, "en").readAgo, "2 min ago");
  assert.deepEqual(quotaView(t, document([]), NOW, "en").groups, []);
  const hosts = [
    { id: "cloud:g:d", kind: "cloud" as const, name: "", address: "gate.example:443" },
    { id: "local", kind: "local" as const, name: "", address: "lab" },
    { id: "x", kind: "cloud" as const, name: "Lab box", address: "g" },
  ];
  assert.deepEqual(hostChoices(hosts, "Local host"), [
    { id: "cloud:g:d", label: "gate.example:443" },
    { id: "local", label: "Local host · lab" },
    { id: "x", label: "Lab box" },
  ]);
});
