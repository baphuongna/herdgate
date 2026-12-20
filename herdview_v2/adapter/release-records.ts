/*
 * Kho bằng chứng phát hành trên MÁY NÀY, đọc cho Herdview (O9-4). Kho do `bin/release-proof.mjs` ghi
 * (§1–§2 của `O9-release-core.md`): mỗi release một file `<releaseId>.json`, 0600, trong
 * `$XDG_STATE_HOME|~/.local/state` + `/herdgate/release-proof/records/`.
 *
 * Chỉ ĐỌC: không tạo thư mục, không ghi, không sửa, không đổi mtime. Không gọi Herdr, không gọi mạng —
 * câu trả lời có cả khi herdr-core/TUI chết, đúng tiền lệ cách adapter đọc file ngay trên máy.
 *
 * Luật §3 của brief, mỗi luật một lý do có thật:
 *   • tên file phải khớp `rel_<7 hex>_<version>.json` VÀ `releaseId` trong file phải trùng tên — một file
 *     bị đổi tên không được kể dưới id khác;
 *   • mỗi file ≤ 256 KiB (trên đó là file lạ, không phải bản ghi của kho);
 *   • quét ≤ 200 file `*.json`; bản ghi hỏng/không phải schema v1 bị BỎ và đếm vào `skipped`;
 *   • `limit` 1..50 (mặc định 20), sắp `firstRecordedAt` giảm dần, `cursor` = `firstRecordedAt` của hàng
 *     cuối và LOẠI TRỪ hàng đó (nên hai trang không chồng nhau, và một cursor cũ không lặp lại);
 *   • thiếu thư mục = `records: []` + `source: "missing"` — UI nói "chưa có nguồn", không ném.
 */
import { closeSync, constants, openSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import {
  isReleaseFileName, isReleaseMethod, MAX_RECORD_BYTES, MAX_RECORDS_SCAN, parseReleaseCall, summarizeRelease, whitelistReleaseRecord,
  type ReleaseListResult, type ReleaseReadResult, type ReleaseRecord,
} from "../src/lib/protocol/release.ts";

export interface ReleaseStoreOptions {
  env?: NodeJS.ProcessEnv;
  /** `os.homedir()` mặc định. */
  home?: string;
  /** `process.platform` mặc định; Windows dùng `LOCALAPPDATA`, macOS `~/Library/Application Support` như CLI. */
  platform?: NodeJS.Platform;
  log?: (line: string) => void;
}

/**
 * Thư mục kho, đúng cách `bin/release-proof.mjs` tính (`stateDir` + `records`): `HERDGATE_RELEASE_RECORDS_DIR`
 * ghi đè cho test/probe, rồi `XDG_STATE_HOME` / mặc định theo nền tảng.
 */
export function releaseRecordsDir(options: ReleaseStoreOptions = {}): string {
  const env = options.env ?? process.env;
  const home = options.home ?? homedir();
  const override = env["HERDGATE_RELEASE_RECORDS_DIR"];
  if (override !== undefined && override !== "") return resolve(isAbsolute(override) ? override : join(home, override));
  const platform = options.platform ?? process.platform;
  const base = platform === "win32" ? env["LOCALAPPDATA"] || join(home, "AppData", "Local")
    : platform === "darwin" ? join(home, "Library", "Application Support")
      : env["XDG_STATE_HOME"] || join(home, ".local", "state");
  return resolve(base, "herdgate", "release-proof", "records");
}

interface Stored {
  record: ReleaseRecord;
  /** Thứ tự trang: `firstRecordedAt` (epoch ms; 0 khi không đọc được — đã bị lọc nên luôn đọc được). */
  first: number;
}

/**
 * Một file: loại + kích thước trước (một file 256 KiB không đáng đọc; một file không thường không được mở), rồi
 * `O_NOFOLLOW` để một symlink không kéo nội dung ngoài kho vào câu trả lời, rồi JSON + whitelist. `null` = bỏ
 * (và đếm `skipped`).
 */
function readOne(path: string, releaseIdFromName: string): ReleaseRecord | null {
  let fd: number;
  try {
    const stat = statSync(path);
    // Chỉ file thường: `open(O_RDONLY)` trên một FIFO treo bridge mãi mãi (chờ bên ghi); socket/thư mục là lỗi mở.
    if (!stat.isFile() || stat.size > MAX_RECORD_BYTES) return null;
    // `O_NOFOLLOW`: một symlink trong kho (không phải thứ CLI ghi) không kéo nội dung ngoài kho vào câu trả lời.
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  } catch {
    return null;
  }
  try {
    const raw = readFileSync(fd, "utf8");
    const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ""));
    const record = whitelistReleaseRecord(parsed);
    // §3: `releaseId` trong file phải trùng tên file — không thì bản ghi ấy không phải bản ghi này.
    if (record === null || record.releaseId !== releaseIdFromName) return null;
    return record;
  } catch {
    return null;
  } finally {
    closeSync(fd);
  }
}

