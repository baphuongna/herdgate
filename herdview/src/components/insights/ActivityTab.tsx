/*
 * Insights › Activity: the backend events this page received, filtered to one day and paged, shown
 * as a ledger and as event cards; and the findings feed (restore errors, panes that need you,
 * notices). The events are the session's in-memory list: a reload starts it again.
 */
import { useMemo, useState } from "react";
import { DayField, EventCalls, EventLedger, FindingsPanel, Pager } from "@/components/kit/insights";
import { Empty, SectionHeader } from "@/components/kit";
import { pageOf, toFindings, toLedgerRows, toToolCalls } from "@/lib/client/insights-map";
import type { InsightsData } from "./useInsights";
import type { InsightsActions } from "./InsightsView";

const sameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function ActivityTab({ data, actions }: { data: InsightsData; actions: InsightsActions }) {
  const { state, now } = data;
  const [day, setDay] = useState<Date | null>(null);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const filtered = useMemo(() => {
    const newestFirst = [...state.events].sort((a, b) => b.at - a.at || b.id - a.id);
    return day ? newestFirst.filter((event) => sameDay(new Date(event.at), day)) : newestFirst;
  }, [state.events, day]);
  const paged = pageOf(filtered, page, size);
  const findings = toFindings({ terminals: state.terminals, metaByKey: state.metaByKey, notices: state.notices, restoreErrors: state.restoreErrors, now });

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
        <section className="hv-ins-section" aria-label="Findings">
          <SectionHeader as="h3" label="Worth a look" count={findings.length} />
          {findings.length === 0
            ? <Empty message="Nothing to look at" text="No restore errors, no pane waiting and no notice." />
            : <FindingsPanel rows={findings} now={now} onOpen={actions.openPane} />}
        </section>
      </div>
    </div>
  );
}
