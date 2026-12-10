/*
 * ReleaseHistory (O9-4, 02-design-release.md §3.2, §5, §7): khối lịch sử phát hành nằm TRONG tab
 * History, trên danh sách commit. Mỗi hàng là một `ReleaseRecord` thật từ kho của host, đọc bằng
 * `release.list`; chọn một hàng mở ReleaseChecklist của ĐÚNG releaseId đó.
 *
 * Chỉ đọc: không nút chạy/duyệt/rollback, không checkbox. "Kiểm lại" đọc lại một lần — không poll.
 * Mất kết nối: giữ bản đã đọc, gắn nhãn "đã quan sát lúc …" và KHÔNG gọi bản cũ là đang phục vụ (§4).
 * Trạng thái luôn đọc được bằng chữ, màu chỉ là phụ.
 */
import { useT } from "@/lib/i18n";
import { Empty, ErrorState, Loading, SectionHeader, StatusPill } from "@/components/kit";
import { releaseStatusView, type ReleaseStatus, type ReleaseSummary } from "@/lib/protocol/release";
import { useReleaseList, useReleaseOnline, type ReleaseLoad } from "./use-releases";
import "./release.css";

const shortCommit = (commit: string): string => commit.slice(0, 8);

/** Nhãn của bốn trạng thái: chữ, không chỉ màu. */
export const STATUS_KEY = {
  "verified-serving": "ux.release.state.serving",
  "approved-unprobed": "ux.release.state.approved",
  unproven: "ux.release.state.unproven",
  failed: "ux.release.state.failed",
} as const;

export const TONE: Record<ReleaseStatus, "success" | "info" | "warning" | "danger"> = {
  "verified-serving": "success",
  "approved-unprobed": "info",
  unproven: "warning",
  failed: "danger",
};

export interface ReleaseHistoryProps {
  /** Đang chọn release nào (id), để hàng đó nổi bật. */
  selected: string | null;
  onOpen: (releaseId: string) => void;
}

const timeOf = (iso: string): string => new Date(iso).toLocaleString([], { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

function Row({ row, selected, online, onOpen }: { row: ReleaseSummary; selected: string | null; online: boolean; onOpen: (releaseId: string) => void }) {
  const { t } = useT();
  // §4 `offline`: bản đã quan sát không được gọi là "đang phục vụ" — nhãn đổi, dữ liệu giữ nguyên.
  const shown = releaseStatusView(row.status, online);
  const label = shown === "observed" ? t("ux.release.observedOnly") : t(STATUS_KEY[shown]);
  const tone = shown === "observed" ? "neutral" : TONE[shown];
  return (
    <li>
      <button type="button" className="hv-rel-row" data-testid="release-row" data-release={row.releaseId}
        data-status={row.status} data-selected={selected === row.releaseId || undefined} onClick={() => onOpen(row.releaseId)}>
        <span className="hv-rel-row__line">
          <StatusPill tone={tone} label={label} testId="release-status" />
          <code className="hv-rel-row__version">{row.version}</code>
          <code className="hv-rel-row__tag">{row.tag}</code>
          <code className="hv-rel-row__commit" title={row.commit}>{shortCommit(row.commit)}</code>
        </span>
        {/* Lý do fail đọc được bằng chữ, không cần phân biệt màu (§10). */}
        {row.failed.length > 0 && (
          <span className="hv-rel-row__failed" data-testid="release-failed">{t("ux.release.state.failedSteps", { steps: row.failed.join(", ") })}</span>
        )}
        <span className="hv-rel-row__line hv-rel-row__meta">
          <span>{t("ux.release.recordedAt", { time: timeOf(row.firstRecordedAt) })}</span>
          <span>{t("ux.release.deploys", { n: row.deploys })}</span>
          <span className="hv-rel-row__id">{row.releaseId}</span>
        </span>
      </button>
    </li>
  );
}

function Body({ load, online, selected, onOpen }: { load: ReleaseLoad; online: boolean; selected: string | null; onOpen: (releaseId: string) => void }) {
  const { t } = useT();
  if (load.phase === "loading") {
    // Chưa đọc được lần nào và không có kết nối: hai chuyện khác nhau, nói đúng chuyện đang xảy ra.
    return online ? <Loading rows={2} testId="release-history-loading" /> : <Empty message={t("ux.release.offlineNothing")} testId="release-history-offline" />;
  }
  if (load.phase === "error") return <ErrorState what={t("ux.release.historyError")} why={load.message} testId="release-history-error" />;
  const { page } = load;
  // §4 `empty`: không có nguồn ở host này — nói đúng thế, không gợi ý tạo tag và không giả lập tổng.
  // Một dòng gọn (kit `Empty compact`, W2 2026-12-10): khối này nằm trên danh sách commit, một thẻ cao sẽ đẩy
  // cả lịch sử xuống một màn hình — nhất là trên phone.
  if (page.source === "missing" || page.records.length === 0) {
    return <Empty compact message={t("ux.release.empty")} text={t("ux.release.emptyHint")} testId="release-history-empty" />;
  }
  return (
    <>
      {!online && (
        <p className="hv-rel-note" data-testid="release-offline">
          {t("ux.release.offlineObserved", { time: new Date(page.observedAt).toLocaleString([]) })}
        </p>
      )}
      <ul className="hv-rel-list" aria-label={t("ux.release.history")}>
        {page.records.map((row) => <Row key={row.releaseId} row={row} selected={selected} online={online} onOpen={onOpen} />)}
      </ul>
      {/* Một trang, đọc khi mount (§3.2 "phân trang … theo cursor"): còn hàng chưa đọc thì nói ra, không
          để người đọc tưởng kho chỉ có ngần này. */}
      {page.nextCursor !== null && (
        <p className="hv-rel-note" data-testid="release-partial">{t("ux.release.partial")}</p>
      )}
      {page.skipped > 0 && <p className="hv-rel-note" role="status" data-testid="release-skipped">{t("ux.release.skipped", { n: page.skipped })}</p>}
    </>
  );
}

export function ReleaseHistory({ selected, onOpen }: ReleaseHistoryProps) {
  const { t } = useT();
  const online = useReleaseOnline();
  const { load, busy, reread } = useReleaseList(online);
  return (
    <section className="hv-rel-history" aria-label={t("ux.release.history")} data-testid="release-history" data-offline={online ? undefined : ""}>
      <SectionHeader as="h3" label={t("ux.release.history")} count={load.phase === "ready" ? load.page.records.length : undefined} testId="release-history-head" />
      <Body load={load} online={online} selected={selected} onOpen={onOpen} />
      <p className="hv-rel-actions">
        <button type="button" className="hv-rel-btn" onClick={reread} disabled={busy} aria-busy={busy || undefined} data-testid="release-reread">
          {t("ux.release.reread")}
        </button>
      </p>
    </section>
  );
}
