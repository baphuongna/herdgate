"use client";

/*
 * Machine detail (ticket 06, job 2): `/machines/<node id>`. Layout borrowed from base `agent-detail` (T3, read not
 * imported): a back link and title over facts, then the panes summary and the actions. Kept: header + facts list +
 * action row; dropped: the demo timeline. Facts come from the same node the list draws; what is known only from a cache
 * is dimmed and says when it was seen, and is never "Online". Connect/Disconnect/Check again/Forget act on this host;
 * Forget asks first. Health by source is the shared section, read for this host's own session.
 */
import { EmptyState } from "@tavrix/components/empty-state";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, toast } from "@/components/kit";
import { PhoneDrawerButton, PhoneMoreMenu } from "@/components/shell/PhoneNavChrome";
import { useShellChrome } from "@/components/shell/shell-chrome";
import { hostKey } from "@/lib/client/machines";
import { parseRoute } from "@/lib/client/route";
import { useT } from "@/lib/i18n";
import { machineShortLabel } from "@/ui/explorer/labels";
import { connectSaved, forgetSaved, retryHost, useMachineSources } from "@/ui/explorer/useMachineSources";
import { HealthSection } from "./HealthSection.tsx";
import { PortsSection } from "@/ui/machines/PortsSection";
import { AgentCliSection } from "@/ui/machines/AgentCliSection";
import { BackendsSection, DetailActions, DetailFacts, DetailHeader, DevicesSection, type DetailNode } from "./MachineDetailParts.tsx";

/** The node of the route, its live session and the actions that act on that host. */
function useMachineDetail() {
  const { t } = useT();
  const sources = useMachineSources();
  const machineId = parseRoute("#" + usePathname())?.machineId;
  const [forgetting, setForgetting] = useState(false);
  const node = sources.nodes.find((candidate) => candidate.id === machineId) ?? null;
  const live = node?.hostId ? sources.hosts.find((item) => item.host.id === node.hostId)?.host : undefined;
  const deviceGone = (): void => { toast({ tone: "danger", message: t("machines.deviceGone") }); };

  const connect = (): void => { if (node?.saved && connectSaved(node.saved) === "gone") deviceGone(); };
  const retry = (): void => { if (live && retryHost(live) === "gone") deviceGone(); };
  const confirmForget = (): void => { if (node?.saved) forgetSaved(node.saved, hostKey(node.saved)); setForgetting(false); };
  const devices = node?.saved ? sources.saved.filter((host) => host.gate === node.saved?.gate) : [];
  return { node, live, devices, forgetting, setForgetting, connect, retry, confirmForget };
}

function DetailBody({ node, detail }: { node: DetailNode; detail: ReturnType<typeof useMachineDetail> }) {
  const { t } = useT();
  const { live, forgetting, setForgetting } = detail;
  const name = machineShortLabel(node, t);

  return (
    <>
      <DetailHeader node={node} name={name} />
      <DetailFacts node={node} />
      <BackendsSection node={node} />
      {live && <AgentCliSection host={live} hostName={name} />}
      <DevicesSection devices={detail.devices} />
      <DetailActions node={node} live={live} onConnect={detail.connect} onRetry={detail.retry} onForget={() => setForgetting(true)} />

      {live && <HealthSection host={live} hostName={name} />}
      {/* learn-3 ticket 04: ports are read on the machine, through its own herdgate — the local host's list, the sentence for a remote one. */}
      {live && live.kind === "local" ? <PortsSection host={live} hostName={name} /> : live ? <p data-testid={TESTID.machines.portsRemote} className="text-sm opacity-70">{t("ports.remote")}</p> : null}

      <ConfirmGate
        open={forgetting}
        onOpenChange={setForgetting}
        title={t("explorer4.detail.forgetTitle", { name })}
        description={t("explorer4.detail.forgetBody")}
        confirmLabel={t("explorer4.detail.forget")}
        danger
        onConfirm={detail.confirmForget}
      />
    </>
  );
}

export function MachineDetailScreen() {
  const { t } = useT();
  const chrome = useShellChrome();
  const detail = useMachineDetail();
  const { node } = detail;

  const phoneBar = chrome.phone ? (
    <header className="flex h-11 w-full shrink-0 items-center gap-1.5 border-b border-(--aui-border) bg-(--aui-page) px-1.5">
      <PhoneDrawerButton />
      <span className="min-w-0 flex-1 truncate text-(length:--aui-text-15) font-semibold text-(--aui-ink)">
        {node ? machineShortLabel(node, t) : t("view.machines")}
      </span>
      <PhoneMoreMenu current="machines" />
    </header>
  ) : null;

  if (!node) {
    // Right after a load the list may not be read yet: nothing is claimed gone until the sources have been read once.
    return (
      <div className="flex min-h-0 w-full flex-1 flex-col">
        {phoneBar}
        <main data-testid={TESTID.machines.detail} data-found="false" className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 sm:p-8">
          <BackLink />
          <EmptyState title={t("explorer4.detail.notFound")} />
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      {phoneBar}
      <main data-testid={TESTID.machines.detail} data-found="true" data-node={node.id} className="mx-auto flex w-full max-w-3xl flex-col gap-5 p-4 sm:p-8">
        <BackLink />
        <DetailBody node={node} detail={detail} />
      </main>
    </div>
  );
}

function BackLink() {
  const { t } = useT();
  return <Link href="/machines" prefetch={false} data-testid={TESTID.machines.detailBack} className="text-sm underline">{t("explorer4.detail.back")}</Link>;
}
