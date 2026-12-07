/*
 * ReviewQueue (O9-2, D11-C1, 02-design-review.md §3.1, §5–§7): hàng chờ phán quyết của host — mỗi hàng
 * một request, ba dữ kiện độc lập (delivery của plugin · verify của runner · verdict của cha), không
 * nút approve/accept: phán quyết là việc của cha gốc (D09). Chọn hàng → onOpen(row) mở chi tiết đúng
 * request đó. Nhóm theo verdict và lọc là cục bộ (review-model.ts): lọc không đổi verdict, không đổi
 * thứ tự; “Thêm” đọc trang kế theo con trỏ của nguồn (`ux.review.queuePartial` nói đây chỉ là phần đã
 * đọc); `skipped > 0` nói có report không đọc được — không im lặng.
 *
 * Không tự đọc gì: dữ liệu và các trạng thái (đang đọc/lỗi/thiếu nguồn) từ useReviewQueue của cha.
 */
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { ErrorState, Loading, SectionHeader, TextField } from "@/components/kit";
import type { ReviewSummary } from "@/lib/protocol/subagents";
import { deliveryLabel, reviewFilter, reviewGroups, roleLabel, shortId, verdictLabel, verifyLabel, type ReviewLabel } from "./review-model";

export interface ReviewQueueProps {
  rows: readonly ReviewSummary[];
  nextCursor: string | null;
  skipped: number;
  selection: string | null;
  onOpen: (row: ReviewSummary) => void;
  /** Đọc trang kế; vắng khi hết trang (nút không vẽ). */
  onNext?: () => void;
}

const time = (ms: number | null): string => (ms == null ? "—" : new Date(ms).toLocaleString([], { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }));
/** Nhãn đã dịch: khoá i18n (với tham số) hoặc mã của chính bản ghi — không bịa từ. */
const Label = ({ label }: { label: ReviewLabel }) => {
  const { t } = useT();
  return <>{"key" in label ? t(label.key, label.params) : label.raw}</>;
};

export function ReviewQueue({ rows, nextCursor, skipped, selection, onOpen, onNext }: ReviewQueueProps) {
  const { t } = useT();
  const [query, setQuery] = useState("");
  // Lọc cục bộ trên đúng bộ hàng đã đọc: không đổi verdict, không đổi thứ tự nguồn.
  const kept = reviewFilter(rows, query);
  const groups = reviewGroups(kept);

  return (
    <section className="hv-rq" data-testid="review-queue">
      <SectionHeader as="h3" label={t("ux.review.queue")} count={kept.length} testId="review-queue-head" />
      <div className="hv-rq__filter">
        <TextField aria-label={t("ux.review.filter")} placeholder={t("ux.review.filter")} type="search" value={query}
          onChange={(event) => setQuery(event.currentTarget.value)} onClear={() => setQuery("")} clearable testId="review-filter" />
      </div>
      {groups.map((group) => (
        <div key={group.kind} className="hv-rq__group" data-group={group.kind}>
          <h4 className="hv-rq__label" data-testid="review-group">{t(group.kind === "pending" ? "ux.review.groupPending" : "ux.review.groupVerdicted")}</h4>
          <ul className="hv-rq__rows">
            {group.rows.map((row) => {
              const id = row.requestRef.requestId;
              const delivery = deliveryLabel(row.delivery);
              const verify = verifyLabel(row.proof);
              const verdict = verdictLabel(row.verdict, id);
              return (
                <li key={id ?? row.startedAt}>
                  <button type="button" className="hv-rq__row" data-testid="review-row" data-request={id ?? undefined}
                    data-selected={id != null && id === selection || undefined} onClick={() => onOpen(row)}>
                    <code className="hv-rq__id">{shortId(id)}</code>
                    <span className="hv-rq__fact hv-rq__role"><Label label={roleLabel(row.role)} /></span>
                    <span className="hv-rq__fact" data-fact="delivery"><Label label={delivery} /></span>
                    <span className="hv-rq__fact" data-fact="verify"><Label label={verify} /></span>
                    <span className="hv-rq__fact" data-fact="verdict"><Label label={verdict} />{row.verdict?.note != null && row.verdict.note !== "" ? ` — ${row.verdict.note}` : null}</span>
                    {row.dirtyAtEnd === true && <span className="hv-rq__fact" data-fact="dirty">{t("ux.review.dirtyEnd")}</span>}
                    <time className="hv-rq__time" title={row.startedAt != null ? new Date(row.startedAt).toISOString() : undefined}>{time(row.startedAt)}</time>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {/* Không hàng: một dòng nhỏ, không tranh minh hoạ — hàng chờ là một mục của view, không phải cả view. */}
      {groups.length === 0 && <p className="hv-a4-muted" data-testid="review-empty">{query.trim() ? t("agents4.empty.nothing") : t("ux.review.empty")}</p>}
      {nextCursor != null && onNext && (
        <p className="hv-rq__partial" data-testid="review-partial">
          {t("ux.review.queuePartial")}{" "}
          <button type="button" className="hv-a4-btn" onClick={onNext} data-testid="review-more">{t("ux.timeline.more")}</button>
        </p>
      )}
      {skipped > 0 && <p className="hv-a4-muted hv-rq__skipped" data-testid="review-skipped" role="status">{t("ux.review.skipped", { n: skipped })}</p>}
    </section>
  );
}

/** Các trạng thái quanh hàng chờ: đang đọc, lỗi (một lần bấm đọc lại), thiếu nguồn — mỗi thứ một dòng. */
export function ReviewQueueState({ load, onRetry }: { load: { phase: "idle" } | { phase: "loading" } | { phase: "unavailable" } | { phase: "error"; message: string }; onRetry: () => void }) {
  const { t } = useT();
  if (load.phase === "idle") return null;
  if (load.phase === "loading") return <Loading rows={2} testId="review-loading" />;
  if (load.phase === "unavailable") return <p className="hv-a4-muted" data-testid="review-unavailable">{t("ux.review.missingSource")}</p>;
  return (
    <ErrorState what={t("ux.review.error")} why={load.message} next={{ label: t("ux.evidence.reload"), onSelect: onRetry }} testId="review-error" />
  );
}
