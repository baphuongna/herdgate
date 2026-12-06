/**
 * The device leg: browsers/PWAs (and anything else) → `GET /v1/device/ws`.
 *
 * Identity, three ways: the **account token** (the owner, who pairs devices and manages
 * rooms); a paired device's **own secret** (issued once by `pair.granted`, stored hashed);
 * or a paired device's **sign-in key** (G2 — an ECDSA P-256 key the browser keeps and cannot
 * export, proved by a signature over a one-use challenge; see
 * docs/specs/2026-12-06-gate-device-key/G2-device-key-core.md). A device that dropped its
 * secret is key-only. Pairing creates the device record inside one room, and the client
 * re-presents its device id on reconnect.
 *
 * A browser that has never paired has a fourth way IN, to one end only (G2-3, §3b/§3d): it proves a
 * key it has just made (`hello` with `kid` + `pub`), proposes to join a room (`pair.propose`), and an
 * `act` device of that room approves by typing the code shown on the browser's screen
 * (`pair.approve`, signed by the phone's own registered key). `act` still asks the host.
 */

import type { Scope } from "./envelope.ts";

/** A public sign-in key on the wire: exactly four JWK members, never `d`. */
export interface SignPub {
  kty: "EC";
  crv: "P-256";
  x: string;
  y: string;
}

// ---- device → cloud ----

export interface DeviceHello {
  t: "hello";
  /** The account token: the owner, who can pair devices and manage rooms. */
  accountToken?: string;
  /** A paired device re-attaching with the secret `pair.granted` issued once. */
  device?: string;
  deviceSecret?: string;
  /** G2: hello by sign-in key instead — `device` + `kid`, no secret. The gate answers
   *  `hello.challenge`; the proof follows as `hello.prove`. Secret and kid together: secret wins. */
  kid?: string;
  /** G2: a client that reconnects before the first hello has a key challenge to answer still
   *  wants its stream position — read here, from the first message, not from `hello.prove`. */
  resume?: unknown;
  name?: string;
  /** "phone" | "tablet-portrait" | ... — opaque to the cloud, passed to the host. */
  deviceClass?: string;
}
/** G2, step two of a key hello: `sig` = ES256 over `["device.hello", device, kid, challengeId, challenge]`. */
export interface DeviceHelloProve {
  t: "hello.prove";
  challengeId: string;
  sig: string;
}
/** G2: ask for a challenge to attach a key (the socket must already be authenticated as a device). */
export interface KeyChallenge {
  t: "key.challenge";
  kid: string;
}
/** G2: attach a key. `sig` = ES256 over `["key.add", device, kid, challengeId, challenge]`, by the
 *  new key itself — possession is proved before anything is stored. */
export interface KeyAdd {
  t: "key.add";
  key: { kid: string; alg: "ES256"; pub: SignPub };
  name?: string;
  challengeId: string;
  sig: string;
}
/** G2: forget a key. Never the last way in (`last-credential`); not on the socket that added a key. */
export interface KeyRemove {
  t: "key.remove";
  kid: string;
}
/** G2: drop the password and become key-only. One-way; needs a key first (`key-required`). */
export interface SecretDrop {
  t: "secret.drop";
}
/** G2-3, the third hello: a browser that has never paired, with a key it has just made. No device,
 *  secret or token; `pub` is exactly four JWK members and `kid` its own. The gate answers
 *  `hello.challenge`; the proof is the same `hello.prove` envelope, signed over
 *  `["pair.propose", kid, challengeId, challenge]` by that very key. */
export interface ProposerHello {
  t: "hello";
  kid: string;
  pub: SignPub;
  name?: string;
}
/** G2-3: the proved browser's one proposal on that socket. */
export interface PairPropose {
  t: "pair.propose";
  roomId: string;
  name: string;
  scope: Scope;
}
/** G2-3: a phone approves. `kid` is a key registered on the phone's own record; `code` is what the
 *  person typed off the browser's screen (case and hyphens do not matter); `sig` = ES256 over
 *  `["pair.approve", approverDeviceId, approverKid, offerId, code, roomId, scope, name, pubCanonical]`
 *  with `code` normalised and `pubCanonical = "EC.P-256." + x + "." + y` of the browser's key. */
