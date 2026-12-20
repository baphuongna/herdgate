/** Shared test helpers: a device-leg WebSocket with promise-based receive; a copy of the working tree for builds. */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, realpathSync, statSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import WebSocket from "ws";

export interface Recv {
  t: string;
  [k: string]: unknown;
}

export class DeviceSock {
  readonly ws: WebSocket;
  readonly #inbox: Recv[] = [];
  readonly #waiters: ((m: Recv) => void)[] = [];
  readonly #closed: (() => void)[] = [];
  readonly opened: Promise<void>;
  #closedFlag = false;

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on("error", () => {});
    this.opened = new Promise((res, rej) => {
      this.ws.once("open", res);
      this.ws.once("error", (e) => rej(e));
    });
    this.ws.on("message", (d) => {
      const m = JSON.parse(String(d)) as Recv;
      const w = this.#waiters.shift();
      if (w) w(m);
      else this.#inbox.push(m);
    });
    this.ws.on("close", () => {
      this.#closedFlag = true;
      for (const cb of this.#closed.splice(0)) cb();
    });
  }

  async send(m: Record<string, unknown>): Promise<void> {
    await this.opened;
    this.ws.send(JSON.stringify({ v: 1, ...m }));
  }

  /** Send hello and resolve with the FIRST reply (ok or error — caller judges). */
  async hello(fields: Record<string, unknown>): Promise<Recv> {
    await this.send({ t: "hello", ...fields });
    return this.next(5_000);
  }

  next(timeoutMs = 5_000): Promise<Recv> {
    const hit = this.#inbox.shift();
    if (hit) return Promise.resolve(hit);
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error("no message in time")), timeoutMs);
      const onEarlyClose = (): void => {
        clearTimeout(t);
        res({ t: "_closed" }); // the cloud hung up without a word — that IS the answer
      };
      if (this.#closedFlag) return onEarlyClose();
      this.#closed.push(onEarlyClose);
      this.#waiters.push((m) => {
        clearTimeout(t);
        const i = this.#closed.indexOf(onEarlyClose);
        if (i >= 0) this.#closed.splice(i, 1);
        res(m);
      });
    });
  }

  async expect(t: string, timeoutMs = 5_000): Promise<Recv> {
    for (;;) {
      const m = await this.next(timeoutMs);
      if (m.t === t) return m;
    }
  }

  expectClose(timeoutMs = 5_000): Promise<void> {
    if (this.#closedFlag) return Promise.resolve();
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error("socket did not close")), timeoutMs);
      this.#closed.push(() => {
        clearTimeout(t);
        res();
      });
    });
  }

  get closed(): boolean {
    return this.#closedFlag;
  }

  close(): void {
    try { this.ws.close(); } catch { /* already gone */ }
  }
}

/**
 * A copy of the working tree — tracked and untracked files, none that git ignores — with `node_modules` symlinked
 * in, for whatever builds into the tree it runs in (Bài học C34 in docs/DEV-LOOP.md): ignored build output in the
 * checkout is the owner's, not whatever tree a test happened to run on.
 *
 * herdview_v2's `node_modules` is COPIED in when the checkout has it (the release script and `npm pack` build the
 * package's Herdview v2 in the copy), and copied in two particular ways, both measured on 2026-12-20:
 *   - copied, not linked: through a symlink Turbopack does not see the framework ("Could not find the Next.js
 *     package (next/package.json)"); v1's vite did not mind, so until 0.19.2 this was a link too;
 *   - with verbatimSymlinks: otherwise Node rewrites .bin's relative links as absolute paths into the checkout,
 *     `next build` then runs the checkout's next while the built chunks `require("next/…")` from the copy's —
 *     two copies of next in one build — and its workers fail prerender with "Cannot read properties of null
 *     (reading 'useEffect')" on whichever page comes first in a worker.
 */
export function exportTree(repo: string, dest: string): void {
  const names = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: repo }).toString("utf8").split("\0").filter(Boolean);
  for (const name of names) {
    if (!statSync(join(repo, name)).isFile()) continue;
    mkdirSync(dirname(join(dest, name)), { recursive: true });
    cpSync(join(repo, name), join(dest, name));
  }
  symlinkSync(realpathSync(join(repo, "node_modules")), join(dest, "node_modules"), "dir");
  const appModules = join(repo, "herdview_v2", "node_modules");
  if (existsSync(join(appModules, "next", "package.json"))) {
    cpSync(realpathSync(appModules), join(dest, "herdview_v2", "node_modules"), { recursive: true, preserveTimestamps: true, verbatimSymlinks: true });
  }
}
