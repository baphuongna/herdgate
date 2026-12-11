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
import { type HostSession } from "@/lib/client/hosts";
import { type MessageKey, useT } from "@/lib/i18n";
import type { HealthState } from "@/ui/machines/health-model";
import { useHostHealth } from "@/ui/machines/useHostHealth";
import { HealthLayers, HealthTable } from "./HealthParts.tsx";

const STATE_KEY: Record<HealthState, MessageKey> = {
  checking: "ux.ops.state.checking", current: "ux.ops.state.current", partial: "ux.ops.state.partial", noSource: "ux.ops.state.noSource", stale: "ux.ops.stale",
};
const STATE_TONE: Record<HealthState, BadgeTone> = { checking: "info", current: "success", partial: "warning", noSource: "neutral", stale: "warning" };

export function HealthSection({ host, hostName }: { host: HostSession; hostName: string }) {
  const { t } = useT();
  const health = useHostHealth(host);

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
      <HealthLayers layers={health.layers} />
      {health.readError && <p role="alert" data-testid={TESTID.machines.healthError} className="text-sm">{t("ux.ops.readFailed", { error: health.readError })}</p>}
      <HealthTable rows={health.rows} hostName={hostName} />
    </section>
  );
}
