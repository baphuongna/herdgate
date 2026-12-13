"use client";

/*
 * Evidence per request (jobs 5, 6): the report, the verification that was bound to it, the metrics, and the diff proof.
 * Layout borrowed from the base `tool-call-card` (T3: a header with status, then folded details). Hand-built, and why:
 * `tool-call-card` hard-codes English ("Failed", "Show all", "Retry") and draws one JSON call, while a verification has
 * a state machine (verified / partial / failed / mismatch ...) that must read as words, never as colour alone.
 * Built from T2: base badge, button. The state rule is `ui/agents/evidence/evidence-model.ts`, unchanged: this file
 * presents `evidenceOf` and `metricsOf`, it never re-derives "verified".
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { useT, type MessageKey } from "@/lib/i18n";
import { evidenceOf, formatCost, metricsOf, type EvidenceKind } from "@/ui/agents/evidence/evidence-model";
import type { Subagent } from "@/lib/protocol/subagents";
import { DiffProof } from "./DiffProof.tsx";
import { useWorkerReport } from "./useWorkerDetail.ts";

const TONE: Record<EvidenceKind, "neutral" | "success" | "warning" | "danger" | "info"> = {
  loading: "neutral", progress: "info", truncated: "warning", unverified: "neutral", mismatch: "danger",
  failed: "danger", dry_run: "warning", partial: "warning", verified: "success",
};
const UNIT: Record<string, MessageKey> = { turns: "ux.evidence.unit.turns", toolCalls: "ux.evidence.unit.calls", toolErrors: "ux.evidence.unit.calls", compactions: "ux.evidence.unit.times" };

type State = ReturnType<typeof evidenceOf>;
type Report = NonNullable<Parameters<typeof evidenceOf>[0]["report"]>;
type Metrics = ReturnType<typeof metricsOf>;
type Verification = NonNullable<State["verification"]>;

const NO_VALUE = "—";
const SHORT_SHA = 12;
const SHORT_HEAD = 7;

function EvidenceHeader({ requestId, state }: { requestId: string; state: State }) {
  const { t } = useT();
  return (
    <header className="flex flex-wrap items-center gap-2">
      <h3 className="m-0 text-sm font-semibold">{t("ux.evidence.title", { id: requestId.slice(0, 8) })}</h3>
      <Badge tone={TONE[state.kind]} dot data-testid={TESTID.agents.evidenceState}>{t(`ux.evidence.state.${state.kind}` as MessageKey)}</Badge>
      {state.historical && <span className="text-xs text-(--aui-muted)">{t("ux.evidence.historical")}</span>}
    </header>
  );
}

function ReportBody({ report }: { report: Report }) {
  const { t } = useT();
  return (
    <div data-testid={TESTID.agents.evidenceReport}>
      {report.reply !== null ? <p className="m-0 whitespace-pre-wrap text-sm">{report.reply}</p>
        : report.progress !== null ? <><p className="m-0 text-xs text-(--aui-muted)">{t("ux.evidence.progress")}</p><p className="m-0 whitespace-pre-wrap text-sm">{report.progress}</p></>
          : <p className="m-0 text-sm text-(--aui-muted)">{t("agents5.detail.noReply")}</p>}
      {report.truncated && <p className="m-0 mt-1 text-xs text-(--aui-warning)">{t("ux.evidence.partial")}</p>}
    </div>
  );
}

interface VerificationProps { verification: Verification; state: State; report: Report | null }

function VerificationFacts({ verification, state, report }: VerificationProps) {
  const { t } = useT();
  const copyHash = async (hash: string): Promise<void> => {
    try { await navigator.clipboard.writeText(hash); toast({ tone: "ok", message: t("ux.evidence.copied") }); }
    catch { toast({ tone: "danger", message: t("ux.evidence.copyFailed") }); }
  };
  const source = verification.source === "attach" ? t("ux.evidence.sourceAttach") : verification.source === "run" ? t("ux.evidence.sourceRun") : t("ux.evidence.unknown");
  const headMatch = state.head.match === "match" ? t("ux.evidence.headMatch")
    : state.head.match === "differ" ? t("ux.evidence.headDiffer", { head: report?.tree?.headAtEnd?.slice(0, SHORT_HEAD) ?? NO_VALUE })
      : t("ux.evidence.headUnknown");
  const hash = verification.reportHash;
  return (
    <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
      <dt className="text-(--aui-muted)">{t("ux.evidence.sourceLabel")}</dt>
      <dd className="m-0">{source}</dd>
      <dt className="text-(--aui-muted)">{t("ux.evidence.head")}</dt>
      <dd className="m-0 font-mono">{state.head.sha?.slice(0, SHORT_SHA) ?? NO_VALUE} · {headMatch}</dd>
      <dt className="text-(--aui-muted)">{t("ux.evidence.reportHash")}</dt>
      <dd className="m-0 flex items-center gap-2 font-mono">
        <span className="break-all">{hash ?? NO_VALUE}</span>
        {hash !== null && <Button size="sm" variant="ghost" data-testid={TESTID.agents.evidenceCopy} onClick={() => void copyHash(hash)}>{t("ux.evidence.copy")}</Button>}
      </dd>
      <dt className="text-(--aui-muted)">{t("ux.evidence.exit")}</dt>
      <dd className="m-0">{verification.exit === null ? NO_VALUE : t("ux.evidence.exitCode", { code: verification.exit })}</dd>
      <dt className="text-(--aui-muted)">{t("ux.evidence.dirty")}</dt>
      <dd className="m-0">{verification.dirty === null ? t("ux.evidence.unknown") : verification.dirty ? t("ux.evidence.dirty") : t("ux.evidence.clean")}</dd>
    </dl>
  );
}

function SuiteFindings({ state }: { state: State }) {
  const { t } = useT();
  const { summary, suites } = state;
  return (
    <>
      {summary !== null && summary !== undefined && (
        <p className="m-0 text-xs" data-testid={TESTID.agents.evidenceSuites}>
          {t("ux.evidence.summary", { pass: summary.pass, fail: summary.fail, timeout: summary.timeout, refused: summary.refused, skipped: summary.skipped })}
        </p>
      )}
      {suites.failed.length + suites.skipped.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-xs">
          {suites.failed.map((suite) => <li key={`f:${suite.name}:${suite.build}`} className="text-(--aui-danger)">{t("ux.evidence.finding", { suite: suite.name, status: suite.status })}{suite.reason ? ` · ${suite.reason}` : ""}</li>)}
          {suites.skipped.map((suite) => <li key={`s:${suite.name}:${suite.build}`} className="text-(--aui-muted)">{t("ux.evidence.skipped", { name: suite.name, reason: t(`ux.evidence.skipKind.${suite.skipKind ?? "unknown"}` as MessageKey) })}</li>)}
        </ul>
      )}
    </>
  );
}

function MetricsTable({ rows }: { rows: Extract<Metrics, { rows: unknown }>["rows"] }) {
  const { t } = useT();
  return (
    <table className="w-full border-collapse text-xs">
      <thead><tr><th className="text-left font-normal text-(--aui-muted)">{t("ux.evidence.metricColumn")}</th><th className="text-right font-normal text-(--aui-muted)">{t("ux.evidence.valueColumn")}</th><th className="text-left font-normal text-(--aui-muted)">{t("ux.evidence.unitColumn")}</th></tr></thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <td>{t(`ux.evidence.metric.${row.key}` as MessageKey)}</td>
            <td className="text-right tabular-nums">{row.value === null ? NO_VALUE : row.value.toLocaleString()}</td>
            <td className="text-(--aui-muted)">{t(UNIT[row.key] ?? "ux.evidence.unit.tokens")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MetricsBlock({ metrics }: { metrics: Metrics }) {
  const { t } = useT();
  return (
    <div data-testid={TESTID.agents.evidenceMetrics}>
      <h4 className="m-0 mb-1 text-xs font-semibold">{t("ux.evidence.metrics")}</h4>
      {metrics.kind === "none" ? <p className="m-0 text-xs text-(--aui-muted)">{t("ux.evidence.noUsage")}</p> : <MetricsTable rows={metrics.rows} />}
      {metrics.kind === "partial" && <p className="m-0 text-xs text-(--aui-warning)">{t("ux.evidence.incomplete")}</p>}
      {metrics.cost !== null && <p className="m-0 text-xs">{t("ux.evidence.cost", { amount: formatCost(metrics.cost.total) })} · {t(`ux.evidence.costBasis.${metrics.cost.basis}` as MessageKey)}</p>}
      {metrics.context !== null && <p className="m-0 text-xs">{t("ux.evidence.context", { used: metrics.context.used, limit: metrics.context.limit })}</p>}
    </div>
  );
}

export function EvidencePanel({ worker, requestId, current }: { worker: Pick<Subagent, "id" | "request">; requestId: string; current: boolean }) {
  const { t } = useT();
  const load = useWorkerReport(worker.id, requestId);
  const report = load.phase === "ready" ? load.data : null;
  const state = evidenceOf({ report, requestId, request: current ? worker.request : null, current, workerId: worker.id });
  const metrics = metricsOf(report?.usage ?? null);
  const verification = state.verification;

  if (load.phase === "error") return <p role="alert" className="text-sm text-(--aui-danger)">{t("ux.evidence.readError")}</p>;
  return (
    <section className="flex flex-col gap-3" data-testid={TESTID.agents.evidence} data-request={requestId} data-state={state.kind}>
      <EvidenceHeader requestId={requestId} state={state} />
      {state.kind === "loading" && <p className="m-0 text-xs text-(--aui-muted)">{t("ux.evidence.loading")}</p>}
      {state.missing.length > 0 && state.kind === "mismatch" && <p className="m-0 text-xs text-(--aui-danger)">{t("ux.evidence.missing", { field: state.missing.join(", ") })}</p>}
      {report !== null && <ReportBody report={report} />}
      {verification === null && state.kind === "unverified" && <p className="m-0 text-xs text-(--aui-muted)">{t("ux.evidence.unverified")}</p>}
      {verification !== null && <VerificationFacts verification={verification} state={state} report={report} />}
      <SuiteFindings state={state} />
      <MetricsBlock metrics={metrics} />
      {report !== null && state.kind !== "mismatch" && <DiffProof report={report} requestId={requestId} workerId={worker.id} />}
    </section>
  );
}
