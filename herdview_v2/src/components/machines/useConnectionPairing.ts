"use client";

/*
 * The Cloud Gate pairing state machine behind the connection dialog: form state, the owner socket (`createCloudPairing`)
 * and the transitions between the three stages. Split out of ConnectionDialog so the component only renders.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { credentialMode, credentialStorage, subscribeCredentials } from "@/lib/client/credential-sync";
import { createCloudPairing, type PairState } from "@/lib/client/cloudPairing";
import type { CloudDevice } from "@/lib/client/cloudCredentials";
import { gateEndpoint } from "@/lib/client/cloudProtocol";
import { rememberDevice } from "@/lib/client/fleet-boot";
import { hosts } from "@/lib/client/hosts";
import { notifyError, notifyOk } from "@/lib/client/notify";
import { openerFor } from "@/ui/explorer/useMachineSources";
import { useT } from "@/lib/i18n";
import type { Scope } from "@/lib/protocol/envelope";

export type Stage = "code" | "approve" | "done";
export const STAGES: readonly Stage[] = ["code", "approve", "done"];
const DEFAULT_DEVICE_NAME = "Herdview browser";

type Translate = ReturnType<typeof useT>["t"];
type PairFlow = ReturnType<typeof createCloudPairing>;
type PairForm = ReturnType<typeof usePairForm>;

export interface PairingOptions {
  open: boolean;
  gate: string;
  setError: (message: string | null) => void;
  onPaired?: () => void;
}

/** The pairing form values and their setters. */
function usePairForm() {
  const [pair, setPair] = useState<PairState | null>(null);
  const [stage, setStage] = useState<Stage>("code");
  const [pairedName, setPairedName] = useState<string | null>(null);
  const [roomId, setRoomId] = useState("");
  const [scope, setScope] = useState<Scope>("read");
  const [name, setName] = useState(DEFAULT_DEVICE_NAME);
  const [remember, setRemember] = useState(false);
  return { pair, setPair, stage, setStage, pairedName, setPairedName, roomId, setRoomId, scope, setScope, name, setName, remember, setRemember };
}

interface StateContext {
  t: Translate;
  form: PairForm;
  flow: { current: PairFlow | null };
  keepGrant: { current: boolean };
  ownerInput: { current: HTMLInputElement | null };
  onPaired?: () => void;
}

/** The Gate answered "paired": take the device, open it, and optionally remember its grant. */
function finishPairing(ctx: StateContext, next: PairFlow): void {
  const device: CloudDevice | null = next.takeDevice();
  ctx.flow.current = null;
  ctx.form.setPair(null);
  ctx.form.setStage("done");
  if (!device) return;
  ctx.form.setPairedName(device.name);
  notifyOk(ctx.t("notify.paired", { device: device.name }));
  if (ctx.keepGrant.current) rememberDevice(device, credentialStorage());
  hosts.openCloud({ gate: device.gate, deviceId: device.id, deviceName: device.name, roomName: device.roomName, roomId: device.roomId, scope: device.scope }, { opener: openerFor(device) });
  ctx.onPaired?.();
}

/** One state change from the owner socket. */
function applyPairState(ctx: StateContext, next: PairFlow, state: PairState): void {
  if (ctx.flow.current !== next) return;
  if (state.stage === "paired") { finishPairing(ctx, next); return; }
  const { form } = ctx;
  form.setPair(state);
  if (state.stage === "error") notifyError(state.message);
  if (state.stage === "connecting") form.setStage("code");
  if (state.stage === "choose" || state.stage === "waiting") form.setStage("approve");
  if (state.stage !== "choose") return;
  // The Gate spent the code: clear the field. It is kept only when the flow fails, so "Try again" keeps it.
  if (ctx.ownerInput.current) ctx.ownerInput.current.value = "";
  form.setRoomId(state.rooms.length === 1 ? (state.rooms[0]?.roomId ?? "") : "");
}

/** The owner socket and the actions that drive it. */
function usePairFlow(form: PairForm, { gate, setError, onPaired }: PairingOptions) {
  const { t } = useT();
  const ownerInput = useRef<HTMLInputElement>(null);
  const flow = useRef<PairFlow | null>(null);
  const keepGrant = useRef(false);
  const rooms = form.pair && "rooms" in form.pair ? form.pair.rooms : [];
  const room = rooms.find((entry) => entry.roomId === form.roomId);

  const stop = (): void => { flow.current?.close(); flow.current = null; form.setPair(null); };

  const startPair = (): void => {
    setError(null);
    form.setPairedName(null);
    form.setRoomId(""); form.setScope("read"); form.setRemember(false); keepGrant.current = false;
    let endpoint: string;
    try { endpoint = gateEndpoint(gate); } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); return; }
    const ctx: StateContext = { t, form, flow, keepGrant, ownerInput, onPaired };
    const next = createCloudPairing(endpoint, (state) => applyPairState(ctx, next, state));
    flow.current?.close();
    flow.current = next;
    next.start(ownerInput.current?.value ?? "");
  };

  const begin = (): void => {
    if (!room) return;
    keepGrant.current = form.remember;
    flow.current?.pair(room.roomId, form.name.trim() || DEFAULT_DEVICE_NAME, form.scope);
  };

  return { ownerInput, flow, stop, startPair, begin, rooms, room };
}

export function useConnectionPairing(options: PairingOptions) {
  const form = usePairForm();
  const { flow, stop, ...actions } = usePairFlow(form, options);
  const memory = useSyncExternalStore(subscribeCredentials, credentialMode, credentialMode);
  const { open, setError } = options;
  const { setStage, setPairedName, setRemember } = form;

  // Closing or unmounting always ends an owner socket and empties both secret fields.
  useEffect(() => {
    if (open) return;
    stop();
    setStage("code"); setPairedName(null); setError(null); setRemember(false);
  }, [open]);
  useEffect(() => () => { flow.current?.close(); }, []);

  const busy = form.pair?.stage === "connecting" || form.pair?.stage === "waiting";
  const actDenied = form.scope === "act" && actions.room !== undefined && !actions.room.online;
  return { ...form, ...actions, stop, memory, busy, actDenied };
}

export type ConnectionPairing = ReturnType<typeof useConnectionPairing>;
