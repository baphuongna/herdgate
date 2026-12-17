"use client";

/*
 * learn-orca-paseo-4 ticket 05 (S5): the React door onto the Quick row's run tracker. One tracker belongs to
 * one host; it reads the composer's latest pane and workspace when a tap happens, never on mount.
 */
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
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

/** What the tracker last said, and which tracker said it: a view never crosses from one machine to another. */
interface Seen {
  readonly made: QuickRunTracker;
  readonly view: QuickRunView;
}

export function useQuickCommand({ host, terminal, workspaceId }: UseQuickCommandInput): QuickCommandControls {
  const latest = useRef({ terminal, workspaceId });
  latest.current = { terminal, workspaceId };
  const [seen, setSeen] = useState<Seen | null>(null);
  // The machine behind the composer's host handle (a facade that follows the machine on screen), so a tracker
  // belongs to one machine: on a switch the old one is disposed (its run stops, nothing more comes from it)
  // and the view starts clean.
  const machine = realHost(host);
  const tracker = useMemo(() => {
    const made = new QuickRunTracker(machine, () => ({ terminal: latest.current.terminal, workspaceId: latest.current.workspaceId }), (view) => setSeen({ made, view }));
    return made;
  }, [machine]);
  const view = seen?.made === tracker ? seen.view : tracker.view;
  useEffect(() => () => tracker.dispose(), [tracker]);
  const run = useCallback((command: QuickCommand): boolean => tracker.start(command), [tracker]);
  const cancel = useCallback((): void => tracker.cancel(), [tracker]);
  const clear = useCallback((): void => tracker.clear(), [tracker]);
  return { busy: view.busy, error: view.error, run, cancel, clear };
}