/** Mọi bản ghi đọc được, sắp `firstRecordedAt` giảm dần (hoà thì theo `releaseId`) + số file bị bỏ. */
export function readReleaseStore(options: ReleaseStoreOptions = {}): { records: Stored[]; skipped: number; missing: boolean } {
  const dir = releaseRecordsDir(options);
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return { records: [], skipped: 0, missing: true };
  }
  const json = names.filter((name) => name.endsWith(".json")).sort().slice(0, MAX_RECORDS_SCAN);
  const records: Stored[] = [];
  let skipped = 0;
  for (const name of json) {
    if (!isReleaseFileName(name)) {
      skipped += 1;
      continue;
    }
    const record = readOne(join(dir, name), name.slice(0, -".json".length));
    if (record === null) {
      skipped += 1;
      continue;
    }
    records.push({ record, first: Date.parse(record.firstRecordedAt) });
  }
  records.sort((a, b) => b.first - a.first || a.record.releaseId.localeCompare(b.record.releaseId));
  return { records, skipped, missing: false };
}

export interface ReleaseStore {
  call(method: string, params: unknown): Promise<unknown>;
}

/**
 * Thân của hai RPC đọc. `invalid` khi tham số sai dạng (biên server, §3/A4); `list` mang `skipped` để màn
 * nói "mấy bản ghi không đọc được" thay vì im; `read` trả đúng bản ghi theo `releaseId`, không fallback
 * sang bản gần nhất.
 */
export function createReleaseStore(options: ReleaseStoreOptions = {}): ReleaseStore {
  const log = options.log ?? (() => {});
  const list = (params: Record<string, unknown> | undefined): ReleaseListResult => {
    const { cursor, limit } = parseReleaseCall("release.list", params ?? {}) as { cursor?: string; limit: number };
    const { records, skipped, missing } = readReleaseStore(options);
    const after = cursor === undefined ? records : records.filter((entry) => entry.first < Date.parse(cursor));
    const page = after.slice(0, limit);
    const last = page.at(-1);
    return {
      ok: true,
      records: page.map((entry) => summarizeRelease(entry.record)),
      nextCursor: after.length > page.length && last !== undefined ? last.record.firstRecordedAt : null,
      skipped,
      source: missing ? "missing" : "store",
    };
  };
  const read = (params: Record<string, unknown> | undefined): ReleaseReadResult => {
    const { releaseId } = parseReleaseCall("release.read", params ?? {}) as { releaseId: string };
    const { records } = readReleaseStore(options);
    const found = records.find((entry) => entry.record.releaseId === releaseId);
    if (found === undefined) {
      log(`release: no record ${releaseId}`);
      return { ok: false, error: "not_found" };
    }
    return { ok: true, record: { ...found.record, status: summarizeRelease(found.record).status } };
  };
  return {
    async call(method: string, params: unknown): Promise<unknown> {
      // Chỉ hai lệnh đọc. Bridge đã chặn mọi lệnh khác phía trên (`classify`), nhưng kho tự nó cũng phải từ chối:
      // một người gọi nhầm `release.approve` thẳng vào đây không được trả lời như một lệnh đọc.
      if (!isReleaseMethod(method)) return { ok: false, error: "invalid" };
      try {
        return method === "release.list" ? list(params as Record<string, unknown> | undefined) : read(params as Record<string, unknown> | undefined);
      } catch (error) {
        // `parseReleaseCall` từ chối tham số; lỗi lạ (I/O) cũng không được thành câu trả lời giả: `read`
        // không có bản ghi là `not_found`, `list` rỗng là `missing` — nhưng lỗi thật thì `invalid`.
        if ((error as { code?: unknown }).code === "invalid_params") return { ok: false, error: "invalid" };
        log(`release ${method}: ${error instanceof Error ? error.message : String(error)}`);
        return { ok: false, error: "invalid" };
      }
    },
  };
}
