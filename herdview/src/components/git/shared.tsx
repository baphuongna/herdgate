/*
 * Mảnh dùng chung giữa các tab Git: báo kết quả (toast), trạng thái tải/lỗi, nút và tuổi commit.
 */
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Empty, ErrorState, Loading, toast } from "@/components/kit";
import { useT, type Translator } from "@/lib/i18n";
import { ageOf, knownGitError } from "@/lib/client/git";
import { readGitOutcome } from "@/lib/protocol/git";
import type { GitFailure, GitLoad } from "./useGit";

/** Chữ cho người đọc từ một lỗi git: câu riêng cho mã đã biết, lời git cho phần còn lại. */
export function failureText(t: Translator["t"], failure: GitFailure): string {
  if (failure.code === "targetMoved" || failure.code === "sourceMoved" || failure.code === "guardFailedAfterMerge") {
    return `${t(`git.guard.${failure.code}`)} (${failure.message})`;
  }
  const known = knownGitError(failure.code);
  return known ? t(`git.error.${known}`) : failure.message || t("git.error.generic");
}

/** Toast sau một thao tác: lời git nếu có, không thì câu `done` của nút. */
export function useReport(): { ok: (raw: unknown, done: string) => void; fail: (error: unknown) => void } {
  const { t } = useT();
  return {
    ok: (raw, done) => {
      const message = readGitOutcome(raw).message;
      toast({ tone: "ok", message: message ? `${done} — ${message}` : done });
    },
    fail: (error) => toast({ tone: "danger", message: failureText(t, error as GitFailure) }),
  };
}

/** Vẽ một GitLoad: tải → khung xám; không có git → Empty; lỗi → ErrorState; xong → children(data). */
export function Loaded<T>({ load, children, testId }: { load: GitLoad<T>; children: (data: T) => ReactNode; testId?: string }) {
  const { t } = useT();
  if (load.phase === "loading") return <Loading rows={3} testId={testId && `${testId}-loading`} />;
  if (load.phase === "unavailable") return <Empty message={t("git.unavailable")} text={t("git.unavailableHint")} testId={testId && `${testId}-unavailable`} />;
  if (load.phase === "error") return <ErrorState what={t("git.loadFailed")} why={failureText(t, load.failure)} testId={testId && `${testId}-error`} />;
  return <>{children(load.data)}</>;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "primary" | "danger"; busy?: boolean };

export function Btn({ tone, busy, className, children, disabled, ...rest }: BtnProps) {
  return (
    <button type="button" className={`hv-git-btn${tone ? ` hv-git-btn--${tone}` : ""}${className ? ` ${className}` : ""}`} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {children}
    </button>
  );
}

/** "3 giờ trước" theo ngôn ngữ đang chọn. */
export function useAge(): (at: number) => string {
  const { t } = useT();
  return (at) => {
    const { unit, n } = ageOf(at, Date.now());
    return t(`git.age.${unit}`, { n });
  };
}

/** Ghi chú khi thiết bị chỉ được xem: thay cho các nút ghi. */
export function ReadOnlyNote() {
  const { t } = useT();
  return <p className="hv-git-note" data-testid="git-readonly">{t("git.readOnly")}</p>;
}
