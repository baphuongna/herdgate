/*
 * EvidencePanel (02-design-evidence.md §3.1, §5): hồ sơ bằng chứng của ĐÚNG một request — nguồn, giờ,
 * HEAD, reportHash, exit, suite chạy / bỏ qua / lỗi, findings. Chỉ đọc: không nút verify, retry hay chạy
 * gì. Trạng thái và luật đến từ `evidence-model.ts` (thuần); panel chỉ dựng chữ và số: "Đã xác minh tại
 * {sha}; chưa phải phán quyết." chỉ khi kind là `verified`. SHA, hash, tên suite giữ nguyên; chữ của
 * worker (log) hiện bằng text node.
 */
import { useEffect, useRef, useState } from "react";
import { Copy } from "lucide-react";
import { useT, type MessageKey } from "@/lib/i18n";
import { ErrorState, toast } from "@/components/kit";
import type { SubagentTree } from "@/lib/protocol/subagents";
import type { EvidenceKind, EvidenceState } from "./evidence-model";
import type { DiffProofReason, DiffProofTarget } from "./diff-proof";
import { DiffProofSheet } from "./DiffProofSheet";

export interface EvidencePanelProps {
  /** Request đang chọn (id đầy đủ); heading mang 8 hex đầu của nó. */
  requestId: string;
  state: EvidenceState;
  /** Cây git của CHÍNH request này (report.tree): nguồn của baseSha và cờ cây bẩn. */
  tree: SubagentTree | null;
  /** Đích DiffProof đã ghim (diffProofTarget): ok thì có nút, không ok thì một dòng lý do. */
  diffTarget: DiffProofTarget | null;
  /** Lỗi đọc report của request này (không fallback sang request khác). */
  error: string | null;
  onReload: () => void;
}

const TONE: Record<EvidenceKind, "success" | "warning" | "danger" | "neutral"> = {
  verified: "success", partial: "warning", truncated: "warning", unverified: "warning", dry_run: "warning",
  failed: "danger", mismatch: "danger", loading: "neutral", progress: "neutral",
};
const short = (id: string): string => id.slice(0, 8);
const clock = (iso: string | null): string => (iso == null ? "—" : new Date(iso).toLocaleString([], { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }));

