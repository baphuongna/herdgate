"use client";

/*
 * Host health (ticket 06, job 9): one host's health by source, text first. The layers of the host (Gate, adapter,
 * backend) each with their own mark, then a table of the samples the adapter measured: source, subject, state,
 * failures, p50/p95 only where they exist, and when. Layout borrowed from base `data-table` (T3, read not imported).
 * Honest by construction: read once when the section mounts and when "Check again" is pressed, never polled; the
 * marks of the last answered read stay (with their own times) while the host is away, so an offline host is not
 * "0"; a failed read is one alert naming its cause; quota says there is no source yet.
 */
import { Badge, type BadgeTone } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TESTID } from "../../../scripts/testids.ts";
import { gateHostOf } from "@/lib/client/cloudHosts";
import { type HostSession } from "@/lib/client/hosts";
import { type MessageKey, useT, type Translator } from "@/lib/i18n";
import { WINDOW_LABEL, type HealthRow, type HealthState, type ProbeRow } from "@/ui/machines/health-model";
import { useHostHealth } from "@/ui/machines/useHostHealth";

const STATE_KEY: Record<HealthState, MessageKey> = {
  checking: "ux.ops.state.checking", current: "ux.ops.state.current", partial: "ux.ops.state.partial", noSource: "ux.ops.state.noSource", stale: "ux.ops.stale",
};
const STATE_TONE: Record<HealthState, BadgeTone> = { checking: "info", current: "success", partial: "warning", noSource: "neutral", stale: "warning" };
const PROBE_KEY: Record<ProbeRow["probeKind"], MessageKey> = {
  rpc: "ux.ops.probe.rpc", "backend.status": "ux.ops.probe.backend.status", "gate.hello": "ux.ops.probe.gate.hello", "device.rpc": "ux.ops.probe.device.rpc",
};
const FAMILY_KEY: Record<string, MessageKey> = {
  terminal: "ux.ops.family.terminal", pane: "ux.ops.family.pane", workspace: "ux.ops.family.workspace", tab: "ux.ops.family.tab",
  machine: "ux.ops.family.machine", agent: "ux.ops.family.agent", file: "ux.ops.family.file", server: "ux.ops.family.server",
  doc: "ux.ops.family.doc", worktree: "ux.ops.family.worktree", templates: "ux.ops.family.templates", session: "ux.ops.family.session",
  layout: "ux.ops.family.layout", other: "ux.ops.family.other",
};
const COLS: readonly MessageKey[] = ["ux.ops.col.source", "ux.ops.col.subject", "ux.ops.col.state", "ux.ops.col.failed", "ux.ops.col.latency", "ux.ops.col.at"];

