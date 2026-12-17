"use client";

/*
 * The agent CLIs of the local host for the machine page (learn-orca-paseo-4 ticket 06). One read of `agent.cli`
 * per mount (and again on the section's Check again), then `agent.cliLatest` only when the stored day has passed
 * for some agent (`s9.update.<host>.<agent>`). Offers are decided with the pure `shouldOffer`; a registry check
 * stamps the memory (`at = now`) so the same version waits a day, while "Not now" dismisses that version only.
 * A remote host reads nothing: its version of the view is `remote`.
 */
import type { HostSession } from "@/lib/client/hosts";
import { getPref, setPref } from "@/lib/client/prefs";
import {
  AGENT_CLI_LATEST_METHOD, AGENT_CLI_METHOD, AGENT_NAMES, toAgentCliLatestReply, toAgentCliReply, updaterLine,
  type AgentCliLatestRow, type AgentCliRow, type AgentName,
} from "@/lib/protocol/agent-cli";
import { useCallback as callbackOf, useEffect as effectOf, useRef as refOf, useState as stateOf } from "react";
import { dismiss, memoryKey, parseMemory, remember, shouldOffer, UPDATE_OFFER_DAY_MS, type UpdateMemory } from "./update-offer";

export type AgentCliPhase = "idle" | "reading" | "ok" | "failed";

export interface AgentCliOffer {
  readonly agent: AgentName;
  readonly installed: string;
  readonly latest: string;
  /** The fixed line the Update tap types — from the protocol table, never a registry value. */
  readonly line: string;
}

export interface AgentCliView {
  readonly phase: AgentCliPhase;
  readonly versions: readonly AgentCliRow[];
  readonly latest: Readonly<Partial<Record<AgentName, AgentCliLatestRow>>>;
  readonly offers: readonly AgentCliOffer[];
  /** The registry read is in flight ("Checking…"). */
  readonly checking: boolean;
  readonly error: string | null;
  refresh(): void;
  dismissOffer(agent: AgentName, latest: string): void;
}

const wordsOf = (failure: unknown): string => (failure instanceof Error ? failure.message : "unknown failure");

function readMemory(hostId: string, agent: AgentName): UpdateMemory {
  const stored = getPref<string>(memoryKey(hostId, agent), "");
  if (stored === "") return parseMemory(undefined);
  try {
    return parseMemory(JSON.parse(stored));
  } catch {
    return parseMemory(undefined);
  }
}

function writeMemory(hostId: string, agent: AgentName, memory: UpdateMemory): void {
  setPref(memoryKey(hostId, agent), JSON.stringify(memory));
}

export function useAgentCli(host: HostSession): AgentCliView {
  const local = host.kind === "local";
  const [phase, setPhase] = stateOf<AgentCliPhase>("idle");
  const [versions, setVersions] = stateOf<readonly AgentCliRow[]>([]);
  const [latest, setLatest] = stateOf<Readonly<Partial<Record<AgentName, AgentCliLatestRow>>>>({});
  const [offers, setOffers] = stateOf<readonly AgentCliOffer[]>([]);
  const [checking, setChecking] = stateOf(false);
  const [issue, setIssue] = stateOf<string | null>(null);
  const busy = refOf(false);
  const mounted = refOf(true);

  effectOf(() => {
    mounted.current = true;
    return (): void => {
      mounted.current = false;
    };
  }, []);

  const read = callbackOf(async (): Promise<void> => {
    if (!local || busy.current) return;
    busy.current = true;
    setPhase("reading");
    setIssue(null);
    // An offer from the last read never outlives it: a refresh shows no Update button until it answers.
    setOffers([]);
    try {
      const reply = toAgentCliReply(await host.rpc("tui", AGENT_CLI_METHOD, {}));
      if (!mounted.current) return;
      if (reply === null) {
        setPhase("failed");
        setIssue("bad-answer");
        return;
      }
      setVersions(reply.versions);
      setPhase("ok");
      const now = Date.now();
      const before: Partial<Record<AgentName, UpdateMemory>> = {};
      for (const row of reply.versions) before[row.agent] = readMemory(host.id, row.agent);
      // The registry is asked only when some agent's stored day has passed (never for a remote host: `local`).
      const due = reply.versions.some((row) => now - (before[row.agent]?.at ?? 0) >= UPDATE_OFFER_DAY_MS);
      // `null` means the due read threw or was malformed: no offer comes from a failed read, cached or not.
      let answered: Partial<Record<AgentName, AgentCliLatestRow>> | null = null;
      if (due) {
        setChecking(true);
        try {
          const parsed = toAgentCliLatestReply(await host.rpc("tui", AGENT_CLI_LATEST_METHOD, {}));
          if (parsed !== null) {
            answered = {};
            for (const row of parsed.latest) answered[row.agent] = row;
          }
        } catch {
          answered = null;
        } finally {
          if (mounted.current) setChecking(false);
        }
        if (!mounted.current) return;
      }
      setLatest(answered ?? {});
      const decided = offersFor({ versions: reply.versions, memory: before, answered, due, now });
      for (const row of decided.remember) writeMemory(host.id, row.agent, remember(before[row.agent] ?? parseMemory(undefined), row.latest, now));
      setOffers(decided.offers);
    } catch (failure) {
      if (!mounted.current) return;
      setPhase("failed");
      setIssue(wordsOf(failure));
    } finally {
      busy.current = false;
    }
  }, [host, local]);

  effectOf(() => {
    void read();
  }, [read]);

  const refresh = callbackOf((): void => { void read(); }, [read]);

  const dismissOffer = callbackOf((agent: AgentName, version: string): void => {
    writeMemory(host.id, agent, dismiss(readMemory(host.id, agent), version));
    setOffers((current) => current.filter((offer) => offer.agent !== agent || offer.latest !== version));
  }, [host.id]);

  return { phase, versions, latest, offers, checking, error: issue, refresh, dismissOffer };
}

