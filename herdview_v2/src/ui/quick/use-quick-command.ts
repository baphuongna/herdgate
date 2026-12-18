"use client";

/*
 * learn-orca-paseo-4 ticket 05 (S5): the React door onto the Quick row's run tracker. One tracker belongs to
 * one machine; it reads the composer's latest pane and workspace when a tap happens, never on mount.
 */
import { useCallback, useEffect, useState, useRef } from "react";
import { realHost } from "../../lib/client/host-identity.ts";
import type { HostSession } from "../../lib/client/hosts.ts";
import type { Terminal } from "../../lib/model.ts";
import type { QuickCommand } from "../../lib/protocol/quick-commands.ts";
import { QuickRunTracker, type QuickRunView } from "./quick-run-tracker.ts";

export interface UseQuickCommandInput {
  host: HostSession;
  terminal: Terminal | null;
  workspaceId: string;
}

export interface QuickCommandControls {
  busy: boolean;
  error: QuickRunView["error"];
  run: (command: QuickCommand) => boolean;
  cancel: () => void;
  clear: () => void;
}

/** What one machine's tracker last said: the view shown is never another machine's. */
interface Held {
  readonly machine: HostSession;
  readonly tracker: QuickRunTracker;
  readonly view: QuickRunView;
}

export function useQuickCommand({ host, terminal, workspaceId }: UseQuickCommandInput): QuickCommandControls {
  const latest = useRef({ terminal, workspaceId });
  latest.current = { terminal, workspaceId };
  // The machine behind the composer's host handle (a facade that follows the machine on screen).
  const machine = realHost(host);
  const [held, setHeld] = useState<Held | null>(null);
  // Made in the effect that disposes it, never above it. React runs an effect's cleanup and its setup again on
  // one mount under StrictMode (every mount in development), and a disposed tracker stays disposed (measured:
  // under StrictMode every tap was refused). Each setup makes a tracker and shows it. A machine switch runs the
  // old one's cleanup (its run stops, nothing more comes from it), and a render shows no tracker of another
  // machine.
  useEffect(() => {
    const tracker = new QuickRunTracker(
      machine,
      () => ({ terminal: latest.current.terminal, workspaceId: latest.current.workspaceId }),
      (view) => setHeld({ machine, tracker, view }),
    );
    setHeld({ machine, tracker, view: tracker.view });
    return () => tracker.dispose();
  }, [machine]);
  const mine = held?.machine === machine ? held : null;
  const run = useCallback((command: QuickCommand): boolean => mine?.tracker.start(command) ?? false, [mine]);
  const cancel = useCallback((): void => mine?.tracker.cancel(), [mine]);
  const clear = useCallback((): void => mine?.tracker.clear(), [mine]);
  return { busy: mine?.view.busy ?? false, error: mine?.view.error ?? null, run, cancel, clear };
}
