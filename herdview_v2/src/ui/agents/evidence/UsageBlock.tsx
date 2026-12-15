"use client";

/*
 * The Evidence fold's Usage block (learn-usage 02, 03-spec §4): the figures a person acts on first (Cost · Context ·
 * Duration), the four token parts that explain the total, one facts line, the state's why and the freshness node.
 * Pure drawing — `usageView` (./usage-view.ts) decides every word and number; this file lays them out and passes the
 * app language as the numbers' locale. The clock lives in one leaf (`useClock`, ./use-clock.ts), so only the
 * freshness span re-renders on the 30 s tick (U5).
 *
 * K4 note (U6) — three kit items looked at, not used, and why:
 *  - `stat-card` (herdview/vendor/tavrix/code/components/stat-card/index.tsx:185-200): a padded card with a label, a
 *    hero value and a sparkline/delta footer. A card inside the fold's own panel is a box in a box, and the figure
 *    wants 15 px next to its unit, not a hero number: the figures are a plain `dl` grid, no box, no delta.
 *  - `usage-meter` (herdview/vendor/tavrix/code/components/usage-meter/index.tsx:478-507, :164-170, :186, :217): a
 *    budget row with a segmented `role="meter"` track, a pointer tooltip (`· share%`), reset words and a plan-limit
 *    list. The block needs one quiet 6 px bar — two elements, track + fill — with the tone colour from the view's
 *    `contextTone` (same thresholds the kit uses: warn at 0.8, limit at 1). The kit row brings its own label and
 *    tooltip, so only the two-element idea is borrowed.
 *  - `compact-breakdown` (herdview/vendor/tavrix/code/components/compact-breakdown/index.tsx:1-40): an animated
 *    share bar over its own palette (`--ui-cbc-*`) with a legend and `<1%` / `>99%` rounding. The four token parts
 *    are already a text list with shares, and the block must not animate.
 *
 * Read to understand, never copied: paseo/packages/app/src/usage/meter.tsx:19-36 (the quiet 6 px bar: the caller
 * sizes the track, the label is unclamped), `usage/datapoint-line.tsx:10-22` (the `·` separator is glued to what
 * precedes it by a no-break space), `usage/card.tsx:80, 405-427` (freshness printed where there is no hover, in its
 * own component so the tick re-renders one node), `components/context-window-meter.tsx:76-84, 130-134` (tone steps;
 * the ring clamps, the label does not), and kit `usage-meter/index.tsx:186, 217` (`warnAt = 0.8`, ratio ≥ 1 limit).
 * Tokens (src/app/tokens.css): track `--aui-border`, fill `--aui-muted` (ok) / `--aui-warning` (warn) / `--aui-danger`
 * (limit), text `--aui-ink` / `--aui-muted`.
 *
 * The figures are exported as the SAME nodes the block draws (`CostFigure`, `ContextFigure`, `DurationFigure`, and the
 * one ticking `Freshness`): the Timeline fold's context line (learn-usage 04, ./TimelineContextLine.tsx) mounts
 * them, so there is no second formatter and the three kit items above are still what the line looked at and left.
 * Test: test/ui/usage-firefox.mjs, test/ui/timeline-firefox.mjs.
 */
import { Badge } from "@tavrix/components/badge";
import { TESTID } from "../../../../scripts/testids.ts";
import { formatAgo } from "@/lib/client/usage-format";
import type { SubagentRunUsage } from "@/lib/protocol/subagents";
import { useLang, useT, type MessageKey } from "@/lib/i18n";
import { usageView, type UsageView } from "./usage-view.ts";
import { useClock } from "./use-clock.ts";

