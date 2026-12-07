/*
 * useDiffProofTarget (O9-1): nối `diffProofTarget` (thuần) với nguồn dữ liệu của chi tiết subagent —
 * `online` của phiên và inventory worktree của host (`worktree.list` qua useGitRepos).
 *
 * - Inventory đọc MỘT lần khi chi tiết mở (rẻ: danh sách của Herdr, không chạy git), không poll; đổi
 *   host là đọc lại (host khác = worktree khác). `git.diffRange` không gọi ở đây — chỉ khi sheet mở.
 * - Chưa có gì để ghim (`active` false: report đang đọc / không có request đang chọn), hoặc inventory
 *   chưa về / không đọc được → null: không nút, không dòng lý do (không nói "không có worktree" khi
 *   thực ra chưa biết).
 */
import { useMemo } from "react";
import { useHost, useSession } from "@/lib/client/hosts";
import { realHost } from "@/lib/client/host-identity";
import { useGitRepos } from "@/components/git/useGit";
import type { SubagentTree } from "@/lib/protocol/subagents";
import { diffProofTarget, type DiffProofTarget, type DiffProofVerification } from "./diff-proof";

let hostVersions = 0;

export interface DiffProofSource {
  requestId: string | null;
  workerId: string | null;
  /** Cây git của CHÍNH request đang xem (report.tree của report đúng ref); null khi chưa có. */
  tree: SubagentTree | null;
  /** Bằng chứng kiểm của chính request đó; null khi chưa có. */
  verification: DiffProofVerification | null;
  /** Report của request đang chọn đã về (không còn đọc): trước đó không ghim gì. */
  active: boolean;
}

export function useDiffProofTarget({ requestId, workerId, tree, verification, active }: DiffProofSource): DiffProofTarget | null {
  const host = realHost(useHost());
  const online = useSession().status === "online";
  // `useGitRepos` đọc lại khi `version` đổi: mỗi host một số, để đổi host là đọc lại inventory.
  const version = useMemo(() => ++hostVersions, [host]);
  const repos = useGitRepos(online, version);
  if (!active || requestId == null || repos.phase !== "ready") return null;
  return diffProofTarget({ tree, verification, repos: repos.data, online, requestId, workerId });
}
