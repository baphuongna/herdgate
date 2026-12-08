/*
 * ReviewRequestSheet (O9-2): chi tiết ĐÚNG request đã chọn trong hàng chờ — report đọc bằng
 * `agents.report {id, requestId}` với đúng hai id của hàng (không fallback sang request khác: report
 * về muộn hoặc về sai request không bao giờ được vẽ như của request này). Ba dữ kiện của hàng
 * (delivery · verify · verdict) vẽ từ CHÍNH hàng — report của request cũ không có delivery đầy đủ;
 * EvidencePanel (đã có, O7-4a/O9-1) vẽ bằng chứng của đúng request qua evidenceOf + useDiffProofTarget.
 * Không có nút phán quyết: phán quyết là việc của cha gốc (D09), web chỉ đọc.
 *
 * Thân sheet chỉ mount khi có hàng đang chọn: đóng sheet là không hỏi gì thêm (không đọc inventory
 * worktree, không giữ report cũ). Sheet của kit: Esc và backdrop đóng, focus tự về nút hàng đã mở
 * (hàng chờ mở từ trang thường, không lồng dialog nào).
 */
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import { ErrorState, Sheet } from "@/components/kit";
import { useHost, useSession } from "@/lib/client/hosts";
import { realHost } from "@/lib/client/host-identity";
import { readSubagentReport, type ReviewSummary, type SubagentReport } from "@/lib/protocol/subagents";
import { messageOf } from "../useSubagents";
import { EvidencePanel } from "../evidence/EvidencePanel";
import { RunMetrics } from "../evidence/RunMetrics";
import { evidenceOf } from "../evidence/evidence-model";
import { useDiffProofTarget } from "../evidence/use-diff-proof";
import { deliveryLabel, roleLabel, shortId, verdictLabel, verifyLabel, type ReviewLabel } from "./review-model";
import "./review.css";

export interface ReviewRequestSheetProps {
  row: ReviewSummary | null;
  /** O9-6c: mở từ một dòng mốc, thì hàng KHÔNG mang giao/kiểm/phán quyết — câu này nói ra điều đó. */
  note?: string;
  onClose: () => void;
}

type Load = { key: string; report: SubagentReport | null; error: string | null };

const Label = ({ label }: { label: ReviewLabel }) => {
  const { t } = useT();
  return <>{"key" in label ? t(label.key, label.params) : label.raw}</>;
};

/** Report của ĐÚNG request của hàng: đổi hàng là xoá ngay bản cũ; lỗi là lỗi, không fallback. */
function useRowReport(row: ReviewSummary): { report: SubagentReport | null; error: string | null; loading: boolean; reload: () => void } {
  const session = useHost();
  const host = realHost(session);
  const { status } = useSession();
  const requestId = row.requestRef.requestId;
  const workerId = row.requestRef.workerId;
  const key = `${host}\n${workerId ?? ""}\n${requestId ?? ""}`;
  const [state, setState] = useState<Load>({ key: "", report: null, error: null });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ key, report: null, error: null });
    // Offline, hoặc hàng không đủ hai id để hỏi: không gọi gì, không xếp hàng đọc lại.
    if (status !== "online" || requestId == null || workerId == null) return () => { live = false; };
    void session.rpc("tui", "agents.report", { id: workerId, requestId }).then(
      (raw) => { if (live) setState({ key, report: readSubagentReport(raw), error: null }); },
      (error: unknown) => { if (live) setState({ key, report: null, error: messageOf(error) }); },
    );
    return () => { live = false; };
    // Đọc khi thân mount và khi bấm "Đọc lại"; đổi mạng sau đó không tự đọc lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce, host]);
  const reload = (): void => { setNonce((n) => n + 1); };
  const current = state.key === key ? state : { key, report: null, error: null };
  return { report: current.report, error: current.error, loading: current.report === null && current.error === null, reload };
}

