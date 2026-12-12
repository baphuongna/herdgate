"use client";

/*
 * The away notice (ticket 12, matrix row `feedback`, 05-screens §10): one card when a tab that was hidden longer than five
 * minutes comes back and something happened that needs a person. `use-away-summary.ts` decides when and
 * `away-summary.ts` writes the lines (at most three, then "+N more"); this file only draws the card on the base
 * `notification-stack` and closes it. It leaves on its own after 12 s unless a pointer rests on it, on its ×, on
 * Escape (a modal that is open keeps Escape), and on its one action, Open Agents.
 * Base: notification-stack. Copy: away.title, away.more, away.openAgents (new, EN + VI) and away.* lines (carried).
 */
import { NotificationStack, type Notice } from "@tavrix/components/notification-stack";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { hostLabelOf } from "@/lib/client/hosts";
import { useAwaySummary, type AwaySource } from "@/lib/client/use-away-summary";
import { useT } from "@/lib/i18n";
import { useFleetStates } from "@/ui/explorer/useMachineSources";

export function AwayNotice() {
  const { t } = useT();
  const router = useRouter();
  const live = useFleetStates();
  // One watch per host of the fleet; a line names its host only while several are connected.
  const sources = useMemo<AwaySource[]>(() => live.map(({ host, state }) => ({
    id: host.id,
    ...(live.length > 1 ? { label: hostLabelOf(host, t("explorer4.localHost")) } : {}),
    snapshotAt: state.snapshotAt,
    inventory: state.inventory,
    terminals: state.terminals,
    metaByKey: state.metaByKey,
    notices: state.notices,
  })), [live, t]);
  const away = useAwaySummary(sources);
  const { summary } = away;
  // The hook hands out new closures each render; the card reads the latest through a ref so it is built once per return.
  const latest = useRef({ dismiss: away.dismiss, router });
  latest.current = { dismiss: away.dismiss, router };
  const dismiss = useCallback(() => latest.current.dismiss(), []);

  // Each return is its own card: a fresh id, so the stack never treats a new summary as one it already dismissed.
  const serial = useRef(0);
  const notice = useMemo<Notice | null>(() => {
    if (summary === null) return null;
    serial.current += 1;
    const lines = summary.more > 0 ? [...summary.lines, t("away.more", { n: summary.more })] : summary.lines;
    return {
      id: `away-${serial.current}`,
      title: t("away.title"),
      text: lines.join("\n"),
      pattern: "orbit",
      action: { label: t("away.openAgents"), onClick: () => { dismiss(); latest.current.router.push("/needs-you"); } },
    };
  }, [summary, t, dismiss]);

  useEffect(() => {
    if (notice === null) return;
    let modalEvent: KeyboardEvent | null = null;
    const isModalOpen = (): boolean => document.querySelector("dialog[open], [role=dialog][aria-modal=true]") !== null;
    const onCapture = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && isModalOpen()) modalEvent = event;
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (event === modalEvent || isModalOpen()) return;
      event.preventDefault();
      dismiss();
    };
    globalThis.addEventListener("keydown", onCapture, true);
    globalThis.addEventListener("keydown", onKey);
    return () => {
      globalThis.removeEventListener("keydown", onCapture, true);
      globalThis.removeEventListener("keydown", onKey);
    };
  }, [notice, dismiss]);

  if (notice === null) return null;
  return (
    <div
      data-testid={TESTID.shell.away}
      role="region"
      aria-label={notice.title}
      onPointerEnter={away.hold}
      className="fixed right-4 bottom-[68px] w-[min(22rem,calc(100vw-2rem))] md:bottom-4"
    >
      <NotificationStack notices={[notice]} onDismiss={dismiss} />
    </div>
  );
}
