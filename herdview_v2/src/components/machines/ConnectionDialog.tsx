"use client";

/*
 * The connection dialog (ticket 06, job 13): the local bridge's URL, Cloud Gate sign-in with the owner token, pairing
 * with a three-step stepper, and retry after a failed pair. Rebuilt on base dialog, segmented-control, text-field,
 * select, checkbox and button; the pairing protocol is the unchanged `createCloudPairing`.
 * Ticket 12 moved every value of this form into `lib/client/pairing-model.ts`: the dialog renders the model and
 * dispatches intent, so a reopen starts from the declared Gate default (`DEFAULT_PRESET`) with an empty form rather
 * than on the tab and the values of the previous open.
 * Honesty rules held from v1: the owner token is sent once, the model clears it when the Gate spends the code, and it
 * is never rendered back; a failed pair says why and keeps the typed code ("Try again" does not lose it); nothing is
 * remembered unless the box is ticked; a host that is offline cannot be paired with act access.
 * Below 560px the dialog is a bottom sheet (full width, anchored to the bottom).
 */
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { defaultUrl, bridgeProblem, readSavedBridgeUrl, saveBridgeUrl } from "@/lib/client/bridge-url";
import { GATEWAY_BUILD } from "@/lib/client/fleet-boot";
import { hosts } from "@/lib/client/hosts";
import { DEFAULT_PRESET, openPairingForm, type PairingForm, type Preset } from "@/lib/client/pairing-model";
import { useT } from "@/lib/i18n";
import { BridgePane, GatePane } from "./ConnectionPanes";
import { useConnectionPairing } from "./useConnectionPairing";

/** Phone width at which the dialog becomes a bottom sheet. */
const SHEET_CLASS = "max-[560px]:m-0 max-[560px]:mt-auto max-[560px]:w-full max-[560px]:max-w-none max-[560px]:rounded-b-none";

export function initialBridgeUrl(): string {
  return readSavedBridgeUrl() ?? hosts.local.getState().url ?? (GATEWAY_BUILD ? "" : defaultUrl());
}

/**
 * Connects the local host with the address and the token the form holds, remembers the address unless it is the
 * default, and says what was wrong with it. The token is a value, not a DOM node: the form clears it afterwards.
 */
export function connectLocalBridge(bridge: string, token: string): "bad" | "gate" | null {
  const target = bridge.trim() || (GATEWAY_BUILD ? "" : defaultUrl());
  const problem = bridgeProblem(target);
  if (problem) return problem;
  hosts.local.connect(target, token.trim() || null);
  hosts.setActive(hosts.local.id);
  saveBridgeUrl(target, { defaultTarget: GATEWAY_BUILD ? null : defaultUrl() });
  return null;
}

/** One form for one open: the declared preset and the address this browser remembers, read as the dialog opens. */
function openConnectionForm(): PairingForm {
  return openPairingForm({ preset: DEFAULT_PRESET, bridgeUrl: initialBridgeUrl() });
}

interface ConnectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPaired?: () => void;
}

export function ConnectionDialog({ open, onOpenChange, onPaired }: ConnectionDialogProps) {
  const { t } = useT();
  // Constructed once per open, never from live data (`paseo/docs/forms.md:37-40`), and replaced on the open edge: a
  // state reset during render, so the children of the discarded render never reach the screen and the dialog cannot
  // paint the previous open's form. It has to live here rather than in a body component because the kit dialog takes
  // its footer as a prop beside the body — the Connect button reads `preset` and dispatches, and neither reaches below
  // `Dialog` (`Layer` in `herdview_v2/vendor/tavrix/code/components/dialog/index.tsx` keeps its children mounted through
  // the 200 ms exit and then unmounts them, so a body component would mount per open but could not feed the footer).
  const [form, setForm] = useState(openConnectionForm);
  const [lastOpen, setLastOpen] = useState(open);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setForm(openConnectionForm());
  }
  const pairing = useConnectionPairing(form, { open, onPaired });
  const preset = pairing.state.preset;

  const connectBridge = (): void => {
    const problem = connectLocalBridge(pairing.bridgeUrl, pairing.bridgeToken);
    if (problem) { pairing.fail(t(problem === "gate" ? "machines.dialog.bridgeIsGate" : "machines.dialog.bridgeBad")); return; }
    pairing.setBridgeToken("");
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
          onChange={(next) => { pairing.stop(); pairing.setPreset(next); }}
        />
        {preset === "bridge"
          ? <BridgePane bridge={pairing.bridgeUrl} onBridgeChange={pairing.setBridgeUrl} token={pairing.bridgeToken} onTokenChange={pairing.setBridgeToken} />
          : <GatePane pairing={pairing} />}
        {pairing.error && <p role="alert" data-testid={TESTID.machines.connectionError} className="text-sm">{pairing.error}</p>}
      </div>
    </Dialog>
  );
}
