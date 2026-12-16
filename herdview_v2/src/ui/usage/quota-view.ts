/*
 * View-model của tab Usage (usage-quota 04, 02-spec §3-4): nhóm tài khoản theo agent theo thứ tự cố định (claude,
 * codex, pi, agy, rồi các agent khác theo tên), mỗi tài khoản một khối — tiêu đề gọi đúng tài khoản đã đọc (S4:
 * "Claude · Pro · bom***@…"), tối đa hai thanh (S7), các cửa sổ còn lại là dòng chữ, mỗi trạng thái một câu (S9),
 * chữ đặt lại của `resetLine` (S8). Thuần: `now` và chữ qua `t`/`locale` của người gọi; không React, không đồng hồ.
 * Phần trăm qua `formatPercent`, giọng qua `contextTone` (cùng ngưỡng với khối Usage của Evidence).
 * Test: test/quota-view.test.ts.
 */
import { hostLabelOf } from "@/lib/client/hosts";
import { resetLine } from "@/lib/client/reset-words";
import { contextTone, formatAgo, formatPercent, type ContextTone, type Translate } from "@/lib/client/usage-format";
import type { MessageKey } from "@/lib/i18n";
import type { HostQuota, QuotaAccount, QuotaWindow } from "@/lib/protocol/quota";

const AGENT_ORDER = ["claude", "codex", "pi", "agy"];
/** S7: hai thanh cho hai cửa sổ tóm tắt; cửa sổ thứ ba trở đi là dòng chữ. */
export const BARS_AT_MOST = 2;

export interface WindowView {
  readonly id: string;
  /** Ký hiệu của cửa sổ ("5h", "wk") — giữ nguyên ở mọi ngôn ngữ. */
  readonly label: string;
  readonly percent: string | null;
  readonly reset: string | null;
  readonly tone: ContextTone;
  /** 0..100, làm tròn hai chữ số; null khi không biết. */
  readonly widthPct: number | null;
}

export interface StatusView {
  readonly kind: QuotaAccount["status"];
  /** Một câu (S9); null khi `ok`. */
  readonly line: string | null;
}

export interface AccountView {
  readonly key: string;
  readonly source: string;
  readonly agent: string;
  readonly word: string;
  /** "Claude · Pro · bom***@…" — tên tài khoản đã đọc. */
  readonly title: string;
  readonly live: boolean;
  readonly bars: readonly WindowView[];
  readonly lines: readonly WindowView[];
  readonly status: StatusView;
}

export interface GroupView {
  readonly agent: string;
  readonly word: string;
  readonly accounts: readonly AccountView[];
}

export interface QuotaView {
  readonly groups: readonly GroupView[];
  readonly readAgo: string;
}

export interface HostChoice {
  readonly id: string;
  readonly label: string;
}

const word = (t: Translate, key: MessageKey, fallback: string): string => {
  const said = t(key);
  return said === key ? fallback : said;
};

/** Tên agent đã biết có từ riêng; agent lạ giữ nguyên tên. */
export const agentWord = (t: Translate, agent: string): string =>
  word(t, `ux.quota.agent.${agent}` as MessageKey, agent);

/** Nhà cung cấp đứng sau một nguồn "pi:zai" → "zai"; tên đã biết có từ riêng. */
export const providerOf = (source: string): string => source.slice(source.indexOf(":") + 1);
export const providerWord = (t: Translate, source: string): string =>
  word(t, `ux.quota.source.${providerOf(source)}` as MessageKey, providerOf(source));

const clockOf = (at: number | null, locale: string): string | null =>
  at === null ? null : new Intl.DateTimeFormat(locale, { minute: "2-digit", hour: "numeric" }).format(new Date(at));

/** S9: mỗi trạng thái một câu; `ok` không nói gì. */
export function statusView(t: Translate, account: QuotaAccount, locale: string): StatusView {
  const source = providerWord(t, account.source);
  switch (account.status) {
    case "ok":
      return { kind: "ok", line: null };
    case "no-credential":
      return { kind: account.status, line: t("ux.quota.status.noCredential", { agent: agentWord(t, account.agent) }) };
    case "unknown-source": {
      const head = t("ux.quota.status.unknownSource", { source });
      return { kind: account.status, line: account.why ? `${head} — ${account.why}` : head };
    }
    case "rate-limited": {
      const at = clockOf(account.retryAt, locale);
      return {
        kind: account.status,
        line: at === null ? t("ux.quota.status.rateLimitedNoTime", { source }) : t("ux.quota.status.rateLimited", { source, at }),
      };
    }
    case "error":
      return { kind: account.status, line: account.why ? t("ux.quota.status.error", { why: account.why }) : t("ux.quota.status.errorNoWhy") };
  }
}

export function windowView(t: Translate, window: QuotaWindow, now: number, locale: string): WindowView {
  const ratio = window.usedPct === null ? null : Math.min(1, Math.max(0, window.usedPct / 100));
  return {
    id: window.id,
    label: window.label,
    percent: ratio === null ? null : formatPercent(ratio, locale),
    reset: resetLine(t, window.resetsAt === null ? null : new Date(window.resetsAt).toISOString(), now, locale),
    tone: ratio === null ? "ok" : contextTone(ratio),
    widthPct: ratio === null ? null : Math.round(ratio * 10_000) / 100,
  };
}

function accountView(t: Translate, account: QuotaAccount, now: number, locale: string): AccountView {
  const windows = account.windows.map((window) => windowView(t, window, now, locale));
  const word = agentWord(t, account.agent);
  return {
    key: `${account.agent}:${account.source}`,
    source: account.source,
    agent: account.agent,
    word,
    title: [word, account.plan ?? "", account.account].filter((part) => part !== "").join(" · "),
    live: account.live,
    bars: windows.slice(0, BARS_AT_MOST),
    lines: windows.slice(BARS_AT_MOST),
    status: statusView(t, account, locale),
  };
}

/** §3: nhóm theo agent, agent đã biết trước theo thứ tự cố định, rồi agent khác theo tên; trong nhóm giữ thứ tự tài
 *  số của máy (agent đang chạy trước, nhà cung cấp đang phục vụ trước). */
export function quotaView(t: Translate, quota: HostQuota, now: number, locale: string): QuotaView {
  const agents = [...new Set(quota.accounts.map((account) => account.agent))].sort((a, b) => {
    const ia = AGENT_ORDER.indexOf(a);
    const ib = AGENT_ORDER.indexOf(b);
    return (ia < 0 ? AGENT_ORDER.length : ia) - (ib < 0 ? AGENT_ORDER.length : ib) || a.localeCompare(b);
  });
  return {
    groups: agents.map((agent) => ({
      agent,
      word: agentWord(t, agent),
      accounts: quota.accounts.filter((account) => account.agent === agent).map((account) => accountView(t, account, now, locale)),
    })),
    readAgo: formatAgo(now - quota.readAt, t),
  };
}

/** Những máy có thể đọc: mọi máy của fleet theo thứ tự của nó; chữ như Explorer gọi (`hostLabelOf`). */
export function hostChoices(hosts: readonly { id: string; kind: "local" | "cloud"; name: string; address: string }[], localWord: string): HostChoice[] {
  return hosts.map((host) => ({ id: host.id, label: hostLabelOf(host, localWord) }));
}