/** U5: the freshness tick is 30 s, and a reading older than 30 min stops ticking (a calm clock). */
const TICK_MS = 30_000;
const STALE_MS = 30 * 60_000;
const BADGE_TONE = { warn: "warning", limit: "danger" } as const;
const FILL = { ok: "bg-(--aui-muted)", warn: "bg-(--aui-warning)", limit: "bg-(--aui-danger)" } as const;
const SIZE_META = "text-(length:--aui-text-12)";
const SIZE_VALUE = "text-(length:--aui-text-15)";
const VALUE = `${SIZE_VALUE} leading-5 font-semibold tabular-nums text-(--aui-ink)`;
const META = `${SIZE_META} leading-4 text-(--aui-muted)`;
const FOLLOW = `${SIZE_META} leading-4 font-normal text-(--aui-muted)`;
/** The dot separator carries a no-break space before it so a `·` never starts a line on its own. */
const DOT = "\u00a0· ";

/** The one ticking node (U5): its own component so the 30 s tick re-renders this span, not the block. */
export function Freshness({ observedAt }: { observedAt: string }) {
  const { t } = useT();
  const observed = Date.parse(observedAt);
  const now = useClock(TICK_MS, Date.now() - observed < STALE_MS);
  return (
    <span data-testid={TESTID.agents.usageFreshness} className={META}>
      {t("ux.usage.freshness", { ago: formatAgo(now - observed, t) })}
    </span>
  );
}

/** The Cost figure's `dl` item (03-spec §4): the value and its basis words, or the two "unknown" lines. Exported so
 *  the Timeline fold's context line (learn-usage 04) draws this same node. */
export function CostFigure({ cost }: { cost: UsageView["cost"] }) {
  const { t } = useT();
  return (
    <div data-testid={TESTID.agents.usageCost} className="min-w-0">
      <dt className={META}>{t("ux.usage.cost")}</dt>
      <dd className={`m-0 ${VALUE}`}>
        {cost !== null ? (
          <><span>{cost.value}</span><span className={`ml-1 ${FOLLOW}`}>{t(`ux.evidence.costBasis.${cost.basis}` as MessageKey)}</span></>
        ) : (
          <><span>{t("ux.usage.costUnknown")}</span><span className={`block ${FOLLOW}`}>{t("ux.usage.costUnknownWhy")}</span></>
        )}
      </dd>
    </div>
  );
}

/** The Context figure's `dl` item: percent, `used / limit`, the 6 px quiet meter and the tone Badge at warn/limit. The
 *  words come from the view; ARIA wants numbers, so the meter reads the raw counts the view formatted. */
export function ContextFigure({ context, usage }: { context: UsageView["context"]; usage: SubagentRunUsage | null }) {
  const { t } = useT();
  const used = usage?.contextUsed ?? null;
  const limit = usage?.contextLimit ?? null;
  return (
    <div data-testid={TESTID.agents.usageContext} className="min-w-0">
      <dt className={META}>{t("ux.usage.context")}</dt>
      <dd className={`m-0 ${VALUE}`}>
        {context !== null ? (
          <>
            <span>{context.percent}</span>
            <span className={`ml-1 ${FOLLOW} tabular-nums`}>{t("ux.usage.contextOf", { used: context.used, limit: context.limit })}</span>
            <span
              role="meter"
              aria-valuemin={0}
              aria-valuemax={limit ?? undefined}
              aria-valuenow={used ?? undefined}
              aria-valuetext={`${context.percent} ${t("ux.usage.contextOf", { used: context.used, limit: context.limit })}`}
              className="mt-1 block w-full overflow-hidden rounded-full h-1.5 bg-(--aui-border)"
            >
              <span className={`block h-full rounded-full ${FILL[context.tone]}`} style={{ width: `${Math.min(100, context.ratio * 100).toFixed(2)}%` }} />
            </span>
            {context.tone !== "ok" && <Badge tone={BADGE_TONE[context.tone]} className="mt-1">{t(`ux.usage.tone.${context.tone}` as MessageKey)}</Badge>}
          </>
        ) : (
          <span>{t("ux.usage.contextUnknown")}</span>
        )}
      </dd>
    </div>
  );
}

/** The Duration figure's `dl` item. `running` is the Timeline fold's word for a request still in flight
 *  (`ux.usage.running`, learn-usage 04); the Evidence block never passes it. */
