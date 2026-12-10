"use client";

/*
 * Insights > Overview > Loop status (ticket 09, job 7). Reads `loop.status` of the host on screen through the unchanged
 * `useLoopStatus` hook. Read only: no pause, no audit action. Built from T2: badge.
 */
import { Badge } from "@tavrix/components/badge";
import { TESTID } from "../../../scripts/testids.ts";
import { loopPhase } from "@/lib/protocol/loop";
import { LOOP_PHASE_WORD_KEY, loopRows, loopSourceLine, useLoopStatus } from "@/lib/client/loop-status";
import { useHost } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import { Block } from "./parts.tsx";

export function LoopStatus() {
  const { t } = useT();
  const host = useHost();
  const reading = useLoopStatus(host);
  const rows = loopRows(t, reading.snapshot);
  const phase = reading.snapshot ? loopPhase(reading.snapshot) : "unknown";
  return (
    <Block title={t("ux.learn.loops")} testId={TESTID.insights.loop}>
      <div className="flex items-center gap-2 text-sm">
        <Badge>{t(LOOP_PHASE_WORD_KEY[phase])}</Badge>
      </div>
      <p className="text-xs text-(--aui-muted)">{loopSourceLine(t, reading)}</p>
      {rows.length > 0 ? (
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-(--aui-muted)">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </Block>
  );
}
