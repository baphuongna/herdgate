"use client";

/*
 * The connection dialog (ticket 06, job 13): the local bridge's URL, Cloud Gate sign-in with the owner token, pairing
 * with a three-step stepper, and retry after a failed pair. Rebuilt on base dialog, segmented-control, text-field,
 * select, checkbox and button; the pairing protocol is the unchanged `createCloudPairing`.
 * Honesty rules held from v1: the owner token is read from its field once, then the field is cleared, and it is never
 * rendered back; a failed pair says why and keeps the typed code ("Try again" does not lose it); nothing is
 * remembered unless the box is ticked; a host that is offline cannot be paired with act access.
 * Below 560px the dialog is a bottom sheet (full width, anchored to the bottom).
 */
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { Dialog } from "@tavrix/components/dialog";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { Select } from "@tavrix/components/select";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { credentialMode, credentialStorage, subscribeCredentials } from "@/lib/client/credential-sync";
import { createCloudPairing, type PairState } from "@/lib/client/cloudPairing";
import type { CloudDevice } from "@/lib/client/cloudCredentials";
import { gateEndpoint } from "@/lib/client/cloudProtocol";
import { rememberDevice } from "@/lib/client/fleet-boot";
import { defaultUrl } from "@/lib/client/bridge-url";
import { hosts } from "@/lib/client/hosts";
import { notifyError, notifyOk } from "@/lib/client/notify";
import { openerFor } from "@/ui/explorer/useMachineSources";
import { useT } from "@/lib/i18n";
import type { Scope } from "@/lib/protocol/envelope";

type Preset = "bridge" | "gate";
type Stage = "code" | "approve" | "done";
const STAGES: readonly Stage[] = ["code", "approve", "done"];
/** Phone width at which the dialog becomes a bottom sheet. */
const SHEET_CLASS = "max-[560px]:m-0 max-[560px]:mt-auto max-[560px]:w-full max-[560px]:max-w-none max-[560px]:rounded-b-none";

/** A bridge address is ws:// or wss:// with no credentials or fragment, and is not a Gate's device endpoint. */
export function bridgeProblem(target: string): "bad" | "gate" | null {
  try {
    const url = new URL(target);
    if ((url.protocol !== "ws:" && url.protocol !== "wss:") || url.username || url.password || url.hash) return "bad";
    return url.pathname === "/v1/device/ws" ? "gate" : null;
  } catch { return "bad"; }
}

