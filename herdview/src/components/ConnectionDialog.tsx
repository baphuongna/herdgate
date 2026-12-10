import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Globe, Laptop, Plug, ShieldCheck, Unplug } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { Card, CardContent } from "@tavrix/components/card/index";
import "@tavrix/components/card/index.css";
import { TextField } from "@tavrix/components/text-field/index";
import "@tavrix/components/text-field/index.css";
import { ConfirmDialog, Dialog, ErrorState, Segmented, Sheet, Stepper, type SegmentOption, type StepperStep } from "@/components/kit";
// The saved pairings of the Gate in the field, drawn as the integrations directory draws its apps.
import { GateLine, SavedPairings, type LivePairing, type PairingFilter, type SavedPairing } from "@/components/machines/SavedPairings";
import "@/styles/kit.css";
import "@/styles/s6.css";
import { hosts, useHost, useSession, type HostId } from "@/lib/client/hosts";
import { forgetDevice, rememberDevice } from "@/lib/client/fleet-boot";
import { CloudDevice } from "@/lib/client/cloudCredentials";
import { credentialMode, credentialStorage, subscribeCredentials } from "@/lib/client/credential-sync";
import { savedGates } from "@/lib/client/cloudHosts";
import { gateHostOf } from "@/lib/client/cloudHosts";
import { createCloudPairing, type PairState } from "@/lib/client/cloudPairing";
import { gateEndpoint } from "@/lib/client/cloudProtocol";
import { cloudOpener } from "@/lib/client/cloudTransport";
import { useT } from "@/lib/i18n";
import type { Scope } from "@/lib/protocol";
import { notifyError, notifyOk } from "@/lib/client/notify";

import { defaultUrl } from "@/lib/client/bridge-url";
export { defaultUrl };

type Preset = "bridge" | "gate";
/** The tab the last connection was made from. The dialog is mounted per open (DialogHost), so this
 *  is where "Host connection…" learns to reopen on the tab of the live connection. */
let lastPreset: Preset | null = null;
/**
 * The one Gate this page's memory holds saved devices for, or "" with none or several: a browser that
 * never typed the Gate — the machine remembers the pairing, not the browser (§14.O.3) — still finds
 * the saved devices and their Forget on the Gate tab, without typing it first.
 */
function theRememberedGate(): string {
  const gates = savedGates(credentialStorage());
  return gates.length === 1 ? gates[0]!.gate : "";
}

/** Every state of this dialog is a Sheet on a ≤ 560 px frame (blueprint §5.4, §7.3). */
function useSheetFrame(): boolean {
  const [sheet, setSheet] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 560px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 560px)");
    const onChange = (): void => setSheet(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return sheet;
}

