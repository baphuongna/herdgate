/*
 * DiffProofSheet (O9-1, O9-review-core.md §3; 02-design-review.md §3.3, §4, §7, §8): khác biệt ĐÚNG
 * giữa hai commit của request — base (tree.headAtStart) và candidate (verification.headSha) — trong
 * worktree đã ghim theo nhánh. Mở từ EvidencePanel bằng nút `ux.review.inspect`, chỉ khi ghim được.
 *
 * Lazy: chỉ gọi `git.diffRange` khi sheet mở; đổi request là đóng (EvidencePanel tự đóng khi
 * requestId đổi). Offline lúc mở → một dòng, không gọi, không xếp hàng đọc lại khi có mạng (§4). Lỗi
 * → ErrorState với mã + "Đọc lại" một lần bấm, không retry tự động. SHA trong kết quả là SHA đã
 * resolve: khác cặp đã ghim → `ux.review.changed` và KHÔNG vẽ diff như thể đúng cặp. `truncated` chỉ
 * nói đã cắt ở 256 KiB — không khẳng định đủ. Cây bẩn lúc kết thúc vẫn xem được, ghi rõ (§1).
 *
 * Hai vệ binh của sheet này, đo ở Firefox 152 (evidence-firefox.mjs, phone 390):
 *   - Esc: sheet này trên phone nằm TRONG sheet chi tiết (dialog modal lồng dialog modal). Một lần Esc
 *     khiến trình duyệt bắn `cancel` cho CẢ HAI dialog, kit đóng cả hai. Ở đây Esc được giữ lại ở cửa
 *     sổ (capture, chỉ khi sheet đang mở): chặn hành vi mặc định — không `cancel` nào — rồi đóng đúng
 *     một sheet này.
 *   - Focus: sau khi dialog đóng hẳn, focus về nút đã mở (kit tự làm khi mở từ trang thường; trong
 *     dialog lồng Firefox trả focus về `body` và app shell nhận lấy).
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { CodeBlock } from "@tavrix/components/code-block/index";
import "@tavrix/components/code-block/index.css";
import { useT } from "@/lib/i18n";
import { Empty, ErrorState, Sheet } from "@/components/kit";
import { addedLines } from "@/lib/client/git";
import { readDiffRange, type GitDiffRange } from "@/lib/protocol/git";
import { failureOf, gitCall, type GitFailure } from "@/components/git/useGit";
import { useHost, useSession } from "@/lib/client/hosts";
import { useNarrow } from "../AgentDetail";
import type { DiffProofTargetOk } from "./diff-proof";
import "./diff-proof.css";

export interface DiffProofSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Request đang xem: chỉ để ghi heading, dữ liệu đều đã ghim trong `target`. */
  requestId: string;
  /** Cặp đã ghim (diffProofTarget ok) — worktree duy nhất theo nhánh của request. */
  target: DiffProofTargetOk;
  /** `tree.dirtyAtEnd` của chính request: caveat, không phải lý do từ chối. */
  dirtyAtEnd: boolean | null;
  /** Nút đã mở sheet: nhận lại focus sau khi dialog đóng hẳn. */
  opener: RefObject<HTMLElement | null>;
}

type Load =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "offline" }
  | { phase: "error"; failure: GitFailure }
  | { phase: "ready"; range: GitDiffRange | null };

/** Đọc lazy đúng cặp đã ghim; "Đọc lại" là nonce (một lần bấm), không retry tự động. */
function useDiffRange(target: DiffProofTargetOk, open: boolean): Load & { reload: () => void } {
  const session = useHost();
  const { status } = useSession();
  // Mạng chỉ được nhìn lúc MỞ: mạng về sau không tự đọc lại (§4 offline — không xếp hàng).
  const key = `${target.path}\n${target.baseSha}\n${target.candidateSha}`;
  const [state, setState] = useState<{ key: string; load: Load }>({ key: "", load: { phase: "idle" } });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!open) return;
    // Offline lúc mở: một dòng, không RPC nào.
    if (status !== "online") { setState({ key, load: { phase: "offline" } }); return; }
    let live = true;
    setState({ key, load: { phase: "loading" } });
    void gitCall(session, "git.diffRange", target.path, { baseSha: target.baseSha, candidateSha: target.candidateSha }).then(
      (raw) => { if (live) setState({ key, load: { phase: "ready", range: readDiffRange(raw) } }); },
      (error: unknown) => { if (live) setState({ key, load: { phase: "error", failure: failureOf(error) } }); },
    );
    return () => { live = false; };
    // Chỉ đọc lúc mở và khi bấm "Đọc lại": đổi trạng thái mạng sau đó không đọc lại (đúng ý §4).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, open, nonce, session]);
  const reload = (): void => { setNonce((n) => n + 1); };
  return state.key === key ? { ...state.load, reload } : { phase: open ? "loading" : "idle", reload };
}

