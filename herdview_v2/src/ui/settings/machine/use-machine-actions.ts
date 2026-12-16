"use client";

/*
 * learn-10: the four writes a machine's page can make, each with the row hint that belongs to it (ticket step 4).
 *
 *   reconnect — redial this machine's link (the saved device's own path, or the bridge's address).
 *   restart   — close the link and dial it again: every attach stream on this host ends and re-attaches, which is why it
 *               is behind a ConfirmGate. No RPC exists for restarting the process behind a bridge, so this restarts the
 *               *connection* to it, and the result line claims exactly that ("Bridge restarted").
 *   verify    — open the saved key again and report whether the far end took it ("Paired").
 *   forget    — remove the saved device from this browser and take it out of the fleet.
 *
 * Every action is one write with one hint: disabled at once (the caller passes `busy`), a word after 200 ms
 * (`useDelayedFlag` + `hintOf`), the result only once the link settled, and on failure the machine's outcome with one
 * Retry. "Settled" is measured, not assumed: `settle` waits for the link to leave connecting, so "reconnected" is never
 * claimed over a link that is still trying.
 */
import { useCallback, useState } from "react";
import { hostKey } from "@/lib/client/machines";
import { hosts, type HostSession } from "@/lib/client/hosts";
import type { TransportStatus } from "@/lib/client/transport";
import type { SavedHost } from "@/lib/client/cloudHosts";
import { connectSaved, forgetSaved, retryHost } from "@/ui/explorer/useMachineSources";
import { useDelayedFlag } from "../delayed-flag.ts";
import { failRun, hintOf, idleRun, settleRun, startRun, type RemoteRun, type RowHintView } from "./hint-state.ts";
import { useT, type MessageKey } from "@/lib/i18n";

export type MachineActionId = "reconnect" | "restart" | "verify" | "forget";

type Translate = ReturnType<typeof useT>["t"];

/** How long a write waits for the link to settle before it reports "no answer" (a dial that hangs is a failure too). */
export const SETTLE_MS = 6_000;

/** Resolves when the link has left connecting, or after `ms` with whatever it says then. */
function settle(host: HostSession, ms: number = SETTLE_MS): Promise<TransportStatus> {
  const done = (status: TransportStatus): boolean => status === "online" || status === "offline";
  const current = host.state.status;
  if (done(current)) return Promise.resolve(current);
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = host.listen(() => {
      const status = host.state.status;
      if (!done(status)) return;
      stop();
      if (timer !== null) clearTimeout(timer);
      resolve(status);
    });
    timer = setTimeout(() => {
      stop();
      resolve(host.state.status);
    }, ms);
    (timer as { unref?: () => void }).unref?.();
  });
}

/** The words one action's hint uses: in-flight (…) and the result verb (only after the write answered, L10). */
const WORDS: Readonly<Record<MachineActionId, { busy: MessageKey; done: MessageKey }>> = {
  reconnect: { busy: "settings.machine.reconnecting", done: "explorer4.state.online" },
  restart: { busy: "settings.machine.restarting", done: "settings.machine.restarted" },
  verify: { busy: "settings.machine.verifying", done: "settings.machine.paired" },
  forget: { busy: "settings.machine.forgetting", done: "settings.machine.forgotten" },
};

export interface MachineActionsInput {
  /** The saved device behind this machine, when it is a paired one; null for the local bridge. */
  readonly saved: SavedHost | null;
  /** The live session of the host this machine belongs to, or null when it is not in the fleet. */
  readonly host: HostSession | null;
  /** The host's own status word, drawn as the result of a reconnect (never "connected" before the link says so). */
  readonly liveWord: string;
}

export interface MachineActions {
  readonly id: MachineActionId | null;
  readonly run: RemoteRun;
  /** The row's line right now: nothing, a spinner and a word, the result, or the failure with one Retry. */
  readonly hint: RowHintView;
  /** True from the press to the settled outcome: the caller disables the control on it (L9: at once, not after 200 ms). */
  readonly busy: boolean;
  start(id: MachineActionId): void;
  /** Runs the failed action again (the hint's one action). */
  retry(): void;
}

export function useMachineActions({ saved, host, liveWord }: MachineActionsInput): MachineActions {
  const { t } = useT();
  const [id, setId] = useState<MachineActionId | null>(null);
  const [run, setRun] = useState<RemoteRun>(idleRun);
  const busy = run.phase === "running";
  const shown = useDelayedFlag(busy);

  const perform = useCallback(async (which: MachineActionId): Promise<void> => {
    setId(which);
    setRun(startRun(Date.now()));
    try {
      if (which === "forget") {
        if (!saved) throw new Error(t("settings.machine.error.notPaired"));
        forgetSaved(saved, hostKey(saved));
        if (host) hosts.pause(host.id);
        setRun((current) => settleRun(current));
        return;
      }
      if (which === "verify") {
        if (!saved) throw new Error(t("settings.machine.error.notPaired"));
        if (!host) throw new Error(t("settings.machine.error.notOpen"));
        if (connectSaved(saved) === "gone") throw new Error(t("settings.machine.error.noKey"));
        if ((await settle(host)) !== "online") throw new Error(t("settings.machine.error.noAnswer"));
        setRun((current) => settleRun(current));
        return;
      }
      if (!host) throw new Error(t("settings.machine.error.notOpen"));
      // A restart closes the link first: that is what makes it a restart and not a redial of a live socket.
      if (which === "restart") host.disconnect();
      if (retryHost(host) === "gone") throw new Error(t("settings.machine.error.noAddress"));
      if ((await settle(host)) !== "online") throw new Error(t("settings.machine.error.noAnswer"));
      setRun((current) => settleRun(current));
    } catch (failure) {
      setRun((current) => failRun(current, failure instanceof Error ? failure.message : String(failure)));
    }
  }, [saved, host, t]);

  const start = useCallback((which: MachineActionId): void => { void perform(which); }, [perform]);
  const retry = useCallback((): void => { if (id) void perform(id); }, [id, perform]);

  const words = id ? WORDS[id] : WORDS.reconnect;
  const labels = { busy: t(words.busy), done: id === "reconnect" ? liveWord : t(words.done) };
  return { id, run, hint: hintOf(run, labels, shown), busy, start, retry };
}
