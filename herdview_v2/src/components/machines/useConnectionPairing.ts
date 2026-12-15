"use client";

/*
 * The Cloud Gate pairing flow as the adapter between the plain form model and the owner socket (ticket 12).
 * The form's state and its rules live in `src/lib/client/pairing-model.ts`; this hook holds the one thing a model
 * cannot: the live socket (`createCloudPairing`) and the side effects that follow a grant — notify, remember, open the
 * host. Two mechanical effects keep the socket's and the form's lifetime right (a dialog that closes, a component
 * that unmounts); the form's values are never reset by them — a `close` ends the instance, and the next open builds
 * another one.
 */
import { useEffect, useRef, useSyncExternalStore } from "react";
import { credentialMode, credentialStorage, subscribeCredentials } from "@/lib/client/credential-sync";
import { createCloudPairing, type PairState } from "@/lib/client/cloudPairing";
import type { CloudDevice } from "@/lib/client/cloudCredentials";
import { rememberDevice } from "@/lib/client/fleet-boot";
import { hosts } from "@/lib/client/hosts";
import { notifyError, notifyOk } from "@/lib/client/notify";
import {
  actDenied as actDeniedOf,
  applyPair, begin as beginPairing, canBegin as canBeginPairing, close as closePairingForm, complete,
  fail as failPairing, pickRoom, remember as rememberOn, setGate, setName as setDeviceName, setOwnerToken,
  setPreset as setPresetOf,
  setBridgeToken, setBridgeUrl, setScope as setScopeOf, start as startPairing, stop as stopPairing,
  type PairStage, type PairingForm, type Preset,
} from "@/lib/client/pairing-model";
import { openerFor } from "@/ui/explorer/useMachineSources";
import { useT } from "@/lib/i18n";
import type { Scope } from "@/lib/protocol/envelope";

/** The three steps of the stepper, in order. */
export const STAGES: readonly PairStage[] = ["code", "approve", "done"];

type PairFlow = ReturnType<typeof createCloudPairing>;

export interface PairingOptions {
  /** The dialog is on screen; a close ends the owner socket. */
  open: boolean;
  onPaired?: () => void;
}

/**
 * One pairing form for one open: the caller builds it (`useState(() => openPairingForm(snapshot))`) so its lifetime is
 * the open's, and this hook renders it and drives the socket.
 */
export function useConnectionPairing(form: PairingForm, options: PairingOptions) {
  const { t } = useT();
  const { open } = options;
  const snapshot = useSyncExternalStore(form.subscribe, form.getState, form.getState);
  const memory = useSyncExternalStore(subscribeCredentials, credentialMode, credentialMode);
  const flow = useRef<PairFlow | null>(null);
  // The newest `onPaired`, without re-subscribing the socket callback to it.
  const paired = useRef(options.onPaired);
  paired.current = options.onPaired;

  // A closed dialog ends the socket that is still waiting and the form itself: `close` is what makes every command a
  // no-op afterwards, so a late message cannot repaint a dialog that is on its way out, and the token the form holds is
  // not left in a live object between two opens.
  useEffect(() => {
    if (open) return;
    flow.current?.close();
    flow.current = null;
    closePairingForm(form);
  }, [open, form]);
  useEffect(() => () => {
    flow.current?.close();
    flow.current = null;
  }, []);

  /** The Gate granted the device: open the host, remember it when asked, and say so. */
  const finish = (next: PairFlow): void => {
    const device: CloudDevice | null = next.takeDevice();
    flow.current = null;
    complete(form, device?.name ?? null);
    if (!device) return;
    notifyOk(t("notify.paired", { device: device.name }));
    if (form.getState().remember) rememberDevice(device, credentialStorage());
    hosts.openCloud({ gate: device.gate, deviceId: device.id, deviceName: device.name, roomName: device.roomName, roomId: device.roomId, scope: device.scope }, { opener: openerFor(device) });
    paired.current?.();
  };

  /** One state from the owner socket. A report from a flow that has been replaced or stopped is dropped. */
  const applyState = (next: PairFlow, pair: PairState): void => {
    if (flow.current !== next) return;
    if (pair.stage === "paired") { finish(next); return; }
    applyPair(form, pair);
    if (pair.stage === "error") notifyError(pair.message);
  };

  /** "Load hosts to pair" and "Try again": the model checks the address and keeps the typed code. */
  const startPair = (): void => {
    const request = startPairing(form);
    if (!request) return;
    const next = createCloudPairing(request.endpoint, (pair) => applyState(next, pair));
    flow.current?.close();
    flow.current = next;
    next.start(request.token);
  };

  /** "Pair device": the model refuses an unusable choice; the socket sends the one it returns. */
  const begin = (): void => {
    const choice = beginPairing(form);
    if (!choice) return;
    flow.current?.pair(choice.roomId, choice.name, choice.scope);
  };

  const stop = (): void => {
    flow.current?.close();
    flow.current = null;
    stopPairing(form);
  };

  const busy = snapshot.pair?.stage === "connecting" || snapshot.pair?.stage === "waiting";
  return {
    state: snapshot,
    pair: snapshot.pair,
    stage: snapshot.stage,
    pairedName: snapshot.pairedName,
    resolution: snapshot.resolution,
    rooms: snapshot.rooms,
    roomId: snapshot.roomId,
    room: snapshot.room,
    scope: snapshot.scope,
    name: snapshot.deviceName,
    remember: snapshot.remember,
    gateUrl: snapshot.gateUrl,
    bridgeUrl: snapshot.bridgeUrl,
    bridgeToken: snapshot.bridgeToken,
    ownerToken: snapshot.ownerToken,
    error: snapshot.error,
    memory,
    busy,
    actDenied: actDeniedOf(snapshot),
    canBegin: canBeginPairing(snapshot),
    setPreset: (preset: Preset) => setPresetOf(form, preset),
    setGate: (value: string) => setGate(form, value),
    setOwnerToken: (value: string) => setOwnerToken(form, value),
    setRoomId: (value: string) => pickRoom(form, value),
    setScope: (value: Scope) => setScopeOf(form, value),
    setName: (value: string) => setDeviceName(form, value),
    setRemember: (value: boolean) => rememberOn(form, value),
    setBridgeUrl: (value: string) => setBridgeUrl(form, value),
    setBridgeToken: (value: string) => setBridgeToken(form, value),
    startPair,
    retry: startPair,
    begin,
    stop,
    /** A refusal the socket never sees, e.g. an address the bridge form cannot dial. */
    fail: (message: string) => failPairing(form, message),
  };
}

export type ConnectionPairing = ReturnType<typeof useConnectionPairing>;
