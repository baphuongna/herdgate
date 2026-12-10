/*
 * FleetHealth's read (O8-2): one host's HealthSamples, asked on purpose — `host.health()` of exactly
 * this host when the section mounts and when "Check again" is pressed — never polled, never on a
 * socket of its own. The marks of the last read an adapter answered stay (with their own times)
 * while a new read is in flight, when a read fails, and while the host is away: an offline host is
 * not "0". An answer that comes late for a host the section has left is dropped, not drawn under
 * the next host's name.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { HealthSample } from "@/lib/protocol/hv";
import { WINDOW_MS } from "@/lib/protocol/health";
import { gateHealthSamples, rosterStore } from "@/lib/client/gateRoster";
import { useHostState, type HostSession } from "@/lib/client/hosts";
import { notifyError } from "@/lib/client/notify";
import { layersOf, rowsOf, stateOf, type HealthRow, type HealthState, type LayerObservation } from "./health-model";

/** The last answer each host's adapter gave, kept for while the host is away (contract §1.1 rule 3). Browser memory only: nothing is written anywhere. */
const lastAnswered = new Map<string, readonly HealthSample[]>();

export interface HostHealth {
  target: string;
  layers: readonly LayerObservation[];
  rows: readonly HealthRow[];
  state: HealthState;
  samples: readonly HealthSample[] | null;
  reading: boolean;
  readError: string | null;
  check: () => Promise<void>;
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function useHostHealth(host: HostSession, options: { enabled?: boolean } = {}): HostHealth {
  const target = host.id;
  const enabled = options.enabled ?? true;
  const state = useHostState(host);
  const gateProbes = useSyncExternalStore(rosterStore.subscribe, rosterStore.get, rosterStore.get);
  const [samples, setSamples] = useState<readonly HealthSample[] | null>(() => lastAnswered.get(target) ?? null);
  const [gateSamples, setGateSamples] = useState<readonly HealthSample[]>([]);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [at, setAt] = useState(() => Date.now());
  // Every read has a number; an answer whose number is no longer the latest (a newer read, or another host) is dropped.
  const request = useRef(0);
  const readOnline = useRef(false);

  const read = useCallback(async (manual: boolean): Promise<void> => {
    const id = ++request.current;
    setReading(true);
    try {
      const answer = await host.health();
      if (request.current !== id) return;
      // Only an answer the adapter gave says anything about now. Without one (the host is away) the
      // marks of the last answered read stay as they were — never a fresh "0".
      const asked = answer.some((sample) => sample.source === "adapter");
      if (asked) lastAnswered.set(target, answer);
      const kept = asked || !lastAnswered.has(target) ? answer : lastAnswered.get(target)!;
      setSamples(kept);
      setGateSamples(gateHealthSamples(Date.now()));
      setReadError(null);
    } catch (error) {
      if (request.current !== id) return;
      setReadError(messageOf(error));
      // The section's own alert line says every failure (with the reason); the toast is only the sentence
      // for the read the user just asked for — the app's one call for a failure, as Machines does.
      if (manual) notifyError(error, { what: "ux.ops.checkFailed" });
    } finally {
      if (request.current === id) {
        setAt(Date.now());
        setReading(false);
      }
    }
  }, [host, target]);

  // On mount (and for a new host) the marks already known are drawn; a host that is away is not asked.
  useEffect(() => {
    if (!enabled) {
      // A read left in flight by a page that no longer shows health is dropped here, not drawn later.
      request.current += 1;
      setReading(false);
      return;
    }
    setSamples(lastAnswered.get(target) ?? null);
    setReadError(null);
    readOnline.current = false;
    // The marks of the host that just came on screen are judged from now, not from when the last host was read.
    setAt(Date.now());
    return () => { request.current += 1; };
  }, [enabled, target, read]);
  // Judged again whenever the host itself says something (its state snapshot changed).
  useEffect(() => { setAt(Date.now()); }, [state]);
  // One purposeful read when the host is online — at mount, or the moment it finishes connecting if it
  // was not yet. Not a poll: nothing here repeats, and nothing asks a host that is away.
  useEffect(() => {
    if (!enabled || readOnline.current || state.status !== "online") return;
    readOnline.current = true;
    void read(false);
  }, [enabled, state.status, read]);

  const lastRpcAt = useMemo(() => {
    const mine = (samples ?? []).filter((sample) => sample.probeKind === "device.rpc" && sample.subject.host === target);
    return mine.reduce<string | null>((newest, sample) => (!newest || sample.observedAt > newest ? sample.observedAt : newest), null);
  }, [samples, target]);
  const layers = useMemo(() => layersOf({
    status: state.status, detail: state.detail, hello: state.hello, inventory: state.inventory, snapshotAt: state.snapshotAt,
    gate: host.identity?.gate ?? null, gateProbes, gateSamples, lastRpcAt, now: at,
  }), [state.status, state.detail, state.hello, state.inventory, state.snapshotAt, host.identity, gateProbes, gateSamples, lastRpcAt, at]);
  const rows = useMemo(() => rowsOf({ target, samples, layers, gateSamples, now: at, reading, readError }), [target, samples, layers, gateSamples, at, reading, readError]);
  // …and at the instant the newest mark drawn outlives its window (the Gate's rows too): one
  // wake-up at that deadline, so a page left open never calls an old mark current. Not a poll —
  // nothing is asked.
  const edge = useMemo(() => {
    let newest = 0;
    for (const row of rows) {
      if (row.kind !== "probe" && row.kind !== "queue") continue;
      const at = Date.parse(row.observedAt);
      if (Number.isFinite(at) && at > newest) newest = at;
    }
    return newest > 0 ? newest + WINDOW_MS : null;
  }, [rows]);
  useEffect(() => {
    if (edge === null) return;
    const wait = edge - Date.now();
    if (wait <= 0) return;
    // The wake-up never judges the marks before the edge itself: a timer may fire a hair early against the wall clock.
    const timer = setTimeout(() => setAt(Math.max(Date.now(), edge + 1)), wait + 20);
    return () => clearTimeout(timer);
  }, [edge, at]);
  const health = stateOf({ samples, rows, reading, readError });
  const check = useCallback(() => read(true), [read]);
  return { target, layers, rows, state: health, samples, reading, readError, check };
}
