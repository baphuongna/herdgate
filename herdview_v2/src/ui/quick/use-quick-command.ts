"use client";

/*
 * learn-orca-paseo-4 ticket 05 (S5): the React door onto the Quick row's run tracker. One tracker belongs to
 * one host; it reads the composer's latest pane and workspace when a tap happens, never on mount.
 */
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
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

export function useQuickCommand({ host, terminal, workspaceId }: UseQuickCommandInput): QuickCommandControls {
  const latest = useRef({ terminal, workspaceId });
  latest.current = { terminal, workspaceId };
  const [view, setView] = useState<QuickRunView>({ busy: false, error: null });
  const tracker = useMemo(
    () => new QuickRunTracker(host, () => ({ terminal: latest.current.terminal, workspaceId: latest.current.workspaceId }), setView),
    [host],
  );
  useEffect(() => () => tracker.dispose(), [tracker]);
  const run = useCallback((command: QuickCommand): boolean => tracker.start(command), [tracker]);
  const cancel = useCallback((): void => tracker.cancel(), [tracker]);
  const clear = useCallback((): void => tracker.clear(), [tracker]);
  return { busy: view.busy, error: view.error, run, cancel, clear };
}
