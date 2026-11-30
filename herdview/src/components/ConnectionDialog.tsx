import { useEffect, useRef, useState } from "react";
import { Globe, Laptop, Plug, ShieldCheck, Unplug } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { Card, CardContent } from "@confluence/components/card/index";
import "@confluence/components/card/index.css";
import { Dialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { SegmentedControl, type SegmentOption } from "@confluence/components/segmented-control/index";
import "@confluence/components/segmented-control/index.css";
import { TextField } from "@confluence/components/text-field/index";
import "@confluence/components/text-field/index.css";
import { session, useSession } from "@/lib/client/session";
import { CloudDevice, browserCredentialStorage } from "@/lib/client/cloudCredentials";
import { createCloudPairing, type PairState } from "@/lib/client/cloudPairing";
import { gateEndpoint } from "@/lib/client/cloudProtocol";
import { cloudOpener } from "@/lib/client/cloudTransport";
import type { Scope } from "@/lib/protocol";

export function defaultUrl(): string {
  if (typeof location !== "undefined" && location.protocol.startsWith("http")) {
    return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
  }
  return "ws://127.0.0.1:7474/ws";
}

type Preset = "bridge" | "gate";
const PRESETS: SegmentOption<Preset>[] = [
  { value: "bridge", label: "Local Bridge", icon: <Laptop className="size-3.5" aria-hidden="true" /> },
  { value: "gate", label: "Cloud Gate", icon: <Globe className="size-3.5" aria-hidden="true" /> },
];

export function ConnectionDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { status, detail, url: activeUrl, hello } = useSession();
  const [preset, setPreset] = useState<Preset>("bridge");
  const [bridge, setBridge] = useState(() => activeUrl ?? defaultUrl());
  const [gate, setGate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pairState, setPairState] = useState<PairState | null>(null);
  const [roomId, setRoomId] = useState("");
  const [scope, setScope] = useState<Scope>("read");
  const [name, setName] = useState("Herdview browser");
  const [remember, setRemember] = useState(false);
  const [savedId, setSavedId] = useState("");
  const ownerInput = useRef<HTMLInputElement>(null);
  const bridgeInput = useRef<HTMLInputElement>(null);
  const pairing = useRef<ReturnType<typeof createCloudPairing> | null>(null);
  const activeDevice = useRef<CloudDevice | null>(null);
  const persistGrant = useRef(false);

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
    if (!open) setPairState(null);
  }, [open]);
  useEffect(() => {
    if (status === "idle" || (activeDevice.current && activeUrl !== activeDevice.current.gate)) {
      activeDevice.current?.discard();
      activeDevice.current = null;
    }
  }, [status, activeUrl]);

  const storage = browserCredentialStorage();
  let endpoint: string | null = null;
  if (gate.trim()) {
    try { endpoint = gateEndpoint(gate); } catch { /* validate on submission */ }
  }
  // Only metadata from storage is rendered. Load the selected credential by exact Gate + ID on connect.
  const saved = open && preset === "gate" && endpoint ? CloudDevice.saved(endpoint, storage).map((device) => {
    const { id, name, roomId } = device;
    device.discard();
    return { id, name, roomId };
  }) : [];
  const selected = saved.find((device) => device.id === savedId) ?? saved[0];
  const rooms = pairState && "rooms" in pairState ? pairState.rooms : [];
  const room = rooms.find((entry) => entry.roomId === roomId);
  const pairingBusy = pairState?.stage === "connecting" || pairState?.stage === "waiting" || pairState?.stage === "choose";
  const waiting = pairState?.stage === "waiting";
  const cloudDevice = activeUrl === activeDevice.current?.gate ? activeDevice.current : null;

  const cancelPair = () => {
    const flow = pairing.current;
    pairing.current = null;
    flow?.close();
    if (ownerInput.current) ownerInput.current.value = "";
    setPairState(null);
    setRemember(false);
    persistGrant.current = false;
  };
  const changeOpen = (next: boolean) => {
    if (!next) { cancelPair(); if (bridgeInput.current) bridgeInput.current.value = ""; }
    onOpenChange(next);
  };
  const pickPreset = (next: Preset) => {
    cancelPair();
    if (bridgeInput.current) bridgeInput.current.value = "";
    setPreset(next);
    setError(null);
    setNotice(null);
  };
  const disconnect = () => {
    cancelPair();
    session.disconnect();
    activeDevice.current?.discard();
    activeDevice.current = null;
  };
  const openDevice = (device: CloudDevice) => {
    const store = browserCredentialStorage();
    if (activeDevice.current !== device) activeDevice.current?.discard();
    activeDevice.current = device;
    session.connect(device.gate, null, cloudOpener(device, {
      onInvalidated: () => {
        const removed = device.forget(store);
        if (activeDevice.current === device) activeDevice.current = null;
        if (store && !removed) setNotice("This browser could not remove the saved credential. Use Forget or clear site storage.");
        setSavedId("");
      },
    }));
  };
  const startPair = () => {
    setNotice(null);
    setError(null);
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
        if (device) {
          if (persistGrant.current) {
            if (device.remember(browserCredentialStorage())) setSavedId(device.id);
            else setNotice("Storage is unavailable. This device will be temporary.");
          }
          persistGrant.current = false;
          setRemember(false);
          openDevice(device);
        }
      } else {
        setPairState(state);
        if (state.stage === "choose") setRoomId((state.rooms.find((r) => r.online) ?? state.rooms[0])?.roomId ?? "");
      }
    });
    pairing.current?.close();
    pairing.current = flow;
    const input = ownerInput.current;
    const token = input?.value ?? "";
    if (input) input.value = "";
    flow.start(token);
  };
  const savedAction = (action: "connect" | "forget") => {
    if (!endpoint || !selected) return;
    setError(null);
    setNotice(null);
    const devices = CloudDevice.saved(endpoint, storage);
    const device = devices.find((entry) => entry.id === selected.id);
    for (const entry of devices) if (entry !== device) entry.discard();
    if (!device) return setError("This saved device is no longer available.");
    if (action === "connect") return openDevice(device);
    if (activeDevice.current?.gate === device.gate && activeDevice.current.id === device.id) disconnect();
    const removed = device.forget(storage);
    device.discard();
    if (removed) setNotice("Device forgotten on this browser. To revoke it on the Gate, use Gate administration.");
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
    session.connect(target, token);
    changeOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen} title="Host Connection"
      description="Connect to a local Herdview bridge or pair this browser with a Herdgate Cloud host." size="sm"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button variant="secondary" size="sm" icon={<Unplug className="size-3.5" aria-hidden="true" />}
            onClick={disconnect} disabled={status === "idle"}>Disconnect</Button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => changeOpen(false)}>Close</Button>
            {preset === "bridge" && <Button variant="primary" size="sm" icon={<Plug className="size-3.5" aria-hidden="true" />}
              onClick={connectBridge}>Connect</Button>}
          </div>
        </div>
      }>
      <div className="flex flex-col gap-3 p-0.5">
        <SegmentedControl aria-label="Transport preset" size="sm" variant="tray" fullWidth options={PRESETS} value={preset} onChange={pickPreset} />
        {preset === "bridge" ? <>
          <TextField label="Bridge WebSocket endpoint" value={bridge} onChange={(e) => setBridge(e.target.value)} placeholder={defaultUrl()} />
          <TextField ref={bridgeInput} label="Bridge token" type="password" optional autoComplete="off"
            hint="Required if the local bridge is configured with a token." />
        </> : <>
          <TextField label="Cloud Gate" value={gate} disabled={pairingBusy} onChange={(e) => {
            setGate(e.target.value);
            setSavedId("");
            setError(null);
            setNotice(null);
            cancelPair();
          }} autoComplete="off" spellCheck={false} placeholder="gate.example.com"
            hint="Uses wss:// by default (explicit ws:// for loopback only). Enter the same Gate to find your saved devices." />
          {!pairingBusy && selected && <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-1 text-xs">
              Saved device for this Gate
              <select className="rounded border bg-(--aui-panel) p-1.5" value={selected.id} onChange={(e) => setSavedId(e.target.value)}>
                {saved.map((device) => <option key={device.id} value={device.id}>{device.name} ({device.roomId}, {device.id})</option>)}
              </select>
            </label>
            <div className="flex gap-2">
              <Button variant="primary" size="sm" onClick={() => savedAction("connect")}>Connect saved device</Button>
              <Button variant="secondary" size="sm" onClick={() => savedAction("forget")}>Forget</Button>
            </div>
            <p className="m-0 text-xs text-(--aui-muted)">Disconnect keeps saved devices. After reload, connect again here. Use a separate pairing for each concurrent tab.</p>
          </div>}
          {!pairingBusy && <>
            <label className="flex flex-col gap-1 text-xs">
              Gate account token (pair a new device)
              <input ref={ownerInput} type="password" autoComplete="off" spellCheck={false}
                className="rounded border bg-(--aui-panel) p-1.5"
                onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); startPair(); } }} />
            </label>
            <p className="m-0 text-xs text-(--aui-muted)">Used once to authenticate with this Gate and load its host list. Not saved or sent to the host.</p>
            <Button variant="secondary" size="sm" onClick={startPair}>Load hosts to pair</Button>
          </>}
          {pairState?.stage === "connecting" && <p role="status" className="m-0 text-sm">Waiting for the Gate’s owner hello…</p>}
          {pairState?.stage === "error" && <p role="alert" className="m-0 text-sm text-(--aui-danger)">{pairState.message}</p>}
          {rooms.length > 0 && <>
            <label className="flex flex-col gap-1 text-xs">
              Host room
              <select className="rounded border bg-(--aui-panel) p-1.5" disabled={waiting} value={roomId}
                onChange={(e) => { setRoomId(e.target.value); setScope("read"); }}>
                {rooms.map((r) => <option key={r.roomId} value={r.roomId}>{r.name} — {r.online ? "online" : "offline"}{r.scope ? ` (${r.scope})` : ""}</option>)}
              </select>
            </label>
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
              <input type="checkbox" checked={remember} disabled={waiting || !storage} onChange={(e) => setRemember(e.target.checked)} />
              Remember device on this browser. Its secret will persist in this site’s storage and is accessible to scripts on this site. Avoid on shared browsers.
            </label>
            <p className="m-0 text-xs text-(--aui-muted)">Temporary by default: the credential is lost on disconnect or reload. Forgetting locally does not revoke the Gate’s device.</p>
            <p className="m-0 text-xs text-(--aui-muted)">Host status was checked when you loaded the list. Cancel and load again to update it.</p>
            {waiting ? <p role="status" className="m-0 text-sm">{scope === "act" ? "Waiting for the host to approve act…" : "Waiting for the Gate to pair…"}</p>
              : <Button variant="primary" size="sm" disabled={!room || !name.trim() || /[\u0000-\u001f\u007f]/.test(name)} onClick={() => {
                persistGrant.current = remember;
                pairing.current?.pair(roomId, name, scope);
              }}>Pair device</Button>}
          </>}
          {pairState?.stage === "choose" && !rooms.length && <p role="status" className="text-sm">No rooms on this Gate account. Provision a host first.</p>}
          {pairingBusy && <Button variant="ghost" size="sm" onClick={cancelPair}>Cancel pairing</Button>}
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
    </Dialog>
  );
}
