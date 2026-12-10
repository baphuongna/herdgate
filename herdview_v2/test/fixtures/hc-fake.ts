/*
 * A fake herdr-core (hc 0.1.21) backend that keeps a machine fleet in memory and answers the
 * `machine.*` methods the way the schema says (`/tmp/s6b-hc-schema.json`), so the UI tests can
 * add, dial, rename and forget machines without touching any real core. Machine state words and
 * fields mirror MachineView exactly; there is still no CPU/RAM/disk and no fingerprint — the
 * identity an add/connect reports is host, hc version and permanent id, like the real core.
 */

import { FakeBackend } from "../helpers.ts";

/** One machine as hc's own `machine.list` would say it (snake_case, MachineView). */
export interface FakeHcMachine {
  name: string;
  target: string;
  id: string;
  host: string;
  version: string;
  session: string | null;
  state: "connecting" | "connected" | "needs_login" | "unreachable";
  since_ms: number | null;
  temporary: boolean;
  via: boolean;
  why: string | null;
  keeps_running_after_logout: boolean | null;
  logout_linger_user: string | null;
}

export function fakeHcMachine(overrides: Partial<FakeHcMachine> & { name: string; target: string }): FakeHcMachine {
  return {
    id: `fake-${overrides.name}`,
    host: overrides.host ?? hostOf(overrides.target, overrides.via),
    version: overrides.version ?? "0.1.21",
    session: overrides.session ?? null,
    state: overrides.state ?? "connected",
    since_ms: overrides.since_ms ?? null,
    temporary: overrides.temporary ?? false,
    via: overrides.via ?? false,
    why: overrides.why ?? null,
    keeps_running_after_logout: overrides.keeps_running_after_logout ?? null,
    logout_linger_user: overrides.logout_linger_user ?? null,
    ...overrides,
  };
}

/** hc names a machine after the ssh target's host: `can@10.0.0.7:2222` → `10.0.0.7`. */
export function hostOf(target: string, via = false): string {
  if (via) return target.split(/\s+/).at(-1) ?? target;
  return target.replace(/^.*@/, "").replace(/:\d+$/, "");
}

/** The error kinds the schema lists for the machine methods. */
function machineError(kind: string): Error {
  const error = new Error(kind) as Error & { kind: string };
  error.kind = kind;
  return error;
}

export class FakeHcBackend extends FakeBackend {
  /** The fleet, keyed by this core's name for each machine. */
  readonly machines = new Map<string, FakeHcMachine>();
  /** Fixed "now" so `since_ms` is deterministic in assertions. */
  now = 1_700_000_000_000;

  constructor(detail = "0.1.21") {
    super("hc", detail);
  }

  seed(...machines: FakeHcMachine[]): void {
    for (const machine of machines) this.machines.set(machine.name, machine);
  }

  async rpc(method: string, params: Record<string, unknown> | undefined, scope: "read" | "act"): Promise<unknown> {
    this.rpcCalls.push({ method, params, scope });
    if (method === "terminal.list") {
      const machines = [...this.machines.values()];
      return { terminals: [], machines };
    }
    if (method === "machine.list") return { machines: [...this.machines.values()] };
    const record = (params ?? {}) as Record<string, unknown>;
    const name = typeof record["machine"] === "string" ? record["machine"] : null;
    if (method === "machine.add") {
      const target = typeof record["target"] === "string" ? record["target"] : "";
      const via = typeof record["via"] === "string" ? record["via"] : "";
      if (!target && !via) throw machineError("invalid_params");
      const given = typeof record["name"] === "string" && record["name"].length > 0 ? record["name"] : null;
      if (via && !given) throw machineError("invalid_params"); // `via` needs --name
      const machine = fakeHcMachine({
        name: given ?? hostOf(target, !!via),
        target: via || target,
        temporary: record["temporary"] === true,
        ...(typeof record["session"] === "string" && record["session"].length > 0 ? { session: record["session"] } : {}),
        ...(via ? { via: true } : {}),
      });
      if (this.machines.has(machine.name)) throw machineError("name_taken");
      if ([...this.machines.values()].some((row) => row.id === machine.id)) throw machineError("already_added");
      // A fresh add is dialled at once; the fake's fresh machines come up connected.
      this.machines.set(machine.name, machine);
      // `machine.add` answers a Machine: no `state`/`since_ms`/`why`.
      const { state: _state, since_ms: _since, why: _why, ...line } = this.machines.get(machine.name)!;
      return line;
    }
    if (method === "machine.connect" || method === "machine.rename" || method === "machine.rm") {
      if (!name || !this.machines.has(name)) throw machineError("machine_unknown");
      const machine = this.machines.get(name)!;
      if (method === "machine.rm") {
        this.machines.delete(name);
        return { removed: name };
      }
      if (method === "machine.rename") {
        const next = record["new_name"];
        if (typeof next !== "string" || next.length === 0) throw machineError("invalid_params");
        if (next !== name && this.machines.has(next)) throw machineError("name_taken");
        this.machines.delete(name);
        const renamed = { ...machine, name: next };
        this.machines.set(next, renamed);
        const { state: _state, since_ms: _since, why: _why, ...line } = renamed;
        return line;
      }
      // A dial refreshes the line: the fake only knows what it was seeded with.
      if (machine.state !== "connected" && machine.since_ms === null) machine.since_ms = this.now;
      return { ...machine };
    }
    return super.rpc(method, params, scope);
  }
}
