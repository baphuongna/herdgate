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
      const answered: Partial<Record<AgentName, AgentCliLatestRow>> = {};
      if (due) {
        setChecking(true);
        try {
          const parsed = toAgentCliLatestReply(await host.rpc("tui", AGENT_CLI_LATEST_METHOD, {}));
          for (const row of parsed?.latest ?? []) answered[row.agent] = row;
        } catch {
          // A failed read changes nothing: the stored memory keeps its previous latest and day.
        } finally {
          if (mounted.current) setChecking(false);
        }
        if (!mounted.current) return;
      }
      setLatest(answered);
      const next: AgentCliOffer[] = [];
      for (const row of reply.versions) {
        const prior = before[row.agent] ?? parseMemory(undefined);
        const fromRegistry = answered[row.agent];
        const candidate = fromRegistry?.latest ?? prior.latest;
        const line = updaterLine(row.agent);
        if (line !== null && shouldOffer({ installed: row.installed, latest: candidate, memory: prior, now })) {
          next.push({ agent: row.agent, installed: row.installed as string, latest: candidate as string, line });
        }
        if (fromRegistry !== undefined && (fromRegistry.lastAttemptAt > 0 || fromRegistry.latest !== null)) {
          writeMemory(host.id, row.agent, remember(prior, fromRegistry.latest ?? prior.latest, now));
        }
      }
      setOffers(next);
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

/** The rows in the table's order, with agents the host did not report shown as not installed. */
export function drawnCliRows(versions: readonly AgentCliRow[]): ReadonlyArray<{ agent: AgentName; installed: string | null }> {
  const byAgent = new Map(versions.map((row) => [row.agent, row.installed]));
  return AGENT_NAMES.map((agent) => ({ agent, installed: byAgent.get(agent) ?? null }));
}
