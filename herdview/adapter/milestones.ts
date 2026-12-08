/*
 * `milestone.list` trong adapter (O9-5, D13): gộp hai nguồn của MÁY NÀY thành một chỉ mục mốc — không
 * qua Herdr, không qua mạng. Trả lời được cả khi herdr-core/TUI chết, đúng tiền lệ `release.*`.
 *
 *   • Agents — hỏi bản plugin `dev.herdgate.agents` đang bật (`subagents.milestoneIndex()`), đúng bản mà
 *     panel người vận hành chạy: plugin tự đếm từ report + registry của nó.
 *   • Phát hành — đọc kho `records/*.json` bằng `readReleaseStore()` sẵn có (`adapter/release-records.ts`,
 *     chỉ đọc: stat + `O_NOFOLLOW`, ≤ 256 KiB, ≤ 200 file), rồi `milestonesOfRelease()` dựng mốc thuần.
 *
 * Toàn bộ luật gộp/sắp/lọc/cắt trang nằm trong `src/lib/protocol/milestones.ts` (thuần, test riêng);
 * file này chỉ là chỗ nối: đọc nguồn, gắn `hostId`, trả trang. `at` chỉ là giờ ai đó đã ghi — không có
 * `Date.now()` nào trong đường này, kể cả ở `asOf` (đó là mốc của dữ liệu, không phải của đồng hồ).
 *
 * Nguồn Agents chết (Herdr không có socket, plugin chưa cài, bundle cũ) KHÔNG làm hỏng cả trang: dòng
 * phát hành vẫn trả, `source.agents` về 0, và lý do đi vào `log` — còn thiếu hàm `milestoneIndex` ở bundle
 * cũ thì `subagents_unavailable` đi lên, để màn nói đúng "cần cài bản mới" thay vì "máy này không có mốc".
 *
 * O9-6a thêm `metric.series` vào CÙNG đường này: cùng hai nguồn, cùng `hostId`, cùng `asOf`, một lần gom
 * nguồn cho mỗi lời gọi (không cache — chỉ mục là cảnh của nguồn, và chuỗi cũng vậy); khác nhau chỉ ở câu
 * hỏi cuối: `milestone.list` cắt trang, `metric.series` đếm theo ngày. Đếm trên chính các dòng đã gộp, nên
 * hai câu trả lời của một lần gom không thể lệch nhau về chuyện dòng nào tồn tại.
 */
import { existsSync, readFileSync } from "node:fs";
import { hostname } from "node:os";
import {
  hostIdOf, mergeMilestones, pageMilestones, parseMilestoneCall, type MilestoneCall, type MilestoneListResult,
} from "../src/lib/protocol/milestones.ts";
import { isSeriesMethod, parseSeriesCall, seriesOf, type SeriesCall, type SeriesResult } from "../src/lib/protocol/series.ts";
import { readReleaseStore, type ReleaseStoreOptions } from "./release-records.ts";
import { AdapterError } from "./types.ts";

/** Nguồn Agents mà adapter cần — đúng phần của `createSubagents()` (test thay được). */
export interface MilestoneAgentIndex {
  milestoneIndex(): Promise<unknown>;
}

export interface MilestonesOptions {
  /** Nguồn Agents (bản plugin đang bật). `null` khi backend không có socket Herdr → nguồn rỗng. */
  agents: MilestoneAgentIndex | null;
  /** Tùy chọn kho phát hành (`readReleaseStore`): thư mục ghi đè, home, nền tảng. */
  release?: ReleaseStoreOptions;
  /** `HERDGATE_HOST_ID` (test/fleet). Giống thô không rời host — xem `hostIdSource`. */
  env?: NodeJS.ProcessEnv;
  /** Đọc `/etc/machine-id`; test thay được. `null` = không có. */
  machineId?: () => string | null;
  /** `os.hostname()`; test thay được. */
  hostName?: () => string;
  /** Đồng hồ cho `asOf` — chỉ là mốc của lần đọc, không phải của một dòng mốc. */
  now?: () => number;
  log?: (line: string) => void;
}

/**
 * Giống `hostId` theo §5, đúng thứ tự: `HERDGATE_HOST_ID` → nội dung `/etc/machine-id` (cắt khoảng
 * trắng) → `os.hostname()`. Giống thô ở lại trong hàm này; chỉ 16 hex đi ra.
 */
