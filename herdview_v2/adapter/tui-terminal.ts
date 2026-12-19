import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { Buffer } from "node:buffer";
import type { AttachParams, AttachStream, FrameGrid } from "./types.ts";
import { herdrSocketPath } from "./discovery.ts";

const MAX_LINE = 4 * 1024 * 1024;
const CREDIT = 256 * 1024;
const MAX_QUEUED = 512;
const terminalSize = (n: number, fallback: number) => Number.isInteger(n) ? Math.min(512, Math.max(2, n)) : fallback;

export type TerminalMode = "observe" | "control";

/** Frames and the end of one `herdr terminal session` child, as the owning control routes them. */
export interface SessionSink {
  /** `grid`: the grid Herdr says the frame was drawn at (the frame's own `width`×`height`), when it says. */
  push(bytes: Uint8Array, grid?: FrameGrid): void;
  end(reason: string): void;
}

const WRITING = new Set(["terminal.input", "terminal.scroll", "terminal.mouse"]);

/** The Windows folders a `herdr` child reads its session and config from; nothing of the caller's plugin environment. */
const WINDOWS_ENV = ["PATH", "PATHEXT", "SystemRoot", "COMSPEC", "APPDATA", "LOCALAPPDATA", "USERPROFILE", "TEMP", "TMP", "HOMEDRIVE", "HOMEPATH"];

/**
 * What a `herdr terminal session` child is given: only what finds its session, never the caller's
 * plugin variables (those say "Herdr is running this"). On Windows the socket is named by its marker
 * file — Herdr maps that path to its pipe itself, and would map a pipe path a second time.
 */
export function herdrClientEnv(socket: string, env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): NodeJS.ProcessEnv {
  const keys = platform === "win32" ? WINDOWS_ENV : ["HOME", "PATH", "XDG_CONFIG_HOME", "XDG_STATE_HOME"];
  const out = {} as NodeJS.ProcessEnv; // v2: Next types make NODE_ENV required
  for (const key of keys) if (env[key] !== undefined) out[key] = env[key];
  return { ...out, HERDR_SOCKET_PATH: herdrSocketPath(socket, platform) };
}
const resizeCommand = (cols: number, rows: number) => JSON.stringify({ type: "terminal.resize", cols, rows });

/** One `herdr terminal session <mode>` child. `control` owns the PTY size and Herdr's resize lock until it exits; `observe` only renders. */
class SessionChild {
  readonly mode: TerminalMode;
  readonly #child: ChildProcessWithoutNullStreams;
  readonly ready: Promise<void>;
  readonly #closed: Promise<void>;
  readonly #fail: (reason: string) => void;
  #ended = false;
  #outstanding = 0;
  #buffer = Buffer.alloc(0);

