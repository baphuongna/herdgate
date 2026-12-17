"use client";

/*
 * Agent CLI versions on the machine page (learn-orca-paseo-4 ticket 06): claude, codex and pi as the local host
 * reports them; an offer when the registry's latest is newer ("Update available: {v}", once a day, dismissed per
 * version); Update opens a new pane and types the FIXED line (named in the button's title before the tap) — never
 * on mount; Not now remembers the version; Check again re-reads. A remote host reads nothing and shows the sentence.
 */
import { Button } from "@tavrix/components/button";
import type { HostSession } from "@/lib/client/hosts";
import { useT, type MessageKey } from "@/lib/i18n";
import type { AgentName } from "@/lib/protocol/agent-cli";
import { useEffect as effectOf, useRef as refOf, useState as stateOf } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { openUpdaterPane, UpdaterRefused, type UpdaterRefusal } from "./agent-cli-actions";
import { drawnCliRows, useAgentCli } from "./useAgentCli";

const REFUSAL_KEY: Readonly<Record<UpdaterRefusal, MessageKey>> = {
  "host-offline": "machines.cli.refusedOffline",
  "act-required": "machines.cli.refusedAct",
  "no-workspace": "machines.cli.refusedWorkspace",
  "no-new-pane": "machines.cli.refusedNoPane",
  "no-backend": "machines.cli.refusedNoBackend",
};

export function AgentCliSection({ host, hostName }: { host: HostSession; hostName: string }) {
  const { t } = useT();
  const view = useAgentCli(host);
  const [tapping, setTapping] = stateOf<AgentName | null>(null);
  const [refusal, setRefusal] = stateOf<MessageKey | null>(null);
  const mounted = refOf(true);

  effectOf(() => {
    mounted.current = true;
    return (): void => {
      mounted.current = false;
    };
  }, []);

  if (host.kind !== "local") {
    return (
      <section data-testid={TESTID.machines.cli} data-state="remote" data-host={host.id} aria-label={hostName} className="flex flex-col">
        <p data-testid={TESTID.machines.cliRemote} className="text-sm opacity-70">{t("machines.cli.remote")}</p>
      </section>
    );
  }

  const rows = drawnCliRows(view.versions);
  const update = (offer: (typeof view.offers)[number]): void => {
    if (tapping !== null) return;
    setTapping(offer.agent);
    setRefusal(null);
    openUpdaterPane(host, offer.agent, offer.line).catch((failure: unknown) => {
      if (!mounted.current) return;
      setRefusal(failure instanceof UpdaterRefused ? REFUSAL_KEY[failure.reason] : "machines.cli.refusedNoPane");
    }).finally(() => {
      if (mounted.current) setTapping(null);
    });
  };

  return (
    <section
      data-testid={TESTID.machines.cli} data-state={view.phase} data-host={host.id} data-count={rows.length}
      aria-busy={view.phase === "reading" || view.checking || undefined} aria-label={hostName}
      className="flex flex-col hv-cli"
    >
      <ul className="hv-cli-list">
        {rows.map((row) => {
          const offer = view.offers.find((item) => item.agent === row.agent) ?? null;
          return (
            <li key={row.agent} data-testid={TESTID.machines.cliVersion} data-agent={row.agent} data-installed={row.installed ?? ""}
              className="hv-cli-row text-sm">
              <span className="hv-cli-ver font-medium tabular-nums">{row.installed !== null ? t("machines.cli.version", { agent: row.agent, version: row.installed }) : t("machines.cli.missing", { agent: row.agent })}</span>
              {offer ? (
                <span data-testid={TESTID.machines.cliUpdate} data-agent={offer.agent} data-latest={offer.latest} className="hv-cli-offer">
                  <span className="hv-cli-offer-words">{t("machines.cli.updateAvailable", { v: offer.latest })}</span>
                  <Button size="sm" variant="secondary" data-testid={TESTID.machines.cliUpdateNow} disabled={tapping !== null}
                    title={t("machines.cli.willType", { line: offer.line })} onClick={() => update(offer)}>
                    {t("machines.cli.update")}
                  </Button>
                  <Button size="sm" variant="ghost" data-testid={TESTID.machines.cliUpdateDismiss} onClick={() => view.dismissOffer(offer.agent, offer.latest)}>
                    {t("machines.cli.notNow")}
                  </Button>
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {view.checking ? <p data-testid={TESTID.machines.cliChecking} className="text-sm opacity-70">{t("machines.cli.checking")}</p> : null}
      {view.error ? <p role="alert" data-testid={TESTID.machines.cliError} className="text-sm">{t("machines.cli.error", { reason: view.error })}</p> : null}
      {refusal ? <p role="alert" data-testid={TESTID.machines.cliActionError} className="text-sm">{t(refusal)}</p> : null}
      <div className="hv-cli-tools">
        <Button size="sm" variant="secondary" data-testid={TESTID.machines.cliCheck} disabled={view.phase === "reading"}
          aria-label={`${t("ux.ops.checkAgain")}: ${hostName}`} onClick={view.refresh}>
          {t("ux.ops.checkAgain")}
        </Button>
      </div>
    </section>
  );
}
