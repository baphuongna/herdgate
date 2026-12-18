"use client";

/*
 * Ports on the machine page (learn-orca-paseo-3 ticket 04): one row per listener — the port, the process, the pane
 * that owns it (a link into the Workbench), what the page is once probed — with Copy URL, Open (a new tab,
 * `noopener`) and Probe. Honest by construction: "read {ago}" from the scan's own time, a failed read in words,
 * the rows kept through one failed scan and cleared on two (the store's rule), `truncated` said. A host that is
 * away shows the last rows and the reason, never "0".
 */
import { Badge, type BadgeTone } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import Link from "next/link";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { paneLink } from "@/lib/client/back-layers";
import type { HostSession } from "@/lib/client/hosts";
import { type MessageKey, useT } from "@/lib/i18n";
import { portUrl, type Confidence, type Port, type PortKind, type PortsProbeResult } from "@/lib/protocol/ports";
import type { PortsStatus } from "./ports-store";
import { usePorts } from "./usePorts";

const STATUS_KEY: Record<PortsStatus, MessageKey> = { idle: "ports.state.idle", reading: "ports.state.reading", ok: "ports.state.ok", failed: "ports.state.failed" };
const STATUS_TONE: Record<PortsStatus, BadgeTone> = { idle: "neutral", reading: "info", ok: "success", failed: "warning" };
const KIND_KEY: Record<PortKind, MessageKey> = { workspace: "ports.kind.workspace", container: "ports.kind.container", external: "ports.kind.external" };
const CONFIDENCE_KEY: Record<Confidence, MessageKey> = { pid: "ports.confidence.pid", cwd: "ports.confidence.cwd", command: "ports.confidence.command", none: "ports.confidence.none" };
const PROBE_KEY: Record<Extract<PortsProbeResult, { ok: false }>["reason"], MessageKey> = { "not-page": "ports.probe.notPage", refused: "ports.probe.refused", timeout: "ports.probe.timeout", "bad-response": "ports.probe.badResponse" };

function CopyUrlButton({ url, label, copied, failed }: { url: string; label: string; copied: string; failed: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <Button
      size="sm" variant="ghost" data-testid={TESTID.machines.portsCopy} data-state={state}
      onClick={() => {
        if (!navigator.clipboard?.writeText) { setState("failed"); return; }
        navigator.clipboard.writeText(url).then(() => setState("copied"), () => setState("failed"));
      }}
    >{state === "copied" ? copied : state === "failed" ? failed : label}</Button>
  );
}

interface RowWords {
  kind(kind: PortKind): string;
  confidence(confidence: Confidence): string;
  copy: string; copied: string; copyFailed: string; open: string; probe: string; probing: string;
}

function PortRow({ port, probing, probe, onOpen, words }: { port: Port; probing: boolean; probe(port: Port): void; onOpen(url: string): void; words: RowWords }) {
  const url = portUrl(port);
  const owner = port.owner;
  const probeResult = port.protocol === "unknown" ? null : port.protocol;
  return (
    <li data-testid={TESTID.machines.portsRow} data-port={port.port} data-kind={port.kind} data-confidence={owner?.confidence ?? "none"} data-protocol={port.protocol}
      className="flex flex-wrap items-center hv-ports-row gap-x-3 gap-y-1 text-sm sm:grid sm:grid-cols-[3.5rem_minmax(0,1fr)_7rem_auto_auto_auto] sm:items-center sm:gap-x-3">
      <span className="hv-ports-number tabular-nums font-medium">{port.port}{probeResult && <small className="block"> {probeResult} </small>}</span>
      <span className="hv-ports-what truncate min-w-0">
        {port.title ?? port.processName ?? "—"}
        {port.title && port.processName ? <span className="opacity-60"> · {port.processName}</span> : null}
        <span className="hv-ports-words opacity-60"> · {words.kind(port.kind)}{owner ? ` · ${words.confidence(owner.confidence)}` : ""}</span>
        {port.bindHost !== port.connectHost ? <span className="hv-ports-bind opacity-60"> · {port.bindHost}</span> : null}
      </span>
      <span className="hv-ports-owner truncate min-w-0">
        {owner ? (
          <Link href={`/w${paneLink({ host: owner.hostId, key: owner.paneKey })}`} data-testid={TESTID.machines.portsPane} className="hv-ports-pane text-(--aui-link) underline-offset-2 hover:underline">{owner.title}</Link>
        ) : <span className="hv-ports-noowner opacity-50">—</span>}
      </span>
      <CopyUrlButton url={url} label={words.copy} copied={words.copied} failed={words.copyFailed} />
      <Button size="sm" variant="secondary" data-testid={TESTID.machines.portsOpen} onClick={() => onOpen(url)}>{words.open}</Button>
      <Button size="sm" variant="secondary" data-testid={TESTID.machines.portsProbe} disabled={probing} onClick={() => probe(port)} data-probed={probeResult ?? undefined}>
        {probing ? words.probing : words.probe}
      </Button>
    </li>
  );
}

