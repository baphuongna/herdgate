/*
 * O9-6c — Insights › Milestones, phần THUẦN (không React, không `node:*`): nối các trang `milestone.list`
 * thành một dây mốc, dựng mô hình dòng, lọc cục bộ theo nhóm.
 *
 * Một câu: thứ tự của dây là thứ tự keyset của protocol (`milestones.ts` `pageMilestones`: `at` giảm, hoà thì
 * `id` giảm), nên ở đây chỉ NỐI các trang đã tải lại đúng thứ tự đó và khử dòng đã thấy — không sắp lại theo
 * giờ đọc máy, không "làm mới" bằng một mốc tự nghĩ ra.
 *
 * Lọc chỉ chạy trên N dòng đã tải. Không hàm nào ở đây gọi RPC: lọc là chuyện của màn, không của dây.
 */

import {
  type MilestoneKind,
  type MilestoneListResult,
  type MilestoneRow,
  type MilestoneSource,
} from "../protocol/milestones.ts";

/** Nhóm lọc của tab: Tất cả | Request | Verdict | Verify | Phát hành. Bảy loại mốc rơi vào bốn nhóm sau `all`. */
export const MILESTONE_GROUPS = ["all", "request", "verdict", "verify", "release"] as const;
export type MilestoneGroup = (typeof MILESTONE_GROUPS)[number];

/** Id hiển thị ngắn: 8 ký tự đầu của id chủ thể. Chỉ để đọc — id đầy đủ luôn nằm cạnh để chép. */
export const SHORT_ID_LENGTH = 8;

const GROUP_OF_KIND: Readonly<Record<MilestoneKind, MilestoneGroup>> = {
  request: "request",
  verdict: "verdict",
  verify: "verify",
  "release.recorded": "release",
  "release.proof": "release",
  "release.deploy": "release",
  "release.approval": "release",
};

export const groupOfKind = (kind: MilestoneKind): MilestoneGroup => GROUP_OF_KIND[kind];

/** Một dòng đã dựng sẵn để vẽ: đủ id để chép, đủ id để tra sheet, đủ giờ để hiển thị và để nói "đọc lúc …". */
export interface MilestoneLine {
  /**
   * `id` bền của protocol, NGUYÊN VĂN. Với mốc deploy nó mang `deployId` đúng dạng CLI (`gate@2574867`, C45):
   * không cắt, không tách theo `:`/`@`, không chuẩn hoá — nó là khoá của dòng và của con trỏ.
   */
  id: string;
  /** Id để chép: `releaseId` của mốc phát hành, `requestId` của mốc Agents. */
  copyId: string;
  /** `SHORT_ID_LENGTH` ký tự đầu của `copyId`. */
  shortId: string;
  kind: MilestoneKind;
  group: MilestoneGroup;
  /** ISO đúng như dây ghi — dùng làm `title`, không phải giờ đọc của máy. */
  at: string;
  atMs: number;
  status: string | null;
  label: string | null;
  environment: string | null;
  sourceRef: string | null;
  workflowId: string | null;
  workerId: string | null;
  requestId: string | null;
  releaseId: string | null;
  hostId: string;
}

/** Id chủ thể của một dòng: cái id mà người đọc muốn chép và tra tiếp. */
export const subjectOf = (row: MilestoneRow): string => row.releaseId ?? row.requestId ?? row.workerId ?? "";

/** Một dòng dây → một dòng màn. Không suy: trường nào dây không có thì `null`. */
export function lineOf(row: MilestoneRow): MilestoneLine {
  const copyId = subjectOf(row);
  return {
    id: row.id,
    copyId,
    shortId: copyId.slice(0, SHORT_ID_LENGTH),
    kind: row.kind,
    group: groupOfKind(row.kind),
    at: row.at,
    atMs: Date.parse(row.at),
    status: row.status,
    label: row.label,
    environment: row.environment ?? null,
    sourceRef: row.sourceRef,
    workflowId: row.workflowId,
    workerId: row.workerId,
    requestId: row.requestId,
    releaseId: row.releaseId,
    hostId: row.hostId,
  };
}

export interface MilestoneStream {
  /** Mới nhất trước, không trùng dòng. Đây là "N dòng đã tải". */
  lines: MilestoneLine[];
  /** Con trỏ để "tải thêm" = đúng một RPC. `null` = hết dây. */
  nextCursor: string | null;
  asOf: string;
  source: MilestoneSource;
  /** `agents.skipped + release.skipped`: số mốc không định ngày được — phải nói ra, không giấu. */
  skipped: number;
  /** `invalid` = có trang không đọc được. KHÁC dây rỗng: dây rỗng là `error: null` và `lines: []`. */
  error: "invalid" | null;
}

