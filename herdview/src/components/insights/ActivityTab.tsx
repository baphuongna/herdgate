/*
 * Insights › Activity: the backend events this page received, filtered to one day and paged, shown
 * as a ledger and as event cards; and the findings feed (restore errors, panes that need you,
 * notices). The events are the session's in-memory list: a reload starts it again.
 */
import { useMemo, useState } from "react";
import { DayField, EventCalls, EventLedger, Pager } from "@/components/kit/insights";
import { Empty, SectionHeader, WorthALook } from "@/components/kit";
import { pageOf, toLedgerRows, toToolCalls } from "@/lib/client/insights-map";
import { worthRows } from "@/lib/client/insights-worth";
import { useLoopStatus } from "@/lib/client/loop-status";
import { useT } from "@/lib/i18n";
import type { InsightsData, InsightsSource } from "./useInsights";
import type { InsightsActions } from "./InsightsView";
import { LoopStatus } from "./LoopStatus";

/** One host's development loop (D13): read-only, per host, because the plugin's state lives on that machine. */
function LoopCard({ source }: { source: InsightsSource }) {
  const reading = useLoopStatus(source.host);
  return <LoopStatus host={source.name} reading={reading} testId={`ins-loop-${source.seat}`} />;
}

const sameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function ActivityTab({ data, actions }: { data: InsightsData; actions: InsightsActions }) {
  const { t } = useT();
  const { state, now } = data;
  const [day, setDay] = useState<Date | null>(null);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const filtered = useMemo(() => {
    const newestFirst = [...state.events].sort((a, b) => b.at - a.at || b.id - a.id);
    return day ? newestFirst.filter((event) => sameDay(new Date(event.at), day)) : newestFirst;
  }, [state.events, day]);
  const paged = pageOf(filtered, page, size);
  // D05: herdr-core machines are judged only by a current inventory; an unconfirmed count proves nothing.
  const machinesKnown = state.inventory.hc === "current" || state.inventory.hc === "unavailable";
  const worth = worthRows({
    terminals: state.terminals,
    metaByKey: state.metaByKey,
    restoreErrors: state.restoreErrors,
    notices: state.notices,
    machines: state.machines,
    machinesKnown,
    where: data.where,
    now,
    tr: (key) => t(key),
  });

  return (
    <div className="hv-ins-grid">
      <div className="hv-ins-col hv-ins-col--wide">
        <section className="hv-ins-section" aria-label="Backend events">
          <SectionHeader as="h3" label="Backend events" count={filtered.length} />
          <div className="hv-ins-toolbar">
            <DayField label="Day" value={day} max={new Date(now)} onChange={(next) => {
              setDay(next);
              setPage(1);
            }} />
            {day && <button type="button" className="hv-ins-link" onClick={() => setDay(null)}>Show every day</button>}
          </div>
          {paged.rows.length === 0 ? (
            <Empty message={day ? "No events on that day" : "No events yet"} text="Events arrive while this page is open; a reload starts the list again." />
          ) : (
            <>
              <EventLedger rows={toLedgerRows(paged.rows, size)} now={now} />
              <EventCalls rows={toToolCalls(paged.rows)} />
            </>
          )}
          <Pager page={paged.page} total={filtered.length} pageSize={size} onPageChange={setPage} onPageSizeChange={(next) => {
            setSize(next);
            setPage(1);
          }} />
        </section>
      </div>
      <div className="hv-ins-col">
        {/* D13: the dev-loop plugin's state per connected host — only fields state.json really has. */}
        {data.sources.length > 0 && (
          <section className="hv-ins-section" aria-label={t("ux.learn.loops")} data-testid="ins-loops">
            <SectionHeader as="h3" label={t("ux.learn.loops")} count={data.sources.length} />
            {data.sources.map((source) => <LoopCard key={source.host.id} source={source} />)}
          </section>
        )}
        {/* One line per thing that needs a person, the catalog's own pattern for it
            (`screens/agent-usage/index.tsx:917`): a mark for the kind, the line, where, a badge and one
            action. A row about a pane opens it; a row about a machine or a notice opens nothing and so
            draws no button. */}
        <WorthALook
          rows={worth.map((row) => (row.paneKey === undefined ? row : {
            ...row,
            onOpen: () => actions.openPane(row.paneKey!),
            openLabel: t("kit.worth.openPane", { name: row.detail ?? row.line }),
          }))}
          title={t("kit.worth.title")}
          emptyMessage={t("kit.worth.empty")}
          emptyText={t("kit.worth.emptyWhy")}
          testId="ins-worth-activity"
        />
      </div>
    </div>
  );
}
