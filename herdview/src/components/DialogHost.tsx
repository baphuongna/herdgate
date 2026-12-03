/*
 * Blueprint §14 A1 — DialogHost: Diagnostics, Connection and New terminal each exist once. Any screen
 * that wants one calls the same host — `useDialogs()` below the provider, or the host object App hands
 * to its own menu items — and the host renders the dialog. One at a time: `open` while another is open
 * closes it, lets its exit finish (`swapMs`), then shows the new one, so two dialogs never stack their
 * backdrop and focus layers. The operator build has no Connection dialog: that door is the Machines view.
 *
 * The host is a plain store (createDialogHost) so the same component that renders the provider can call
 * it; the three dialogs are handed in as renderers, which keeps the host renderable in a unit test.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ConnectionDialog } from "@/components/ConnectionDialog";
import { DiagnosticsDialog } from "@/components/DiagnosticsDialog";
import { NewTerminalDialog } from "@/components/NewTerminalDialog";
import type { AppView } from "@/components/CommandPalette";
import type { NewKind } from "@/lib/client/new-defaults";

export type GlobalDialog =
  | { kind: "connection"; pairFirst?: boolean }
  | { kind: "diagnostics" }
  | { kind: "newTerminal"; terminalKind?: NewKind };

export type DialogHostState = { current: GlobalDialog | null; pending: GlobalDialog | null };

export type DialogHost = {
  /** Shows a dialog; another one open is closed first and this one follows after its exit. */
  open(dialog: GlobalDialog): void;
  close(): void;
  snapshot(): DialogHostState;
  subscribe(listener: () => void): () => void;
};

/** The store behind the provider. `swapMs` is the exit the closed dialog gets before the next opens. */
export function createDialogHost({ swapMs = 220 } = {}): DialogHost {
  let state: DialogHostState = { current: null, pending: null };
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const reduce = (next: DialogHostState) => { state = next; for (const listener of listeners) listener(); };
  const cancel = () => { if (timer != null) { clearTimeout(timer); timer = null; } };
  return {
    open(dialog) {
      if (state.current?.kind === dialog.kind) { reduce({ ...state, current: dialog }); return; }
      if (state.current == null && timer == null) { reduce({ current: dialog, pending: null }); return; }
      // Another dialog is open or still leaving: it closes now, the new one follows after the exit.
      cancel();
      reduce({ current: null, pending: dialog });
      timer = setTimeout(() => { timer = null; if (state.pending) reduce({ current: state.pending, pending: null }); }, swapMs);
    },
    close() { cancel(); reduce({ current: null, pending: null }); },
    snapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

/** What a renderer gets: the dialog's open state and the way back out. */
export type DialogApi = { close(): void };
export type DialogRenderers = {
  connection: (dialog: Extract<GlobalDialog, { kind: "connection" }>, open: boolean, api: DialogApi & { onOpenMachines(): void }) => ReactNode;
  diagnostics: (dialog: Extract<GlobalDialog, { kind: "diagnostics" }>, open: boolean, api: DialogApi) => ReactNode;
  newTerminal: (dialog: Extract<GlobalDialog, { kind: "newTerminal" }>, open: boolean, api: DialogApi & { onCreated(): void }) => ReactNode;
};

/** The app's three, as App renders them today (the connection dialog's "Open Machines" lands on Machines). */
export const appDialogs: DialogRenderers = {
  connection: (dialog, open, api) => <ConnectionDialog open={open} onOpenChange={(next) => { if (!next) api.close(); }} pairFirst={dialog.pairFirst} onOpenMachines={api.onOpenMachines} />,
  diagnostics: (_dialog, open, api) => <DiagnosticsDialog open={open} onOpenChange={(next) => { if (!next) api.close(); }} />,
  newTerminal: (dialog, open, api) => <NewTerminalDialog open={open} kind={dialog.terminalKind} onOpenChange={(next) => { if (!next) api.close(); }} onCreated={api.onCreated} />,
};

const DialogContext = createContext<DialogHost | null>(null);

/** The host, for screens below the provider (MachinesView, AboutSection, …). */
export function useDialogs(): DialogHost {
  const host = useContext(DialogContext);
  if (!host) throw new Error("useDialogs() must be called below <DialogHostProvider>");
  return host;
}

export function DialogHostProvider({ host, children, operator = false, onSwitchView, onCreated, renderers = appDialogs, swapMs = 220 }: {
  host: DialogHost;
  children: ReactNode;
  /** The operator build has no connection dialog: that door is the Machines view. */
  operator?: boolean;
  onSwitchView?: (view: AppView) => void;
  onCreated?: () => void;
  renderers?: DialogRenderers;
  swapMs?: number;
}) {
  const { current } = useSyncExternalStore(host.subscribe, host.snapshot, host.snapshot);
  // A closed dialog stays mounted with open=false for its exit, then leaves (the vendor Dialog's own rule).
  const [leaving, setLeaving] = useState<GlobalDialog | null>(null);
  const lastCurrent = useRef<GlobalDialog | null>(null);
  useEffect(() => {
    if (current) { lastCurrent.current = current; setLeaving(null); return; }
    if (lastCurrent.current != null) { setLeaving(lastCurrent.current); lastCurrent.current = null; return; }
    if (leaving == null) return;
    const t = window.setTimeout(() => setLeaving(null), swapMs);
    return () => window.clearTimeout(t);
  }, [current, leaving, swapMs]);
  const shown = current ?? leaving;
  const wantsConnection = current?.kind === "connection";
  useEffect(() => {
    if (!wantsConnection || !operator) return;
    host.close();
    onSwitchView?.("machines");
  }, [wantsConnection, operator, host, onSwitchView]);
  const api = useMemo(() => ({ close: () => host.close() }), [host]);
  let dialog: ReactNode = null;
  if (shown?.kind === "connection" && !operator) {
    dialog = renderers.connection(shown, current?.kind === "connection", { ...api, onOpenMachines: () => { host.close(); onSwitchView?.("machines"); } });
  } else if (shown?.kind === "diagnostics") dialog = renderers.diagnostics(shown, current?.kind === "diagnostics", api);
  else if (shown?.kind === "newTerminal") dialog = renderers.newTerminal(shown, current?.kind === "newTerminal", { ...api, onCreated: () => onCreated?.() });
  return <DialogContext.Provider value={host}>{children}{dialog}</DialogContext.Provider>;
}

/** The hook App itself uses: one host for the app's lifetime. */
export function useDialogHost(): DialogHost {
  return useMemo(() => createDialogHost(), []);
}
