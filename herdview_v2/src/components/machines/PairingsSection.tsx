"use client";

/*
 * Remembered pairings (ticket 06, job 5): the devices this browser (or the machine serving the page) holds a saved
 * credential for, as a directory with All / Connected / Available tabs and a search. Layout borrowed from base
 * `integration-picker` (T3, read not imported). Honest by construction: a row connects only through its own button
 * (never on mount); "Connected" means the pairing whose device is a live host, not merely "saved"; Forget asks first;
 * a pairing saved before its host's name was kept says so instead of inventing one. The secret is never rendered.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { EmptyState } from "@tavrix/components/empty-state";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextField } from "@tavrix/components/text-field";
import { useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, toast } from "@/components/kit";
import { hostKey } from "@/lib/client/machines";
import { PAIRING_FILTERS, pairingConnected, pairingsOf, type PairingFilter, type SavedPairing } from "@/lib/client/machine-directories";
import { type MessageKey, useT, type Translator } from "@/lib/i18n";
import type { SavedHost } from "@/lib/client/cloudHosts";
import { connectSaved, forgetSaved, useMachineSources } from "@/ui/explorer/useMachineSources";

type Translate = Translator["t"];

const FILTER_KEY: Record<PairingFilter, MessageKey> = { all: "machines.pairs.all", connected: "machines.pairs.connected", available: "machines.pairs.available" };

const asPairing = (host: SavedHost): SavedPairing => ({ id: host.deviceId, name: host.deviceName, roomName: host.roomName ?? "", roomId: host.roomId, scope: host.scope });

/** The saved pairings that pass the filter and search, and which of them are a live host right now. */
function usePairings(filter: PairingFilter, query: string) {
  const sources = useMachineSources();
  const liveDevices = useMemo(() => new Set(sources.hosts.filter((item) => item.state.status === "online" && item.host.identity).map((item) => item.host.identity!.deviceId)), [sources.hosts]);
  const liveOf = (host: SavedHost) => (liveDevices.has(host.deviceId) ? { deviceId: host.deviceId, gate: host.gate } : null);
  const connected = (host: SavedHost): boolean => pairingConnected(asPairing(host), liveOf(host));
  const shown = useMemo(() => sources.saved.filter((host) => pairingsOf({
    pairings: [asPairing(host)], filter, query, live: liveDevices.has(host.deviceId) ? { deviceId: host.deviceId, gate: host.gate } : null, gateHost: host.gateHost,
  }).length > 0), [sources.saved, filter, query, liveDevices]);  return { saved: sources.saved, shown, connected };
}

/** Why the filtered list is empty: a search that matched nothing, or a tab with no pairing in it. */
function emptyReason(t: Translate, filter: PairingFilter, query: string): { title: string; text: string } {
  if (query.trim() !== "") return { title: t("machines.pairs.noMatch"), text: t("machines.pairs.noMatchText") };
  return filter === "connected"
    ? { title: t("machines.pairs.noneConnected"), text: t("machines.pairs.noneConnectedText") }
    : { title: t("machines.pairs.noneAvailable"), text: t("machines.pairs.noneAvailableText") };
}

interface RowProps {
  host: SavedHost;
  live: boolean;
  onConnect: (host: SavedHost) => void;
  onForget: (host: SavedHost) => void;
}

function PairingRow({ host, live, onConnect, onForget }: RowProps) {
  const { t } = useT();
  return (
    <li data-testid={TESTID.machines.pairingRow} data-device={host.deviceId} data-connected={live ? "" : undefined} className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--aui-border)] p-3">
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-base font-medium">{host.roomName || t("machines.pairs.hostUnknown")}</h3>
        <p className="truncate text-sm opacity-70">{[host.deviceName, host.scope, host.gateHost].filter(Boolean).join(" · ")}</p>
      </div>
      {live && <Badge tone="success" dot>{t("machines.pairs.connected")}</Badge>}
      <div className="flex gap-2">
        {!live && <Button size="sm" variant="secondary" data-testid={TESTID.machines.pairingConnect} onClick={() => onConnect(host)}>{t("machines.pairs.connect")}</Button>}
        <Button size="sm" variant="ghost" data-testid={TESTID.machines.pairingForget} onClick={() => onForget(host)}>{t("machines.pairs.forget")}</Button>
      </div>
    </li>
  );
}

interface ListProps {
  shown: readonly SavedHost[];
  filter: PairingFilter;
  query: string;
  connected: (host: SavedHost) => boolean;
  onForget: (host: SavedHost) => void;
}

function PairingsList({ shown, filter, query, connected, onForget }: ListProps) {
  const { t } = useT();
  if (shown.length === 0) {
    const reason = emptyReason(t, filter, query);
    return <div data-testid={TESTID.machines.pairingsEmpty}><EmptyState title={reason.title} text={reason.text} /></div>;
  }
  const connect = (host: SavedHost): void => {
    if (connectSaved(host) === "gone") toast({ tone: "danger", message: t("machines.deviceGone") });
  };
  return (
    <ul data-testid={TESTID.machines.pairingsList} className="flex flex-col gap-2">
      {shown.map((host) => <PairingRow key={hostKey(host)} host={host} live={connected(host)} onConnect={connect} onForget={onForget} />)}
    </ul>
  );
}

export function PairingsSection() {
  const { t } = useT();
  const [filter, setFilter] = useState<PairingFilter>("all");
  const [query, setQuery] = useState("");
  const [forgetting, setForgetting] = useState<SavedHost | null>(null);
  const { saved, shown, connected } = usePairings(filter, query);
  if (saved.length === 0) return null;

  return (
    <section data-testid={TESTID.machines.pairings} aria-labelledby="machines-pairings-title" className="flex flex-col gap-3">
      <header className="flex items-baseline gap-2">
        <h2 id="machines-pairings-title" className="text-lg font-semibold">{t("machines.pairs.title")}</h2>
        <span className="text-sm opacity-70">{saved.length}</span>
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl<PairingFilter> aria-label={t("machines.pairs.title")} size="sm" options={PAIRING_FILTERS.map((value) => ({ value, label: t(FILTER_KEY[value]) }))} value={filter} onChange={setFilter} />
        {/* Flex basis instead of `min-w-48`: `.ui-tfc { min-width: 0 }` wins over the utility, squeezing the search beside the filter on narrow screens. */}
        <TextField data-testid={TESTID.machines.pairingsSearch} type="search" size="sm" aria-label={t("machines.pairs.search")} placeholder={t("machines.pairs.search")} value={query} onChange={(event) => setQuery(event.target.value)} clearable onClear={() => setQuery("")} className="flex-[1_1_12rem]" />
      </div>
      <PairingsList shown={shown} filter={filter} query={query} connected={connected} onForget={setForgetting} />
      <ConfirmGate
        open={forgetting !== null}
        onOpenChange={(open) => { if (!open) setForgetting(null); }}
        title={t("machines.forget.confirmTitle")}
        description={forgetting ? `${forgetting.roomName || t("machines.pairs.hostUnknown")} · ${forgetting.deviceName}` : ""}
        confirmLabel={t("machines.forget.confirm")}
        danger
        onConfirm={() => { if (forgetting) forgetSaved(forgetting, hostKey(forgetting)); setForgetting(null); }}
      />
    </section>
  );
}
