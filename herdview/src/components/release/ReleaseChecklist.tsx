/*
 * ReleaseChecklist (O9-4, 02-design-release.md §3.1, §5, §7): sheet sáu bước của MỘT release, đọc
 * `release.read { releaseId }` — không có nút chạy, duyệt, deploy hay rollback; không checkbox (người đọc
 * không thể tick thay runner/probe, §3.1 bảng "checkbox — không").
 *
 * Ba suite bắt buộc nằm DƯỚI bước Package (một `StepProof` mỗi suite với `source.kind: "suite"`), mỗi
 * hàng giữ: bước · trạng thái · `at` · nguồn · expected/observed · note. "Kiểm lại" đọc lại MỘT lần.
 * Mất kết nối: gỡ nhãn "đang phục vụ" và nói đây là bản đã quan sát (§4 `offline`).
 */
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { ErrorState, Loading, Sheet, StatusPill } from "@/components/kit";
import { proofLabel, releaseProofs, releaseStatusOf, releaseStatusView, type ReleaseRecordView, type ReleaseProof, type StepProof } from "@/lib/protocol/release";
import { TONE, STATUS_KEY } from "./ReleaseHistory";
import { useReleaseOnline, useReleaseRecord, type ReleaseRecordLoad } from "./use-releases";
import "./release.css";

const STEP_LABEL = {
  bump: "ux.release.bump",
  tag: "ux.release.tag",
  package: "ux.release.package",
  registry: "ux.release.registry",
  deploy: "ux.release.deploy",
  probe: "ux.release.probe",
} as const;

const STATUS_WORD = {
  pass: "ux.release.pass",
  fail: "ux.release.fail",
  pending: "ux.release.pendingWord",
  skipped: "ux.release.skippedStep",
} as const;

const STEP_TONE = { pass: "success", fail: "danger", pending: "warning", skipped: "neutral" } as const;

