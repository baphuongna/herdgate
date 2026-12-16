"use client";

/*
 * The Usage fold of a worker's detail (learn-usage 05; ticket 05 Target 2, 03-spec §10): what the worker's requests
 * used, summed by the plugin (`agents.usage`, src/lib/protocol/subagents.ts:668-673) and laid out from the kit's
 * `model-usage` (herdview/vendor/tavrix/code/components/model-usage/index.tsx:26-64) — tokens, cost and requests per
 * model (decision (b): by model, no budget concept).
 *
 * Reads once on open — one `agents.usage` call through the adapter (./use-worker-usage.ts), no polling: the list
 * changes only when a request ends, which the detail already learns through its own `agents.report` read, and
 * reopening the fold asks again. The locale is the app language (`useLang`, tickets 01/02, U4).
 *
 * Every word and every figure comes from `usageAcross` (./usage-across.ts): the sum's Cost · Context are the Evidence
 * block's own `CostFigure` / `ContextFigure` (../evidence/UsageBlock.tsx:71, :89 — imported, never re-drawn), in
 * ticket 02's grammar; the `partial` and the `incomplete` note say why the sum is what it is (U2). A null figure is
 * the word "unknown" (`ux.usage.partUnknown`), never 0 (U2). Duration is not summed across requests (the header of
 * ./usage-across.ts says why), so no `DurationFigure` sits in the sum line.
 *
 * K4 note: `model-usage` is the kit item the fold is laid out from — `ModelChart` feeds it the rows (one company per
 * model, the measures every model measured, numbers through `usage-format.ts`). Its chart shows one measure at a time
 * and has no word for an unmeasured figure (the kit's `positive()` at index.tsx:103 reads a missing value as 0), so
 * each model's three figures are also drawn as the fold's own rows: a plain list in the block's grammar (its `dl`
 * grid, no box), which is where "unknown" can be said; `token-budget` is not used — herdgate has no per-run budget
 * (`contextLimit` is a context size, not a budget: kit-reference 04-components-f-w.md:445). Tokens only
 * (`--aui-ink`, `--aui-muted`, `--aui-border`). Test: test/ui/usage-across-firefox.mjs.
 */
import { Button } from "@tavrix/components/button";
import { ModelUsage, type UsageCompany, type UsageMetric, type UsageValues } from "@tavrix/components/model-usage";
import { TESTID } from "../../../../scripts/testids.ts";
import { formatCost, formatTokens } from "@/lib/client/usage-format";
import { useLang, useT, type MessageKey } from "@/lib/i18n";
import { ContextFigure, CostFigure } from "@/ui/agents/evidence/UsageBlock.tsx";
import { usageAcross, type UsageModelRow } from "./usage-across.ts";
import { useWorkerUsage } from "./use-worker-usage.ts";

const META = "text-(length:--aui-text-12) leading-4 text-(--aui-muted)";
const VALUE = "text-(length:--aui-text-12) leading-4 font-medium tabular-nums text-(--aui-ink)";
const HEADING = "m-0 text-(length:--aui-text-13) leading-4 font-semibold text-(--aui-ink)";
const ALERT = "text-xs flex flex-wrap items-center gap-2";
const SECTION = "min-w-0 flex flex-col gap-2";
const SUM = "min-w-0 flex flex-col gap-1.5";
const GRID = "m-0 grid grid-cols-[repeat(auto-fit,minmax(96px,1fr))] gap-x-3 gap-y-2";
const LIST = "m-0 list-none flex flex-col gap-1 p-0";
const ROW = "flex flex-wrap items-baseline gap-2 rounded-(--aui-radius-sm)";
const FRAME = "border border-(--aui-border) px-2 py-1";
const NAME = "font-mono text-(length:--aui-text-12) leading-4 font-medium text-(--aui-ink)";
const MEASURES: readonly UsageMetric[] = ["tokens", "cost", "requests"];

/** A count (requests) in the app language, no decimals — the kit's own `requests` measure, formatted like the rest. */
const countText = (locale: string, value: number): string => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);

