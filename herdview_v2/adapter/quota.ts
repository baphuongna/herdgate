/*
 * `quota` (protocol/quota.ts): tài khoản quota của provider trên MÁY NÀY, đọc bằng đúng một lệnh của
 * CLI — `herdgate usage` (plugin/server/quota.mjs) — gọi hàm đọc trực tiếp từ repo này (không spawn),
 * dưới timeout, nhớ 60 giây mỗi máy. Máy khác: chưa đọc từ đây (S6 cần `herdgate` trên máy đó) → ném
 * AdapterError("quota_unavailable") và câu chữ nói vậy. Không bao giờ ném số; lỗi thành câu.
 */
import { fileURLToPath, pathToFileURL } from "node:url";
import { AdapterError } from "./types.ts";
import { hostname as osHostname } from "node:os";
import { QUOTA_METHOD, toHostQuota, type HostQuota } from "../src/lib/protocol/quota.ts";

type ReadHostQuota = (options: { herdgate: string }) => Promise<unknown>;
export interface Quota {
  call(params: Record<string, unknown>): Promise<HostQuota>;
}
export interface QuotaOptions {
  /** Thay cách nạp `plugin/server/quota.mjs` (test). */
  load?: () => Promise<{ readHostQuota: ReadHostQuota }>;
  /** Timeout của cả lần đọc; mặc định 30 giây (3 provider × 8 giây + snapshot 4 giây). */
  timeoutMs?: number;
  /** Thời gian nhớ mỗi máy; mặc định 60 giây (S11). */
  cacheMs?: number;
  now?: () => number;
  hostname?: string;
  herdgate?: string;
}

const UNAVAILABLE = "quota_unavailable";
/** The browser names this machine "local" (`LOCAL_HOST`, src/lib/client/hosts.ts); the document names it by hostname. */
const LOCAL_HOST = "local";
const fail = (message: string): AdapterError => new AdapterError(UNAVAILABLE, message);

/**
 * Nạp mặc định: `plugin/server/quota.mjs` của repo này, ở chỗ đầu tiên trong hai nơi nó có thể đứng — cạnh
 * `herdview_v2/` trong một checkout, rồi bốn cấp lên trong gói npm, nơi server được dịch vào
 * `dist/view-v2/herdview_v2/adapter/` (tsconfig.view.json). Bản herdgate cũ không có file → lỗi câu chữ.
 */
const QUOTA_MODULE_PATHS: readonly string[] = ["../../plugin/server/quota.mjs", "../../../../plugin/server/quota.mjs"];
export const loadQuotaModule: NonNullable<QuotaOptions["load"]> = async () => {
  for (const relative of QUOTA_MODULE_PATHS) {
    try {
      // fileURLToPath, not URL.pathname: a user name with a space or an accent must not arrive percent-encoded.
    return (await import(pathToFileURL(fileURLToPath(new URL(relative, import.meta.url))).href)) as { readHostQuota: ReadHostQuota };
    } catch {
      // The next place; none of them loading is the herdgate too old to read usage.
    }
  }
  throw fail("The installed herdgate has no usage read yet (plugin/server/quota.mjs): update herdgate");
};

export function createQuota(options: QuotaOptions = {}): Quota {
  const timeoutMs = options.timeoutMs ?? 30_000;
  const cacheMs = options.cacheMs ?? 60_000;
  const now = options.now ?? (() => Date.now());
  const here = options.hostname ?? osHostname();
  const cache = new Map<string, { at: number; quota: HostQuota }>();
  let loader: Promise<{ readHostQuota: ReadHostQuota }> | null = null;
  const module = () => (loader ??= (options.load ?? loadQuotaModule)());

  return {
    async call(params) {
      const asked = typeof params["host"] === "string" && params["host"] !== "" ? params["host"] : "";
      const host = asked === LOCAL_HOST ? here : asked === "" ? here : asked;
      const force = params["force"] === true;
      if (host !== here) throw fail(`The quota of ${host} is read on that machine, not from here: update herdgate there first`);
      const cached = cache.get(host);
      if (!force && cached && now() - cached.at < cacheMs) return cached.quota;
      let read: ReadHostQuota;
      try {
        read = (await module()).readHostQuota;
      } catch (error) {
        throw error instanceof AdapterError ? error : fail("The installed herdgate has no usage read yet (plugin/server/quota.mjs): update herdgate");
      }
      let timer: NodeJS.Timeout | undefined;
      try {
        const tooLate = () => fail(`The usage read on ${host} did not answer in ${Math.round(timeoutMs / 1000)} s`);
        const late = new Promise<never>((_ok, no) => {
          timer = setTimeout(() => no(tooLate()), timeoutMs);
        });
        const reason = (error: unknown): string => {
          const said = String((error as { message?: unknown } | null)?.message ?? "");
          return said || "unknown reason";
        };
        const raw = await Promise.race([
          read({ herdgate: options.herdgate ?? "" }).catch((error: unknown) => {
            throw error instanceof AdapterError ? error : fail(`The usage read on ${host} failed: ${reason(error)}`);
          }),
          late,
        ]);
        const quota = toHostQuota(raw);
        if (!quota) throw fail("The installed herdgate's usage read answered an unknown shape");
        cache.set(host, { at: now(), quota });
        return quota;
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
  };
}

export { QUOTA_METHOD };
