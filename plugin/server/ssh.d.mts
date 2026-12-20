import type { ChildProcess } from "node:child_process";

/** A stream budget for bridged frames, as `src/protocol/envelope.ts` `SshStreamLimits` sends it. */
export interface SshStreamLimitsInput {
  msgPerS: number;
  msgBurst: number;
  bytesPerS: number;
  burstBytes: number;
}

export interface SshBridgeOptions {
  /** A `ssh.*` payload for the gate. An `ssh.data` carries its bytes raw, as `bytes: Buffer` (never `b64`):
   *  the publisher frames it binary on a negotiated agent socket and base64 otherwise (gate-data-plane #06). */
  send(device: string, payload: Record<string, unknown>): void;
  scopeOf(device: string): "read" | "act" | null;
  log?(line: string): void;
  resolve?: () => string | null;
  resolveHerdrBin?: () => string | null;
  session?: string;
  platform?: NodeJS.Platform;
  tuiOnly?: boolean;
  mobileHcBin?: string | null;
  mobileTuiAdapter?: { device: string; script: string; scope?: "read" | "act" } | null;
  trustedReadCore?: string | null;
  spawnImpl?: (bin: string, args: string[], opts: { stdio: ("pipe" | null)[]; shell: boolean; windowsHide?: boolean; env?: NodeJS.ProcessEnv }) => ChildProcess;
  /** The stream budget to start with (`LEGACY_SSH_LIMITS` when absent); `setLimits` replaces it after the gate's hello. */
  limits?: SshStreamLimitsInput | null;
  /** Base64 chars of waiting frames above which the host stops reading its children, until a quarter is left. */
  queuePauseChars?: number;
}

export interface SshBridge {
  /** A device's `ssh.*` payload from the gate (`ssh.open`, input, close) or the gate's own `ssh.flow` hold/release for a channel. */
  handle(device: string, payload: unknown): boolean;
  dropDevice(device: string): void;
  closeAll(): void;
  /** Pace inside a gate's published budget (agent `hello` → `limits.ssh`), at nine tenths of it. False when the value is not a budget. */
  setLimits(limits: unknown): boolean;
  /** The budget in force. */
  readonly limits: SshStreamLimitsInput;
}

export const LEGACY_SSH_LIMITS: Readonly<SshStreamLimitsInput>;
/** Longest `b64` of an inbound `ssh.data` (base64 characters) — the same number as src/protocol/envelope.ts. */
export const SSH_DATA_B64_MAX: number;
/** Longest raw `bytes` of an inbound `ssh.data` on the binary path (gate-data-plane #06). */
export const SSH_DATA_BYTES_MAX: number;
export function sshStreamLimits(value: unknown): SshStreamLimitsInput | null;
export const READ_METHODS: Set<string>;
/** What a remote device may run as `hc <verb>`, by scope (gate-data-plane D5). */
export const HC_ARGV: Readonly<Record<"read" | "act", readonly string[]>>;
/** The verb of an `hc …` argv as the allowlist names it; `""` for `hc` alone. */
export function hcVerb(parts: string[]): string;
export function translateBootstrap(cmd: string): string | null;
/** What a phone's `hc … connect` command means here (`["connect"]`); an older phone's adapter-script path maps by verb and is never spawned. */
export function translateMobileCore(cmd: string): string[] | null;
export function createSshBridge(options: SshBridgeOptions): SshBridge;