export function ConnectionDialog({ open, onOpenChange, onOpenMachines, pairFirst }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where the "Open Machines" button of the paired step lands; without it the dialog just closes. */
  onOpenMachines?: () => void;
  /** Open straight into the pairing flow (the Machines view's "Pair a device" entry). */
  pairFirst?: boolean;
}) {
  const session = useHost();
  const { status, detail, url: activeUrl, hello } = useSession();
  const { t } = useT();
  const [preset, setPreset] = useState<Preset>("bridge");
  const [bridge, setBridge] = useState(() => activeUrl ?? defaultUrl());
  // Reopened on the Gate tab of a live cloud session, the field starts as that Gate, so the saved
  // devices of the connection in use (and their Forget) are listed without typing it again. With the
  // fleet the live host may be the local bridge: its URL is not a Gate (it landed in the field once
  // the Gate tab had been viewed — §14.O.3). Else the one Gate the memory holds saved devices for.
  const [gate, setGate] = useState(() => (lastPreset === "gate" && hosts.active.kind === "cloud" ? activeUrl : null) || theRememberedGate());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pairState, setPairState] = useState<PairState | null>(null);
  /** How far the pairing stepper is: the code step, the approval step, or done. */
  const [pairStage, setPairStage] = useState<"code" | "approve" | "done" | null>(null);
  /** The paired device's name, for the done step. Not a credential. */
  const [pairedName, setPairedName] = useState<string | null>(null);
  /** The stepper appears as soon as the pairing code field is engaged (§8.5 step 1). */
  const [codeTouched, setCodeTouched] = useState(false);
  const [roomId, setRoomId] = useState("");
  const [scope, setScope] = useState<Scope>("read");
  const [name, setName] = useState("Herdview browser");
  const [remember, setRemember] = useState(false);
  const [confirmRemember, setConfirmRemember] = useState(false);
  const [confirmForget, setConfirmForget] = useState(false);
  const [savedId, setSavedId] = useState("");
  // The saved-pairings list's own controls: a tab narrows by state, the search matches the words a
  // person remembers. Both are view state; neither reaches a credential or a backend.
  const [pairingFilter, setPairingFilter] = useState<PairingFilter>("all");
  const [pairingQuery, setPairingQuery] = useState("");
  /** The pairing a Forget is about: the confirmation reads this, not "whatever is picked now". */
  const [forgetTarget, setForgetTarget] = useState<string | null>(null);
  const ownerInput = useRef<HTMLInputElement>(null);
  const bridgeInput = useRef<HTMLInputElement>(null);
  const pairing = useRef<ReturnType<typeof createCloudPairing> | null>(null);
  const activeDevice = useRef<CloudDevice | null>(null);
  const persistGrant = useRef(false);
  const sheet = useSheetFrame();

  // Clear inputs and close an owner socket even if the parent closes/unmounts the dialog.
  useEffect(() => {
    if (!open) return;
    const owner = ownerInput.current;
    const local = bridgeInput.current;
    return () => {
      pairing.current?.close();
      pairing.current = null;
      if (owner) owner.value = "";
      if (local) local.value = "";
    };
  }, [open]);
  useEffect(() => {
    if (!open) {
      setPairState(null);
      setPairStage(null);
      setPairedName(null);
      setCodeTouched(false);
      return;
    }
    // The pairing entries — the "Pair a device" menu item while no host is connected, and the
    // Machines view's own button — open the Gate preset so the stepper is the first thing shown.
    // The preset is chosen once per open, not on every status change while the dialog is up: the
    // pairing entries and an idle session start on the Gate; otherwise the tab this browser last
    // connected from (a paired host's "Host connection…" lands on its Gate tab, where Forget lives).
    if (pairFirst || status === "idle") { lastPreset = "gate"; setPreset("gate"); }
    else if (lastPreset) setPreset(lastPreset);
  }, [open]);
  useEffect(() => {
    if (status === "idle" || (activeDevice.current && activeUrl !== activeDevice.current.gate)) {
      activeDevice.current?.discard();
      activeDevice.current = null;
    }
  }, [status, activeUrl]);

  const storage = credentialStorage();
  // §14.O.3: who remembers a ticked pairing — this browser, or the machine serving the page.
  const memory = useSyncExternalStore(subscribeCredentials, credentialMode, credentialMode);
  const PRESET_OPTIONS: SegmentOption<Preset>[] = [
    { value: "bridge", label: t("machines.presetBridge"), icon: <Laptop className="size-3.5" aria-hidden="true" /> },
    { value: "gate", label: t("machines.presetGate"), icon: <Globe className="size-3.5" aria-hidden="true" /> },
  ];
  let endpoint: string | null = null;
  if (gate.trim()) {
    try { endpoint = gateEndpoint(gate); } catch { /* validate on submission */ }
  }
  // Only metadata from storage is rendered. Load the selected credential by exact Gate + ID on connect.
  const saved = open && preset === "gate" && endpoint ? CloudDevice.saved(endpoint, storage).map((device) => {
    const { id, name, roomId, roomName, scope } = device;
    device.discard();
    return { id, name, roomId, roomName, scope };
  }) : [];
  // The list reads a plain shape, so no `CloudDevice` (and no secret it holds) outlives this render.
  const pairings: SavedPairing[] = saved.map(({ id, name, roomName, roomId, scope }) => ({ id, name, roomName, roomId, scope }));
  const selected = saved.find((device) => device.id === savedId) ?? saved[0];
  const livePairing: LivePairing | null = activeDevice.current && activeDevice.current.gate === endpoint
    ? { deviceId: activeDevice.current.id, gate: activeDevice.current.gate }
    : null;
  const rooms = pairState && "rooms" in pairState ? pairState.rooms : [];
  const room = rooms.find((entry) => entry.roomId === roomId);
  const pairingBusy = pairState?.stage === "connecting" || pairState?.stage === "waiting" || pairState?.stage === "choose";
  const waiting = pairState?.stage === "waiting";
  const cloudDevice = activeUrl === activeDevice.current?.gate ? activeDevice.current : null;
  // The stepper is part of the Gate preset's pairing flow: it appears once the code is engaged
  // (typed, in progress, or the entry that opened the dialog asked for pairing).
  const pairingShown = preset === "gate" && (pairStage != null || pairedName != null || codeTouched || (open && (pairFirst === true || status === "idle")));
  const stage: "code" | "approve" | "done" = pairedName != null ? "done" : pairStage === "approve" ? "approve" : "code";
  const pairSteps: StepperStep[] = [
    { label: t("machines.pair.step1"), state: stage === "code" ? "active" : "done" },
    { label: t("machines.pair.step2"), state: stage === "code" ? "todo" : stage === "approve" ? "active" : "done" },
    { label: t("machines.pair.step3"), state: stage === "done" ? "active" : "todo" },
  ];

  const cancelPair = () => {
    const flow = pairing.current;
    pairing.current = null;
    flow?.close();
    if (ownerInput.current) ownerInput.current.value = "";
    setPairState(null);
    setPairStage(null);
    setRemember(false);
    setConfirmRemember(false);
    setConfirmForget(false);
    persistGrant.current = false;
  };
  const changeOpen = (next: boolean) => {
    if (!next) { cancelPair(); if (bridgeInput.current) bridgeInput.current.value = ""; }
    onOpenChange(next);
  };
  const pickPreset = (next: Preset) => {
    cancelPair();
    if (bridgeInput.current) bridgeInput.current.value = "";
    lastPreset = next;
    setPreset(next);
    setCodeTouched(false);
    setError(null);
    setNotice(null);
  };
  const disconnect = () => {
    cancelPair();
    // A disconnect ends the adapter session: the pairing's done step is stale, the form returns.
    // Đợt 5: only the host this dialog is about leaves; a paired host also leaves the fleet for this page.
    setPairedName(null);
    const active: HostId = hosts.active.id;
    if (hosts.active.kind === "cloud") hosts.pause(active);
    else session.disconnect();
    activeDevice.current?.discard();
    activeDevice.current = null;
  };
  const openDevice = (device: CloudDevice, fromSaved = false) => {
    const store = credentialStorage();
    if (activeDevice.current !== device) activeDevice.current?.discard();
    activeDevice.current = device;
    lastPreset = "gate";
    // Đợt 5: the host joins the fleet (replacing its own earlier connection, never another host's) and
    // comes on screen.
    hosts.openCloud({ gate: device.gate, deviceId: device.id, deviceName: device.name, roomName: device.roomName, roomId: device.roomId, scope: device.scope }, {
      opener: cloudOpener(device, {
        onInvalidated: () => {
          const removed = forgetDevice(device, store);
          if (activeDevice.current === device) activeDevice.current = null;
          if (store && !removed) setNotice("This browser could not remove the saved credential. Use Forget or clear site storage.");
          setSavedId("");
        },
      }),
      fromSaved,
    });
  };
  const startPair = () => {
    setNotice(null);
    setError(null);
    setPairedName(null);
    setScope("read");
    setRoomId("");
    setRemember(false);
    persistGrant.current = false;
    if (!endpoint) {
      if (ownerInput.current) ownerInput.current.value = "";
      try { gateEndpoint(gate); } catch (e) { setError((e as Error).message); }
      return;
    }
    const flow = createCloudPairing(endpoint, (state) => {
      if (pairing.current !== flow) return;
      if (state.stage === "paired") {
        const device = flow.takeDevice();
        // Persistence is handled when the user confirms Pair below, not from the owner hello.
        pairing.current = null;
        setPairState(null);
        setPairStage("done");
        if (device) {
          setPairedName(device.name);
          notifyOk(t("notify.paired", { device: device.name })); // S3c: the one success worth a 3 s toast.
          if (persistGrant.current) {
            if (rememberDevice(device, credentialStorage())) setSavedId(device.id);
            else setNotice("Storage is unavailable. This device will be temporary.");
          }
          persistGrant.current = false;
          setRemember(false);
          openDevice(device);
        }
      } else {
        setPairState(state);
        if (state.stage === "error") notifyError(state.message); // S3c: the toast says it failed; the step below keeps the detail.
        if (state.stage === "connecting") setPairStage("code");
        if (state.stage === "choose" || state.stage === "waiting") setPairStage("approve");
        if (state.stage === "choose") {
          // The Gate accepted the code, so it is spent: clear the field from here on. It is kept
          // only when the flow fails, so "Try again" never loses what was typed (S2d).
          if (ownerInput.current) ownerInput.current.value = "";
          setCodeTouched(false);
          // §14.O: never pick a room for the user. The list is alphabetical, and the first entry was
          // the Gate's own machine more than once ("disconnected" after pairing the wrong host); with
          // exactly one host there is nothing to confuse, with several the choice is theirs.
          setRoomId(state.rooms.length === 1 ? (state.rooms[0]?.roomId ?? "") : "");
        }
      }
    });
    pairing.current?.close();
    pairing.current = flow;
    const input = ownerInput.current;
    const token = input?.value ?? "";
    flow.start(token);
  };
  // A saved device's row opens it as a saved host (a Forget takes it out again); a fresh pairing is
  // the user's own, remembered or not.
  const openSavedDevice = (device: CloudDevice) => openDevice(device, true);
  /** `only` names the row the click came from, so a row acts on itself and never on the previous pick. */
  const savedAction = (action: "connect" | "forget", only?: string) => {
    const wanted = only ?? selected?.id;
    if (!endpoint || !wanted) return;
    setError(null);
    setNotice(null);
    const devices = CloudDevice.saved(endpoint, storage);
    const device = devices.find((entry) => entry.id === wanted);
    for (const entry of devices) if (entry !== device) entry.discard();
    if (!device) return setError("This saved device is no longer available.");
    if (action === "connect") return openSavedDevice(device);
    if (activeDevice.current?.gate === device.gate && activeDevice.current.id === device.id) disconnect();
    const removed = forgetDevice(device, storage);
    device.discard();
    if (removed) setNotice(memory === "browser"
      ? "Device forgotten on this browser. To revoke it on the Gate, use Gate administration."
      : "Device forgotten on this machine — for every browser that opens this page. To revoke it on the Gate, use Gate administration.");
    else setError("Could not remove the saved credential from this browser.");
    setSavedId("");
  };
  const connectBridge = () => {
    const target = bridge.trim() || defaultUrl();
    const input = bridgeInput.current;
    const token = input?.value.trim() || null;
    if (input) input.value = "";
    try {
      const url = new URL(target);
      if ((url.protocol !== "ws:" && url.protocol !== "wss:") || url.username || url.password || url.hash) throw new Error();
      if (url.pathname === "/v1/device/ws") return setError("Use Cloud Gate to connect to the Gate device endpoint.");
    } catch { return setError("Enter a valid ws:// or wss:// bridge endpoint without URL credentials."); }
    disconnect();
    lastPreset = "bridge";
    hosts.local.connect(target, token);
    hosts.setActive(hosts.local.id);
    changeOpen(false);
  };

  const DialogShell = sheet ? Sheet : Dialog;
  return (
    <DialogShell open={open} onOpenChange={changeOpen} title={t("machines.connectionTitle")}
      description={t("machines.connectionDesc")} size="md"
      footerSecondary={
        <Button variant="secondary" size="sm" icon={<Unplug className="size-3.5" aria-hidden="true" />}
          onClick={disconnect} disabled={status === "idle"}>Disconnect</Button>
      }
      footerPrimary={
        <>
          <Button variant="ghost" size="sm" onClick={() => changeOpen(false)}>Close</Button>
          {preset === "bridge" && <Button variant="primary" size="sm" icon={<Plug className="size-3.5" aria-hidden="true" />}
            onClick={connectBridge}>Connect</Button>}
        </>
      }>
      <div className="flex flex-col gap-3 p-0.5">
        <Segmented label={t("machines.presetAria")} options={PRESET_OPTIONS} value={preset} onChange={pickPreset} />
        {preset === "bridge" ? <>
          <TextField label="Bridge WebSocket endpoint" value={bridge} onChange={(e) => setBridge(e.target.value)} placeholder={defaultUrl()} />
          <TextField ref={bridgeInput} label="Bridge token" type="password" optional autoComplete="off"
            hint="Required if the local bridge is configured with a token." />
        </> : <>
          {/* S2d (§8.5): the pairing flow carries a three-step stepper — paste the code, approve on
              the device, done. An error lands in the step it stopped at, and "Try again" keeps the code. */}
          {pairingShown && (
            <div className="hv-s6-pair">
              <Stepper testId="s6-pair-stepper" label={t("machines.pairHost")} steps={pairSteps} />
              {pairState?.stage === "connecting" && <p role="status" className="m-0 text-sm">{t("machines.waitingHello")}</p>}
              {pairState?.stage === "error" && (
                <ErrorState testId="s6-pair-error" what={pairState.message} why={t("machines.pairErrorKeep")}
                  next={{ label: t("machines.tryAgain"), onSelect: startPair }} />
              )}
              {stage === "done" && pairedName != null && (
                <div className="flex flex-wrap items-center gap-2" data-testid="s6-pair-done">
                  <p className="m-0 min-w-0 flex-1 overflow-hidden text-sm font-medium" data-testid="s6-pair-device">
                    {t("machines.pairedAs", { name: pairedName })}
                  </p>
                  <Button variant="primary" size="sm" onClick={() => {
                    if (onOpenMachines) onOpenMachines();
                    changeOpen(false);
                  }}>{t("machines.openMachines")}</Button>
                </div>
              )}
            </div>
          )}
          <TextField label="Cloud Gate" value={gate} disabled={pairingBusy} onChange={(e) => {
            setGate(e.target.value);
            setSavedId("");
            setError(null);
            setNotice(null);
            cancelPair();
          }} autoComplete="off" spellCheck={false} placeholder="gate.example.com"
            hint="Uses wss:// by default (explicit ws:// for loopback only). Enter the same Gate to find your saved devices." />
          {!pairingBusy && pairedName == null && saved.length > 0 && <div className="flex flex-col gap-2">
            {/* The saved pairings, as a directory: tabs, a search over device/host/Gate, one row each.
                The button label stays “Connect saved device” (the suites and the credentials rules read
                it); it acts on the row picked below, and the row's own control does the same thing. */}
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" size="sm" onClick={() => savedAction("connect")}>Connect saved device</Button>
              <Button variant="secondary" size="sm" onClick={() => { setForgetTarget(selected?.id ?? null); setConfirmForget(true); }}>Forget</Button>
            </div>
            {endpoint && <GateLine gate={endpoint} gateHost={gateHostOf(endpoint)} />}
            <SavedPairings
              pairings={pairings}
              live={livePairing}
              gateHost={endpoint ? gateHostOf(endpoint) : ""}
              filter={pairingFilter}
              onFilterChange={setPairingFilter}
              query={pairingQuery}
              onQueryChange={setPairingQuery}
              onConnect={(pairing) => { setSavedId(pairing.id); savedAction("connect", pairing.id); }}
              onForget={(pairing) => { setSavedId(pairing.id); setForgetTarget(pairing.id); setConfirmForget(true); }}
              labels={{
                title: t("machines.pairs.title"),
                all: t("machines.pairs.all"),
                connected: t("machines.pairs.connected"),
                available: t("machines.pairs.available"),
                search: t("machines.pairs.search"),
                shown: t("machines.pairs.shown"),
                empty: t("machines.pairs.empty"),
                emptyText: t("machines.pairs.emptyText"),
                noneConnected: t("machines.pairs.noneConnected"),
                noneConnectedText: t("machines.pairs.noneConnectedText"),
                noneAvailable: t("machines.pairs.noneAvailable"),
                noneAvailableText: t("machines.pairs.noneAvailableText"),
                noMatch: t("machines.pairs.noMatch"),
                noMatchText: t("machines.pairs.noMatchText"),
                clearSearch: t("machines.pairs.clearSearch"),
                connect: t("machines.pairs.connect"),
                disconnect: t("machines.pairs.disconnect"),
                forget: t("machines.pairs.forget"),
                hostUnknown: t("machines.pairs.hostUnknown"),
              }}
              testId="s6-pairings"
            />
            <p className="m-0 text-xs text-(--aui-muted)">Disconnect keeps saved devices. After reload, connect again here. Use a separate pairing for each concurrent tab.</p>
          </div>}
          {/* The code field stays mounted while pairing runs (disabled), so an error's
              "Try again" never loses what was typed (S2d: không mất input). */}
          {pairedName == null && <>
            <label className="flex flex-col gap-1 text-xs">
              {t("machines.pairTokenLabel")}
              <input ref={ownerInput} type="password" autoComplete="off" spellCheck={false} disabled={pairingBusy}
                className="rounded border bg-(--aui-panel) p-1.5"
                onChange={(event) => setCodeTouched(event.currentTarget.value.length > 0)}
                onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); startPair(); } }} />
            </label>
            <p className="m-0 text-xs text-(--aui-muted)">{t("machines.pairTokenHint")}</p>
            <Button variant="secondary" size="sm" disabled={pairingBusy} onClick={startPair}>{t("machines.loadHosts")}</Button>
          </>}
          {rooms.length > 0 && <>
            <label className="flex flex-col gap-1 text-xs">
              Host room
              <select className="rounded border bg-(--aui-panel) p-1.5" disabled={waiting} value={roomId} data-testid="s6-pair-room"
                onChange={(e) => { setRoomId(e.target.value); setScope("read"); }}>
                {rooms.length > 1 && <option value="">{t("machines.pair.chooseHost")}</option>}
                {rooms.map((r) => <option key={r.roomId} value={r.roomId}>{r.name} — {r.online ? "online" : "offline"}{r.scope ? ` (${r.scope})` : ""}</option>)}
              </select>
            </label>
            {rooms.length > 1 && !roomId && <p className="m-0 text-xs text-(--aui-muted)">{t("machines.pair.chooseHostHint", { n: rooms.length })}</p>}
            <TextField label="Device name" value={name} maxLength={64} disabled={waiting} onChange={(e) => setName(e.target.value)} />
            <label className="flex flex-col gap-1 text-xs">
              Pairing access
              <select className="rounded border bg-(--aui-panel) p-1.5" disabled={waiting} value={scope}
                onChange={(e) => setScope(e.target.value === "act" ? "act" : "read")}>
                <option value="read">Read — observe only</option>
                <option value="act" disabled={!room?.online}>Act — send input and commands (host approval required)</option>
              </select>
            </label>
            {!room?.online && <p className="m-0 text-xs text-(--aui-muted)">You can pair for read now. Herdview will wait for the host to come online.</p>}
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={memory === "readonly" ? false : remember} disabled={waiting || !storage || memory === "readonly"} onChange={(e) => {
                if (e.target.checked && memory === "machine") setConfirmRemember(true);
                else setRemember(e.target.checked);
              }} />
              {t(memory === "machine" ? "machines.remember.machine" : memory === "readonly" ? "machines.remember.readonly" : "machines.remember.browser")}
            </label>
            {memory === "machine" && <p className="m-0 text-xs text-(--aui-muted)">{t("machines.remember.warning")}</p>}
            <p className="m-0 text-xs text-(--aui-muted)">Temporary by default: the credential is lost on disconnect or reload. Forgetting locally does not revoke the Gate’s device.</p>
            <p className="m-0 text-xs text-(--aui-muted)">Host status was checked when you loaded the list. Cancel and load again to update it.</p>
            {waiting ? <p role="status" className="m-0 text-sm">{scope === "act" ? "Waiting for the host to approve act…" : "Waiting for the Gate to pair…"}</p>
              : <Button variant="primary" size="sm" disabled={!room || !name.trim() || /[\u0000-\u001f\u007f]/.test(name)} onClick={() => {
                persistGrant.current = remember;
                pairing.current?.pair(roomId, name, scope);
              }}>{t("machines.pairDevice")}</Button>}
          </>}
          {pairState?.stage === "choose" && !rooms.length && <p role="status" className="text-sm">No rooms on this Gate account. Provision a host first.</p>}
          {pairingBusy && <Button variant="ghost" size="sm" onClick={cancelPair}>{t("machines.cancelPair")}</Button>}
          {!pairingBusy && cloudDevice && status === "offline" && <Button variant="secondary" size="sm" onClick={() => {
            if (activeDevice.current) openDevice(activeDevice.current);
          }}>Retry current device</Button>}
        </>}
        {error && <p role="alert" className="m-0 text-sm text-(--aui-danger)">{error}</p>}
        {notice && <p role="status" className="m-0 text-sm">{notice}</p>}
        <Card>
          <CardContent className="flex flex-col gap-2 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-(--aui-primary)" aria-hidden="true" />
              <span className="font-medium">Adapter session</span>
              <span className="ml-auto flex items-center gap-1.5">
                <Badge tone={status === "online" ? "success" : status === "connecting" || status === "reconnecting" ? "info" : "neutral"} dot live={status === "online"}>{status}</Badge>
                {hello && <Badge tone={hello.scope === "act" ? "success" : "neutral"}>{hello.scope}</Badge>}
              </span>
            </div>
            {cloudDevice && <p className="m-0 break-all text-(--aui-muted)">{cloudDevice.name} · {new URL(cloudDevice.gate).host}</p>}
            {hello && <div className="flex flex-wrap items-center gap-1.5 text-(--aui-muted)">
              {hello.backends.map((b) => <Badge key={b.backend} tone={b.online ? "info" : "neutral"}>{b.backend}: {b.online ? "online" : "offline"}</Badge>)}
            </div>}
            {detail && (status !== "online" || cloudDevice) && <p className="m-0 text-(--aui-muted)" role="status">{detail}</p>}
          </CardContent>
        </Card>
      </div>
      <ConfirmDialog open={confirmRemember} onOpenChange={setConfirmRemember}
        title={t("machines.remember.confirmTitle")} description={t("machines.remember.warning")}
        confirmLabel={t("machines.remember.confirm")} onConfirm={() => { setRemember(true); setConfirmRemember(false); }} testId="remember-confirm" />
      <ConfirmDialog open={confirmForget} onOpenChange={setConfirmForget}
        title={t("machines.forget.confirmTitle")} description={t(memory === "machine" ? "machines.forget.machine" : "machines.forget.browser")}
        confirmLabel={t("machines.forget.confirm")} danger onConfirm={() => { setConfirmForget(false); savedAction("forget", forgetTarget ?? undefined); }} testId="forget-confirm" />
    </DialogShell>
  );
}
