/*
 * What one backend offers the adapter core. `HcBackend` and `TuiBackend` implement it; the tests
 * offer fakes. Everything here is per device, because the device's scope decides what is allowed.
 */

import type { Backend, Event, NativeTerminalOff, TerminalScroll } from "../src/lib/protocol/hv.ts";
import type { Scope } from "../src/lib/protocol/envelope.ts";

/** An error the core turns into `rpc.result` with `ok: false`, or into `attach.end`. */
export class AdapterError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "AdapterError";
    this.code = code;
  }
}

/** The grid a Herdr TUI frame was drawn for (its session's `cols` × `rows` when the frame came). */
export interface FrameGrid {
  cols: number;
  rows: number;
}

/** The output of one attach, as the backend hands it to the core, which paces it to the device. */
export interface AttachStream {
  /** `grid`: the grid the bytes were drawn for, when the backend knows it (Herdr TUI frames): the device drops a chunk that arrives after its terminal moved to another one. */
  push(bytes: Uint8Array, grid?: FrameGrid): void;
  /** The device wrote `bytes` of what was pushed: the backend may let the core send that much more. */
  acknowledge(bytes: number): void;
  end(reason: string): void;
  /** Who owns the terminal's size now (Herdr TUI panes): `control` after the device's real focus, `observe` once it let go. */
  lease?(state: "observe" | "control" | "denied", reason?: string): void;
}

export interface AttachParams {
  terminal: string;
  cols: number;
  rows: number;
  history?: number;
  /** watch without taking the terminal's size or focus: what a `read` device always gets, and what an `act`
   * device asks for a Herdr TUI pane it has not focused yet (`attach.open.observe`) */
  observe: boolean;
}

export type EventFields = Omit<Event, "hv" | "kind" | "backend">;
export type Notify = (event: EventFields) => void;

export interface BackendHandler {
  readonly backend: Backend;
  status(): Promise<{ online: boolean; detail?: string; nativeTerminal?: true; nativeTerminalOff?: NativeTerminalOff }>;
  /** A method of this backend; the core has already checked the allow-list and the scope. */
  rpc(method: string, params: Record<string, unknown> | undefined, scope: Scope): Promise<unknown>;
  /** `events` names the types to hear; empty means every type the backend forwards. Resolves once heard. */
  subscribe(device: string, events: string[], notify: Notify): Promise<void>;
  unsubscribe(device: string): void;
  openAttach?(device: string, params: AttachParams, stream: AttachStream): Promise<void>;
  closeAttach?(device: string, terminal: string): Promise<void>;
  resizeAttach?(device: string, terminal: string, cols: number, rows: number): void;
  /** The device lost a frame it could not draw: the pane is drawn in full again at the grid asked last. */
  repaintAttach?(device: string, terminal: string): void;
  inputAttach?(device: string, terminal: string, bytes: Uint8Array): void;
  scrollAttach?(device: string, terminal: string, scroll: TerminalScroll): void;
  focusAttach?(device: string, terminal: string, focused: boolean): void;
  /** The device took `bytes` of the attach's output: the backend may let herdr-core send that much more. */
  creditAttach?(device: string, terminal: string, bytes: number): void;
  /** The device left the room: everything of its own goes. */
  dropDevice(device: string): void;
  /** The host is going away: the backend's own socket and subscriptions go with it. */
  close?(): void;
}
