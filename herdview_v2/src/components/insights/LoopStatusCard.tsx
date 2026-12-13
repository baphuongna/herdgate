"use client";

/*
 * Development-loop status card for one host (ticket 19; v1 `insights/LoopStatus.tsx`, D13). Read-only:
 * `loop.status` through the host's tui backend, every 30 s while open, drawn as words not colour.
 * Words that are facts of state.json only appear when the field exists; nothing is invented.
 * Base: badge, button.
 */
import { Badge } from "@tavrix/components/badge";
import { TESTID } from "../../../scripts/testids.ts";
import { useHost } from "@/lib/client/hosts";
import { loopPhase, type LoopPhase } from "@/lib/protocol/loop";
import { LOOP_PHASE_WORD_KEY, loopRows, loopSourceLine, useLoopStatus } from "@/lib/client/loop-status";
import { useT } from "@/lib/i18n";

const PHASE_TONE: Record<LoopPhase, "success" | "warning" | "danger" | "info" | "neutral"> = {
  running: "info", paused: "warning", done: "success", broken: "danger", unknown: "neutral",
};

export function LoopStatusCard() {
  const { t } = useT();
  const host = useHost();
  const reading = useLoopStatus(host);
  const phase = reading.snapshot ? loopPhase(reading.snapshot) : null;

  return (
    <section className="flex flex-col gap-2 rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface) p-3" data-testid={TESTID.insights.loop}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="m-0 text-sm font-semibold text-(--aui-ink)">{t("ux.learn.loops")}</h3>
        {phase && <Badge tone={PHASE_TONE[phase]} dot>{t(LOOP_PHASE_WORD_KEY[phase])}</Badge>}
      </div>
      <p className="m-0 text-xs text-(--aui-muted)">{loopSourceLine(t, reading)}</p>
      {reading.snapshot && (
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
          {loopRows(t, reading.snapshot).map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-(--aui-muted)">{label}</dt>
              <dd className="m-0 text-(--aui-ink)">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