export interface PairApprove {
  t: "pair.approve";
  offerId: string;
  code: string;
  kid: string;
  sig: string;
}
/** G2-3: a phone refuses. The browser is told; the phone needs no answer. */
export interface PairDeny {
  t: "pair.deny";
  offerId: string;
}
export interface DeviceFrame {
  t: "frame";
  payload: unknown;
}
/** Ask to pair this device to one room. `act` needs the host's approval. */
export interface PairBegin {
  t: "pair.begin";
  roomId: string;
  name: string;
  scope: Scope;
}
export interface DevicePing {
  t: "ping";
  n: number;
}
export type DeviceToCloud = DeviceHello | DeviceHelloProve | KeyChallenge | KeyAdd | KeyRemove | SecretDrop | DeviceFrame | PairBegin | ProposerHello | PairPropose | PairApprove | PairDeny | DevicePing;

// ---- cloud → device ----

export interface AgentView {
  roomId: string;
  name: string;
  online: boolean;
  /** This device's scope in that room; `null` when not paired there. */
  scope: Scope | null;
}
export interface DeviceSelfView {
  id: string;
  name: string;
  scope: Scope;
  roomId: string;
}
export interface CloudHelloDevice {
  t: "hello";
  session: string;
  resumed: boolean;
  device: DeviceSelfView | null;
  agents: AgentView[];
}
/** G2: the gate's answer to a hello by key. `challenge` is 32 random bytes, base64url; it lives
 *  `expiresMs` and answers one proof. */
export interface HelloChallenge {
  t: "hello.challenge";
  challengeId: string;
  challenge: string;
  alg: "ES256";
  expiresMs: number;
}
export interface KeyChallengeReply {
  t: "key.challenge";
  challengeId: string;
  challenge: string;
  alg: "ES256";
  expiresMs: number;
}
export interface KeyView {
  kid: string;
  name: string;
  at: string;
}
export interface KeyAdded {
  t: "key.added";
  kid: string;
  keys: KeyView[];
}
export interface KeyRemoved {
  t: "key.removed";
  kid: string;
  keys: KeyView[];
}
export interface SecretDropped {
  t: "secret.dropped";
  keyOnly: true;
}
export interface CloudFrameDevice {
  t: "frame";
  payload: unknown;
}
export interface PairGranted {
  t: "pair.granted";
  device: DeviceSelfView;
  /** This device's own credential (SSH leg + reconnect). Shown/stored once. */
  deviceSecret?: string;
}
export interface PairDenied {
  t: "pair.denied";
  reason: string;
}
/** G2-3: the third hello's answer once the proof verified. Never a device connection: `device` is
 *  null and `agents` empty; only `pair.propose` and `ping` are heard on this socket. */
export interface ProposerHelloAck {
  t: "hello";
  session: string;
  device: null;
  agents: never[];
  proposer: true;
}
/** G2-3: the browser's proposal is open. `code` is shown on the browser's screen for a phone to type —
 *  it travels nowhere else; `approvers` counts the room's `act` devices online right now. */
export interface PairOffered {
  t: "pair.offered";
  offerId: string;
  code: string;
  expiresAt: string;
  approvers: number;
}
/** G2-3: what an `act` device of the offered room hears — everything about the offer but the code. */
export interface PairOffer {
  t: "pair.offer";
  offerId: string;
  roomId: string;
  roomName: string;
  name: string;
  scope: Scope;
  kid: string;
  /** The browser's public key: the approval signature binds it, and a kid is only a hash of it. */
  pub: SignPub;
  expiresAt: string;
}
/** G2-3: the phone's approve/deny did not go through. Reasons: `no such offer`, `act scope required`,
 *  `key not registered`, `code mismatch`, `bad proof`, `proposer gone`. */
export interface PairRefused {
  t: "pair.refused";
  offerId: string;
  reason: "no such offer" | "act scope required" | "key not registered" | "code mismatch" | "bad proof" | "proposer gone";
}
/** G2-3: how the browser's proposal ended, to the phone that approved it. */
export type PairResult =
  | { t: "pair.result"; offerId: string; ok: true; deviceId: string }
  | { t: "pair.result"; offerId: string; ok: false; reason: string };
/** G2-3: the browser's `pair.granted` — the device is born `password+key`, and both are said once. */
export interface PairGrantedByKey extends PairGranted {
  deviceSecret: string;
  key: { kid: string };
}
export interface PresenceUpdate {
  t: "presence";
  roomId: string;
  online: boolean;
}
export type CloudToDevice =
  | CloudHelloDevice
  | HelloChallenge
  | KeyChallengeReply
  | CloudFrameDevice
  | PairGranted
  | PairGrantedByKey
  | PairDenied
  | PairOffered
  | PairOffer
  | PairRefused
  | PairResult
  | ProposerHelloAck
  | KeyAdded
  | KeyRemoved
  | SecretDropped
  | PresenceUpdate
  | { t: "pong"; n: number }
  | { t: "error"; code: string; message?: string };
