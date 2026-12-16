/*
 * The pairing form (Local Bridge / Cloud Gate) as a plain model — zero React, no socket (ticket 12: Paseo's form
 * law, `paseo/docs/forms.md:31-58`). `openPairingForm(snapshot)` builds one instance for one open of the dialog,
 * the exported commands change it, `applyRooms`/`applyPair` are the only ways late data enters, `close` ends it.
 *
 * Why it exists. This state used to be `useState` in `ConnectionDialog` plus `usePairForm` inside
 * `useConnectionPairing`, and the dialog is mounted for the app's life (`MachinesScreen.tsx:315`). Nothing reset on
 * open, so a reopen after using the Bridge landed on the Bridge tab instead of the declared Gate default; the owner
 * token lived in an uncontrolled DOM node and vanished with it (`ConnectionPanes.tsx:104,120`); and the picked
 * host's name was looked up in a live list (`useConnectionPairing.ts:90`).
 *
 * Two inputs carry answers that arrive after the form opened. Neither of them touches what the user typed or picked:
 *   - `applyRooms(form, rooms)` — the account's hosts. Each record is captured here, and `pickRoom` captures the
 *     picked record again at the pick, so the chosen host keeps the name it had when it was chosen.
 *   - `applyPair(form, pair)` — the owner socket's stage and failure. The socket stays in `useConnectionPairing`,
 *     which is where its side effects (notify, remember, open the host) belong.
 */
import type { PairState } from "./cloudPairing.ts";
import { gateEndpoint } from "./cloudProtocol.ts";
import type { Scope } from "../protocol/envelope.ts";

export type Preset = "bridge" | "gate";
/** The three steps the stepper draws. */
export type PairStage = "code" | "approve" | "done";
/** How far the host list has got: `idle` nothing asked, `pending` asked and unanswered, `complete` answered. */
export type HostResolution = "idle" | "pending" | "complete";

/** One host of the account, as the Gate named it. */
export interface PairRoom {
  readonly roomId: string;
  readonly name: string;
  readonly online: boolean;
}

/** What the form is opened with: the declared preset and the address this browser remembers. */
export interface PairingSnapshot {
  readonly preset?: Preset;
  readonly bridgeUrl?: string;
  readonly gateUrl?: string;
  readonly deviceName?: string;
}

export interface PairingState {
  readonly preset: Preset;
  readonly bridgeUrl: string;
  readonly bridgeToken: string;
  readonly gateUrl: string;
  /** The owner token, held here rather than in the field, so it outlives a field that is not drawn. */
  readonly ownerToken: string;
  readonly stage: PairStage;
  readonly pair: PairState | null;
  readonly resolution: HostResolution;
  readonly rooms: readonly PairRoom[];
  /** The Select's value; `""` until a host is picked. */
  readonly roomId: string;
  /** The picked host with the record captured at the pick: a later list cannot blank its name. */
  readonly room: PairRoom | null;
  readonly scope: Scope;
  readonly deviceName: string;
  readonly remember: boolean;
  /** The device the Gate granted, once it did. */
  readonly pairedName: string | null;
  /** The refusal the socket never sees: a Gate address that does not parse. */
  readonly error: string | null;
}

/** The declared default: Cloud Gate. A reopen lands here, not on whatever tab was used last. */
export const DEFAULT_PRESET: Preset = "gate";
export const DEFAULT_DEVICE_NAME = "Herdview browser";

/** What `start` hands the socket: the endpoint to dial and the token to send, nothing else. */
export interface PairRequest {
  readonly endpoint: string;
  readonly token: string;
}

/** What `begin` hands the socket for the pair request. */
export interface PairChoice {
  readonly roomId: string;
  readonly name: string;
  readonly scope: Scope;
}

export interface PairingForm {
  getState(): PairingState;
  subscribe(listener: () => void): () => void;
  /** Set by `close`: every command is a no-op afterwards and no listener is called again. */
  closed: boolean;
  /** @internal the commands in this file are its only callers; the component reads state and dispatches. */
  publish(next: Partial<PairingState>): void;
}

const INITIAL = {
  bridgeToken: "", ownerToken: "", stage: "code", pair: null, resolution: "idle", rooms: [],
  roomId: "", room: null, scope: "read", remember: false, pairedName: null, error: null,
} satisfies Omit<PairingState, "preset" | "bridgeUrl" | "gateUrl" | "deviceName">;

export function openPairingForm(snapshot: PairingSnapshot = {}): PairingForm {
  let state: PairingState = {
    ...INITIAL,
    preset: snapshot.preset ?? DEFAULT_PRESET,
    bridgeUrl: snapshot.bridgeUrl ?? "",
    gateUrl: snapshot.gateUrl ?? "",
    deviceName: snapshot.deviceName ?? DEFAULT_DEVICE_NAME,
  };
  const subscribers = new Set<() => void>();
  // A new object every time, never a mutation: the snapshot is what `useSyncExternalStore` compares.
  const emit = (next: Partial<PairingState>): void => {
    if (form.closed) return;
    state = { ...state, ...next };
    for (const subscriber of subscribers) subscriber();
  };
  const form: PairingForm = {
    getState: () => state,
    subscribe(subscriber) { subscribers.add(subscriber); return () => { subscribers.delete(subscriber); }; },
    closed: false,
    publish: emit,
  };
  return form;
}

export function setPreset(form: PairingForm, preset: Preset): void {
  form.publish({ preset, error: null });
}

