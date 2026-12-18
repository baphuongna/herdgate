"use client";

/*
 * The Workbench's page-level effects (split out of `WorkbenchScreen.tsx`, behaviour unchanged): Herdr's two-press pane
 * prefix, the legacy `#pane=` deep link, and opening the first attachable pane on a fresh page.
 */
import { useEffect, useState } from "react";
import { followDeepLink, parseDeepLink } from "@/lib/client/back-layers";
import { requestRevealEntry } from "@/ui/chat/reveal-request.ts";
import { requestRevealFile } from "@/ui/files/reveal-file.ts";
import type { HostSession } from "@/lib/client/hosts";
import { loadBindings, stepPrefix, terminalHasFocus } from "@/lib/client/key-bindings";
import { subscribePrefs } from "@/lib/client/prefs";
import type { SessionState } from "@/lib/client/session";
import { firstAttachable } from "./workbench-model.ts";

const OPEN_SETTINGS_ACTION = "input.settings";
const NEXT_PANE_ACTION = "pane.next";
const PREVIOUS_PANE_ACTION = "pane.previous";
const NO_LINK_HASH = /^#(host=|pane=)/;

/**
 * B16/B17: Herdr's two-press prefix (Ctrl+B, then N/P) moves between panes, only while a terminal has the focus; a
 * field or a dialog keeps its own keys. The press the prefix owns never also reaches the terminal as typing.
 * Returns whether the prefix is armed (the screen shows it as `data-prefix-armed`).
 */
export function usePanePrefixKeys(session: HostSession, state: SessionState, onOpenSettings: () => void): boolean {
  const [armed, setArmed] = useState(false);
  const { canAct } = session;
  useEffect(() => {
    if (!canAct) return;
    let bindings = loadBindings();
    const offPrefs = subscribePrefs(() => { bindings = loadBindings(); });
    let prefix = { armed: false };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.repeat || !terminalHasFocus(document.activeElement)) return;
      const step = stepPrefix(prefix, event, bindings);
      prefix = { armed: step.armed };
      setArmed(step.armed);
      if (!step.consumed) return;
      event.preventDefault();
      event.stopPropagation();
      if (step.action === OPEN_SETTINGS_ACTION) { onOpenSettings(); return; }
      if (step.action !== NEXT_PANE_ACTION && step.action !== PREVIOUS_PANE_ACTION) return;
      const order = state.terminals;
      const index = order.findIndex((item) => item.key === state.selected);
      if (index < 0 || order.length < 2) return;
      session.select(order[(index + (step.action === NEXT_PANE_ACTION ? 1 : order.length - 1)) % order.length]!.key);
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      offPrefs();
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [canAct, state.terminals, state.selected, session, onOpenSettings]);
  return armed;
}

/** A legacy pane link opens its pane once the inventory confirms it (D01 trust rules live in `followDeepLink`). */
export function useDeepLinkFollow(): void {
  useEffect(() => {
    const follow = (): (() => void) => {
      const link = parseDeepLink(location.hash);
      if (!link || (link.kind !== "pane" && link.kind !== "host-pane")) return () => {};
      const entry = link.entry;
      const file = link.file;
      return followDeepLink(link, { onResult: (result) => {
        if (result.kind !== "open") return;
        if (entry) requestRevealEntry(entry, result.key);
        if (file) requestRevealFile(file, result.key);
      } });
    };
    let stop = follow();
    const onHash = (): void => { stop(); stop = follow(); };
    window.addEventListener("hashchange", onHash);
    return () => { window.removeEventListener("hashchange", onHash); stop(); };
  }, []);
}

/** A fresh page with no pane chosen opens the first attachable one, so the Workbench is never blank (user story 3). */
export function useOpenFirstPane(session: HostSession, state: SessionState): void {
  useEffect(() => {
    if (state.selected || state.status !== "online" || state.syncStatus !== "ready" || NO_LINK_HASH.test(location.hash)) return;
    const first = firstAttachable(state.terminals);
    if (first) session.select(first);
  }, [state.selected, state.status, state.syncStatus, state.terminals, session]);
}
