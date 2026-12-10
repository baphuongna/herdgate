"use client";

/*
 * Release evidence (job 8): the release list of this host (`release.list`) and, for the one picked, its six proof steps
 * (`release.read`). Read-only: nothing here creates a tag or starts a release. Offline keeps the last read and says so
 * ("observed at ..."), it never claims "serving" from a cache. Hand-built on base badge/button: the base `commit-trail`
 * is a commit graph with English words and no proof model; the status rules are `protocol/release.ts`.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { Empty, ListSkeleton } from "./ListSkeleton.tsx";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useSession } from "@/lib/client/hosts";
import { useT, type MessageKey } from "@/lib/i18n";
import { RELEASE_STEPS, type ReleaseStatus, type StepProof } from "@/lib/protocol/release";
import { useReleaseList, useReleaseRecord } from "@/ui/release/use-releases";

const TONE: Record<ReleaseStatus, "success" | "info" | "neutral" | "danger"> = { "verified-serving": "success", "approved-unprobed": "info", unproven: "neutral", failed: "danger" };
const STATE_KEY: Record<ReleaseStatus, MessageKey> = { "verified-serving": "ux.release.state.serving", "approved-unprobed": "ux.release.state.approved", unproven: "ux.release.state.unproven", failed: "ux.release.state.failed" };
const STEP_WORD: Record<StepProof["status"], MessageKey> = { pass: "ux.release.pass", fail: "ux.release.fail", pending: "ux.release.pendingWord", skipped: "ux.release.skippedStep" };

function Steps({ releaseId, online }: { releaseId: string; online: boolean }) {
  const { t } = useT();
  const { load } = useReleaseRecord(releaseId, online);
  if (load.phase === "loading") return <ListSkeleton />;
  if (load.phase === "missing") return <p className="m-0 text-xs text-(--aui-muted)">{t("ux.release.missing")}</p>;
  if (load.phase === "error") return <p role="alert" className="m-0 text-xs text-(--aui-danger)">{t("ux.release.readError")}</p>;
  const byStep = new Map(load.record.steps.map((step) => [step.step, step]));
  return (
    <ol className="m-0 flex list-none flex-col gap-1 p-0 text-xs" data-testid={TESTID.agents.releaseDetail}>
      {RELEASE_STEPS.map((id) => {
        const step = byStep.get(id);
        return (
          <li key={id} data-testid={TESTID.agents.releaseStep} data-step={id} data-status={step?.status ?? "missing"} className="flex flex-wrap items-center gap-2">
            <span className="min-w-40 font-medium">{t(`ux.release.${id}` as MessageKey)}</span>
            <Badge tone={step === undefined ? "neutral" : step.status === "pass" ? "success" : step.status === "fail" ? "danger" : "neutral"}>{step === undefined ? t("ux.release.missing") : t(STEP_WORD[step.status])}</Badge>
            {step?.status === "fail" && step.expected !== null && <span className="text-(--aui-danger)">{t("ux.release.mismatch", { expected: step.expected, observed: step.observed ?? "—" })}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function ReleasePanel() {
  const { t } = useT();
  const session = useSession();
  const online = session.status === "online";
  const { load, reread } = useReleaseList(online);
  const [picked, setPicked] = useState<string | null>(null);

  if (load.phase === "loading") return <ListSkeleton />;
  if (load.phase === "error") {
    return (
      <div role="alert" className="flex items-center gap-2 text-sm text-(--aui-danger)">
        {t("ux.release.historyError")}: {load.message}
        <Button size="sm" variant="secondary" onClick={reread}>{t("agents5.retry")}</Button>
      </div>
    );
  }
  const { records, observedAt } = load.page;
  if (records.length === 0) return <Empty title={t("ux.release.empty")} hint={t("ux.release.emptyHint")} />;
  return (
    <section className="flex flex-col gap-2" data-testid={TESTID.agents.release} aria-label={t("ux.release.history")}>
      {!online && <p className="m-0 text-xs text-(--aui-muted)">{t("agents6.observedAt", { time: new Date(observedAt).toLocaleTimeString() })}</p>}
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {records.map((record) => (
          <li key={record.releaseId} data-testid={TESTID.agents.releaseRow} data-key={record.releaseId} data-health={record.status} className="rounded-md border border-(--aui-border) p-2">
            <button type="button" onClick={() => setPicked(picked === record.releaseId ? null : record.releaseId)} className="flex w-full flex-wrap items-center gap-2 bg-transparent p-0 text-left text-sm text-(--aui-text)" aria-expanded={picked === record.releaseId}>
              <span className="font-semibold">{record.version}</span>
              <span className="font-mono text-xs text-(--aui-muted)">{record.commit.slice(0, 8)}</span>
              <Badge tone={TONE[record.status]} dot>{t(online ? STATE_KEY[record.status] : "ux.release.state.unproven")}</Badge>
              {record.failed.length > 0 && <span className="text-xs text-(--aui-danger)">{t("ux.release.failedSteps", { steps: record.failed.join(", ") })}</span>}
              <span className="ml-auto text-xs text-(--aui-muted)">{t("ux.release.deploys", { n: record.deploys })}</span>
            </button>
            {picked === record.releaseId && <div className="mt-2"><Steps releaseId={record.releaseId} online={online} /></div>}
          </li>
        ))}
      </ul>
    </section>
  );
}
