/*
 * O8-2 — FleetHealth (design Operate §3.3, §5): one host's health by source, text first. The layers
 * of the host each with their own mark; then a table of the host's samples — source, subject, state,
 * failures, p50/p95 only where they are, and when it was measured. A queue reading is a line of its
 * own (its kind, its depth, its ceiling or "ceiling unknown"); quota is one line saying there is no
 * source yet. Kit pieces and plain HTML only (D07): no vendor chart, no number on a tooltip alone,
 * nothing written to the host. "Check again" names its host and keeps its place while a read is in
 * flight; the section carries exactly one polite status (the state pill) and one alert for a failed read.
 */
import { type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { gateHostOf } from "@/lib/client/cloudHosts";
import type { HostId } from "@/lib/client/hosts";
import { useT, type MessageKey, type Translator } from "@/lib/i18n";
import { SectionHeader, StatusPill } from "@/components/kit";
import { WINDOW_LABEL, type HealthRow, type HealthState, type LayerObservation, type ProbeRow } from "./health-model";
import "@/styles/health.css";

/** Design §5's `availability`: the one word for the section, the read in flight, the read that failed. */
export interface SourceState {
  state: HealthState;
  reading: boolean;
  readError: string | null;
}
export interface FleetHealthProps {
  target: HostId;
  /** What the host is called on this page: the heading and the button's name carry it. */
  hostName: string;
  layers: readonly LayerObservation[];
  rows: readonly HealthRow[];
  availability: SourceState;
  /** Reads this host again — and only this host. */
  onCheck?: (host: HostId) => void;
  testId?: string;
}

const STATE_KEY: Record<HealthState, MessageKey> = {
  checking: "ux.ops.state.checking", current: "ux.ops.state.current", partial: "ux.ops.state.partial",
  noSource: "ux.ops.state.noSource", stale: "ux.ops.stale",
};
const STATE_TONE: Record<HealthState, "info" | "success" | "warning" | "neutral"> = {
  checking: "info", current: "success", partial: "warning", noSource: "neutral", stale: "warning",
};
const PROBE_KEY: Record<ProbeRow["probeKind"], MessageKey> = {
  rpc: "ux.ops.probe.rpc", "backend.status": "ux.ops.probe.backend.status", "gate.hello": "ux.ops.probe.gate.hello", "device.rpc": "ux.ops.probe.device.rpc",
};
/** The families the page has a word for; any other code is not drawn (never a raw id). */
const FAMILY_KEY: Record<string, MessageKey> = {
  terminal: "ux.ops.family.terminal", pane: "ux.ops.family.pane", workspace: "ux.ops.family.workspace", tab: "ux.ops.family.tab",
  machine: "ux.ops.family.machine", agent: "ux.ops.family.agent", file: "ux.ops.family.file", server: "ux.ops.family.server",
  doc: "ux.ops.family.doc", worktree: "ux.ops.family.worktree", templates: "ux.ops.family.templates", session: "ux.ops.family.session",
  layout: "ux.ops.family.layout", other: "ux.ops.family.other",
};
const COLS: readonly MessageKey[] = ["ux.ops.col.source", "ux.ops.col.subject", "ux.ops.col.state", "ux.ops.col.failed", "ux.ops.col.latency", "ux.ops.col.at"];

const timeOf = (iso: string, lang: Translator["lang"]): string =>
  new Intl.DateTimeFormat(lang === "vi" ? "vi-VN" : "en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(iso));

export function FleetHealth({ target, hostName, layers, rows, availability, onCheck, testId = "fleet-health" }: FleetHealthProps) {
  const { t, lang } = useT();
  const side = (source: "adapter" | "browser"): string => t(source === "adapter" ? "ux.ops.layer.adapter" : "ux.ops.source.browser");
  const state = (row: { state: "current" | "stale" | "few" | "none" }): string =>
    row.state === "few" ? t("ux.ops.few", { n: (row as ProbeRow).n }) : row.state === "stale" ? t("ux.ops.stale") : t("ux.ops.state.current");
  const cell = (label: MessageKey, body: ReactNode, key: string): ReactNode => <td key={key} data-label={t(label)}>{body}</td>;
  const cellsOf = (row: HealthRow): ReactNode => {
    if (row.kind === "probe") {
      const family = row.family ? FAMILY_KEY[row.family] : undefined;
      const subject = row.gate ? `${t("ux.ops.layer.gate")} ${gateHostOf(row.gate)}` : [row.backend, family ? t(family) : null].filter(Boolean).join(" · ");
      const latency = [row.p50Ms === null ? null : `${t("ux.ops.p50")} ${row.p50Ms} ms`, row.p95Ms === null ? null : `${t("ux.ops.p95")} ${row.p95Ms} ms`].filter(Boolean).join(" · ") || "—";
      return [
        cell("ux.ops.col.source", <>{t("ux.ops.latency", { kind: t(PROBE_KEY[row.probeKind]), n: row.n, period: WINDOW_LABEL })}<small className="hv-health__side"> · {side(row.source)}</small></>, "source"),
        cell("ux.ops.col.subject", subject, "subject"),
        cell("ux.ops.col.state", state(row), "state"),
        cell("ux.ops.col.failed", row.failed > 0 ? t("ux.ops.failed", { n: row.failed }) : "—", "failed"),
        cell("ux.ops.col.latency", latency, "latency"),
        cell("ux.ops.col.at", t("ux.ops.lastAt", { time: timeOf(row.observedAt, lang) }), "at"),
      ];
    }
    if (row.kind === "queue") {
      const ceiling = row.max === null ? t("ux.ops.queue.uncapped") : t("ux.ops.queue.max", { max: row.max });
      return [
        cell("ux.ops.col.source", t("ux.ops.queue", { kind: t(`ux.ops.queuekind.${row.queueKind}`), count: row.depth }), "source"),
        cell("ux.ops.col.subject", `${t("ux.ops.queue.subject")} · ${ceiling}`, "subject"),
        cell("ux.ops.col.state", state(row), "state"),
        cell("ux.ops.col.failed", side(row.source), "failed"),
        cell("ux.ops.col.latency", "—", "latency"),
        cell("ux.ops.col.at", t("ux.ops.lastAt", { time: timeOf(row.observedAt, lang) }), "at"),
      ];
    }
    return null;
  };
  const lineOf = (row: HealthRow): string => {
    if (row.kind === "none") return `${t("ux.ops.noSample")} (${side(row.source)})`;
    return row.kind === "emptyWindow" ? t("ux.ops.noneInWindow", { period: WINDOW_LABEL }) : t("ux.ops.quota.none");
  };
  return (
    <section className="hv-health" aria-label={t("ux.ops.health", { host: hostName })} aria-busy={availability.reading || undefined}
      data-testid={testId} data-state={availability.state} data-host={target}>
      <div className="hv-health__head">
        <SectionHeader as="h2" label={t("ux.ops.health", { host: hostName })} testId={`${testId}-head`} />
        <div className="hv-health__tools">
          <StatusPill tone={STATE_TONE[availability.state]} label={t(STATE_KEY[availability.state])} live={availability.reading} testId={`${testId}-state`} />
          {onCheck && (
            <Button variant="secondary" size="sm" icon={<RefreshCw size={14} aria-hidden="true" />} disabled={availability.reading}
              aria-label={`${t("ux.ops.checkAgain")}: ${hostName}`} onClick={() => onCheck(target)} data-testid={`${testId}-check`}>
              {t("ux.ops.checkAgain")}
            </Button>
          )}
        </div>
      </div>
      <dl className="hv-health__layers" data-testid={`${testId}-layers`}>
        {layers.map((layer) => {
          const name = layer.source === "gate" ? `${t("ux.ops.layer.gate")} ${gateHostOf(layer.id)}` : layer.source === "adapter" ? t("ux.ops.layer.adapter") : layer.id;
          return (
            <div key={`${layer.source}:${layer.id}`} className="hv-health__layer" data-layer={layer.source} data-state={layer.state} data-id={layer.source === "gate" ? gateHostOf(layer.id) : layer.id}>
              <dt>{name}</dt>
              <dd>
                {t(layer.state === "current" ? "ux.ops.state.current" : layer.state === "error" ? "ux.ops.layer.error" : "ux.ops.layer.unknown")}
                {layer.detail ? ` — ${layer.detail}` : ""}
                {layer.at ? ` · ${t("ux.ops.confirmedAt", { time: timeOf(layer.at, lang) })}` : ""}
              </dd>
            </div>
          );
        })}
      </dl>
      {availability.readError && <p role="alert" className="hv-health__error" data-testid={`${testId}-error`}>{t("ux.ops.readFailed", { error: availability.readError })}</p>}
      <table className="hv-health__table" data-testid={`${testId}-rows`}>
        <caption className="hv-sr-only">{t("ux.ops.health", { host: hostName })}</caption>
        <thead><tr>{COLS.map((col) => <th key={col} scope="col">{t(col)}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => row.kind === "probe" || row.kind === "queue"
            ? <tr key={row.key} data-kind={row.kind} data-state={row.state} data-source={row.source}>{cellsOf(row)}</tr>
            : <tr key={row.key} data-kind={row.kind} className="hv-health__line"><td colSpan={COLS.length}>{lineOf(row)}</td></tr>)}
        </tbody>
      </table>
    </section>
  );
}