const EMPTY_SOURCE: MilestoneSource = {
  agents: { workers: 0, reports: 0, skipped: 0 },
  release: { records: 0, skipped: 0, missing: 0 },
};

const byIdDesc = (a: string, b: string): number => (a < b ? 1 : a > b ? -1 : 0);

/**
 * Nối các trang đã tải, theo đúng thứ tự đọc. Khử dòng đã thấy: hai trang góc ranh gửi lại cùng một dòng.
 *
 * Khoá khử trùng mang `hostId`: cùng máy + cùng `id` là cùng mốc (đọc lại không nhân đôi), còn `id` trùng ở
 * HAI máy là hai mốc khác nhau — không gian id do từng host tự sinh, gộp chúng lại là mất một dòng thật.
 *
 * Trang hỏng không bị coi là dây rỗng: giữ dòng đã đọc, giữ con trỏ của trang đọc được cuối (con trỏ là của
 * DÂY, không phải của trang hỏng), và báo `invalid` — người gọi quyết định ngừng "tải thêm" bằng `error`.
 */
export function mergeMilestonePages(pages: readonly MilestoneListResult[]): MilestoneStream {
  const seen = new Set<string>();
  const rows: MilestoneRow[] = [];
  let nextCursor: string | null = null;
  let asOf = "";
  let source = EMPTY_SOURCE;
  let error: "invalid" | null = null;
  for (const page of pages) {
    if (!page.ok) {
      error = "invalid";
      continue;
    }
    for (const row of page.rows) {
      const key = `${row.hostId}\u0000${row.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(row);
    }
    // `asOf`/`source` là đếm của cả chỉ mục chứ không phải của trang: bản mới nhất là bản đúng.
    nextCursor = page.nextCursor;
    asOf = page.asOf;
    source = page.source;
  }
  rows.sort(
    (a, b) => Date.parse(b.at) - Date.parse(a.at) || byIdDesc(a.id, b.id) || byIdDesc(a.hostId, b.hostId),
  );
  return { lines: rows.map(lineOf), nextCursor, asOf, source, skipped: source.agents.skipped + source.release.skipped, error };
}

/** Lọc theo nhóm TRONG các dòng đã tải. Mẫu số của nhãn "trong N dòng đã tải" là `lines.length` của đầu vào. */
export const filterMilestoneLines = (lines: readonly MilestoneLine[], group: MilestoneGroup): MilestoneLine[] =>
  group === "all" ? lines.slice() : lines.filter((line) => line.group === group);

/** "Tải thêm" chỉ có nghĩa khi trang cuối đọc được và nó còn con trỏ; `nextCursor === null` là hết dây. */
export const canLoadMore = (page: MilestoneListResult | null | undefined): boolean =>
  page != null && page.ok && page.nextCursor !== null;

/** Đích của một dòng: sheet nào mở ĐÚNG id của dòng đó. Không có "mốc gần nhất thay thế" (§3.1 của D13). */
export type MilestoneSheetTarget =
  | { kind: "release"; releaseId: string }
  | { kind: "review"; workerId: string; requestId: string };

/**
 * Một dòng → sheet đích, hoặc `null` khi dòng thiếu đúng id mà sheet cần.
 *
 * `release.*` cần `releaseId`; `request`/`verdict`/`verify` cần CẢ `workerId` và `requestId` — `agents.report`
 * hỏi bằng đúng hai id đó, nên thiếu một cái là nguồn không truy xuất được, và mở một sheet khác (release,
 * hay request khác) là đoán. Id chỉ được ĐỌC từ trường của dòng: không cắt từ `line.id`, không suy từ
 * `shortId`, không nhặt từ tiền tố của một chuỗi khác.
 */
export function sheetTargetOf(line: MilestoneLine): MilestoneSheetTarget | null {
  if (line.group === "release") {
    return line.releaseId === null || line.releaseId === "" ? null : { kind: "release", releaseId: line.releaseId };
  }
  const workerId = line.workerId;
  const requestId = line.requestId;
  if (workerId === null || workerId === "" || requestId === null || requestId === "") return null;
  return { kind: "review", workerId, requestId };
}
