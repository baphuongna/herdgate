/*
 * useQuota (usage-quota ticket 04): reads a machine's `quota` when the tab is on, then at most once a
 * minute while it stays on (S11); `refresh()` reads again at once. No words and no clock here — the tab
 * speaks them (round 2). One effect per (machine, on/off, refresh) keeps the cancellation local.
 */
import { useEffect, useState } from "react";
import type { HostSession } from "@/lib/client/hosts";
import { messageOf } from "@/ui/agents/useSubagents";
import { QUOTA_METHOD, toHostQuota, type HostQuota } from "@/lib/protocol/quota";

const MINUTE_MS = 60_000;

export interface QuotaState {
  quota: HostQuota | null;
  /** The error in words (`messageOf`); null once a document arrived. */
  error: string | null;
  code: string | null;
  loading: boolean;
  refresh: () => void;
}

interface Seen {
  quota: HostQuota | null;
  error: string | null;
  code: string | null;
  loading: boolean;
}

const QUIET: Seen = { quota: null, error: null, code: null, loading: false };

/** `session` is the host's own session (the machine's document is read through it), `host` its id. */
export function useQuota({ session, host, enabled }: { session: HostSession; host: string; enabled: boolean }): QuotaState {
  const [seen, setSeen] = useState<Seen>(QUIET);
  const [presses, setPresses] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let ticks = 0;
    const run = () => {
      const force = ticks === 0 && presses > 0;
      ticks += 1;
      setSeen(previous => ({ ...previous, loading: true }));
      session
        .rpc("tui", QUOTA_METHOD, { host, force })
        .then(raw => parsed(raw))
        .then(document => {
          if (!cancelled) setSeen({ quota: document, error: null, code: null, loading: false });
        })
        .catch((caught: unknown) => {
          if (cancelled) return;
          const code = (caught as { code?: unknown } | null)?.code;
          setSeen({ quota: null, error: messageOf(caught), code: typeof code === "string" ? code : null, loading: false });
        });
    };
    run();
    const timer = setInterval(run, MINUTE_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [host, enabled, presses, session]);

  return { ...seen, refresh: () => setPresses(count => count + 1) };
}

/** The bridge's answer, parsed here too: an old server's shape is an error, never an empty list. */
function parsed(raw: unknown): HostQuota {
  const document = toHostQuota(raw);
  if (!document) throw new Error("The bridge answered an unknown usage-quota shape");
  return document;
}
