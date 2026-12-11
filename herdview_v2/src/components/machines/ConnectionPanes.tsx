"use client";

/* The two bodies of the connection dialog: the local bridge form and the Cloud Gate pairing flow. */
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { Select } from "@tavrix/components/select";
import { TextField } from "@tavrix/components/text-field";
import type { Ref } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { defaultUrl } from "@/lib/client/bridge-url";
import { GATEWAY_BUILD } from "@/lib/client/fleet-boot";
import { useT } from "@/lib/i18n";
import type { Scope } from "@/lib/protocol/envelope";
import { STAGES, type ConnectionPairing } from "./useConnectionPairing";

interface BridgePaneProps {
  bridge: string;
  onBridgeChange: (value: string) => void;
  tokenRef: Ref<HTMLInputElement>;
}

export function BridgePane({ bridge, onBridgeChange, tokenRef }: BridgePaneProps) {
  const { t } = useT();
  return (
    <>
      <TextField
        label={t("machines.dialog.bridgeUrl")} data-testid={TESTID.machines.bridgeUrl}
        value={bridge} onChange={(event) => onBridgeChange(event.target.value)}
        placeholder={GATEWAY_BUILD ? "ws://127.0.0.1:7474/ws" : defaultUrl()} spellCheck={false}
      />
      <TextField ref={tokenRef} label={t("machines.dialog.bridgeToken")} type="password" autoComplete="off" hint={t("machines.dialog.bridgeTokenHint")} />
    </>
  );
}

function PairStepper({ stage }: { stage: ConnectionPairing["stage"] }) {
  const { t } = useT();
  const steps: readonly string[] = [t("machines.pair.step1"), t("machines.pair.step2"), t("machines.pair.step3")];
  const stageIndex = STAGES.indexOf(stage);
  return (
    <ol data-testid={TESTID.machines.stepper} data-stage={stage} aria-label={t("machines.pairHost")} className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {steps.map((label, index) => (
        <li key={label} aria-current={index === stageIndex ? "step" : undefined} className={index === stageIndex ? "font-semibold" : index < stageIndex ? "opacity-80" : "opacity-60"}>
          {index + 1}. {label}{index < stageIndex ? " ✓" : ""}
        </li>
      ))}
    </ol>
  );
}

function PairError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useT();
  return (
    <div role="alert" data-testid={TESTID.machines.pairError} className="flex flex-col gap-2 rounded-lg border border-[var(--aui-border)] p-3 text-sm">
      <strong>{message}</strong>
      <span className="opacity-80">{t("machines.pairErrorKeep")}</span>
      <div><Button size="sm" variant="secondary" data-testid={TESTID.machines.pairRetry} onClick={onRetry}>{t("machines.tryAgain")}</Button></div>
    </div>
  );
}

function ChooseHostForm({ pairing }: { pairing: ConnectionPairing }) {
  const { t } = useT();
  const { rooms, roomId, scope, name, remember, memory, room, actDenied } = pairing;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm opacity-80">{t("machines.pair.chooseHostHint", { n: rooms.length })}</p>
      <Select
        aria-label={t("machines.pair.chooseHost")}
        placeholder={t("machines.pair.chooseHost")}
        value={roomId}
        onChange={(value) => pairing.setRoomId(value)}
        options={rooms.map((entry) => ({ value: entry.roomId, label: entry.online ? entry.name : t("machines.dialog.roomOffline", { name: entry.name }) }))}
      />
      <SegmentedControl<Scope>
        aria-label={t("machines.dialog.scope")}
        options={[{ value: "read", label: t("machines.dialog.scopeRead") }, { value: "act", label: t("machines.dialog.scopeAct") }]}
        value={scope}
        onChange={pairing.setScope}
      />
      {actDenied && <p role="status" className="text-sm">{t("machines.dialog.actNeedsOnline")}</p>}
      <TextField label={t("machines.dialog.deviceName")} value={name} onChange={(event) => pairing.setName(event.target.value)} />
      <Checkbox
        label={t(memory === "machine" ? "machines.remember.machine" : memory === "browser" ? "machines.remember.browser" : "machines.remember.readonly")}
        description={memory === "machine" ? t("machines.remember.warning") : undefined}
        checked={remember} disabled={memory === "readonly"}
        onChange={(event) => pairing.setRemember(event.target.checked)}
      />
      <div><Button variant="primary" data-testid={TESTID.machines.pairSubmit} disabled={!room || actDenied} onClick={pairing.begin}>{t("machines.pairDevice")}</Button></div>
    </div>
  );
}

interface GatePaneProps {
  pairing: ConnectionPairing;
  gate: string;
  onGateChange: (value: string) => void;
}

export function GatePane({ pairing, gate, onGateChange }: GatePaneProps) {
  const { t } = useT();
  const { pair, stage, pairedName, busy } = pairing;
  const showTokenForm = (pair === null || pair.stage === "error") && stage !== "done";
  const showCancel = pair !== null && pair.stage !== "paired" && pair.stage !== "error";
  return (
    <>
      <PairStepper stage={stage} />
      {pair?.stage === "connecting" && <p role="status" className="text-sm">{t("machines.waitingHello")}</p>}
      {pair?.stage === "error" && <PairError message={pair.message} onRetry={pairing.startPair} />}
      {stage === "done" && pairedName !== null && <p data-testid={TESTID.machines.pairDone} className="text-sm font-medium">{t("machines.pairedAs", { name: pairedName })}</p>}
      <TextField
        label={t("machines.dialog.gateUrl")} data-testid={TESTID.machines.gateUrl}
        value={gate} disabled={busy}
        onChange={(event) => onGateChange(event.target.value)}
        autoComplete="off" spellCheck={false} placeholder="gate.example.com" hint={t("machines.dialog.gateHint")}
      />
      {showTokenForm && (
        <>
          <TextField ref={pairing.ownerInput} data-testid={TESTID.machines.ownerToken} label={t("machines.pairTokenLabel")} type="password" autoComplete="off" hint={t("machines.pairTokenHint")} />
          <div><Button variant="secondary" data-testid={TESTID.machines.loadHosts} onClick={pairing.startPair}>{t("machines.loadHosts")}</Button></div>
        </>
      )}
      {pair?.stage === "choose" && <ChooseHostForm pairing={pairing} />}
      {pair?.stage === "waiting" && <p role="status" className="text-sm">{t("machines.pair.step2")}</p>}
      {showCancel && (
        <div><Button size="sm" variant="ghost" onClick={() => { pairing.stop(); pairing.setStage("code"); }}>{t("machines.cancelPair")}</Button></div>
      )}
    </>
  );
}
