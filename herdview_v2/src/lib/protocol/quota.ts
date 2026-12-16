/*
 * HostQuota trên dây (02-spec §2 của usage-quota): tài khoản quota của từng provider đứng sau agent
 * trên MÁY NÀY — Claude, Codex, Pi → z.ai — mỗi cửa sổ (5 giờ, tuần, gói token) là phần trăm đã dùng
 * và lúc reset; hoặc một trạng thái nói vì sao không đọc được. Nguồn: `herdgate usage --json`
 * (plugin/server/quota.mjs) qua adapter/quota.ts. Thiết bị đọc lại câu trả lời theo kiểu ở đây.
 *
 * Không phải usage của worker (learn-usage, đã gỡ theo Q3): đây là quota của provider, theo máy.
 */
/** Trạng thái của một tài khoản; `why` là mã để UI nói thành câu. */
export type QuotaStatus = "ok" | "no-credential" | "unknown-source" | "rate-limited" | "error";
export interface QuotaWindow {
  id: string;
  label: string;
  usedPct: number | null;
  resetsAt: number | null;
  windowSeconds: number | null;
}
export interface QuotaAccount {
  source: string;
  agent: string;
  account: string;
  plan: string | null;
  windows: QuotaWindow[];
  status: QuotaStatus;
  why: string | null;
  retryAt: number | null;
  live: boolean;
  serving: boolean;
}
export interface HostQuota {
  host: string;
  herdgate: string;
  readAt: number;
  accounts: QuotaAccount[];
}

/** Method của backend `tui`, họ `usage` (health đếm họ theo phần trước dấu chấm); adapter tự đọc trên máy này, không qua socket Herdr. */
export const QUOTA_METHOD = "usage.quota";

const STATUSES: readonly QuotaStatus[] = ["ok", "no-credential", "unknown-source", "rate-limited", "error"];

type Row = Record<string, unknown>;
const record = (value: unknown): Row | null => (value?.constructor === Object ? (value as Row) : null);
const num = (value: unknown): number | null => (Number.isFinite(value) ? (value as number) : null);
const text = (value: unknown, max: number): string | null => (typeof value === "string" && value ? value.slice(0, max) : null);

function toWindow(raw: unknown): QuotaWindow | null {
  const row = record(raw);
  if (row === null) return null;
  const id = text(row["id"], 40);
  if (id === null) return null;
  return {
    id,
    label: text(row["label"], 40) ?? id,
    usedPct: num(row["usedPct"]),
    resetsAt: num(row["resetsAt"]),
    windowSeconds: num(row["windowSeconds"]),
  };
}

function toAccount(raw: unknown): QuotaAccount | null {
  const row = record(raw);
  if (!row) return null;
  const source = text(row["source"], 60);
  const agent = text(row["agent"], 40);
  if (!source || !agent) return null;
  const status = STATUSES.includes(row["status"] as QuotaStatus) ? (row["status"] as QuotaStatus) : "error";
  const windows = Array.isArray(row["windows"]) ? row["windows"].map(toWindow).filter((w): w is QuotaWindow => w !== null) : [];
  return {
    source,
    agent,
    account: text(row["account"], 120) ?? "",
    plan: text(row["plan"], 40),
    windows,
    status,
    why: status === "error" && !text(row["why"], 60) ? "unknown-status" : text(row["why"], 60),
    retryAt: num(row["retryAt"]),
    live: row["live"] === true,
    serving: row["serving"] === true,
  };
}

/**
 * Đọc lại tài liệu theo kiểu; `null` khi giá trị không phải tài khoản nào cả (bundle cũ, `undefined`,
 * không có `accounts`): người gọi nói đó là "chưa đọc được", không bịa tài khoản rỗng. Danh sách `secrets`
 * không bao giờ được chép qua.
 */
export function toHostQuota(raw: unknown): HostQuota | null {
  const row = record(raw);
  if (!row || !Array.isArray(row["accounts"])) return null;
  const accounts = row["accounts"].map(toAccount).filter((a): a is QuotaAccount => a !== null);
  if (accounts.length !== row["accounts"].length) return null;
  return {
    host: text(row["host"], 120) ?? "",
    herdgate: text(row["herdgate"], 40) ?? "",
    readAt: num(row["readAt"]) ?? 0,
    accounts,
  };
}
