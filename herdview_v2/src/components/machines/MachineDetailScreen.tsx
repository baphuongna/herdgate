"use client";

/*
 * Machine detail (ticket 06, job 2): `/machines/<node id>`. Layout borrowed from base `agent-detail` (T3, read not
 * imported): a back link and title over facts, then the panes summary and the actions. Kept: header + facts list +
 * action row; dropped: the demo timeline. Facts come from the same node the list draws; what is known only from a cache
 * is dimmed and says when it was seen, and is never "Online". Connect/Disconnect/Check again/Forget act on this host;
 * Forget asks first. Health by source is the shared section, read for this host's own session.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { EmptyState } from "@tavrix/components/empty-state";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, MACHINE_LOOK, toast } from "@/components/kit";
import { hostKey } from "@/lib/client/machines";
import { parseRoute } from "@/lib/client/route";
import { useT } from "@/lib/i18n";
import { lastSeenLine, machineShortLabel, STATE_WORD } from "@/ui/explorer/labels";
import { connectSaved, disconnectHost, forgetSaved, retryHost, useMachineSources } from "@/ui/explorer/useMachineSources";
import { HealthSection } from "./HealthSection.tsx";

export function MachineDetailScreen() {
  const { t } = useT();
  const sources = useMachineSources();
  const machineId = parseRoute("#" + usePathname())?.machineId;
  const [forgetting, setForgetting] = useState(false);
  const node = sources.nodes.find((candidate) => candidate.id === machineId) ?? null;
  const live = node?.hostId ? sources.hosts.find((item) => item.host.id === node.hostId)?.host : undefined;
  const back = <Link href="/machines" data-testid={TESTID.machines.detailBack} className="text-sm underline">{t("explorer4.detail.back")}</Link>;

  if (!node) {
    // Right after a load the list may not be read yet: nothing is claimed gone until the sources have been read once.
    return (
      <main data-testid={TESTID.machines.detail} data-found="false" className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 sm:p-8">
        {back}
        <EmptyState title={t("explorer4.detail.notFound")} />
      </main>
    );
  }

  const name = machineShortLabel(node, t);
  const look = MACHINE_LOOK[node.state];
  const devices = node.saved ? sources.saved.filter((host) => host.gate === node.saved?.gate) : [];
  const connect = (): void => { if (node.saved && connectSaved(node.saved) === "gone") toast({ tone: "danger", message: t("machines.deviceGone") }); };
  const retry = (): void => { if (live && retryHost(live) === "gone") toast({ tone: "danger", message: t("machines.deviceGone") }); };
  const facts: Array<[string, string]> = [
    [t("explorer4.detail.status"), t(STATE_WORD[node.state])],
    [t("explorer4.detail.address"), node.address ?? "—"],
    [t("explorer4.detail.spaces"), String(node.summary.spaces)],
    [t("explorer4.detail.terminals"), String(node.summary.panes)],
    [t("explorer4.detail.waiting"), String(node.summary.waiting)],
  ];

  return (
    <main data-testid={TESTID.machines.detail} data-found="true" data-node={node.id} className="mx-auto flex w-full max-w-3xl flex-col gap-5 p-4 sm:p-8">
      {back}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 data-testid={TESTID.machines.detailName} className="truncate text-2xl font-semibold">{name}</h1>
          <p className="text-sm opacity-70">{t(`explorer4.detail.kind.${node.kind === "herdr" ? "herdr" : node.kind === "fleet" ? "fleet" : "saved"}` as "explorer4.detail.kind.herdr")}</p>
        </div>
        <Badge tone={look.tone} live={look.live} dot data-testid={TESTID.machines.detailState}>{t(STATE_WORD[node.state])}</Badge>
      </header>

      {node.lastKnown && <p data-testid={TESTID.machines.cachedNote} className="text-sm opacity-70">{t("machines.cached")} · {lastSeenLine(node, t)}</p>}

      <dl data-testid={TESTID.machines.detailFacts} className={`grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm ${node.lastKnown ? "opacity-70" : ""}`}>
        {facts.map(([label, value]) => (<div key={label} className="contents"><dt className="opacity-70">{label}</dt><dd>{value}</dd></div>))}
      </dl>

      <section aria-label={t("explorer4.detail.backends")} className="flex flex-col gap-1 text-sm">
        <h2 className="text-lg font-semibold">{t("explorer4.detail.backends")}</h2>
        {node.versions.length === 0 ? <p className="opacity-70">{t("explorer4.detail.noBackends")}</p> : (
          <ul data-testid={TESTID.machines.detailBackends}>{node.versions.map((version) => (
            <li key={version.backend}>{version.backend} · {version.online ? t("machines.health.online") : t("machines.health.offline")}{version.detail ? ` · ${version.detail}` : ""}</li>
          ))}</ul>
        )}
      </section>

      <section aria-label={t("explorer4.detail.devices")} className="flex flex-col gap-1 text-sm">
        <h2 className="text-lg font-semibold">{t("explorer4.detail.devices")}</h2>
        {devices.length === 0 ? <p className="opacity-70">{t("explorer4.detail.devicesNone")}</p> : (
          <ul data-testid={TESTID.machines.detailDevices}>{devices.map((device) => (
            <li key={hostKey(device)}>{device.deviceName} · {t("explorer4.detail.scope", { scope: device.scope })}</li>
          ))}</ul>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        {live && node.state === "online" && <Button variant="secondary" data-testid={TESTID.machines.detailDisconnect} onClick={() => disconnectHost(live)}>{t("explorer4.detail.disconnect")}</Button>}
        {live && node.state !== "online" && <Button variant="secondary" data-testid={TESTID.machines.detailRefresh} onClick={retry}>{t("machines.checkAgain")}</Button>}
        {node.saved && !live && <Button variant="primary" data-testid={TESTID.machines.detailConnect} onClick={connect}>{t("explorer4.connect")}</Button>}
        {node.saved && <Button variant="ghost" data-testid={TESTID.machines.detailForget} onClick={() => setForgetting(true)}>{t("explorer4.detail.forget")}</Button>}
      </div>

      {live && <HealthSection host={live} hostName={name} />}

      <ConfirmGate
        open={forgetting}
        onOpenChange={setForgetting}
        title={t("explorer4.detail.forgetTitle", { name })}
        description={t("explorer4.detail.forgetBody")}
        confirmLabel={t("explorer4.detail.forget")}
        danger
        onConfirm={() => { if (node.saved) forgetSaved(node.saved, hostKey(node.saved)); setForgetting(false); }}
      />
    </main>
  );
}
