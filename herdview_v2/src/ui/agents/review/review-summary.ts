/*
 * O9-6c: dựng `ReviewSummary` cho `ReviewRequestSheet` từ một dòng MỐC.
 *
 * Sheet của O9-2 đọc `agents.report { id, requestId }` bằng đúng hai id của hàng và vẽ ba dữ kiện
 * (delivery · verify · verdict) TỪ CHÍNH hàng. Một dòng mốc chỉ mang hai id và mốc thời gian của nó, nên
 * mọi trường còn lại để `null`: `SheetBody` vẽ `null` thành "chưa có bản ghi"/"chưa kiểm"/"—", đúng nghĩa
 * "mốc này không nói". Điền một giá trị ở đây là nói hộ nguồn, và sheet sẽ trông như đã đọc được một hàng
 * của chỉ mục duyệt mà thật ra không có.
 *
 * Thuần: không import React, không RPC. Ở đây thay vì sửa `ReviewRequestSheet.tsx` (một file ba đường gọi
 * đang dùng) chỉ để nhận thêm một dạng hàng — sheet không phải chỗ biết về mốc, và một prop thứ hai ở đó
 * là hai dạng hàng trong một cái đầu.
 */
import type { ReviewRequestRef, ReviewSummary } from "@/lib/protocol/subagents";

/** Mốc thời gian của dòng (`at` ISO) → epoch ms; không đọc được thì `null`, không lấy "bây giờ". */
const stampOf = (at: string | null): number | null => {
  if (at === null) return null;
  const ms = Date.parse(at);
  return Number.isFinite(ms) ? ms : null;
};

/**
 * Hàng để mở sheet của ĐÚNG request này. `retired: false` chỉ vì trường đó không nullable và sheet không
 * đọc nó: một dòng mốc đến từ chỉ mục nghĩa là request còn ở đó.
 */
export function reviewSummaryOf(requestRef: ReviewRequestRef, at: string | null): ReviewSummary {
  const stamp = stampOf(at);
  return {
    // `workflowId` đi theo nếu dòng mốc có: nó là id thật của dòng, không phải suy ra từ hai id kia.
    requestRef: { workflowId: requestRef.workflowId, workerId: requestRef.workerId, requestId: requestRef.requestId },
    asOf: null,
    startedAt: stamp,
    endedAt: stamp,
    outcome: null,
    mode: null,
    role: null,
    delivery: null,
    verdict: null,
    proof: null,
    candidateSha: null,
    dirtyAtEnd: null,
    worktreeRef: null,
    retired: false,
  };
}
