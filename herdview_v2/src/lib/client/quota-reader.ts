/*
 * Bộ nhớ đọc quota theo máy (usage-quota S11): 60 giây một lần, một lần đọc đang chạy mỗi máy, `force` ép
 * đọc. Thuần, không React — hook use-quota.ts bọc nó.
 */
import type { HostQuota } from "../protocol/quota.ts";

export type QuotaRead = (host: string, force: boolean) => Promise<HostQuota>;

export interface QuotaReader {
  /** Tài liệu của máy, từ bộ nhớ khi còn tươi; ném khi chưa đọc được. */
  load(host: string, force?: boolean): Promise<HostQuota>;
}

export function createQuotaReader(read: QuotaRead, options: { now?: () => number; cacheMs?: number } = {}): QuotaReader {
  const now = options.now ?? (() => Date.now());
  const cacheMs = options.cacheMs ?? 60_000;
  const cache = new Map<string, { at: number; quota: HostQuota }>();
  const inFlight = new Map<string, Promise<HostQuota>>();
  return {
    load(host, force = false) {
      const cached = cache.get(host);
      if (!force && cached && now() - cached.at < cacheMs) return Promise.resolve(cached.quota);
      const running = inFlight.get(host);
      if (running) return running;
      const started = read(host, force)
        .then(quota => {
          cache.set(host, { at: now(), quota });
          return quota;
        })
        .finally(() => inFlight.delete(host));
      inFlight.set(host, started);
      return started;
    },
  };
}
