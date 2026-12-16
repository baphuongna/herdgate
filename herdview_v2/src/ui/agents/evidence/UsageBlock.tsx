"use client";

/*
 * The Evidence fold's Usage block (learn-usage 02, 03-spec §4): the figures a person acts on first (Cost · Context ·
 * Duration — the nodes of ../usage/figures.tsx since usage-quota 04), the four token parts that explain the total,
 * one facts line, the state's why and the freshness node. Pure drawing — `usageView` (./usage-view.ts) decides every
 * word and number; this file lays them out and passes the app language as the numbers' locale. The clock lives in
 * one leaf (`Freshness`, ../usage/figures.tsx), so only the freshness span re-renders on the 30 s tick (U5).
 * Test: test/ui/usage-firefox.mjs.
 */
import { TESTID } from "../../../../scripts/testids.ts";
import type { SubagentRunUsage } from "@/lib/protocol/subagents";
import { useLang, useT, type MessageKey } from "@/lib/i18n";
import { Figures, Freshness } from "../../usage/figures.tsx";
import { usageView, type UsageView } from "./usage-view.ts";

const SIZE_META = "text-(length:--aui-text-12)";
const META = `${SIZE_META} leading-4 text-(--aui-muted)`;
/** The dot separator carries a no-break space before it so a `·` never starts a line on its own. */
const DOT = "\u00a0· ";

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
