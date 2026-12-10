/*
 * O9-1 (O9-review-core.md §1, 02-design-review.md §3.2): luật ghim worktree của request cho DiffProof —
 * mô hình thuần, không React, không i18n.
 *
 * baseSha = tree.headAtStart (commit lúc request bắt đầu); candidateSha = verification.headSha
 * ?? tree.headAtEnd (bằng chứng kiểm trước, cây sau). path = hàng RepoRef DUY NHẤT trong inventory có
 * branch === tree.branch: 0 hàng → no_worktree; ≥ 2 hàng (có thể ở repo khác nhau) → ambiguous_worktree.
 * Không fallback repo đầu, không đoán theo tên repo — đường duyệt ghim worktree từ bằng chứng.
 *
 * `tree.dirtyAtEnd === true` KHÔNG từ chối: diff là giữa hai COMMIT, sheet tự ghi rõ cây bẩn lúc kết
 * thúc; phần chưa commit không thuộc phép so sánh này và cũng không được suy là sạch.
 *
 * Bằng chứng của request khác không bao giờ thành candidate: khi `requestId`/`workerId` của nơi gọi
 * biết mà proof lại nêu id khác (report về muộn dưới tên request khác, proof gắn nhầm), candidate coi
 * như thiếu → no_candidate; phần chưa commit cũng không được suy là sạch.
 */
import type { RepoRef } from "@/lib/client/git";
import type { SubagentTree, SubagentVerification, SubagentVerificationFull } from "@/lib/protocol/subagents";

/** Lý do không mở được: ưu tiên offline (không RPC) → no_tree → no_candidate → no_worktree/ambiguous. */
export type DiffProofReason = "no_tree" | "no_candidate" | "no_worktree" | "ambiguous_worktree" | "offline";

export interface DiffProofTargetOk {
  ok: true;
  /** Hàng RepoRef duy nhất giữ nhánh của request: đúng worktree để hỏi `git.diffRange`. */
  path: string;
  /** Commit lúc request bắt đầu (tree.headAtStart), đầy đủ. */
  baseSha: string;
  /** Commit đã kiểm (verification.headSha ?? tree.headAtEnd), đầy đủ. */
  candidateSha: string;
  /** Nhãn của hàng worktree (label của worktree.list) cho dòng đầu của sheet. */
  repoLabel: string;
  /** Tên repo của hàng đó (repoName của worktree.list), cùng dòng đầu: `repoName · label`. */
  repoName: string;
}

export type DiffProofTarget = DiffProofTargetOk | { ok: false; reason: DiffProofReason };

/** Phần của bằng chứng mà luật ghim cần — bản gọn lẫn bản đầy đủ của VerifyProof đều thoả. */
export type DiffProofVerification = Pick<SubagentVerification, "headSha"> & Partial<Pick<SubagentVerificationFull, "request">>;

export interface DiffProofInput {
  /** Cây git của request (report.tree); null khi report chưa có. */
  tree: SubagentTree | null;
  /** Bằng chứng kiểm của request; null khi chưa có lần kiểm nào. */
  verification: DiffProofVerification | null;
  /** Inventory worktree của host (useGitRepos). */
  repos: readonly RepoRef[];
  online: boolean;
  /** Request đang xem: proof nêu requestId khác là proof của request khác (không lấy candidate từ nó). */
  requestId?: string;
  /** Worker đang xem: proof nêu workerId khác cũng vậy. */
  workerId?: string | null;
}

export function diffProofTarget({ tree, verification, repos, online, requestId, workerId }: DiffProofInput): DiffProofTarget {
  // Mất mạng: không có RPC nào (không đọc lại worktree.list, không gọi git.diffRange).
  if (!online) return { ok: false, reason: "offline" };
  // Không cây, không nhánh để ghim, hay không có điểm bắt đầu: không ghim được gì.
  if (tree == null || tree.branch == null || tree.headAtStart == null) return { ok: false, reason: "no_tree" };
  const owner = verification?.request ?? null;
  const foreign = owner != null
    && ((owner.requestId != null && requestId !== undefined && owner.requestId !== requestId)
      || (owner.workerId != null && workerId != null && owner.workerId !== workerId));
  const candidateSha = foreign ? null : verification?.headSha ?? tree.headAtEnd;
  if (candidateSha == null) return { ok: false, reason: "no_candidate" };
  const rows = repos.filter((repo) => repo.branch === tree.branch);
  if (rows.length === 0) return { ok: false, reason: "no_worktree" };
  if (rows.length > 1) return { ok: false, reason: "ambiguous_worktree" };
  const row = rows[0]!;
  return { ok: true, path: row.path, baseSha: tree.headAtStart, candidateSha, repoLabel: row.label, repoName: row.repoName };
}
