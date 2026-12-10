"use client";

/* Skeleton rows while a list is read (09-screen-pattern: skeleton before data, never a cached "online"). */
import { EmptyState } from "@tavrix/components/empty-state";
import { Loading, Skeleton } from "@tavrix/components/skeleton";
import { TESTID } from "../../../scripts/testids.ts";
import { useT } from "@/lib/i18n";

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  const { t } = useT();
  return (
    <Loading label={t("machines.loadingAria")} className="flex flex-col gap-2" data-testid={TESTID.agents.loading}>
      {Array.from({ length: rows }, (_, index) => <Skeleton key={index} height={48} radius={8} />)}
    </Loading>
  );
}

/** The base EmptyState takes a title and an action only: a hint goes under it, the testid on the wrapper. */
export function Empty({ title, hint, testId }: { title: string; hint?: string; testId?: string }) {
  return (
    <div data-testid={testId} className="flex flex-col items-center gap-1">
      <EmptyState title={title} />
      {hint !== undefined && <p className="m-0 text-center text-xs text-(--aui-muted)">{hint}</p>}
    </div>
  );
}
