"use client";

/* The two bodies of the connection dialog: the local bridge form and the Cloud Gate pairing flow (ticket 12). */
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { Select } from "@tavrix/components/select";
import { TextField } from "@tavrix/components/text-field";
import { TESTID } from "../../../scripts/testids.ts";
import { defaultUrl } from "@/lib/client/bridge-url";
import { GATEWAY_BUILD } from "@/lib/client/fleet-boot";
import { roomOptions } from "@/lib/client/pairing-model";
import { useT } from "@/lib/i18n";
import type { Scope } from "@/lib/protocol/envelope";
import { STAGES, type ConnectionPairing } from "./useConnectionPairing";

interface BridgePaneProps {
  bridge: string;
  onBridgeChange: (value: string) => void;
  token: string;
  onTokenChange: (value: string) => void;
}

export function BridgePane({ bridge, onBridgeChange, token, onTokenChange }: BridgePaneProps) {
  const { t } = useT();
  return (
    <>
      <TextField
        label={t("machines.dialog.bridgeUrl")} data-testid={TESTID.machines.bridgeUrl}
        value={bridge} onChange={(event) => onBridgeChange(event.target.value)}
        placeholder={GATEWAY_BUILD ? "ws://127.0.0.1:7474/ws" : defaultUrl()} spellCheck={false}
      />
      <TextField
        label={t("machines.dialog.bridgeToken")} data-testid={TESTID.machines.bridgeToken}
        type="password" autoComplete="off" hint={t("machines.dialog.bridgeTokenHint")}
        value={token} onChange={(event) => onTokenChange(event.target.value)}
      />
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

/*
 * The host list is drawn from the model: the records of the moment plus the picked one if a later list dropped it, so
 * the chosen host keeps the name it was chosen under (`roomOptions`).
 */
function ChooseHostForm({ pairing }: { pairing: ConnectionPairing }) {
  const { t } = useT();
  const { roomId, scope, name, remember, memory, state, actDenied, canBegin } = pairing;
  const options = roomOptions(state).map((entry) => ({
    value: entry.roomId,
    label: entry.online ? entry.name : t("machines.dialog.roomOffline", { name: entry.name }),
  }));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm opacity-80">{t("machines.pair.chooseHostHint", { n: options.length })}</p>
      <Select
        aria-label={t("machines.pair.chooseHost")}
        placeholder={t("machines.pair.chooseHost")}
        value={roomId}
        onChange={(value) => pairing.setRoomId(value)}
        options={options}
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
      <div><Button variant="primary" data-testid={TESTID.machines.pairSubmit} disabled={!canBegin} onClick={pairing.begin}>{t("machines.pairDevice")}</Button></div>
    </div>
  );
}

interface GatePaneProps {
  pairing: ConnectionPairing;
}

export function GatePane({ pairing }: GatePaneProps) {
  const { t } = useT();
  const { pair, stage, pairedName, busy, gateUrl, ownerToken } = pairing;
  // Which fields are drawn, kept as it was: the token form returns when the flow ends in an error (ticket 12 leaves
  // this rule to the follow-up; the typed code survives it because the model holds it, not the field).
  const showTokenForm = (pair === null || pair.stage === "error") && stage !== "done";
  const showCancel = pair !== null && pair.stage !== "paired" && pair.stage !== "error";
  return (
    <>
      <PairStepper stage={stage} />
      {pair?.stage === "connecting" && <p role="status" className="text-sm">{t("machines.waitingHello")}</p>}
      {pair?.stage === "error" && <PairError message={pair.message} onRetry={pairing.retry} />}
      {stage === "done" && pairedName !== null && <p data-testid={TESTID.machines.pairDone} className="text-sm font-medium">{t("machines.pairedAs", { name: pairedName })}</p>}
      <TextField
        label={t("machines.dialog.gateUrl")} data-testid={TESTID.machines.gateUrl}
        value={gateUrl} disabled={busy}
        onChange={(event) => pairing.setGate(event.target.value)}
        autoComplete="off" spellCheck={false} placeholder="gate.example.com" hint={t("machines.dialog.gateHint")}
      />
      {showTokenForm && (
        <>
          <TextField
            data-testid={TESTID.machines.ownerToken} label={t("machines.pairTokenLabel")}
            type="password" autoComplete="off" hint={t("machines.pairTokenHint")}
            value={ownerToken} onChange={(event) => pairing.setOwnerToken(event.target.value)}
          />
          <div><Button variant="secondary" data-testid={TESTID.machines.loadHosts} onClick={pairing.startPair}>{t("machines.loadHosts")}</Button></div>
        </>
      )}
      {pair?.stage === "choose" && <ChooseHostForm pairing={pairing} />}
      {pair?.stage === "waiting" && <p role="status" className="text-sm">{t("machines.pair.step2")}</p>}
      {showCancel && (
        <div><Button size="sm" variant="ghost" onClick={pairing.stop}>{t("machines.cancelPair")}</Button></div>
      )}
    </>
  );
}