export interface OfferInputs {
  readonly versions: readonly AgentCliRow[];
  /** The stored memory per agent, read before this pass. */
  readonly memory: Readonly<Partial<Record<AgentName, UpdateMemory>>>;
  /** The registry's answer per agent, or null when the due read failed or was malformed. */
  readonly answered: Readonly<Partial<Record<AgentName, AgentCliLatestRow>>> | null;
  /** Whether this pass asked the registry at all. */
  readonly due: boolean;
  readonly now: number;
}

/**
 * What this read offers, and which agents' day it uses. A failed or malformed registry answer offers nothing (a
 * cached version never revives an offer by itself); an actual offer always uses that agent's day, even when the
 * version came from the adapter's cache or from the prior latest when no read was due; an answered check with
 * nothing to offer uses the day too. Dismissals are carried through `remember`, which never drops them.
 */
export function offersFor({ versions, memory, answered, due, now }: OfferInputs): {
  offers: AgentCliOffer[];
  remember: Array<{ agent: AgentName; latest: string | null }>;
} {
  const offers: AgentCliOffer[] = [];
  const remember: Array<{ agent: AgentName; latest: string | null }> = [];
  if (due && answered === null) return { offers, remember };
  for (const row of versions) {
    const prior = memory[row.agent] ?? parseMemory(undefined);
    const line = updaterLine(row.agent);
    const fromRegistry = answered?.[row.agent];
    const candidate = due ? fromRegistry?.latest ?? null : prior.latest;
    if (line !== null && shouldOffer({ installed: row.installed, latest: candidate, memory: prior, now })) {
      offers.push({ agent: row.agent, installed: row.installed as string, latest: candidate as string, line });
      // Each actual offer uses that agent's day, including one served from the cached prior latest.
      remember.push({ agent: row.agent, latest: candidate });
      continue;
    }
    if (due && fromRegistry !== undefined && (fromRegistry.lastAttemptAt > 0 || fromRegistry.latest !== null)) {
      remember.push({ agent: row.agent, latest: fromRegistry.latest });
    }
  }
  return { offers, remember };
}

/**
 * The rows in the table's order. Only agents the host actually answered with are drawn: before the first answer
 * (or after a failed one) there is nothing to say, so no CLI is called "Not installed" on a guess.
 */
export function drawnCliRows(versions: readonly AgentCliRow[]): ReadonlyArray<{ agent: AgentName; installed: string | null }> {
  const byAgent = new Map(versions.map((row) => [row.agent, row.installed]));
  return AGENT_NAMES.filter((agent) => byAgent.has(agent)).map((agent) => ({ agent, installed: byAgent.get(agent) ?? null }));
}
