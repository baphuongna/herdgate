"use client";

/* The sections of the machine detail page: header, facts, backends, devices and the action row. */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TESTID } from "../../../scripts/testids.ts";
import { MACHINE_LOOK } from "@/components/kit";
import type { HostSession } from "@/lib/client/hosts";
import { hostKey } from "@/lib/client/machines";
import { useT } from "@/lib/i18n";
import { lastSeenLine, STATE_WORD } from "@/ui/explorer/labels";
import { disconnectHost, type useMachineSources } from "@/ui/explorer/useMachineSources";

export type DetailNode = ReturnType<typeof useMachineSources>["nodes"][number];
type SavedHost = ReturnType<typeof useMachineSources>["saved"][number];

export function DetailHeader({ node, name }: { node: DetailNode; name: string }) {
  const { t } = useT();
  const look = MACHINE_LOOK[node.state];
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 data-testid={TESTID.machines.detailName} className="truncate text-2xl font-semibold">{name}</h1>
        <p className="text-sm opacity-70">{t(`explorer4.detail.kind.${node.kind === "herdr" ? "herdr" : node.kind === "fleet" ? "fleet" : "saved"}` as "explorer4.detail.kind.herdr")}</p>
      </div>
      <Badge tone={look.tone} live={look.live} dot data-testid={TESTID.machines.detailState}>{t(STATE_WORD[node.state])}</Badge>
    </header>
  );
}

export function DetailFacts({ node }: { node: DetailNode }) {
  const { t } = useT();
  const facts: Array<[string, string]> = [
    [t("explorer4.detail.status"), t(STATE_WORD[node.state])],
    [t("explorer4.detail.address"), node.address ?? "—"],
    [t("explorer4.detail.spaces"), String(node.summary.spaces)],
    [t("explorer4.detail.terminals"), String(node.summary.panes)],
    [t("explorer4.detail.waiting"), String(node.summary.waiting)],
  ];
  return (
    <>
      {node.lastKnown && <p data-testid={TESTID.machines.cachedNote} className="text-sm opacity-70">{t("machines.cached")} · {lastSeenLine(node, t)}</p>}

      <dl data-testid={TESTID.machines.detailFacts} className={`grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm ${node.lastKnown ? "opacity-70" : ""}`}>
        {facts.map(([label, value]) => (<div key={label} className="contents"><dt className="opacity-70">{label}</dt><dd>{value}</dd></div>))}
      </dl>
    </>
  );
}

export function BackendsSection({ node }: { node: DetailNode }) {
  const { t } = useT();
  return (
    <section aria-label={t("explorer4.detail.backends")} className="flex flex-col gap-1 text-sm">
      <h2 className="text-lg font-semibold">{t("explorer4.detail.backends")}</h2>
      {node.versions.length === 0 ? <p className="opacity-70">{t("explorer4.detail.noBackends")}</p> : (
        <ul data-testid={TESTID.machines.detailBackends}>{node.versions.map((version) => (
          <li key={version.backend}>{version.backend} · {version.online ? t("machines.health.online") : t("machines.health.offline")}{version.detail ? ` · ${version.detail}` : ""}</li>
        ))}</ul>
      )}
    </section>
  );
}

export function DevicesSection({ devices }: { devices: readonly SavedHost[] }) {
  const { t } = useT();
  return (
    <section aria-label={t("explorer4.detail.devices")} className="flex flex-col gap-1 text-sm">
      <h2 className="text-lg font-semibold">{t("explorer4.detail.devices")}</h2>
      {devices.length === 0 ? <p className="opacity-70">{t("explorer4.detail.devicesNone")}</p> : (
        <ul data-testid={TESTID.machines.detailDevices}>{devices.map((device) => (
          <li key={hostKey(device)}>{device.deviceName} · {t("explorer4.detail.scope", { scope: device.scope })}</li>
        ))}</ul>
      )}
    </section>
  );
}

interface ActionsProps {
  node: DetailNode;
  live: HostSession | undefined;
  onConnect: () => void;
  onRetry: () => void;
  onForget: () => void;
}

export function DetailActions({ node, live, onConnect, onRetry, onForget }: ActionsProps) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-2">
      {live && node.state === "online" && <Button variant="secondary" data-testid={TESTID.machines.detailDisconnect} onClick={() => disconnectHost(live)}>{t("explorer4.detail.disconnect")}</Button>}
      {live && node.state !== "online" && <Button variant="secondary" data-testid={TESTID.machines.detailRefresh} onClick={onRetry}>{t("machines.checkAgain")}</Button>}
      {node.saved && !live && <Button variant="primary" data-testid={TESTID.machines.detailConnect} onClick={onConnect}>{t("explorer4.connect")}</Button>}
      {node.saved && <Button variant="ghost" data-testid={TESTID.machines.detailForget} onClick={onForget}>{t("explorer4.detail.forget")}</Button>}
    </div>
  );
}
