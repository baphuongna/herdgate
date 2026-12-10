/*
 * Kit recipe 22 — ViewSkeleton: what a lazy view's place shows while its chunk loads, drawn in the layout the
 * view itself has (2026-12-10 rebuild, W1; 01-learn.md §5). One shape per view — Agents: its toolbar, the filter
 * chips and three lanes; Machines: the head, the three cards and the roster table; Insights: the tab bar, the row of
 * numbers and a two-column body; Catalog: the list column and the detail — so the page keeps its shape and nothing
 * jumps when the view lands (the lesson of Tavrix's analytics/agents/crm screens: skeletons in the same grid as the
 * data; settings-layout: the wrapper carries the real layout's class).
 *
 * Free base: `skeleton` — `Loading` is role="status" + aria-busy and fades its shapes in 150 ms late, so a chunk
 * that lands at once never flashes (and reduced motion shows them at once); every shape is aria-hidden. The label
 * names the view for screen readers. No domain logic: the shell says which view is loading and what it is called.
 */
import { Loading as SkeletonLoading, Skeleton } from "@tavrix/components/skeleton/index";
import "@tavrix/components/skeleton/index.css";

/** The shell's views. The four lazy ones draw their own shape; the Workbench (never a chunk of its own) keeps the
 *  two-pane shape it had, for the moment a lazy piece inside it makes its Suspense fallback show. */
export type SkeletonView = "workspaces" | "agents" | "machines" | "insights" | "catalog";

export interface ViewSkeletonProps {
  view: SkeletonView;
  /** The view's own name in the shell's words (the header's label for it). */
  label: string;
  testId?: string;
}

const shape = { height: 12 } as const;

function Agents() {
  return (
    <>
      <div className="hv-vsk__bar">
        <Skeleton width={84} height={32} radius={999} />
        <Skeleton width="min(100%, 30rem)" height={32} />
        <Skeleton width={196} height={32} radius={999} />
      </div>
      <div className="hv-vsk__chips">
        <Skeleton width={172} height={24} radius={999} />
        <Skeleton width={150} height={24} radius={999} />
        <Skeleton width={136} height={24} radius={999} />
      </div>
      <div className="hv-vsk__lanes">
        {[2, 2, 0].map((cards, lane) => (
          <div className="hv-vsk__lane" key={lane}>
            <Skeleton width={96} {...shape} />
            {Array.from({ length: cards }, (_, card) => (
              <div className="hv-vsk__agent" key={card}>
                <Skeleton width={120} height={14} />
                <Skeleton width="86%" {...shape} />
                <Skeleton width="52%" {...shape} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

function Machines() {
  return (
    <div className="hv-vsk__narrow">
      <div className="hv-vsk__head">
        <div className="hv-vsk__stack">
          <Skeleton width={104} height={22} />
          <Skeleton width={260} {...shape} />
        </div>
        <Skeleton width={196} height={32} radius={999} />
      </div>
      <div className="hv-vsk__cards">
        {[0, 1, 2].map((card) => (
          <div className="hv-vsk__card" key={card}>
            <Skeleton width={40} height={20} />
            <Skeleton width={96} {...shape} />
            <Skeleton width={104} height={32} radius={999} />
          </div>
        ))}
      </div>
      <Skeleton width={320} {...shape} />
      <Skeleton width={150} height={32} radius={999} />
      <div className="hv-vsk__table">
        <div className="hv-vsk__tr hv-vsk__tr--head">
          <Skeleton width={72} height={10} />
          <Skeleton width={56} height={10} />
          <Skeleton width={48} height={10} />
        </div>
        {[0, 1, 2, 3].map((row) => (
          <div className="hv-vsk__tr" key={row}>
            <Skeleton width={148} height={14} />
            <Skeleton width={64} {...shape} />
            <Skeleton width={220} {...shape} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Insights() {
  return (
    <>
      <div className="hv-vsk__tabs">
        <Skeleton width={72} height={18} />
        {[56, 60, 52, 84, 44, 32].map((width, tab) => <Skeleton width={width} height={14} key={tab} />)}
      </div>
      <div className="hv-vsk__kpis">
        {[22, 36, 44, 40, 28, 58, 96].map((width, kpi) => (
          <div className="hv-vsk__kpi" key={kpi}>
            <Skeleton width={width} height={22} />
            <Skeleton width={Math.max(width, 56)} height={10} />
          </div>
        ))}
      </div>
      <div className="hv-vsk__two">
        <div className="hv-vsk__panel hv-vsk__panel--third">
          <Skeleton width={120} height={14} />
          <Skeleton line width="80%" />
          <Skeleton line width="64%" />
        </div>
        <div className="hv-vsk__panel">
          <Skeleton width={140} height={14} />
          <Skeleton width="60%" {...shape} />
          <Skeleton width="84%" {...shape} />
          <Skeleton width="48%" {...shape} />
        </div>
      </div>
    </>
  );
}

function Catalog() {
  return (
    <div className="hv-vsk__catalog">
      <div className="hv-vsk__list">
        <Skeleton width={140} height={12} />
        <Skeleton height={36} />
        <Skeleton width={112} height={12} />
        <Skeleton height={36} />
        <div className="hv-vsk__stack">
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <div className="hv-vsk__item" key={row}>
              <Skeleton width={[132, 104, 150, 88, 120, 96][row]!} height={14} />
              <Skeleton width={76} height={10} />
              <Skeleton width={168} height={18} radius={999} />
            </div>
          ))}
        </div>
      </div>
      <div className="hv-vsk__detail">
        <Skeleton width={168} height={18} />
        <Skeleton width="min(100%, 26rem)" {...shape} />
      </div>
    </div>
  );
}

function Workbench() {
  return (
    <div className="hv-vsk__workbench">
      <div className="hv-vsk__explorer">
        <Skeleton width={72} height={14} />
        <Skeleton width="56%" {...shape} />
        <Skeleton width="64%" {...shape} />
      </div>
      <div className="hv-vsk__pane">
        <Skeleton width={200} height={14} />
        <Skeleton width="min(100%, 30rem)" {...shape} />
        <Skeleton width="min(100%, 22rem)" {...shape} />
        <Skeleton width="min(100%, 26rem)" {...shape} />
      </div>
    </div>
  );
}

export function ViewSkeleton({ view, label, testId = "view-skeleton" }: ViewSkeletonProps) {
  return (
    <SkeletonLoading className="hv-vsk" data-view={view} label={label} data-testid={testId}>
      {view === "workspaces" ? <Workbench /> : view === "agents" ? <Agents /> : view === "machines" ? <Machines /> : view === "insights" ? <Insights /> : <Catalog />}
    </SkeletonLoading>
  );
}
