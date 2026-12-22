/**
 * The gate's refusals: counted always, said once each, never louder than the budget - and what the owner reads
 * back ("is it me or the gate?").
 */
import { type CloudContext } from "./context.ts";

export type Refusal = "blocked" | "hello" | "timeout" | "rate";

/** What `makeRefusals` hands to the context. */
export interface Refusals {
  refuse: (leg: string, key: string, reason: string, kind: Refusal) => void;
  healthSnapshot: () => Record<string, unknown>;
  closeDetail: (code: number, reason: Buffer, since: number) => string;
}

export function makeRefusals(ctx: CloudContext): Refusals {
  // ---- refusals: counted always, said once each, never louder than the budget ----
  // A refused hello used to leave no trace, so an agent stuck redialing looked exactly like an
  // agent that was off (2026-11-25 08:41: a laptop away for half an hour, the journal silent).
  // What is said: the leg, the client's address as the gate keys it, the reason — never the
  // token that was refused.
  const health = { refused: { total: 0, blocked: 0, hello: 0, timeout: 0, rate: 0 } };
  let saidInWindow = 0;
  let windowEnds = 0;
  let folded = 0;
  let foldTimer: NodeJS.Timeout | null = null;
  const refuse = (leg: string, key: string, reason: string, kind: Refusal): void => {
    health.refused.total += 1;
    health.refused[kind] += 1;
    const now = Date.now();
    if (now >= windowEnds) {
      saidInWindow = 0;
      folded = 0;
      windowEnds = now + ctx.tunables.logBudget.windowMs;
    }
    if (saidInWindow >= ctx.tunables.logBudget.lines) {
      folded += 1;
      if (!foldTimer) {
        foldTimer = setTimeout(() => {
          foldTimer = null;
          if (folded) ctx.log(`refused: ${folded} more suppressed`);
          folded = 0;
        }, Math.max(1, windowEnds - Date.now()));
        foldTimer.unref?.();
      }
      return;
    }
    saidInWindow += 1;
    ctx.log(`refused ${leg} ${key} ${reason}`);
  };
  /** How much the gate is refusing right now — the owner's answer to "is it me or the gate?". */
  const healthSnapshot = (): Record<string, unknown> => ({
    ws: {
      agent: ctx.agentByRoom.size,
      device: ctx.deviceConns.size,
      bridge: ctx.bridges.size,
      ssh: [...ctx.sshTunnels.values()].reduce((a, b) => a + b, 0),
    },
    refused: { ...health.refused },
    preHello: ctx.preHelloSockets(),
    blockedNow: [...ctx.fails.values()].filter((f) => f.until > Date.now()).length
      + (ctx.sshd?.blockedKeys().length ?? 0),
    node: process.version,
    rssMb: Math.round(process.memoryUsage().rss / 1_048_576),
  });
  /** The end of a disconnect line: why the socket went, and how long it had been up. */
  const closeDetail = (code: number, reason: Buffer, since: number): string =>
    ` code=${code} reason="${String(reason).replace(/[^\x20-\x7e]/g, "?").slice(0, 64)}" after=${Math.max(0, Math.round((Date.now() - since) / 1000))}s`;
  return { refuse, healthSnapshot, closeDetail };
}