const timeOf = (iso: string, lang: Translator["lang"]): string =>
  new Intl.DateTimeFormat(lang === "vi" ? "vi-VN" : "en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(iso));

export function HealthSection({ host, hostName }: { host: HostSession; hostName: string }) {
  const { t, lang } = useT();
  const health = useHostHealth(host);
  const side = (source: "adapter" | "browser"): string => t(source === "adapter" ? "ux.ops.layer.adapter" : "ux.ops.source.browser");
  const rowState = (row: { state: "current" | "stale" | "few" | "none" }): string =>
    row.state === "few" ? t("ux.ops.few", { n: (row as ProbeRow).n }) : row.state === "stale" ? t("ux.ops.stale") : t("ux.ops.state.current");
  const lineOf = (row: HealthRow): string => {
    if (row.kind === "none") return `${t("ux.ops.noSample")} (${side(row.source as "adapter" | "browser")})`;
    return row.kind === "emptyWindow" ? t("ux.ops.noneInWindow", { period: WINDOW_LABEL }) : t("ux.ops.quota.none");
  };
  const cells = (row: HealthRow): string[] | null => {
    if (row.kind === "probe") {
      const family = row.family ? FAMILY_KEY[row.family] : undefined;
      const subject = row.gate ? `${t("ux.ops.layer.gate")} ${gateHostOf(row.gate)}` : [row.backend, family ? t(family) : null].filter(Boolean).join(" · ");
      const percentiles = [
        row.p50Ms === null ? null : `${t("ux.ops.p50")} ${row.p50Ms} ms`,
        row.p95Ms === null ? null : `${t("ux.ops.p95")} ${row.p95Ms} ms`,
      ];
      const latency = percentiles.filter(Boolean).join(" · ") || "—";
      const title = t("ux.ops.latency", { kind: t(PROBE_KEY[row.probeKind]), n: row.n, period: WINDOW_LABEL });
      return [
        `${title} · ${side(row.source)}`, subject, rowState(row),
        row.failed > 0 ? t("ux.ops.failed", { n: row.failed }) : "—", latency,
        t("ux.ops.lastAt", { time: timeOf(row.observedAt, lang) }),
      ];
    }
    if (row.kind === "queue") {
      const ceiling = row.max === null ? t("ux.ops.queue.uncapped") : t("ux.ops.queue.max", { max: row.max });
      return [
        t("ux.ops.queue", { kind: t(`ux.ops.queuekind.${row.queueKind}`), count: row.depth }),
        `${t("ux.ops.queue.subject")} · ${ceiling}`, rowState(row), side(row.source), "—",
        t("ux.ops.lastAt", { time: timeOf(row.observedAt, lang) }),
      ];
    }
    return null;
  };

  return (
    <section
      data-testid={TESTID.machines.health} data-state={health.state} data-host={health.target}
      aria-busy={health.reading || undefined} aria-label={t("ux.ops.health", { host: hostName })}
      className="flex flex-col gap-3"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t("ux.ops.health", { host: hostName })}</h2>
        <div className="flex items-center gap-2">
          <Badge tone={STATE_TONE[health.state]} live={health.reading} data-testid={TESTID.machines.healthState}>{t(STATE_KEY[health.state])}</Badge>
          <Button
            size="sm" variant="secondary" data-testid={TESTID.machines.healthCheck} disabled={health.reading}
            aria-label={`${t("ux.ops.checkAgain")}: ${hostName}`} onClick={() => void health.check()}
          >{t("ux.ops.checkAgain")}</Button>
        </div>
      </header>
      <dl data-testid={TESTID.machines.healthLayers} className="flex flex-col gap-1 text-sm">
        {health.layers.map((layer) => {
          const name = layer.source === "gate" ? `${t("ux.ops.layer.gate")} ${gateHostOf(layer.id)}` : layer.source === "adapter" ? t("ux.ops.layer.adapter") : layer.id;
          return (
            <div key={`${layer.source}:${layer.id}`} data-layer={layer.source} data-state={layer.state} className="flex flex-wrap gap-x-2">
              <dt className="font-medium">{name}</dt>
              <dd>
                {t(layer.state === "current" ? "ux.ops.state.current" : layer.state === "error" ? "ux.ops.layer.error" : "ux.ops.layer.unknown")}
                {layer.detail ? ` — ${layer.detail}` : ""}
                {layer.at ? ` · ${t("ux.ops.confirmedAt", { time: timeOf(layer.at, lang) })}` : ""}
              </dd>
            </div>
          );
        })}
      </dl>
      {health.readError && <p role="alert" data-testid={TESTID.machines.healthError} className="text-sm">{t("ux.ops.readFailed", { error: health.readError })}</p>}
      <div className="overflow-x-auto">
        <table data-testid={TESTID.machines.healthRows} className="w-full text-left text-sm">
          <caption className="sr-only">{t("ux.ops.health", { host: hostName })}</caption>
          <thead><tr>{COLS.map((col) => <th key={col} scope="col" className="px-2 py-1 font-medium opacity-70">{t(col)}</th>)}</tr></thead>
          <tbody>
            {health.rows.map((row) => {
              const values = cells(row);
              const rowLine = "border-t border-[var(--aui-border)]";
              return values ? (
                <tr key={row.key} data-kind={row.kind} data-state={row.kind === "probe" || row.kind === "queue" ? row.state : undefined} className={rowLine}>
                  {values.map((value, index) => <td key={COLS[index]} className="px-2 py-1">{value}</td>)}
                </tr>
              ) : (
                <tr key={row.key} data-kind={row.kind} className={rowLine}>
                  <td colSpan={COLS.length} className="px-2 py-1 opacity-80">{lineOf(row)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