const timeOf = (iso: string): string => new Date(iso).toLocaleString([], { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Một nhánh chứng từ: "chưa có nguồn" khi kho không có mục nào cho bước này (§2 `pending` của UI). */
function StepRow({ entry }: { entry: ReleaseProof }) {
  const { t } = useT();
  const label = t(STEP_LABEL[entry.step]);
  const [open, setOpen] = useState(false);
  const proof: StepProof | null = entry.proof;
  const name = entry.suite === null ? label : `${label} · ${entry.suite}`;
  return (
    <li className="hv-rel-step" data-testid="release-step" data-step={entry.step} data-suite={entry.suite ?? undefined} data-status={proof?.status ?? "missing"}>
      <div className="hv-rel-step__head">
        <span className="hv-rel-step__name">{name}</span>
        {proof === null
          ? <StatusPill tone="neutral" label={t("ux.release.missing")} testId="release-step-status" />
          : <StatusPill tone={STEP_TONE[proof.status]} label={t(STATUS_WORD[proof.status])} testId="release-step-status" />}
      </div>
      {proof === null ? (
        <p className="hv-rel-note" data-testid="release-step-missing">{t("ux.release.missingWhy")}</p>
      ) : (
        <>
          <p className="hv-rel-step__meta">
            <time dateTime={proof.at} data-testid="release-step-at">{timeOf(proof.at)}</time>
            <span data-testid="release-step-source">{t("ux.evidence.source", { source: `${proof.source.kind}:${proof.source.ref}`, time: timeOf(proof.at) })}</span>
          </p>
          {proof.note !== null && proof.note !== "" && <p className="hv-rel-step__note" data-testid="release-step-note">{proof.note}</p>}
          {(proof.expected !== null || proof.observed !== null) && (
            <p className="hv-rel-step__compare" data-testid="release-step-compare">
              {t("ux.release.expected", { value: proof.expected ?? "—" })} · {t("ux.release.observed", { value: proof.observed ?? "—" })}
            </p>
          )}
          <button type="button" className="hv-rel-btn hv-rel-step__toggle" aria-expanded={open} data-testid="release-step-receipt"
            onClick={() => setOpen((value) => !value)}>
            {t("ux.release.receipt", { step: name })}
          </button>
          {open && <ProofFacts proof={proof} />}
        </>
      )}
    </li>
  );
}

/** Chi tiết chứng từ: `facts` thô (đã whitelist) — nguồn của một khẳng định, không phải một khẳng định khác. */
function ProofFacts({ proof }: { proof: StepProof }) {
  const { t } = useT();
  const keys = Object.keys(proof.facts);
  return (
    <div className="hv-rel-facts" data-testid="release-facts">
      {keys.length === 0
        ? <p className="hv-rel-note">{t("ux.release.noFacts")}</p>
        : (
          <dl>
            {keys.map((key) => (
              <div key={key} className="hv-rel-facts__pair">
                <dt>{key}</dt>
                <dd><code>{String(proof.facts[key])}</code></dd>
              </div>
            ))}
          </dl>
        )}
      {proof.status === "fail" && <p className="hv-rel-note">{t("ux.release.failedSteps", { steps: proofLabel(proof) })}</p>}
    </div>
  );
}

function Body({ load, online, onReread }: { load: ReleaseRecordLoad; online: boolean; onReread: () => void }) {
  const { t } = useT();
  if (load.phase === "loading") {
    return online ? <Loading rows={6} testId="release-checklist-loading" /> : <p className="hv-rel-note" data-testid="release-checklist-unread">{t("ux.release.offlineNothing")}</p>;
  }
  if (load.phase === "missing") return <ErrorState what={t("ux.release.notFound")} why={t("ux.release.notFoundWhy")} testId="release-checklist-missing" />;
  if (load.phase === "error") {
    return <ErrorState what={t("ux.release.readError")} why={load.message}
      next={{ label: t("ux.release.reread"), onSelect: onReread }} testId="release-checklist-error" />;
  }
  const record: ReleaseRecordView = load.record;
  // Trạng thái tính LẠI từ bản ghi trên thiết bị: câu trả lời của adapter không phải nguồn duy nhất.
  const shown = releaseStatusView(releaseStatusOf(record), online);
  const proofs = releaseProofs(record);
  return (
    <>
      <p className="hv-rel-head">
        <code className="hv-rel-head__id" data-testid="release-id">{record.releaseId}</code>
        <code className="hv-rel-head__commit" title={record.repo.commit}>{record.repo.commit.slice(0, 8)}</code>
        <span data-testid="release-version">{record.repo.version}</span>
        {/* Mất kết nối: nhãn "đang phục vụ" bị gỡ, chỉ còn bản đã quan sát (§4). */}
        {shown === "observed"
          ? <StatusPill tone="neutral" label={t("ux.release.observedOnly")} testId="release-checklist-status" />
          : <StatusPill tone={TONE[shown]} label={t(STATUS_KEY[shown])} testId="release-checklist-status" />}
      </p>
      <ol className="hv-rel-steps" data-testid="release-steps">
        {proofs.map((entry) => <StepRow key={entry.label} entry={entry} />)}
      </ol>
      <p className="hv-rel-note" data-testid="release-schedule">{t("ux.release.recordedAt", { time: timeOf(record.firstRecordedAt) })}</p>
    </>
  );
}

export interface ReleaseChecklistProps {
  releaseId: string | null;
  onClose: () => void;
}

export function ReleaseChecklist({ releaseId, onClose }: ReleaseChecklistProps) {
  const { t } = useT();
  const online = useReleaseOnline();
  const { load, busy, reread } = useReleaseRecord(releaseId, online);
  return (
    <Sheet open={releaseId !== null} onOpenChange={(next) => { if (!next) onClose(); }}
      title={t("ux.release.title", { version: load.phase === "ready" ? load.record.repo.version : "" })} testId="release-checklist-sheet">
      {releaseId !== null && (
        <div className="hv-rel-checklist" data-testid="release-checklist" data-release={releaseId} tabIndex={-1} data-autofocus>
          {!online && <p className="hv-rel-note" data-testid="release-checklist-offline">{t("ux.release.offlineChecklist")}</p>}
          <Body load={load} online={online} onReread={reread} />
          <p className="hv-rel-actions">
            <button type="button" className="hv-rel-btn" onClick={reread} disabled={busy} aria-busy={busy || undefined} data-testid="release-checklist-reread">
              {t("ux.release.reread")}
            </button>
          </p>
        </div>
      )}
    </Sheet>
  );
}
