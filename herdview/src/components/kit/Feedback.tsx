/*
 * Kit recipe 12 — Feedback: the four states every surface shares (blueprint §6.1 #12, §7.3,
 * §8.8): Empty = one sentence + one action; ErrorState = three lines (what happened · why · what
 * you can do); Loading = skeletons at exactly Row size so the list never jumps; Spinner for a
 * busy control. Free bases: `empty-state`, `skeleton`, `spinner`.
 */
import type { ReactNode } from "react";
import { EmptyState } from "@confluence/components/empty-state/index";
import "@confluence/components/empty-state/index.css";
import { Skeleton } from "@confluence/components/skeleton/index";
import "@confluence/components/skeleton/index.css";
import { Spinner as FreeSpinner } from "@confluence/components/spinner/index";
import "@confluence/components/spinner/index.css";
import { useT } from "@/lib/i18n";

export function Empty({ message, action, testId }: { message: string; action?: ReactNode; testId?: string }) {
  return <EmptyState className="hv-empty" bare icon={null} title={message} action={action} {...(testId != null ? { "data-testid": testId } : {})} />;
}

export type ErrorNext = { label: string; onSelect: () => void };

function isNextAction(node: ReactNode | ErrorNext): node is ErrorNext {
  return typeof node === "object" && node !== null && "onSelect" in node && !("type" in node);
}

/** Three lines, no more: what happened · why · the one thing to do about it (§8.8). */
export function ErrorState({ what, why, next, testId }: { what: string; why?: string; next?: ReactNode | ErrorNext; testId?: string }) {
  return (
    <div className="hv-error" role="alert" data-testid={testId}>
      <p className="hv-error__what">{what}</p>
      {why != null && <p className="hv-error__why">{why}</p>}
      {next != null && (
        isNextAction(next)
          ? <button type="button" className="hv-error__next" onClick={next.onSelect}>{next.label}</button>
          : <p className="hv-error__next-line">{next}</p>
      )}
    </div>
  );
}

/** Skeleton rows at the same height as the Row recipe (var(--hv-row) / var(--hv-row-touch)). */
export function Loading({ rows = 3, testId }: { rows?: number; testId?: string }) {
  const { t } = useT();
  return (
    <div className="hv-loading" role="status" aria-label={t("kit.loading")} data-testid={testId}>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} width="100%" height="var(--hv-kit-row)" />
      ))}
    </div>
  );
}

export function Spinner({ size, label, testId }: { size?: number; label?: string; testId?: string }) {
  const { t } = useT();
  return <FreeSpinner size={size} label={label ?? t("kit.loading")} data-testid={testId} />;
}
