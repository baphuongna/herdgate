"use client";

/*
 * Agent CLI versions on the machine page (learn-orca-paseo-4 ticket 06): claude, codex and pi as the local host
 * reports them; an offer when the registry's latest is newer ("Update available: {v}", once a day, dismissed per
 * version); Update opens a new pane and types the FIXED line — shown as readable text before the tap, and named in
 * the button's title — never on mount; Not now remembers the version; Check again re-reads. A remote host reads
 * nothing and shows the sentence.
 *
 * Honest by construction: a row exists only for an agent the last answered read reported (nothing is "Not
 * installed" on a guess), a refresh or a failed read draws no offer, and a send whose delivery cannot be confirmed
 * says so instead of claiming nothing was typed.
 */
import { Button } from "@tavrix/components/button";
import type { HostSession } from "@/lib/client/hosts";
import { useT, type MessageKey } from "@/lib/i18n";
import type { AgentName } from "@/lib/protocol/agent-cli";
import { useEffect as effectOf, useRef as refOf, useState as stateOf } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { openUpdaterPane, UpdaterRefused, UpdaterUnconfirmed, type UpdaterRefusal } from "./agent-cli-actions";
import { drawnCliRows, useAgentCli } from "./useAgentCli";

const REFUSAL_KEY: Readonly<Record<UpdaterRefusal, MessageKey>> = {
  "host-offline": "machines.cli.refusedOffline",
  "act-required": "machines.cli.refusedAct",
  "no-workspace": "machines.cli.refusedWorkspace",
  "no-new-pane": "machines.cli.refusedNoPane",
  "no-backend": "machines.cli.refusedNoBackend",
};
/** The failure's own words: a confirmed refusal says it typed nothing; an unconfirmed one never does. */
const failureKey = (failure: unknown): MessageKey => {
  if (failure instanceof UpdaterUnconfirmed) return "machines.cli.unconfirmed";
  if (failure instanceof UpdaterRefused) return REFUSAL_KEY[failure.reason];
  return "machines.cli.unconfirmed";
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

  const heading = <h2 className="text-lg font-semibold">{t("machines.cli.title")}</h2>;

  if (host.kind !== "local") {
    return (
      <section data-testid={TESTID.machines.cli} data-state="remote" data-host={host.id} aria-label={hostName} className="flex flex-col gap-3">
        <header className="hv-cli-head flex flex-wrap gap-3 items-center justify-between">{heading}</header>
        <p data-testid={TESTID.machines.cliRemote} className="break-words text-sm opacity-70">{t("machines.cli.remote")}</p>
      </section>
    );
  }

  const rows = view.phase === "ok" ? drawnCliRows(view.versions) : [];
  const busy = tapping !== null || view.checking || view.phase === "reading";
  const update = (offer: (typeof view.offers)[number]): void => {
    if (tapping !== null) return;
    setTapping(offer.agent);
    setRefusal(null);
    openUpdaterPane(host, offer.agent, offer.line).catch((failure: unknown) => {
      if (!mounted.current) return;
      setRefusal(failureKey(failure));
    }).finally(() => {
      if (mounted.current) setTapping(null);
    });
  };

  return (
    <section
      data-testid={TESTID.machines.cli} data-state={view.phase} data-host={host.id} data-count={rows.length}
      aria-busy={view.phase === "reading" || view.checking || undefined}
      aria-label={`${t("machines.cli.title")} — ${hostName}`}
      className="flex flex-col gap-3"
    >
      <header className="hv-cli-head flex flex-wrap gap-3 items-center justify-between">
        {heading}
        <Button size="sm" variant="secondary" data-testid={TESTID.machines.cliCheck} disabled={view.phase === "reading"}
          aria-label={`${t("ux.ops.checkAgain")}: ${hostName}`} onClick={view.refresh}>
          {t("ux.ops.checkAgain")}
        </Button>
      </header>
      {view.phase === "reading" ? <p data-testid={TESTID.machines.cliReading} className="text-sm opacity-70">{t("machines.cli.reading")}</p> : null}
      {rows.length > 0 ? (
        <ul className="hv-cli-list flex flex-col gap-2">
          {rows.map((row) => {
            const offer = view.offers.find((item) => item.agent === row.agent) ?? null;
            return (
              <li key={row.agent} data-testid={TESTID.machines.cliVersion} data-agent={row.agent} data-installed={row.installed ?? ""}
                className="hv-cli-row flex flex-col gap-2 rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface) px-3 py-2 text-sm">
                <span className="font-medium tabular-nums break-words">
                  {row.installed !== null ? t("machines.cli.version", { agent: row.agent, version: row.installed }) : t("machines.cli.missing", { agent: row.agent })}
                </span>
                {offer ? (
                  <span data-testid={TESTID.machines.cliUpdate} data-agent={offer.agent} data-latest={offer.latest} className="hv-cli-offer flex flex-col gap-2">
                    <span className="break-words">{t("machines.cli.updateAvailable", { v: offer.latest })}</span>
                    <code className="block max-w-full whitespace-pre-wrap break-words text-(length:--aui-text-12) opacity-80">{t("machines.cli.willType", { line: offer.line })}</code>
                    <span className="hv-cli-actions flex flex-wrap gap-2 items-center">
                      <Button size="sm" variant="secondary" data-testid={TESTID.machines.cliUpdateNow} disabled={busy}
                        title={t("machines.cli.willType", { line: offer.line })} onClick={() => update(offer)}>
                        {t("machines.cli.update")}
                      </Button>
                      <Button size="sm" variant="ghost" data-testid={TESTID.machines.cliUpdateDismiss} disabled={busy} onClick={() => view.dismissOffer(offer.agent, offer.latest)}>
                        {t("machines.cli.notNow")}
                      </Button>
                    </span>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {view.checking ? <p data-testid={TESTID.machines.cliChecking} className="text-sm opacity-70">{t("machines.cli.checking")}</p> : null}
      {view.error ? <p role="alert" data-testid={TESTID.machines.cliError} className="break-words text-sm">{t("machines.cli.error", { reason: view.error })}</p> : null}
      {refusal ? <p role="alert" data-testid={TESTID.machines.cliActionError} className="break-words text-sm">{t(refusal)}</p> : null}
    </section>
  );
}
