"use client";

/*
 * learn-orca-paseo-4 ticket 05 (S5): a flag that belongs to one machine. The Quick edit sheet is opened for the
 * machine on screen. The Workbench does not remount when that machine changes, so the flag closes itself on the
 * very render that shows another machine: no frame has one machine's sheet over another's panes, and nothing in
 * the sheet has to watch for it.
 */
import { useCallback, useState } from "react";

export interface MachineFlag {
  readonly open: boolean;
  readonly show: () => void;
  readonly hide: () => void;
}

export function useMachineFlag(machineId: string): MachineFlag {
  const [held, setHeld] = useState<{ machine: string } | null>(null);
  // Set while rendering, the way state that follows a value of the render is adjusted; an effect would paint first.
  if (held !== null && held.machine !== machineId) setHeld(null);
  const show = useCallback((): void => setHeld({ machine: machineId }), [machineId]);
  const hide = useCallback((): void => setHeld(null), []);
  return { open: held !== null, show, hide };
}
