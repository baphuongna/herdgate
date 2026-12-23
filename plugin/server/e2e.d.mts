/**
 * Types for the E2E crypto module (plugin/server/e2e.mjs — plain JS on WebCrypto).
 * The PWA copy (src/web/e2e.js) is byte-identical; both share this declaration.
 */

export declare const NOISE_NAME: string;
export declare const KEY_LEN: number;
export declare const PUB_LEN: number;

export declare function b64e(u8: Uint8Array): string;
export declare function b64d(s: string): Uint8Array;
export declare function utf8e(s: string): Uint8Array;
export declare function utf8d(u8: Uint8Array): string;
export declare function concat(...parts: Uint8Array[]): Uint8Array;
export declare function fingerprint(pub: Uint8Array): Promise<string>;
/** A P-256 pair. Non-extractable when asked: the private half is then the key object alone — no JWK, no bytes anywhere. */
export declare function generateKeyPair(extractable: false): Promise<{ priv: import("node:crypto").webcrypto.CryptoKey; pub: Uint8Array }>;
export declare function generateKeyPair(extractable?: true): Promise<{ jwk: JsonWebKey; pub: Uint8Array }>;
/** A session rekeys after this many messages, or this long since its handshake. */
export declare const REKEY_AFTER_MESSAGES: number;
export declare const REKEY_AFTER_MS: number;
/** Whether a ready channel reached either bound; false for one that is not ready. */
export declare function needsRekey(ch: DeviceChannel | HostChannel | null | undefined, now?: number): boolean;

export interface NoiseWire {
  op: string;
  n?: number;
  c?: string;
  e?: string;
}

export declare class DeviceChannel {
  /** `self` is `{ jwk, pub }` or — a device's non-extractable identity — `{ priv, pub }`. */
  constructor(self: { jwk?: JsonWebKey; priv?: import("node:crypto").webcrypto.CryptoKey; pub: Uint8Array });
  begin(): Promise<{ e: string }>;
  acceptReply(msg: { e: string; c: string }, expectedHost?: string | null): Promise<{ c: string }>;
  ready(): boolean;
  /** When the current keys were agreed; the rotation clock starts here. */
  handshakeAt: number;
  /** Messages sent and received under the current keys. */
  usage(): number;
  hostFingerprint: string | null;
  send(obj: unknown): Promise<{ op: string; n: number; c: string }>;
  recv(msg: { op: string; n?: number; c: string }): Promise<Record<string, unknown>>;
}

export declare class HostChannel {
  constructor(self: { jwk: JsonWebKey; pub: Uint8Array });
  acceptInit(msg: { e: string }): Promise<{ e: string; c: string }>;
  acceptFinish(msg: { c: string }): Promise<void>;
  ready(): boolean;
  /** When the current keys were agreed; the rotation clock starts here. */
  handshakeAt: number;
  /** Messages sent and received under the current keys. */
  usage(): number;
  deviceFingerprint: string | null;
  send(obj: unknown): Promise<{ op: string; n: number; c: string }>;
  recv(msg: { op: string; n?: number; c: string }): Promise<Record<string, unknown>>;
}