export function PortsSection({ host, hostName }: { host: HostSession; hostName: string }) {
  const { t } = useT();
  const view = usePorts(host);
  const { state, rows } = view;
  const [showOpenHint, setShowOpenHint] = useState(false);
  const measuredEmpty = rows.length === 0 && state.status === "ok" && !state.error;
  const words: RowWords = {
    kind: (kind) => t(KIND_KEY[kind]),
    confidence: (confidence) => t(CONFIDENCE_KEY[confidence]),
    copy: t("ports.copyUrl"), copied: t("chat.copied"), copyFailed: t("chat.copyFailed"),
    open: t("ports.open"), probe: t("ports.probePage"), probing: t("ports.probing"),
  };
  const onOpen = (url: string): void => {
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    // noopener can return null even when the new tab opened.
    setShowOpenHint(opened === null);
  };
  const failedProbe = (port: Port): boolean => state.probed[port.port]?.ok === false;

  return (
    <section
      data-testid={TESTID.machines.ports} data-state={state.status} data-host={host.id} data-count={rows.length}
      aria-busy={view.reading || undefined} aria-label={`${t("ports.title")} — ${hostName}`}
      className="flex flex-col hv-ports gap-3"
    >
      <header className="flex flex-wrap items-center hv-ports-head justify-between gap-3">
        <h2 className="hv-ports-heading text-lg font-semibold">{t("ports.title")}</h2>
        <div className="hv-ports-tools flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[state.status]} live={view.reading} data-testid={TESTID.machines.portsState}>{t(STATUS_KEY[state.status])}</Badge>
          {view.ago && <span data-testid={TESTID.machines.portsAgo} className="hv-ports-ago text-sm opacity-70">{t("ports.readAgo", { ago: view.ago })}</span>}
          {(rows.length > 0 || measuredEmpty) && <span className="hv-ports-count text-sm opacity-70">{t("ports.count", { n: rows.length })}</span>}
          {rows.length > 0 && state.result?.truncated ? <span className="hv-ports-cut text-sm opacity-70">{t("ports.truncated")}</span> : null}
          <Button size="sm" variant="secondary" data-testid={TESTID.machines.portsCheck} disabled={view.reading} aria-label={`${t("ux.ops.checkAgain")}: ${t("ports.title")}`} onClick={view.scan}>{t("ux.ops.checkAgain")}</Button>
        </div>
      </header>
      {state.error && <p role="alert" data-testid={TESTID.machines.portsError} className="hv-ports-error text-sm">{t("ports.notReadable", { reason: state.error })}</p>}
      {showOpenHint && <p role="status" className="hv-ports-blocked text-sm">{t("ports.openBlocked")}</p>}
      {measuredEmpty ? <p data-testid={TESTID.machines.portsEmpty} className="hv-ports-empty text-sm opacity-70">{t("ports.none")}</p> : null}
      {rows.length > 0 ? (
        <ul className="hv-ports-list flex flex-col gap-y-1">
          {rows.map((port) => (
            <PortRow key={`${port.connectHost}:${port.port}`} port={port} probing={state.probing.includes(port.port)} probe={view.probe} onOpen={onOpen} words={words} />
          ))}
        </ul>
      ) : null}
      {rows.some(failedProbe) ? (
        <p data-testid={TESTID.machines.portsProbeResult} className="hv-ports-probed text-sm opacity-70">
          {rows.filter(failedProbe).map((port) => `${port.port}: ${t(PROBE_KEY[(state.probed[port.port] as Extract<PortsProbeResult, { ok: false }>).reason])}`).join(" · ")}
        </p>
      ) : null}
    </section>
  );
}