/** The kit's `model-usage` wrapper: feeds the rows as one company per model (a bar each, the axis its name) and the
 *  measures every model measured — a measure some model did not measure is left out, never fed as 0 (U2). */
function ModelChart({ rows }: { rows: readonly UsageModelRow[] }) {
  const { t } = useT();
  const locale = useLang();
  const measured = (row: UsageModelRow, metric: UsageMetric): boolean =>
    metric === "tokens" ? row.tokens !== null : metric === "cost" ? row.cost !== null : true;
  const metrics = MEASURES.filter((metric) => rows.every((row) => measured(row, metric)));
  const companies: UsageCompany[] = rows.map((row) => {
    const name = row.id === "" ? t("ux.usage.partUnknown") : row.id;
    const id = row.id === "" ? "unknown" : row.id;
    const usage: UsageValues = { ...row.values };
    return { id, name, models: [{ id, name, usage }] };
  });
  return (
    <ModelUsage
      companies={companies}
      metrics={[...metrics]}
      defaultMetric={metrics[0]}
      title={t("ux.usage.across.models")}
      format={(value, metric) => (metric === "cost" ? formatCost(value, locale) : metric === "tokens" ? formatTokens(value, locale) : countText(locale, value))}
    />
  );
}

/** One model's row: its name and the three figures, "unknown" where a figure was not measured (U2). */
function ModelRow({ row }: { row: UsageModelRow }) {
  const { t } = useT();
  const locale = useLang();
  const unknown = t("ux.usage.partUnknown");
  const name = row.id === "" ? unknown : row.id;
  return (
    <li data-model={row.id} className={`${ROW} ${FRAME}`}>
      <span className={NAME}>{name}</span>
      <span className={META}>
        {t("ux.usage.across.tokens")}{" "}
        <span data-figure="tokens" className={VALUE}>{row.tokens ?? unknown}</span>
      </span>
      <span className={META}>
        {t("ux.usage.cost")}{" "}
        <span data-figure="cost" className={VALUE}>{row.cost === null ? unknown : row.cost.value}</span>
        {row.cost !== null && <span className={`ml-1 ${META}`}>{t(`ux.evidence.costBasis.${row.cost.basis}` as MessageKey)}</span>}
      </span>
      <span className={META}>
        {t("ux.usage.across.requests")}{" "}
        <span data-figure="requests" className={VALUE}>{countText(locale, row.requests)}</span>
      </span>
    </li>
  );
}

export function UsageFold({ workerId }: { workerId: string }) {
  const { t } = useT();
  const locale = useLang();
  const { load, reload } = useWorkerUsage(workerId);
  const across = load.phase === "ready" ? usageAcross(t, load.list, locale) : null;
  return (
    <section data-testid={TESTID.agents.usageFold} className={SECTION} data-worker={workerId}>
      <h4 className={HEADING}>{t("ux.usage.title")}</h4>
      {load.phase === "error" && (
        <div role="alert" className={`${ALERT} text-(--aui-danger)`}>
          <span>{t("ux.usage.across.readError")} ({load.message})</span>
          <Button size="sm" variant="secondary" onClick={reload}>{t("common.retry")}</Button>
        </div>
      )}
      {across !== null && across.state === "none" && (
        <p className={`m-0 ${META}`}>{t("ux.evidence.noUsage")}</p>
      )}
      {across !== null && across.state !== "none" && (
        <>
          <div data-testid={TESTID.agents.usageSum} className={SUM}>
            <dl className={GRID}>
              <CostFigure cost={across.sum.cost} />
              <ContextFigure context={across.sum.context} usage={across.sumUsage} />
            </dl>
            {across.partial !== null && <p className={`m-0 ${META}`}>{across.partial}</p>}
            {across.incomplete !== null && <p className={`m-0 ${META}`}>{across.incomplete}</p>}
          </div>
          {across.rows.length > 0 && (
            <div data-testid={TESTID.agents.usageModels} className={SECTION}>
              <ModelChart rows={across.rows} />
              <ul className={LIST}>
                {across.rows.map((row) => <ModelRow key={row.id} row={row} />)}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
