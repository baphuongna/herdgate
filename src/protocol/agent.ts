/**
 * The host-agent leg: one outbound WebSocket per host via `GET /v1/agent/ws`.
 *
 * The agent authenticates with a long-lived **room token** (minted by the
 * device-flow in `provision`, see the agent SDK). One live agent connection per
 * room: a second connection supersedes the first.
 */

import type { Scope, SshStreamLimits } from "./envelope.ts";

export interface DeviceView {
  id: string;
  name: string;
  scope: Scope;
  connected: boolean;
}

// ---- agent → cloud ----

export interface AgentHello {
  t: "hello";
  roomToken: string;
  info: { name: string; version: string; capabilities?: string[] };
  /** The host can send and take `ssh.data` as binary frames (`envelope.ts` `encodeAgentBinary`); the gate
   *  answers `binary: true` only when asked (gate-data-plane #06). */
  binary?: boolean;
}
export interface AgentFrame {
  t: "frame";
  device: string;
  payload: unknown;
}
export interface AgentPresence {
  t: "presence";
  online: boolean;
  detail?: string;
}
export interface PairResponse {
  t: "pair.response";
  requestId: string;
  ok: boolean;
}
export interface AgentPing {
  t: "ping";
  n: number;
}
/** The reason an away device is rung: what the host saw, carried encrypted to the phone. */
export interface AgentWakeNote {
  kind: "settle" | "died" | "needs-you" | "activity";
  agent?: string;
}
export interface AgentWake {
  t: "wake";
  device: string;
  /** Optional: without it the ring is a silent ping; with it, an encrypted payload (RFC 8291). */
  note?: AgentWakeNote;
}
export type AgentToCloud = AgentHello | AgentFrame | AgentPresence | PairResponse | AgentPing | AgentWake;

// ---- cloud → agent ----

export interface CloudHelloAgent {
  t: "hello";
  roomId: string;
  roomName: string;
  devices: DeviceView[];
  resumed: boolean;
  /** The gate's budget for bridged stream frames (`SSH_STREAM_LIMITS`); absent on an older gate. */
  limits?: { ssh?: SshStreamLimits };
  /** The gate took the binary path (only when the host's hello asked for it, and neither side was forced off). */
  binary?: boolean;
}
export interface CloudFrameAgent {
  t: "frame";
  device: string;
  payload: unknown;
}
export interface RoomUpdate {
  t: "room.update";
  devices: DeviceView[];
}
/** Approve-on-host: a device asked to pair with scope `act`; the host decides. */
export interface PairRequest {
  t: "pair.request";
  requestId: string;
  device: { name: string };
  scope: Scope;
}
export interface PongMsg {
  t: "pong";
  n: number;
}
export interface ErrMsg {
  t: "error";
  code: string;
  message?: string;
}
export type CloudToAgent = CloudHelloAgent | CloudFrameAgent | RoomUpdate | PairRequest | PongMsg | ErrMsg;