export function EvidencePanel({ requestId, state, tree, diffTarget, error, onReload }: EvidencePanelProps) {
  const { t } = useT();
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  // O9-1: sheet DiffProof đóng ngay khi đổi request — không giữ patch của request cũ dưới tên request mới.
  const [diffOpen, setDiffOpen] = useState(false);
  useEffect(() => { setDiffOpen(false); }, [requestId]);
  const opener = useRef<HTMLButtonElement>(null);
  // Đổi request: focus về heading mang id của request mới (aria-busy nói lúc còn đọc), đúng một lần mỗi lần đổi.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    heading.current?.focus();
  }, [requestId]);
  const headingId = `hv-ev-${short(requestId)}`;
  const { kind, verification: proof } = state;
  const skipWord = (suite: { reason: string | null; skipKind: string | null }): string =>
    suite.reason ?? (suite.skipKind ? t(`ux.evidence.skipKind.${suite.skipKind}` as MessageKey) : t("ux.evidence.skipKind.unknown"));
  const copy = async (hash: string): Promise<void> => {
    // Chỉ báo "đã chép" khi clipboard nhận thật; lỗi thì để chọn chữ thủ công.
    try { await navigator.clipboard.writeText(hash); toast({ tone: "ok", message: t("ux.evidence.copied") }); }
    catch { toast({ tone: "danger", message: t("ux.evidence.copyFailed") }); }
  };
  // O9-1: dòng lý do chỉ cho hai trường hợp hợp đồng §3 nêu (no_worktree / ambiguous_worktree) — không RPC, không nút.
  // no_tree / no_candidate: panel bằng chứng đã tự nói trạng thái; offline: cả view đã nói mất kết nối.
  const diffReason = (reason: DiffProofReason): string | null =>
    reason === "no_worktree" ? t("ux.review.noWorktree") : reason === "ambiguous_worktree" ? t("ux.review.ambiguousWorktree") : null;

  return (
    <section className="hv-ev" aria-labelledby={headingId} data-testid="evidence-panel" data-kind={kind} aria-busy={kind === "loading" && error == null}>
      <h3 className="hv-a4-label hv-ev__title" id={headingId} ref={heading} tabIndex={-1}>{t("ux.evidence.title", { id: short(requestId) })}</h3>
      {/* Một lần đọc lỗi thì nói lỗi đó, không cùng lúc nói "đang đọc". */}
      {error == null && (
      <p className="hv-ev__state" data-tone={TONE[kind]} data-testid="evidence-state">
        <span className="hv-ev__word">{t(`ux.evidence.state.${kind}` as MessageKey)}</span>
        {" "}
        {kind === "loading" ? t("ux.evidence.loading")
          : kind === "progress" ? t("ux.evidence.progress")
          : kind === "truncated" ? t("ux.evidence.partial")
          : kind === "unverified" ? t("ux.evidence.unverified")
          : kind === "failed" ? t("ux.evidence.failed")
          : kind === "dry_run" ? t("ux.evidence.dryRun")
          : kind === "partial" ? t("ux.evidence.partialSkipped")
          : kind === "verified" ? t("ux.evidence.verified", { sha: proof?.headSha ?? "" })
          : null}
      </p>
      )}
      {state.missing.length > 0 && kind !== "loading" && error == null && (
        <ul className="hv-ev__missing" data-testid="evidence-missing">
          {state.missing.map((field) => <li key={field}>{kind === "mismatch" ? t("ux.evidence.mismatch", { field }) : t("ux.evidence.missing", { field })}</li>)}
        </ul>
      )}
      {state.truncated && <p className="hv-ev__flag" data-testid="evidence-truncated">{t("ux.evidence.partial")}</p>}
      {state.historical && <p className="hv-a4-muted">{t("ux.evidence.historical")}</p>}
      {error != null && <ErrorState what={t("ux.evidence.readError")} why={error} next={{ label: t("ux.evidence.reload"), onSelect: onReload }} testId="evidence-error" />}
      {proof != null && (
        <dl className="hv-ev__facts">
          <dt>{t("ux.evidence.sourceLabel")}</dt>
          <dd>{t(proof.source === "run" ? "ux.evidence.sourceRun" : "ux.evidence.sourceAttach")} · {t("ux.evidence.boundAt", { time: clock(proof.boundAt) })}</dd>
          <dt>{t("ux.evidence.ranLabel")}</dt>
          <dd>{clock(proof.ranAt)}{proof.finishedAt != null ? ` → ${clock(proof.finishedAt)}` : ""} · {t(proof.dirty == null ? "ux.evidence.unknown" : proof.dirty ? "ux.evidence.dirty" : "ux.evidence.clean")}</dd>
          <dt>{t("ux.evidence.head")}</dt>
          <dd><code className="hv-ev__hash">{proof.headSha ?? t("ux.evidence.unknown")}</code><span className="hv-a4-muted"> · {t(state.head.match === "match" ? "ux.evidence.headMatch" : state.head.match === "differ" ? "ux.evidence.headDiffer" : "ux.evidence.headUnknown", { head: short(state.head.sha ?? "") })}</span></dd>
          <dt>{t("ux.evidence.reportHash")}</dt>
          <dd className="hv-ev__hash-row">
            {proof.reportHash
              ? <><button type="button" className="hv-a4-btn" onClick={() => void copy(proof.reportHash!)} aria-label={t("ux.evidence.copy")}><Copy size={12} aria-hidden="true" /></button><code className="hv-ev__hash" data-testid="evidence-hash">{proof.reportHash}</code></>
              : t("ux.evidence.unknown")}
          </dd>
          <dt>{t("ux.evidence.exit")}</dt>
          <dd>{proof.exit == null ? t("ux.evidence.unknown") : t("ux.evidence.exitCode", { code: proof.exit })}{state.summary ? ` · ${t("ux.evidence.summary", { ...state.summary })}` : ""}</dd>
        </dl>
      )}
      {(state.suites.ran.length > 0 || state.suites.skipped.length > 0 || state.suites.failed.length > 0) && (
        <table className="hv-ev__suites" data-testid="evidence-suites">
          <caption>{t("ux.evidence.suites")}</caption>
          <thead><tr><th scope="col">{t("ux.evidence.colSuite")}</th><th scope="col">{t("ux.evidence.colStatus")}</th><th scope="col">{t("ux.evidence.colExit")}</th><th scope="col">{t("ux.evidence.colMs")}</th></tr></thead>
          <tbody>
            {[...state.suites.failed, ...state.suites.skipped, ...state.suites.ran].map((suite) => (
              <tr key={`${suite.name}:${suite.build ?? ""}`} data-status={suite.status} data-testid="evidence-suite">
                <th scope="row">{suite.name}{suite.build ? <span className="hv-a4-muted"> · {suite.build}</span> : null}</th>
                <td>{t(`ux.evidence.suites${suite.status === "pass" ? "Ran" : suite.status === "skipped" ? "Skipped" : "Failed"}` as MessageKey)}{suite.status === "skipped" ? <span className="hv-a4-muted"> · {skipWord(suite)}</span> : suite.reason ? <span className="hv-a4-muted"> · {suite.reason}</span> : null}</td>
                <td>{suite.exit ?? "—"}</td>
                <td>{suite.durationMs == null ? "—" : suite.durationMs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {proof?.suitesTruncated && <p className="hv-a4-muted">{t("ux.evidence.suitesTruncated", { n: proof.suites.length })}</p>}
      {proof != null && (
        state.findings.length === 0
          ? <p className="hv-a4-muted">{t("ux.evidence.noFindings")}</p>
          : <ul className="hv-ev__findings" data-testid="evidence-findings">
            {state.findings.map((finding, index) => (
              <li key={`${finding.suite}:${index}`}>
                <details>
                  <summary>{t("ux.evidence.finding", { suite: finding.suite, status: finding.status })}{finding.build ? ` · ${finding.build}` : ""}</summary>
                  {finding.reason && <p className="hv-ev__reason">{finding.reason}</p>}
                  {finding.log && <pre className="hv-sa-screen">{finding.log}</pre>}
                </details>
              </li>
            ))}
          </ul>
      )}
      {diffTarget != null && !diffTarget.ok && diffReason(diffTarget.reason) != null && (
        <p className="hv-a4-muted hv-ev__line" data-testid="diff-proof-reason">{diffReason(diffTarget.reason)}</p>
      )}
      {diffTarget?.ok === true && (
        <div className="hv-ev__diff">
          <button type="button" className="hv-a4-btn" data-testid="diff-proof-open" ref={opener} onClick={() => setDiffOpen(true)}>{t("ux.review.inspect")}</button>
          <DiffProofSheet open={diffOpen} onOpenChange={setDiffOpen} requestId={requestId} target={diffTarget} dirtyAtEnd={tree?.dirtyAtEnd ?? null} opener={opener} />
        </div>
      )}
    </section>
  );
}