/**
 * Vệ binh của sheet, mount trong thân dialog (chỉ khi dialog đang hiện): giữ Esc lại cho đúng sheet
 * này, rồi trả focus về nút mở khi thân biến mất (sau `close()` của kit — effect passive chạy sau
 * layout effect của kit). Dialog được tìm từ `host` ĐÚNG LÚC NHẬN PHÍM: ref của phần tử cha chưa gắn
 * khi layout effect của con chạy, nên không dò trước được.
 */
function DialogGuards({ host, opener, onClose }: { host: RefObject<HTMLElement | null>; opener: RefObject<HTMLElement | null>; onClose: (open: false) => void }) {
  const latest = useRef(onClose);
  latest.current = onClose;
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const dialog = host.current?.closest("dialog") as HTMLDialogElement | null;
      if (event.key !== "Escape" || !dialog?.open) return;
      // Chặn hành vi mặc định của phím (close watcher của trình duyệt): không `cancel` nào tới sheet này lẫn sheet cha.
      event.preventDefault();
      event.stopImmediatePropagation();
      latest.current(false);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [host]);
  useEffect(() => () => { opener.current?.focus({ preventScroll: true }); }, [opener]);
  return null;
}

export function DiffProofSheet({ open, onOpenChange, requestId, target, dirtyAtEnd, opener }: DiffProofSheetProps) {
  const { t } = useT();
  const narrow = useNarrow();
  const load = useDiffRange(target, open);
  const host = useRef<HTMLElement>(null);
  const headingId = `hv-dp-${requestId.slice(0, 8)}`;
  // SHA đã resolve phải đúng cặp đã ghim; khác thì không vẽ diff như thể đúng cặp (hợp đồng §2).
  const range = load.phase === "ready" ? load.range : null;
  const moved = range != null && (range.baseSha !== target.baseSha || range.candidateSha !== target.candidateSha);
  const retry = { label: t("ux.evidence.reload"), onSelect: load.reload };

  const body = (
    <section className="hv-dp" data-testid="diff-proof" aria-labelledby={headingId} data-request={requestId} ref={host} tabIndex={-1} data-autofocus>
      <DialogGuards host={host} opener={opener} onClose={onOpenChange} />
      <h3 className="hv-a4-label" id={headingId}>{t("ux.review.diffSource", { source: t("ux.review.sourceRange") })}</h3>
      <p className="hv-ev__line" data-testid="diff-proof-head">
        {target.repoName} · {target.repoLabel} · {t("ux.review.range", { base: `@${target.baseSha.slice(0, 7)}`, candidate: `@${target.candidateSha.slice(0, 7)}` })}
      </p>
      <p className="hv-dp__full" data-testid="diff-proof-full">
        <code className="hv-ev__hash" title={target.baseSha}>{target.baseSha}</code>
        <span aria-hidden="true">→</span>
        <code className="hv-ev__hash" title={target.candidateSha}>{target.candidateSha}</code>
      </p>
      {dirtyAtEnd === true && <p className="hv-ev__flag" data-testid="diff-proof-dirty">{t("ux.review.dirtyEnd")}</p>}
      {load.phase === "loading" && <p className="hv-a4-muted" aria-busy="true" data-testid="diff-proof-loading">{t("ux.review.loading")}</p>}
      {load.phase === "offline" && <p className="hv-ev__flag" data-testid="diff-proof-offline">{t("ux.review.offline")}</p>}
      {load.phase === "error" && (
        <ErrorState what={t("ux.review.readError")} why={[load.failure.code, load.failure.message].filter(Boolean).join(" · ")} next={retry} testId="diff-proof-error" />
      )}
      {load.phase === "ready" && range == null && <ErrorState what={t("ux.review.readError")} why="invalid_result" next={retry} testId="diff-proof-error" />}
      {moved && (
        <p className="hv-ev__flag" data-testid="diff-proof-changed" role="alert">
          {t("ux.review.changed")}
          {" "}
          <code className="hv-ev__hash" title={range.baseSha}>@{range.baseSha.slice(0, 7)}</code>
          <span aria-hidden="true">→</span>
          <code className="hv-ev__hash" title={range.candidateSha}>@{range.candidateSha.slice(0, 7)}</code>
        </p>
      )}
      {range != null && !moved && (
        range.text === ""
          ? <Empty message={t("git.changes.noDiff")} testId="diff-proof-empty" />
          : (
            <>
              <CodeBlock code={range.text} language="diff" filename={t("ux.review.sourceRange")} highlightLines={addedLines(range.text)} maxHeight="62vh" copyable wrap={narrow} />
              {range.truncated && <p className="hv-ev__flag" data-testid="diff-proof-truncated" role="status">{t("git.diffTruncated")} {t("ux.review.truncated")}</p>}
            </>
          )
      )}
    </section>
  );

  // Một bề mặt trên mọi khung: sheet đáy của kit (§3.3 Kit: Sheet).
  return <Sheet open={open} onOpenChange={onOpenChange} title={t("ux.review.diffTitle")} testId="diff-proof-sheet">{body}</Sheet>;
}