export function hostIdSource(options: Pick<MilestonesOptions, "env" | "machineId" | "hostName"> = {}): string {
  const env = options.env ?? process.env;
  const fromEnv = env["HERDGATE_HOST_ID"];
  if (typeof fromEnv === "string" && fromEnv.trim() !== "") return fromEnv.trim();
  const machineId = options.machineId ?? (() => {
    try {
      // `/etc/machine-id` chỉ có trên Linux; máy khác rơi xuống hostname, và không ném vì thiếu file.
      return existsSync("/etc/machine-id") ? readFileSync("/etc/machine-id", "utf8") : null;
    } catch {
      return null;
    }
  });
  const id = machineId();
  if (typeof id === "string" && id.trim() !== "") return id.trim();
  return (options.hostName ?? hostname)();
}

export interface Milestones {
  call(method: string, params: unknown): Promise<MilestonesResult>;
}

/** Hai câu hỏi, một đường đọc: `milestone.list` cắt trang, `metric.series` đếm theo ngày (§1). */
export type MilestonesResult = MilestoneListResult | SeriesResult;

export function createMilestones(options: MilestonesOptions): Milestones {
  const log = options.log ?? (() => {});
  const now = options.now ?? (() => Date.now());
  const seed = hostIdSource(options);
  const hostId = hostIdOf(seed);
  // Một máy không có giống nào (không env, không machine-id, hostname rỗng) không được gán bừa một cái
  // tên: thiếu `hostId` là lỗi cấu hình, nói ra, không bịa 16 hex.
  if (hostId === null) throw new AdapterError("milestones_unavailable", "This host has no stable id: set HERDGATE_HOST_ID");

  /**
   * Đọc nguồn Agents. Nguồn chết thì trang vẫn trả (dòng phát hành còn nguyên) và lý do vào `log` —
   * trừ `subagents_unavailable` của bundle cũ, câu đó phải tới màn.
   */
  async function agentsSource(): Promise<{ rows: unknown; source: unknown }> {
    if (options.agents === null) return { rows: [], source: { workers: 0, reports: 0, skipped: 0 } };
    try {
      const raw: unknown = await options.agents.milestoneIndex();
      return isRecord(raw) ? { rows: raw["rows"], source: raw["source"] } : { rows: [], source: {} };
    } catch (error) {
      if (error instanceof AdapterError && error.code === "subagents_unavailable" && /milestone index/.test(error.message)) throw error;
      log(`milestones agents: ${error instanceof Error ? error.message : String(error)}`);
      return { rows: [], source: { workers: 0, reports: 0, skipped: 0 } };
    }
  }

  return {
    async call(method: string, params: unknown): Promise<MilestonesResult> {
      // Một đồng hồ cho cả lời gọi: `to ≤ hôm nay` và `asOf` phải cùng một `now`, nếu không một lời gọi
      // đúng lúc nửa đêm có thể được kiểm bằng hôm nay rồi trả lời bằng ngày mai.
      const at = now();
      let call: MilestoneCall | null = null;
      let series: SeriesCall | null = null;
      try {
        // Hai hình dạng tham số, kiểm trước khi chạm nguồn: cái nào cũng sai dạng → `invalid`.
        if (isSeriesMethod(method)) series = parseSeriesCall(method, params, at);
        else call = parseMilestoneCall(method, params);
      } catch (error) {
        // Tham số sai dạng → `invalid` như `release.*`, không kẹp im lặng.
        if ((error as { code?: unknown }).code === "invalid_params") return { ok: false, error: "invalid" };
        log(`milestones ${method}: ${error instanceof Error ? error.message : String(error)}`);
        return { ok: false, error: "invalid" };
      }
      // Một lần gom nguồn cho mỗi lời gọi: `source` của chuỗi là của chính các dòng đã đếm, nên hai câu
      // trả lời không thể nói khác nhau về chuyện nguồn còn dòng nào. Không cache (§1).
      const agents = await agentsSource();
      let store: { records: { record: unknown }[]; skipped: number; missing: boolean };
      try {
        // Chỉ đọc. Mỗi lần gọi đọc lại: chỉ mục là CẢNH của nguồn, không phải ảnh chụp cũ (§7).
        // `options.env` là env của cả adapter này (hostId + kho): một lần gọi, một môi trường.
        store = readReleaseStore({ env: options.env, ...(options.release ?? {}) });
      } catch (error) {
        log(`milestones release: ${error instanceof Error ? error.message : String(error)}`);
        store = { records: [], skipped: 0, missing: true };
      }
      const merged = mergeMilestones({
        agents: { rows: agents.rows, source: agents.source },
        releases: store.records.map((entry) => entry.record) as never,
        hostId,
        releaseSkipped: store.skipped,
        releaseMissing: store.missing ? 1 : 0,
      });
      if (series !== null) return seriesOf(merged.rows, series, at, { hostId, source: merged.source });
      const page = pageMilestones(merged.rows, call as MilestoneCall);
      return { ok: true, rows: page.rows, nextCursor: page.nextCursor, asOf: new Date(at).toISOString(), source: merged.source };
    },
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
