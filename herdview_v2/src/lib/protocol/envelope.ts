/*
 * herdgate's envelope and device-leg types, imported from herdgate itself (`src/protocol/*.ts`: pure
 * TypeScript, no Node import). The path is relative so Node runs this file too (the adapter's tests).
 */
export { encode, decode, isScope, PROTOCOL_VERSION, MAX_FRAME_BYTES, RATE_MSG_PER_S, RATE_BURST, HELLO_TIMEOUT_MS } from "../../../../src/protocol/envelope.ts";
export type { Envelope, Scope } from "../../../../src/protocol/envelope.ts";
export type {
  AgentView,
  CloudFrameDevice,
  CloudHelloDevice,
  CloudToDevice,
  DeviceFrame,
  DeviceHello,
  DeviceSelfView,
  DeviceToCloud,
  PairBegin,
  PairDenied,
  PairGranted,
} from "../../../../src/protocol/device.ts";
