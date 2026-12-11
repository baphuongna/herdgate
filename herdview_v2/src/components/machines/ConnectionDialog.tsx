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
import { Dialog } from "@tavrix/components/dialog";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { defaultUrl } from "@/lib/client/bridge-url";
import { hosts } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import { BridgePane, GatePane } from "./ConnectionPanes";
import { useConnectionPairing } from "./useConnectionPairing";

type Preset = "bridge" | "gate";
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

/** Reads the token field once and clears it; connects the local host unless the address is refused. */
function connectLocalBridge(bridge: string, tokenField: HTMLInputElement | null): "bad" | "gate" | null {
  const target = bridge.trim() || defaultUrl();
  const token = tokenField?.value.trim() || null;
  if (tokenField) tokenField.value = "";
  const problem = bridgeProblem(target);
  if (problem) return problem;
  hosts.local.connect(target, token);
  hosts.setActive(hosts.local.id);
  return null;
}

interface ConnectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPaired?: () => void;
}

export function ConnectionDialog({ open, onOpenChange, onPaired }: ConnectionDialogProps) {
  const { t } = useT();
  const [preset, setPreset] = useState<Preset>("gate");
  const [bridge, setBridge] = useState(() => defaultUrl());
  const [gate, setGate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const bridgeInput = useRef<HTMLInputElement>(null);
  const pairing = useConnectionPairing({ open, gate, setError, onPaired });

  const connectBridge = (): void => {
    const problem = connectLocalBridge(bridge, bridgeInput.current);
    if (problem) { setError(t(problem === "gate" ? "machines.dialog.bridgeIsGate" : "machines.dialog.bridgeBad")); return; }
    onOpenChange(false);
  };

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
          onChange={(next) => { pairing.stop(); setError(null); setPreset(next); }}
        />
        {preset === "bridge"
          ? <BridgePane bridge={bridge} onBridgeChange={setBridge} tokenRef={bridgeInput} />
          : <GatePane pairing={pairing} gate={gate} onGateChange={(value) => { setGate(value); setError(null); pairing.stop(); }} />}
        {error && <p role="alert" data-testid={TESTID.machines.connectionError} className="text-sm">{error}</p>}
      </div>
    </Dialog>
  );
}
