import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { Buffer } from "node:buffer";
import type { AttachParams, AttachStream } from "./types.ts";

const MAX_LINE = 4 * 1024 * 1024;
const CREDIT = 256 * 1024;
const terminalSize = (n: number, fallback: number) => Number.isInteger(n) ? Math.min(512, Math.max(2, n)) : fallback;

/** Herdr's own client owns rendering, PTY size and wheel routing. No shell or takeover. */
export class TuiTerminalControl {
  readonly #child: ChildProcessWithoutNullStreams;
  readonly ready: Promise<void>;
  readonly #closed: Promise<void>;
  readonly #fail: (reason: string) => void;
  #ended = false;
  #outstanding = 0;
  #buffer = Buffer.alloc(0);
  #cols: number;
  #rows: number;

  constructor(bin: string, socket: string, pane: string, params: AttachParams, stream: AttachStream, onClose: () => void) {
    this.#cols = terminalSize(params.cols, 80);
    this.#rows = terminalSize(params.rows, 24);
    this.#child = spawn(bin, ["terminal", "session", "control", pane, "--cols", String(this.#cols), "--rows", String(this.#rows)], {
      env: { HOME: process.env.HOME, PATH: process.env.PATH, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME, XDG_STATE_HOME: process.env.XDG_STATE_HOME, HERDR_SOCKET_PATH: socket },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    this.ready = promise;
    this.#closed = new Promise((done) => this.#child.once("close", () => { onClose(); done(); }));
    let started = false;
    const fail = this.#fail = (reason: string) => {
      if (this.#ended) return;
      if (started) stream.end(reason);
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
          if (msg.type === "terminal.closed") return fail("Herdr pane closed or already controlled");
          if (msg.type !== "terminal.frame" || typeof msg.bytes !== "string") continue;
          const bytes = Buffer.from(msg.bytes, "base64");
          if (!started) { started = true; clearTimeout(timer); resolve(); }
          this.#outstanding += bytes.length;
          stream.push(bytes);
        } catch { return fail("Invalid Herdr terminal frame"); }
      }
      if (this.#outstanding >= CREDIT) this.#child.stdout.pause();
    });
  }

  send(command: Record<string, unknown>): void {
    const input = this.#child.stdin;
    if (this.#ended) return;
    if (!input.writable || input.writableLength >= CREDIT) {
      this.#fail("Herdr terminal stopped accepting input");
      return;
    }
    input.write(JSON.stringify(command) + "\n");
  }

  resize(cols: number, rows: number): void {
    cols = terminalSize(cols, this.#cols);
    rows = terminalSize(rows, this.#rows);
    if (cols === this.#cols && rows === this.#rows) return;
    this.#cols = cols;
    this.#rows = rows;
    this.send({ type: "terminal.resize", cols, rows });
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