  constructor(bin: string, socket: string, mode: TerminalMode, pane: string, cols: number, rows: number, sink: SessionSink, onClose: () => void) {
    this.mode = mode;
    this.#child = spawn(bin, ["terminal", "session", mode, pane, "--cols", String(terminalSize(cols, 80)), "--rows", String(terminalSize(rows, 24))], {
      env: herdrClientEnv(socket),
      stdio: ["pipe", "pipe", "pipe"],
      // The publisher runs detached on Windows, without a console: a console child started otherwise
      // gets a window of its own there — one Windows Terminal per pane in view (05/12/2026, the owner's laptop).
      windowsHide: true,
    });
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    this.ready = promise;
    this.#closed = new Promise((done) => this.#child.once("close", () => { onClose(); done(); }));
    let started = false;
    const fail = this.#fail = (reason: string) => {
      if (this.#ended) return;
      if (started) sink.end(reason);
      else reject(new Error(reason));
      void this.close();
    };
    const timer = setTimeout(() => fail("Herdr terminal did not open"), 4500).unref();
    void this.#closed.then(() => {
      clearTimeout(timer);
      fail("Herdr terminal disconnected");
      if (!started) reject(new Error("Herdr terminal closed"));
    });
    this.#child.once("error", () => fail("Could not start the Herdr terminal client"));
    this.#child.stdin.on("error", () => fail("Herdr terminal input closed"));
    this.#child.stderr.resume();
    this.#child.stdout.on("data", (chunk: Buffer) => {
      if (this.#ended) return;
      this.#buffer = Buffer.concat([this.#buffer, chunk]);
      if (this.#buffer.length > MAX_LINE) return fail("Herdr terminal frame is too large");
      let end: number;
      while ((end = this.#buffer.indexOf(10)) >= 0) {
        const line = this.#buffer.subarray(0, end);
        this.#buffer = this.#buffer.subarray(end + 1);
        try {
          const msg = JSON.parse(line.toString("utf8"));
          if (msg.type === "terminal.closed") return fail(closedReason(mode, msg.reason));
          if (msg.type !== "terminal.frame" || typeof msg.bytes !== "string") continue;
          const bytes = Buffer.from(msg.bytes, "base64");
          if (!started) { started = true; clearTimeout(timer); resolve(); }
          this.#outstanding += bytes.length;
          // Herdr names the grid each frame was drawn at (client/mod.rs, `write_terminal_session_output`: `width`,
          // `height`, `full`; measured 0.9.5 live). That, not the session's handshake, is the frame's grid: a
          // controller resized in place still has frames of the grid before it in its pipe.
          sink.push(bytes, Number.isInteger(msg.width) && Number.isInteger(msg.height) ? { cols: msg.width, rows: msg.height } : undefined);
        } catch { return fail("Invalid Herdr terminal frame"); }
      }
      if (this.#outstanding >= CREDIT) this.#child.stdout.pause();
    });
  }

  write(line: string): boolean {
    const input = this.#child.stdin;
    if (this.#ended) return false;
    if (!input.writable || input.writableLength >= CREDIT) {
      this.#fail("Herdr terminal stopped accepting input");
      return false;
    }
    input.write(line + "\n");
    return true;
  }

  credit(bytes: number): void {
    this.#outstanding = Math.max(0, this.#outstanding - bytes);
    if (!this.#ended && this.#outstanding < CREDIT) this.#child.stdout.resume();
  }

  close(): Promise<void> {
    if (!this.#ended) {
      this.#ended = true;
      this.#child.stdout.resume();
      if (this.#child.stdin.writable) this.#child.stdin.end('{"type":"terminal.release"}\n');
      const kill = setTimeout(() => this.#child.kill("SIGKILL"), 700).unref();
      void this.#closed.then(() => clearTimeout(kill));
    }
    return this.#closed;
  }
}

function closedReason(mode: TerminalMode, reason: unknown): string {
  const text = typeof reason === "string" && reason ? reason : "";
  if (/taken over/i.test(text)) return "Another device took control of this pane";
  if (mode === "control" && /already/i.test(text)) return "Another device controls this pane";
  return text ? `Herdr pane closed: ${text}` : "Herdr pane closed or already controlled";
}

interface Slot {
  child: SessionChild;
  mode: TerminalMode;
  /** Frames the child pushed before it became current; the first is a full repaint. Each with the grid Herdr drew it at. */
  frames: Array<{ bytes: Uint8Array; grid?: FrameGrid }>;
  /** The grid the child was opened at (its handshake's, or the resize a controller was handed at its swap). An observer never hears another. */
  opened: FrameGrid;
}

/**
 * Herdr's own client owns rendering, PTY size and wheel routing. No shell or takeover.
 *
 * A pane opens *observed*: live frames at the device's grid, no PTY resize, no Herdr resize lock, so the
 * Herdr TUI keeps the pane at its own size. The device's real focus *leases* `control` in parallel and
 * swaps over on its first frame (no gap); blur releases it the same way. While a lease is pending, input
 * and scroll wait in a queue; an observe never writes.
 *
 * Herdr's observer takes its size at the handshake and reads nothing after it (`run_terminal_session_observe`
 * in Herdr's client/mod.rs has no stdin thread; measured 2026-12-18: a `terminal.resize` written to an observer
 * draws no frame). So a grid asked for while the pane is observed is another observer, swapped the same way
 * (spec 2026-12-18-herdview-v2-observed-pane 01: an observed pane is asked for its own rows, which change with
 * a release and with the box).
 */
export class TuiTerminalControl {
  readonly ready: Promise<void>;
  readonly #bin: string;
  readonly #socket: string;
  readonly #pane: string;
  readonly #stream: AttachStream & { lease?: (state: TerminalMode | "denied", reason?: string) => void };
  readonly #onClose: () => void;
  #current: Slot;
  #next: Slot | undefined;
  #cols: number;
  #rows: number;
  #queue: string[] = [];
  #pendingResize: string | undefined;
  #closing: Promise<void> | undefined;

  constructor(bin: string, socket: string, pane: string, params: AttachParams, stream: AttachStream, onClose: () => void) {
    this.#bin = bin;
    this.#socket = socket;
    this.#pane = pane;
    this.#stream = stream;
    this.#onClose = onClose;
    this.#cols = terminalSize(params.cols, 80);
    this.#rows = terminalSize(params.rows, 24);
    this.#current = this.#slot(params.observe ? "observe" : "control");
    this.ready = this.#current.child.ready;
  }

  /** Who owns the pane's PTY size right now. */
  mode(): TerminalMode {
    return this.#current.mode;
  }

  /** `control` takes the PTY size; `observe` gives it back to the Herdr TUI. Resolves once the swap is over. */
  async lease(on: boolean): Promise<void> {
    const target: TerminalMode = on ? "control" : "observe";
    if (this.#closing) return;
    if (this.#current.mode === target && !this.#next) return;
    if (this.#next) {
      if (this.#next.mode === target) return this.#next.child.ready.then(() => undefined, () => undefined);
      const stale = this.#next;
      this.#next = undefined;
      void stale.child.close();
    }
    const next = this.#slot(target);
    this.#next = next;
    try {
      await next.child.ready;
    } catch (error) {
      if (this.#next === next) this.#next = undefined;
      void next.child.close();
      if (target === "control") {
        // Another device holds the pane, or the pane is gone: the observer stays, the device hears why, and the
        // grid asked meanwhile still reaches the pane (through another observer).
        this.#queue = [];
        const resize = this.#pendingResize;
        this.#pendingResize = undefined;
        this.#stream.lease?.("denied", error instanceof Error ? error.message : String(error));
        if (resize) void this.#reopenObserver();
      }
      throw error;
    }
    if (this.#next !== next) return; // a later lease() superseded this one while it was opening
    this.#next = undefined;
    const previous = this.#current;
    this.#current = next;
    this.#show(next);
    this.#stream.lease?.(target);
    const queue = this.#queue;
    const resize = this.#pendingResize;
    this.#queue = [];
    this.#pendingResize = undefined;
    if (target === "control") for (const line of queue) next.child.write(line);
    // A controller hears the grid asked while it was opening; an observer cannot: one is opened at it.
    if (resize && target === "control") { next.child.write(resize); next.opened = { cols: this.#cols, rows: this.#rows }; }
    void previous.child.close();
    if (resize && target === "observe") void this.#reopenObserver();
  }

  /**
   * An observer at the grid asked for last, swapped over on its first frame like a lease (the frame is a full
   * repaint, so there is no gap); the one before is released. One that cannot be opened leaves that one rendering.
   * A grid that changed again meanwhile opens one more.
   */
  async #reopenObserver(): Promise<void> {
    if (this.#closing || this.#next || this.#current.mode !== "observe") return;
    const next = this.#slot("observe");
    this.#next = next;
    try {
      await next.child.ready;
    } catch {
      if (this.#next === next) this.#next = undefined;
      void next.child.close();
      return;
    }
    if (this.#next !== next) return; // a lease superseded it while it was opening
    this.#next = undefined;
    if (this.#pendingResize) {
      // The grid changed again while this one opened: a grid that is already old is never shown; the observer
      // before keeps rendering until the one at the grid asked last is ready.
      this.#pendingResize = undefined;
      void next.child.close();
      void this.#reopenObserver();
      return;
    }
    const previous = this.#current;
    this.#current = next;
    this.#show(next);
    void previous.child.close();
  }

  /**
   * Whether the slot renders at the grid asked last — the one the client's terminal is at, since a client asks
   * after resizing (attach.ts, `fitGrid` then `resize`; measured 2026-12-19).
   */
  #atAskedGrid(grid: FrameGrid): boolean {
    return grid.cols === this.#cols && grid.rows === this.#rows;
  }

  /** A swap's first frames, held until now: placed by the sink, each at the grid asked last at its own time (the
   *  continuation of a swap runs before any other event can ask a grid, so none of them is stale by now). */
  #show(slot: Slot): void {
    for (const frame of slot.frames) this.#stream.push(frame.bytes, frame.grid);
    slot.frames = [];
  }

  /** True when the command was handed to a controller or queued for the one being leased. */
  send(command: Record<string, unknown>): boolean {
    const writing = WRITING.has(String(command.type));
    const line = JSON.stringify(command);
    if (this.#closing) return false;
    if (this.#next) {
      if (this.#next.mode !== "control") return false;
      if (this.#queue.length >= MAX_QUEUED) return false;
      this.#queue.push(line);
      return true;
    }
    if (writing && this.#current.mode !== "control") return false;
    return this.#current.child.write(line);
  }

  resize(cols: number, rows: number): void {
    cols = terminalSize(cols, this.#cols);
    rows = terminalSize(rows, this.#rows);
    if (cols === this.#cols && rows === this.#rows) {
      // The same grid asked again: nothing to do unless the pane is observed at another one — an observer that could
      // not be opened left it there, and nothing else would ask again (the client asks once per grid).
      if (!this.#next && this.#current.mode === "observe" && !this.#atAskedGrid(this.#current.opened)) void this.#reopenObserver();
      return;
    }
    this.#cols = cols;
    this.#rows = rows;
    const line = resizeCommand(cols, rows);
    if (this.#next) {
      // The child being opened was given the old grid; it hears the new one once it is current (a controller takes
      // the command, an observer is replaced — see `lease`).
      this.#pendingResize = line;
      return;
    }
    if (this.#current.mode === "observe") {
      // Herdr's observer never reads a command: another grid is another observer.
      void this.#reopenObserver();
      return;
    }
    this.#current.child.write(line);
  }

  /**
   * The device lost a frame it could not draw: the whole screen again, at the grid asked last. A controller takes the
   * resize request again — Herdr resets what it last drew for the client on a resize, so the frame that follows is a
   * full one; an observer never reads a command (see `resize`), so another one is opened, and its first frame is a
   * full repaint. (A closed child writes nothing: `SessionChild.write`.)
   */
  repaint(): void {
    if (this.#next) return; // one being opened brings its own full frame
    if (this.#current.mode === "observe") {
      void this.#reopenObserver();
      return;
    }
    this.#current.child.write(resizeCommand(this.#cols, this.#rows));
  }

  credit(bytes: number): void {
    this.#current.child.credit(bytes);
  }

  close(): Promise<void> {
    if (!this.#closing) {
      const children = [this.#current.child, ...(this.#next ? [this.#next.child] : [])];
      this.#next = undefined;
      this.#queue = [];
      this.#closing = Promise.all(children.map((child) => child.close())).then(() => { this.#onClose(); });
    }
    return this.#closing;
  }

  #slot(mode: TerminalMode): Slot {
    const slot: Slot = { child: undefined as unknown as SessionChild, mode, frames: [], opened: { cols: this.#cols, rows: this.#rows } };
    const sink: SessionSink = {
      push: (bytes, grid) => {
        // A frame is drawn for one grid — the one Herdr names on it — and the client's terminal is at the grid asked
        // last: until a swap the session before still renders at its own, and so does a controller for the frames
        // already in its pipe when it was resized in place. A frame of it there is wrong at best (measured
        // 2026-12-19 on the real fixture: a 39-row frame in the terminal's 24, and xterm's own TypeError on the row
        // beyond it). So a frame at another grid is not shown from the ask on — it is credited, not held.
        if (grid && !this.#atAskedGrid(grid)) { slot.child.credit(bytes.byteLength); return; }
        if (this.#current === slot) this.#stream.push(bytes, grid);
        else if (this.#next === slot) slot.frames.push({ bytes, grid });
      },
      end: (reason) => {
        if (this.#next === slot) return; // a failed swap is reported by lease()
        if (this.#current !== slot || this.#closing) return;
        if (slot.mode === "control") void this.#fallBack(reason);
        else this.#stream.end(reason);
      },
    };
    slot.child = new SessionChild(this.#bin, this.#socket, mode, this.#pane, this.#cols, this.#rows, sink, () => {
      if (!this.#closing && this.#current === slot && !this.#next) this.#onClose();
    });
    return slot;
  }

  /** The controller lost control (taken over, pane gone): keep the pane rendering, observed, and say why. */
  async #fallBack(reason: string): Promise<void> {
    this.#stream.lease?.("denied", reason);
    try {
      await this.lease(false);
    } catch {
      this.#stream.end(reason);
      void this.close();
    }
  }
}
