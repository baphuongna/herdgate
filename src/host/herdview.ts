/**
 * The Herdview adapter: a herdgate host that answers Herdview's `hv` payloads from herdr-core and
 * a Herdr TUI session server, through the same adapter core the app's local bridge runs
 * (herdview/adapter/core.ts). Selected with HERDGATE_HOST_ADAPTER=herdview in `host/main.ts`; the
 * Herdr adapter stays the default and is unchanged.
 *
 * The cloud sees `frame` payloads and nothing else (src/protocol/envelope.ts). This adapter owns
 * everything behind them: the herdr-core socket (the vendored framed client under
 * herdview/adapter/hc/, MIT from Ovis), a Herdr server's socket, the allow-lists, and the device's
 * scope, which it checks before a write, an attach that resizes, or an input reaches a backend.
 * `HERDGATE_ALLOW_ACT=1` approves a device's `act` request, as the Herdr adapter does; otherwise
 * the host decides by not setting it.
 *
 *   HERDGATE_HERDVIEW_BACKENDS   comma list: hc,tui (default both)
 *
 * The core is loaded when first needed, so an install without herdview/ still runs the Herdr
 * adapter; the npm package ships herdview/adapter and herdview/src/lib/protocol for this one.
 */

import type { AgentAdapter, PairAsk } from "../agent/adapter.ts";
import type { DeviceView } from "../protocol/agent.ts";

export interface HostLink {
  send(device: string, payload: unknown): void;
  readonly devices: readonly DeviceView[];
  scopeOf(device: string): "read" | "act" | null;
}

export interface HerdviewAdapterOptions {
  /** which backends to stand up behind this host */
  backends?: ("hc" | "tui")[];
  /** approve a device that asks for `act` (default: deny, like the Herdr adapter) */
  allowAct?: boolean;
  log?: (line: string) => void;
  /** How the core is built; the default loads herdview/ on first use. A seam for tests. */
  loadCore?: () => Promise<Core>;
}

type Core = import("../../herdview/adapter/index.ts").HerdviewCore;

export class HerdviewAdapter implements AgentAdapter {
  #link: HostLink | null = null;
  #core: Promise<Core> | null = null;
  #known = new Set<string>();
  readonly #o: Required<Omit<HerdviewAdapterOptions, "loadCore">>;
  readonly #log: (line: string) => void;
  readonly #load: () => Promise<Core>;

  constructor(options: HerdviewAdapterOptions = {}) {
    this.#o = {
      backends: options.backends ?? ["hc", "tui"],
      allowAct: options.allowAct ?? false,
      log: options.log ?? (() => {}),
    };
    this.#log = this.#o.log;
    this.#load = options.loadCore ?? (() => import("../../herdview/adapter/index.ts").then(({ buildCore }) =>
      buildCore({ backends: this.#o.backends, log: (line) => this.#log(line) }),
    ));
  }

  info(): { name: string; version: string; capabilities?: string[] } {
    return {
      name: "herdview",
      version: "0.0.1",
      capabilities: ["herdview", this.#o.allowAct ? "interactive" : "read-only", ...this.#o.backends],
    };
  }

  attach(link: HostLink): void {
    this.#link = link;
  }

  /** The Herdr adapter polls; this one holds sockets, which the core opens on first use. */
  start(): void {
    // Loading here is an optimisation; a failure is logged and the next frame retries it.
    this.#ready().catch((error: unknown) => this.#log(`herdview core load failed: ${error instanceof Error ? error.message : String(error)}`));
  }

  stop(): void {
    if (this.#core) void this.#core.then((core) => core.close());
    this.#core = null;
  }

  async onFrame(device: string, payload: unknown): Promise<void> {
    const link = this.#link;
    if (!link) return;
    let core: Core;
    try {
      core = await this.#ready();
    } catch (error) {
      link.send(device, { hv: 1, kind: "error", message: error instanceof Error ? error.message : String(error) });
      return;
    }
    core.handle({ device, scope: link.scopeOf(device) ?? "read", send: (frame) => link.send(device, frame) }, payload);
  }

  onDevices(devices: DeviceView[]): void {
    // A device that left the room keeps no subscription and no attach.
    const fresh = new Set(devices.map((d) => d.id));
    for (const gone of this.#known) {
      if (!fresh.has(gone) && this.#core) void this.#core.then((core) => core.dropDevice(gone));
    }
    this.#known = fresh;
  }

  onPairAsk(ask: PairAsk): boolean {
    const ok = ask.scope === "act" && this.#o.allowAct;
    this.#log(`pair request from ${ask.device.name} for ${ask.scope}: ${ok ? "approved" : "denied"}`);
    return ok;
  }

  async #ready(): Promise<Core> {
    if (!this.#core) {
      const core = this.#load();
      this.#core = core;
      // A failed load must not stay cached for the life of the host: the next frame tries again.
      core.catch(() => {
        if (this.#core === core) this.#core = null;
      });
    }
    return this.#core;
  }
}