export function ConnectionDialog({ open, onOpenChange, onPaired }: { open: boolean; onOpenChange: (open: boolean) => void; onPaired?: () => void }) {
  const { t } = useT();
  const [preset, setPreset] = useState<Preset>("gate");
  const [bridge, setBridge] = useState(() => defaultUrl());
  const [gate, setGate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pair, setPair] = useState<PairState | null>(null);
  const [stage, setStage] = useState<Stage>("code");
  const [pairedName, setPairedName] = useState<string | null>(null);
  const [roomId, setRoomId] = useState("");
  const [scope, setScope] = useState<Scope>("read");
  const [name, setName] = useState("Herdview browser");
  const [remember, setRemember] = useState(false);
  const ownerInput = useRef<HTMLInputElement>(null);
  const bridgeInput = useRef<HTMLInputElement>(null);
  const flow = useRef<ReturnType<typeof createCloudPairing> | null>(null);
  const keepGrant = useRef(false);
  const memory = useSyncExternalStore(subscribeCredentials, credentialMode, credentialMode);

  const stop = (): void => { flow.current?.close(); flow.current = null; setPair(null); };
  // Closing or unmounting always ends an owner socket and empties both secret fields.
  useEffect(() => {
    if (open) return;
    stop();
    setStage("code"); setPairedName(null); setError(null); setRemember(false);
  }, [open]);
  useEffect(() => () => { flow.current?.close(); }, []);

  const rooms = pair && "rooms" in pair ? pair.rooms : [];
  const room = rooms.find((entry) => entry.roomId === roomId);
  const busy = pair?.stage === "connecting" || pair?.stage === "waiting";

  const startPair = (): void => {
    setError(null);
    setPairedName(null);
    setRoomId(""); setScope("read"); setRemember(false); keepGrant.current = false;
    let endpoint: string;
    try { endpoint = gateEndpoint(gate); } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); return; }
    const next = createCloudPairing(endpoint, (state) => {
      if (flow.current !== next) return;
      if (state.stage === "paired") {
        const device: CloudDevice | null = next.takeDevice();
        flow.current = null;
        setPair(null); setStage("done");
        if (!device) return;
        setPairedName(device.name);
        notifyOk(t("notify.paired", { device: device.name }));
        if (keepGrant.current) rememberDevice(device, credentialStorage());
        hosts.openCloud({ gate: device.gate, deviceId: device.id, deviceName: device.name, roomName: device.roomName, roomId: device.roomId, scope: device.scope }, { opener: openerFor(device) });
        onPaired?.();
        return;
      }
      setPair(state);
      if (state.stage === "error") notifyError(state.message);
      if (state.stage === "connecting") setStage("code");
      if (state.stage === "choose" || state.stage === "waiting") setStage("approve");
      if (state.stage === "choose") {
        // The Gate spent the code: clear the field. It is kept only when the flow fails, so "Try again" keeps it.
        if (ownerInput.current) ownerInput.current.value = "";
        setRoomId(state.rooms.length === 1 ? (state.rooms[0]?.roomId ?? "") : "");
      }
    });
    flow.current?.close();
    flow.current = next;
    next.start(ownerInput.current?.value ?? "");
  };

  const begin = (): void => {
    if (!room) return;
    keepGrant.current = remember;
    flow.current?.pair(room.roomId, name.trim() || "Herdview browser", scope);
  };

  const connectBridge = (): void => {
    const target = bridge.trim() || defaultUrl();
    const token = bridgeInput.current?.value.trim() || null;
    if (bridgeInput.current) bridgeInput.current.value = "";
    const problem = bridgeProblem(target);
    if (problem) { setError(t(problem === "gate" ? "machines.dialog.bridgeIsGate" : "machines.dialog.bridgeBad")); return; }
    hosts.local.connect(target, token);
    hosts.setActive(hosts.local.id);
    onOpenChange(false);
  };

  const steps: readonly string[] = [t("machines.pair.step1"), t("machines.pair.step2"), t("machines.pair.step3")];
  const stageIndex = STAGES.indexOf(stage);
  const actDenied = scope === "act" && room !== undefined && !room.online;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("machines.connectionTitle")}
      description={t("machines.connectionDesc")}
      size="md"
      className={SHEET_CLASS}
      data-testid={TESTID.machines.connection}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>{t("machines.dialog.close")}</Button>
          {preset === "bridge" && <Button variant="primary" data-testid={TESTID.machines.bridgeConnect} onClick={connectBridge}>{t("machines.dialog.connect")}</Button>}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <SegmentedControl<Preset>
          aria-label={t("machines.presetAria")}
          options={[{ value: "bridge", label: t("machines.presetBridge") }, { value: "gate", label: t("machines.presetGate") }]}
          value={preset}
          onChange={(next) => { stop(); setError(null); setPreset(next); }}
        />
        {preset === "bridge" ? (
          <>
            <TextField
              label={t("machines.dialog.bridgeUrl")} data-testid={TESTID.machines.bridgeUrl}
              value={bridge} onChange={(event) => setBridge(event.target.value)}
              placeholder={defaultUrl()} spellCheck={false}
            />
            <TextField ref={bridgeInput} label={t("machines.dialog.bridgeToken")} type="password" autoComplete="off" hint={t("machines.dialog.bridgeTokenHint")} />
          </>
        ) : (
          <>
            <ol data-testid={TESTID.machines.stepper} data-stage={stage} aria-label={t("machines.pairHost")} className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {steps.map((label, index) => (
                <li key={label} aria-current={index === stageIndex ? "step" : undefined} className={index === stageIndex ? "font-semibold" : index < stageIndex ? "opacity-80" : "opacity-60"}>
                  {index + 1}. {label}{index < stageIndex ? " ✓" : ""}
                </li>
              ))}
            </ol>
            {pair?.stage === "connecting" && <p role="status" className="text-sm">{t("machines.waitingHello")}</p>}
            {pair?.stage === "error" && (
              <div role="alert" data-testid={TESTID.machines.pairError} className="flex flex-col gap-2 rounded-lg border border-[var(--aui-border)] p-3 text-sm">
                <strong>{pair.message}</strong>
                <span className="opacity-80">{t("machines.pairErrorKeep")}</span>
                <div><Button size="sm" variant="secondary" data-testid={TESTID.machines.pairRetry} onClick={startPair}>{t("machines.tryAgain")}</Button></div>
              </div>
            )}
            {stage === "done" && pairedName !== null && <p data-testid={TESTID.machines.pairDone} className="text-sm font-medium">{t("machines.pairedAs", { name: pairedName })}</p>}
            <TextField
              label={t("machines.dialog.gateUrl")} data-testid={TESTID.machines.gateUrl}
              value={gate} disabled={busy}
              onChange={(event) => { setGate(event.target.value); setError(null); stop(); }}
              autoComplete="off" spellCheck={false} placeholder="gate.example.com" hint={t("machines.dialog.gateHint")}
            />
            {(pair === null || pair.stage === "error") && stage !== "done" && (
              <>
                <TextField ref={ownerInput} data-testid={TESTID.machines.ownerToken} label={t("machines.pairTokenLabel")} type="password" autoComplete="off" hint={t("machines.pairTokenHint")} />
                <div><Button variant="secondary" data-testid={TESTID.machines.loadHosts} onClick={startPair}>{t("machines.loadHosts")}</Button></div>
              </>
            )}
            {pair?.stage === "choose" && (
              <div className="flex flex-col gap-3">
                <p className="text-sm opacity-80">{t("machines.pair.chooseHostHint", { n: rooms.length })}</p>
                <Select
                  aria-label={t("machines.pair.chooseHost")}
                  placeholder={t("machines.pair.chooseHost")}
                  value={roomId}
                  onChange={(value) => setRoomId(value)}
                  options={rooms.map((entry) => ({ value: entry.roomId, label: entry.online ? entry.name : t("machines.dialog.roomOffline", { name: entry.name }) }))}
                />
                <SegmentedControl<Scope>
                  aria-label={t("machines.dialog.scope")}
                  options={[{ value: "read", label: t("machines.dialog.scopeRead") }, { value: "act", label: t("machines.dialog.scopeAct") }]}
                  value={scope}
                  onChange={setScope}
                />
                {actDenied && <p role="status" className="text-sm">{t("machines.dialog.actNeedsOnline")}</p>}
                <TextField label={t("machines.dialog.deviceName")} value={name} onChange={(event) => setName(event.target.value)} />
                <Checkbox
                  label={t(memory === "machine" ? "machines.remember.machine" : memory === "browser" ? "machines.remember.browser" : "machines.remember.readonly")}
                  description={memory === "machine" ? t("machines.remember.warning") : undefined}
                  checked={remember} disabled={memory === "readonly"}
                  onChange={(event) => setRemember(event.target.checked)}
                />
                <div><Button variant="primary" data-testid={TESTID.machines.pairSubmit} disabled={!room || actDenied} onClick={begin}>{t("machines.pairDevice")}</Button></div>
              </div>
            )}
            {pair?.stage === "waiting" && <p role="status" className="text-sm">{t("machines.pair.step2")}</p>}
            {pair !== null && pair.stage !== "paired" && pair.stage !== "error" && (
              <div><Button size="sm" variant="ghost" onClick={() => { stop(); setStage("code"); }}>{t("machines.cancelPair")}</Button></div>
            )}
          </>
        )}
        {error && <p role="alert" data-testid={TESTID.machines.connectionError} className="text-sm">{error}</p>}
      </div>
    </Dialog>
  );
}
