// The mobile TUI's transport to a phone: one persistent POSIX shell framed by unique markers, a bounded keystroke
// queue acknowledged in order, and checksum-stamped reads.
import type { spawn } from "node:child_process";

export type Env = Record<string, string | undefined>;
/** The shell a bridge may run: HERDR_SHELL, /bin/sh off Windows, else Git for Windows' sh.exe; null when there is none. */
export declare function defaultShell(platform?: string, env?: Env, io?: { exists?: (path: string) => boolean }): string | null;
/** One frame Herdr wrote: the terminal's size and its screen as bytes. */
export interface TerminalFrame { cols: number; rows: number; bytes: Buffer }
export interface TerminalSession {
  /** Herdr's first frame: the attach answer. */
  first: TerminalFrame;
  frames: AsyncIterable<TerminalFrame>;
  /** EOF asks Herdr to release the controller; the child is killed if it lingers. */
  close(): void;
  send(message: unknown): Promise<void>;
}
/** `herdr terminal session control <id> --takeover`: the controller of one terminal, as a stream of frames. */
export declare function openTerminal(bin: string, id: string, cols: number, rows: number, spawnImpl?: typeof spawn): Promise<TerminalSession>;
export declare function validDimension(value: unknown): boolean;
/** `<crc> <length>`: the stamp the phone checks before it trusts a read. */
export declare function cksum(bytes: Uint8Array): string;
export interface ShellExecResult { stdout: Buffer; code: number }
export interface ShellManager {
  /** Runs one command in the persistent shell (opening it when idle); a dead shell falls back to one exec per command. */
  execute(command: string): Promise<ShellExecResult>;
  /** Opens the next generation after a failure; nothing else may. */
  reinit(): void;
  close(): void;
  readonly generation: number;
  readonly state: "idle" | "opening" | "live" | "dead";
  readonly fails: number;
  readonly stats: { shells: number; shellRequests: number; fallbackRequests: number };
}
export interface ShellManagerOptions {
  /** The one-exec-per-command fallback; the module's own when absent. */
  exec?: (command: string) => Promise<ShellExecResult>;
  shell?: string | null;
  probeCommand?: string;
  timeoutMs?: number;
  limitBytes?: number;
}
/** One persistent shell with marker framing: every request is answered with `\n<unique marker> <exit code>\n`. A channel failure kills the generation. */
export declare function openShellManager(options?: ShellManagerOptions): ShellManager;
export interface PaneInput { paneId: string; kind: string; text?: string; keys?: unknown[] }
/** Keystrokes from the phone ride a bounded FIFO: adjacent batches for one pane coalesce, every input is acknowledged in
 *  submission order, and an ambiguous failure flips the whole queue to needs-resync and drops it — input is never replayed. */
export declare class PaneLiveInputQueue {
  /** `apply` writes one input to its pane; an error with `definitive: true` fails only that input, any other is a resync. */
  constructor(apply: (input: PaneInput) => Promise<void>, options?: { limit?: number });
  apply: (input: PaneInput) => Promise<void>;
  limit: number;
  state: "live" | "needsResync";
  enqueuedCount: number;
  acknowledgedCount: number;
  droppedCount: number;
  pumping: boolean;
  /** Queues one input; resolves with its acknowledgement count, in submission order; rejects on resync. */
  enqueue(paneId: string, kind: string, payload?: { text?: string; keys?: unknown[] }): Promise<number>;
  /** Forgets a pane's input that was not sent yet; true when nothing of it is in flight. */
  abandon(paneId: string): boolean;
  resync(reason?: string): void;
}
