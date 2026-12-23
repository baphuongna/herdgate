/**
 * The gate's tunables (architecture review ticket 02): the clocks and budgets a test turns down and an
 * operator may size - one nested object, `CloudConfig.tunables`, resolved once with its default
 * (`CLOUD_TUNABLES`). `CloudConfig` keeps every flat field it had (a caller that passes `helloTimeoutMs`
 * keeps working); a flat field set wins over the nested object. The environment is mapped onto the config in
 * `main.ts` alone: starting a cloud reads no environment variable.
 */
import { HELD_MAX_BYTES, HELLO_TIMEOUT_MS, PAIR_ANSWER_MS, SEND_PAUSE_BYTES, STALL_MS } from "../protocol/index.ts";
import type { CloudConfig } from "./gateway.ts";
import { PENDING_CODES_MAX, PENDING_CODES_PER_KEY } from "./pairing.ts";

export interface CloudTunables {
  /** How long a websocket may stay silent before its hello is due. Default 10 s (`HELLO_TIMEOUT_MS`). */
  helloTimeoutMs: number;
  /** The ping every socket gets. Default 8 s. */
  heartbeatMs: number;
  /** How long a sink may make no progress while the gate holds bytes for it before it is closed 1013
   *  `stalled` (gate-data-plane #04). Default `STALL_MS` (30 s); `main.ts` maps `HERDGATE_STALL_MS` onto it. */
  stallMs: number;
  /** The held-sink marks: the buffer a socket may have waiting before the gate holds its sends, and the most
   *  one socket's held sends may add up to before it is closed `stalled`. Defaults `SEND_PAUSE_BYTES`,
   *  `HELD_MAX_BYTES`. */
  sendPauseBytes: number;
  heldMaxBytes: number;
  /** How long a sign-in key's challenge may be answered (G2). Default 30 s. */
  keyChallengeTtlMs: number;
  /** G2-3 (pairing by phone): how long a browser that proved a fresh key may wait before its `pair.propose`;
   *  then the socket closes (4001 `no proposal`). Default 60 s. */
  proposerIdleMs: number;
  /** G2-3: how long a pairing offer may wait for a phone's approval. Default 5 min. */
  pairOfferTtlMs: number;
  /** G2-3: cap on pairing offers waiting for a phone. Default 256. */
  maxPendingOffers: number;
  /** How long the host has to answer an `act` pairing (`pair.request`). Default `PAIR_ANSWER_MS` (60 s). */
  pairAnswerMs: number;
  /** Cap on concurrently pending pairing codes. Default 1024 (`PENDING_CODES_MAX`). */
  maxPendingCodes: number;
  /** Pending pairing codes one client address may hold - only those still waiting for a decision count.
   *  Default 2 (`PENDING_CODES_PER_KEY`); with the per-client mint rate of 10 per 10 minutes this is the
   *  tighter bound unless it is sized above 10. */
  pendingCodesPerKey: number;
  /** The refusal log's budget: `lines` per `windowMs`, then one summary line for the rest. The counters in
   *  overview.gate.health are never cut. Default 60 lines per 10 s. */
  logBudget: { lines: number; windowMs: number };
  /** Sockets that are upgraded but have not said hello, per client and in total (G6). A socket
   *  waiting for its hello holds a slot for `helloTimeoutMs`. Defaults 32 per client, 512 total. */
  preHelloPerKey: number;
  preHelloTotal: number;
  /** SSH-over-WSS budget. Defaults: 6 per client, 64 total; each clamped to 1 … 1,024 where it is read
   *  (`context.ts`). Raw-TCP edges cannot convey real client addresses, so size these for the shared edge. */
  sshTunnelLimits: { perKey: number; total: number };
}

/** The default, in one place: numbers only, no environment. */
export const CLOUD_TUNABLES: Readonly<CloudTunables> = Object.freeze({
  helloTimeoutMs: HELLO_TIMEOUT_MS,
  heartbeatMs: 8_000,
  stallMs: STALL_MS,
  sendPauseBytes: SEND_PAUSE_BYTES,
  heldMaxBytes: HELD_MAX_BYTES,
  keyChallengeTtlMs: 30_000,
  proposerIdleMs: 60_000,
  pairOfferTtlMs: 300_000,
  maxPendingOffers: 256,
  pairAnswerMs: PAIR_ANSWER_MS,
  maxPendingCodes: PENDING_CODES_MAX,
  pendingCodesPerKey: PENDING_CODES_PER_KEY,
  logBudget: Object.freeze({ lines: 60, windowMs: 10_000 }),
  preHelloPerKey: 32,
  preHelloTotal: 512,
  sshTunnelLimits: Object.freeze({ perKey: 6, total: 64 }),
});

type Flat = "helloTimeoutMs" | "heartbeatMs" | "stallMs" | "sendPauseBytes" | "heldMaxBytes" | "keyChallengeTtlMs" | "proposerIdleMs" | "pairOfferTtlMs" | "maxPendingOffers" | "pairAnswerMs" | "maxPendingCodes" | "pendingCodesPerKey" | "preHelloPerKey" | "preHelloTotal";
const FLAT: readonly Flat[] = ["helloTimeoutMs", "heartbeatMs", "stallMs", "sendPauseBytes", "heldMaxBytes", "keyChallengeTtlMs", "proposerIdleMs", "pairOfferTtlMs", "maxPendingOffers", "pairAnswerMs", "maxPendingCodes", "pendingCodesPerKey", "preHelloPerKey", "preHelloTotal"];

/** The tunables one cloud runs with: `CLOUD_TUNABLES`, then `cfg.tunables` field by field, then the flat
 *  fields `CloudConfig` keeps - the more specific wins. `logBudget` and `sshTunnelLimits` are merged the same
 *  way at their top-level place too (the gate always read them there, field by field). */
export function resolveTunables(cfg: CloudConfig): CloudTunables {
  const grouped: Partial<CloudTunables> = cfg.tunables ?? {};
  const out: CloudTunables = { ...CLOUD_TUNABLES, logBudget: { ...CLOUD_TUNABLES.logBudget }, sshTunnelLimits: { ...CLOUD_TUNABLES.sshTunnelLimits } };
  for (const seam of FLAT) if (grouped[seam] !== undefined) out[seam] = grouped[seam]!;
  if (grouped.logBudget) out.logBudget = { ...out.logBudget, ...grouped.logBudget };
  if (grouped.sshTunnelLimits) out.sshTunnelLimits = { ...out.sshTunnelLimits, ...grouped.sshTunnelLimits };
  for (const seam of FLAT) if (cfg[seam] !== undefined) out[seam] = cfg[seam]!;
  out.logBudget = { lines: cfg.logBudget?.lines ?? out.logBudget.lines, windowMs: cfg.logBudget?.windowMs ?? out.logBudget.windowMs };
  out.sshTunnelLimits = { perKey: cfg.sshTunnelLimits?.perKey ?? out.sshTunnelLimits.perKey, total: cfg.sshTunnelLimits?.total ?? out.sshTunnelLimits.total };
  return out;
}