export function setBridgeUrl(form: PairingForm, bridgeUrl: string): void {
  form.publish({ bridgeUrl });
}

export function setBridgeToken(form: PairingForm, bridgeToken: string): void {
  form.publish({ bridgeToken });
}

/** Typing the Gate address drops a stale refusal: it was about the address that is gone. */
export function setGate(form: PairingForm, gateUrl: string): void {
  form.publish({ gateUrl, error: null });
}

export function setOwnerToken(form: PairingForm, ownerToken: string): void {
  form.publish({ ownerToken });
}

export function setScope(form: PairingForm, scope: Scope): void {
  form.publish({ scope });
}

export function setName(form: PairingForm, deviceName: string): void {
  form.publish({ deviceName });
}

export function remember(form: PairingForm, on: boolean): void {
  form.publish({ remember: on });
}

/** The account's hosts, one record each. The pick keeps its captured record when the list drops it. */
export function applyRooms(form: PairingForm, rooms: readonly PairRoom[]): void {
  form.publish({ rooms: rooms.map(({ roomId, name, online }) => ({ roomId, name, online })), resolution: "complete" });
}

/** Pick a host: the record is captured here, with the name it carries now. */
export function pickRoom(form: PairingForm, roomId: string): void {
  const found = form.getState().rooms.find((entry) => entry.roomId === roomId) ?? null;
  form.publish({ roomId: found?.roomId ?? "", room: found });
}

/**
 * One state from the owner socket. `error` ends the flow, so the host list and the pick go with it: an empty choice
 * must not be submittable, and a pick made for a socket that is gone is not a pick.
 */
export function applyPair(form: PairingForm, pair: PairState | null): void {
  if (pair === null) { form.publish({ pair: null, stage: "code", resolution: "idle" }); return; }
  switch (pair.stage) {
    case "connecting":
      form.publish({ pair, stage: "code", resolution: "pending" });
      return;
    case "choose":
      applyRooms(form, pair.rooms);
      // The Gate spent the code: the field is cleared with it, and the token is not drawn back anywhere.
      form.publish({ pair, stage: "approve", ownerToken: "" });
      // One host needs no choice; more than one starts empty, so a wrong host is never one press away.
      pickRoom(form, pair.rooms.length === 1 ? (pair.rooms[0]?.roomId ?? "") : "");
      return;
    case "waiting":
      form.publish({ pair, stage: "approve" });
      return;
    case "error":
      form.publish({ pair, stage: "code", resolution: "idle", rooms: [], roomId: "", room: null });
      return;
    default:
      form.publish({ pair });
  }
}

/** Load hosts: the form is back at step one with the token kept, and the address is checked before anything dials. */
export function start(form: PairingForm): PairRequest | null {
  const state = form.getState();
  let endpoint: string;
  try {
    endpoint = gateEndpoint(state.gateUrl);
  } catch (failure) {
    form.publish({ error: failure instanceof Error ? failure.message : String(failure), resolution: "idle" });
    return null;
  }
  form.publish({
    error: null, pair: null, stage: "code", resolution: "pending", pairedName: null,
    rooms: [], roomId: "", room: null, scope: "read", remember: false,
  });
  return { endpoint, token: state.ownerToken };
}

/** Try again after a failure: the same start, and the typed code is still there because `start` keeps it. */
export const retry = start;

/** Pair this device: the chosen host, the device name and the scope, or null when the choice is not usable. */
export function begin(form: PairingForm): PairChoice | null {
  const state = form.getState();
  const room = state.room;
  if (!canBegin(state) || !room) return null;
  return { roomId: room.roomId, name: state.deviceName.trim() || DEFAULT_DEVICE_NAME, scope: state.scope };
}

/** End the flow: no socket state, no host list, no pick. The typed token stays for a retry. */
export function stop(form: PairingForm): void {
  form.publish({
    pair: null, stage: "code", resolution: "idle", rooms: [], roomId: "", room: null, remember: false,
  });
}

/** The Gate answered "paired": step three, with the device it granted. */
export function complete(form: PairingForm, pairedName: string | null): void {
  form.publish({
    pair: null, stage: "done", resolution: "complete", pairedName, rooms: [], roomId: "", room: null, ownerToken: "",
  });
}

/** A refusal the socket never sees, reported the same way the flow reports its own. */
export function fail(form: PairingForm, message: string): void {
  form.publish({ error: message, pair: null, stage: "code", resolution: "idle", rooms: [], roomId: "", room: null });
}

export function close(form: PairingForm): void {
  form.closed = true;
}

/** The act scope needs an online host; drawn as a status line, and the reason `begin` refuses. */
export const actDenied = (state: PairingState): boolean =>
  state.scope === "act" && state.room !== null && !state.room.online;

/** Can "Pair device" be pressed: the list has arrived, the pick is still the drawn one, and the scope is allowed. */
export const canBegin = (state: PairingState): boolean =>
  state.resolution === "complete" && state.room !== null && state.room.roomId === state.roomId && !actDenied(state);

/**
 * The hosts the select draws: the list of the moment, plus the picked record when a later list no longer names it,
 * so the chosen host is still drawn with the name it was chosen under.
 */
export function roomOptions(state: PairingState): readonly PairRoom[] {
  const picked = state.room;
  if (!picked || state.rooms.some((entry) => entry.roomId === picked.roomId)) return state.rooms;
  return [...state.rooms, picked];
}