export function DurationFigure({ duration, running = false }: { duration: UsageView["duration"]; running?: boolean }) {
  const { t } = useT();
  return (
    <div data-testid={TESTID.agents.usageDuration} className="min-w-0">
      <dt className={META}>{t("ux.usage.duration")}</dt>
      <dd className={`m-0 ${VALUE}`}>
        {running ? <span>{t("ux.usage.running")}</span>
          : duration === null ? <span>{t("ux.evidence.unknown")}</span>
            : "open" in duration ? <span>{t("ux.usage.durationOpen")}</span> : <span>{duration.value}</span>}
      </dd>
    </div>
  );
}

function Figures({ view, usage }: { view: UsageView; usage: SubagentRunUsage | null }) {
  return (
    <dl data-testid={TESTID.agents.usageFigures} className="m-0 grid grid-cols-[repeat(auto-fit,minmax(96px,1fr))] gap-x-3 gap-y-2">
      <CostFigure cost={view.cost} />
      <ContextFigure context={view.context} usage={usage} />
      <DurationFigure duration={view.duration} />
    </dl>
  );
}

function Parts({ view }: { view: UsageView }) {
  const { t } = useT();
  const parts = view.parts ?? [];
  return (
    <ul data-testid={TESTID.agents.usageParts} className={`m-0 flex list-none flex-wrap gap-x-3 gap-y-0.5 p-0 ${META} tabular-nums`}>
      {parts.map((part) => (
        <li key={part.key} className="whitespace-nowrap">
          {t(`ux.usage.part.${part.key}` as MessageKey)}{DOT}
          <span className="text-(--aui-ink)">{part.value}</span>
          {part.share !== null && <>{DOT}<span>{part.share}</span></>}
        </li>
      ))}
      {view.reasoning !== null && <li className="whitespace-nowrap">{t("ux.usage.reasoning", { tokens: view.reasoning })}</li>}
      {view.cacheShare !== null && <li className="whitespace-nowrap">{t("ux.usage.cacheShare", { share: view.cacheShare })}</li>}
    </ul>
  );
}

export function UsageBlock({ usage }: { usage: SubagentRunUsage | null }) {
  const { t } = useT();
  const locale = useLang();
  const view = usageView(t, usage, Date.now(), locale);
  const state = view.state;
  const facts: string[] = [];
  if (view.facts.turns !== null) facts.push(t("ux.usage.turns", { n: view.facts.turns }));
  if (view.facts.toolCalls !== null) facts.push(t("ux.usage.toolCalls", { n: view.facts.toolCalls }));
  if (view.facts.toolErrors !== null && view.facts.toolErrors > 0) facts.push(t("ux.usage.toolErrors", { n: view.facts.toolErrors }));
  if (view.facts.compactions !== null && view.facts.compactions > 0) facts.push(t("ux.usage.compactions", { n: view.facts.compactions }));
  const why = state.kind === "unknown" ? t("ux.usage.state.unknown")
    : state.kind === "partial" && state.why === "running" ? t("ux.usage.state.partial.running")
      : state.kind === "partial" ? t("ux.usage.state.partial.turns", { missing: state.missing, turns: state.turns })
        : null;
  return (
    <section data-testid={TESTID.agents.usage} className="flex flex-col gap-1.5">
      <h4 className="m-0 text-(length:--aui-text-13) leading-4 font-semibold text-(--aui-ink)">{t("ux.usage.title")}</h4>
      {state.kind === "none" ? (
        <p className={`m-0 ${META}`}>{t("ux.evidence.noUsage")}</p>
      ) : (
        <>
          <Figures view={view} usage={usage} />
          {view.parts !== null && <Parts view={view} />}
          {facts.length > 0 && <p data-testid={TESTID.agents.usageFacts} className={`m-0 ${META} tabular-nums`}>{facts.join(DOT)}</p>}
          {why !== null && (
            <p data-testid={TESTID.agents.usageState} className={`m-0 ${META}`}>{why}</p>
          )}
          {view.freshness !== null && <Freshness observedAt={view.freshness.observedAt} />}
        </>
      )}
    </section>
  );
}