function SheetBody({ row, note }: { row: ReviewSummary; note?: string }) {
  const { t } = useT();
  const requestId = row.requestRef.requestId;
  const workerId = row.requestRef.workerId;
  const { report, error, loading, reload } = useRowReport(row);
  // Report đúng ref mới được vẽ phần chữ; bằng chứng nhận bản RAW để tự nói "mismatch" (một report
  // của request khác — về muộn hoặc nguồn nhầm — không bao giờ là của request này).
  const shown = requestId != null && report?.requestId === requestId ? report : null;
  const evidence = requestId == null ? null : evidenceOf({ report, requestId, request: null, current: null, workerId });
  const diffTarget = useDiffProofTarget({ requestId, workerId, tree: shown?.tree ?? null, verification: shown?.verification ?? null, active: !loading && error == null });
  const delivery = deliveryLabel(row.delivery);
  const verify = verifyLabel(row.proof);
  const verdict = verdictLabel(row.verdict, requestId);

  return (
    <div className="hv-rqs" data-testid="review-request" data-request={requestId ?? undefined} tabIndex={-1} data-autofocus>
      <p className="hv-rqs__full">
        <code className="hv-ev__hash" title={requestId ?? undefined}>{requestId ?? "—"}</code>
        {workerId != null && <code className="hv-ev__hash" title={workerId}>worker {shortId(workerId)}</code>}
      </p>
      {note != null && <p className="hv-a4-muted" data-testid="review-request-note">{note}</p>}
      {/* Dòng mốc (`note`) thay ba dữ kiện: "chưa có bản ghi / chưa kiểm / chưa phán quyết" dưới một mốc
          *phán quyết* là nói ngược lại dòng đã mở sheet. */}
      {note == null && (
      <ul className="hv-rqs__facts">
        <li data-fact="role"><Label label={roleLabel(row.role)} /></li>
        <li data-fact="delivery"><Label label={delivery} /></li>
        <li data-fact="verify"><Label label={verify} /></li>
        <li data-fact="verdict"><Label label={verdict} />{row.verdict?.note != null && row.verdict.note !== "" ? ` — ${row.verdict.note}` : null}</li>
      </ul>
      )}
      {row.endedAt != null && <p className="hv-a4-muted"><time>{new Date(row.endedAt).toLocaleString()}</time></p>}
      {loading && <p className="hv-a4-muted" aria-busy="true" data-testid="review-request-loading">{t("ux.evidence.loading")}</p>}
      {error != null && <ErrorState what={t("ux.evidence.readError")} why={error} next={{ label: t("ux.evidence.reload"), onSelect: reload }} testId="review-request-error" />}
      {shown != null && (shown.reply != null || shown.progress != null) && (
        <section className="hv-a4-section" aria-label={t("agents5.detail.reply")}>
          <h4 className="hv-a4-label">{t(shown.reply != null ? "agents5.detail.reply" : "agents5.detail.progress")}</h4>
          <p className="hv-a4-message hv-sa-reply">{shown.reply ?? shown.progress}</p>
          {shown.truncated && <p className="hv-a4-muted">{t("agents5.detail.truncated")}</p>}
        </section>
      )}
      {evidence != null && requestId != null && (
        <>
          <EvidencePanel requestId={requestId} state={evidence} tree={shown?.tree ?? null} diffTarget={diffTarget} error={error} onReload={reload} />
          <RunMetrics requestId={requestId} usage={shown?.usage ?? null} loading={loading} />
        </>
      )}
    </div>
  );
}

export function ReviewRequestSheet({ row, note, onClose }: ReviewRequestSheetProps) {
  const { t } = useT();
  const requestId = row?.requestRef.requestId ?? null;
  return (
    <Sheet open={row !== null} onOpenChange={(next) => { if (!next) onClose(); }} title={t("ux.evidence.request", { id: shortId(requestId) })} testId="review-request-sheet">
      {row !== null && <SheetBody row={row} note={note} />}
    </Sheet>
  );
}
