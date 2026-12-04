/**
 * Types for the Herdview relay of the publisher (plugin/server/herdview-relay.mjs): the adapter `herdgate
 * host` selects with HERDGATE_HOST_ADAPTER=herdview, answering Herdview `hv` frames inside this room.
 */

export declare function isHerdviewFrame(payload: unknown): payload is { hv: number; kind: string };
export declare function packageRoot(self?: string): string;
export declare function herdviewModules(self?: string): { form: "compiled" | "source"; adapter: string; core: string }[];

/** What the Herdview adapter class needs from the room it serves (src/host/herdview.ts, HostLink). */
export interface HerdviewHostLink {
  send(device: string, frame: unknown): void;
  scopeOf(device: string): "read" | "act" | null;
  readonly devices: readonly unknown[];
}

/** The surface of src/host/herdview.ts's HerdviewAdapter the publisher uses. */
export interface HerdviewAdapterLike {
  attach(link: HerdviewHostLink): void;
  start(): void;
  stop(): void;
  onFrame(device: string, payload: unknown): Promise<void>;
  onDevices(devices: readonly unknown[]): void;
  info(): { name: string; version: string; capabilities?: string[] };
}

export interface LoadedHerdviewAdapter {
  HerdviewAdapter: new (options?: object) => HerdviewAdapterLike;
  form: "compiled" | "source";
  core: string;
}

export declare function loadHerdviewAdapter(options?: { self?: string; log?: (line: string) => void }): Promise<LoadedHerdviewAdapter | null>;

export interface HerdviewRelayOptions {
  env?: NodeJS.ProcessEnv;
  /** The plugin file the runtime is looked up from (default: this module). */
  self?: string;
  send(device: string, frame: unknown): void;
  scopeOf(device: string): "read" | "act" | null;
  devices(): readonly unknown[];
  log?(line: string): void;
  /** The room's `act` switch (the panel's allowAct): says whether act devices may type. */
  allowAct?: boolean;
  load?(options?: { self?: string; log?: (line: string) => void }): Promise<LoadedHerdviewAdapter | null>;
}

/** The relay, or null when there is none (off, no adapter in this install) — the reason is logged. */
export declare function createHerdviewRelay(options?: HerdviewRelayOptions): Promise<HerdviewAdapterLike | null>;
