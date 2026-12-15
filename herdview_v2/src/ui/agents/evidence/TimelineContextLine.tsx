"use client";

/*
 * The Timeline fold's context line (learn-usage 04, 03-spec §6): one compact line under the fold's head — the
 * Context figure (percent, `used / limit`, the 6 px quiet meter and the tone Badge at warn/limit), the Cost figure
 * and the Duration slot, drawn from the trace's `usage` (`SubagentRunTrace.usage`: the running total while the
 * request is in flight, the final one once it ended). Every word and number comes from `usageView`
 * (./usage-view.ts); the nodes are the SAME ones the Evidence block draws — `ContextFigure`, `CostFigure`,
 * `DurationFigure` and the one ticking `Freshness` are exported from ./UsageBlock.tsx, so there is no second
 * formatter and no copy. `inFlight` puts "still running" (`ux.usage.running`) in the Duration slot instead of a
 * duration. The clock lives in that leaf (`useClock`), so only the freshness span re-renders on the 30 s tick (U5).
 * With no `usage` on the trace the line says the none-state's words (`ux.evidence.noUsage`) and draws no meter.
 *
 * K4 note: the line draws no kit item of its own — it mounts the Evidence block's figures, a plain `dl` grid with
 * no box, and the three kit items the block's header names (`stat-card`, `usage-meter`, `compact-breakdown`) were
 * looked at and left for the reasons written there (./UsageBlock.tsx). Tokens only (`--aui-ink`, `--aui-muted`).
 * Test: test/ui/timeline-firefox.mjs.
 */
import { TESTID } from "../../../../scripts/testids.ts";
import type { SubagentRunUsage } from "@/lib/protocol/subagents";
import { useLang, useT } from "@/lib/i18n";
import { usageView } from "./usage-view.ts";
import { ContextFigure, CostFigure, DurationFigure, Freshness } from "./UsageBlock.tsx";

/** One line above the event window; `usage` is the trace's own, `inFlight` the trace page's word for a request
 *  that has not ended. The locale is the app language, as in the Evidence block (02). */
export function TimelineContextLine({ usage, inFlight }: { usage: SubagentRunUsage | null; inFlight: boolean }) {
  const { t } = useT();
  const locale = useLang();
  const view = usageView(t, usage, Date.now(), locale);
  return (
    <div data-testid={TESTID.agents.timelineContext} className="flex flex-wrap items-end gap-x-3 gap-y-1 min-w-0">
      {view.state.kind === "none" ? (
        <p className="m-0 text-(length:--aui-text-12) leading-4 text-(--aui-muted)">{t("ux.evidence.noUsage")}</p>
      ) : (
        <dl className="m-0 grid min-w-0 grow grid-cols-[repeat(auto-fit,minmax(88px,1fr))] gap-x-3 gap-y-1">
          <CostFigure cost={view.cost} />
          <ContextFigure context={view.context} usage={usage} />
          <DurationFigure duration={view.duration} running={inFlight} />
        </dl>
      )}
      {view.freshness !== null && <Freshness observedAt={view.freshness.observedAt} />}
    </div>
  );
}
