"use client";

/*
 * The pane area (split out of `WorkbenchScreen.tsx`, markup unchanged): one terminal, or a split drawn from Herdr's own
 * layout rectangles with a divider on each split, or a plain list of the host's panes when none is open, or the empty
 * state. Panes are boxes in percent of the tab's cell grid, keyed by pane key so a layout change never remounts a terminal.
 */
import { Button } from "@tavrix/components/button";
import { EmptyState } from "@tavrix/components/empty-state";
import { useRef, useState, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { PaneToolHost } from "@/components/pane-tools/PaneToolHost";
import type { HostSession } from "@/lib/client/hosts";
import type { SessionState } from "@/lib/client/session";
import type { CenterTab } from "@/lib/client/workbench-dock";
import { useT } from "@/lib/i18n";
import type { TabLayoutView, Terminal } from "@/lib/model";
import { layoutDividers, previewSplitRect, type LayoutDivider, type SplitPreview } from "@/ui/workbench/s5";
import { SplitDivider } from "./SplitDivider";
import { TerminalView } from "./TerminalView.tsx";
import type { TerminalHandle } from "./use-terminal-mount";
import { paneBox } from "./workbench-model.ts";

export interface PaneAreaProps {
  session: HostSession;
  state: SessionState;
  layout: TabLayoutView | null;
  selected: Terminal | null;
  workspaceId: string | null;
  centerTab: CenterTab | null;
  onOpenFilesSidebar(): void;
  /** Reports the live flag and the focus handle of each pane up to the screen (key row gating, focus after a key). */
  onLive(key: string, live: boolean): void;
  onHandle(key: string, handle: TerminalHandle | null): void;
  onCommitRatio(divider: LayoutDivider, ratio: number): void;
}

/** One pane: the terminal in its box (absolute in a split, filling alone). A pointer down on it selects it. */
function Pane({ terminal, box, props }: { terminal: Terminal; box: Record<string, string> | undefined; props: PaneAreaProps }) {
  const { session, state } = props;
  const isSelected = terminal.key === state.selected;
  return (
    <div
      key={terminal.key}
      data-testid={TESTID.workbench.pane}
      data-key={terminal.key}
      data-backend={terminal.backend}
      data-selected={isSelected || undefined}
      className={`${box ? "absolute" : "relative h-full"} min-h-0 min-w-0 overflow-hidden ${isSelected && box ? "outline outline-1 -outline-offset-1 outline-(--aui-focus)" : ""}`}
      style={box}
      onPointerDownCapture={() => { if (!isSelected) session.select(terminal.key); }}
    >
      <TerminalView
        terminal={terminal}
        meta={state.metaByKey[terminal.key]}
        autoFocus={isSelected}
        onFocused={() => { if (!isSelected) session.select(terminal.key); }}
        onLive={(value) => props.onLive(terminal.key, value)}
        onHandle={(handle) => props.onHandle(terminal.key, handle)}
      />
    </div>
  );
}

function PaneList({ state, session }: { state: SessionState; session: HostSession }): ReactNode {
  return (
    <ul data-testid={TESTID.workbench.paneList} className="m-0 grid list-none gap-1 p-3">
      {state.terminals.map((terminal) => (
        <li key={terminal.key}>
          <Button type="button" variant="secondary" size="sm" data-testid={TESTID.workbench.paneListItem} data-key={terminal.key} onClick={() => session.select(terminal.key)}>
            {state.metaByKey[terminal.key]?.name ?? terminal.label}
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function PaneArea(props: PaneAreaProps) {
  const { t } = useT();
  const { state, session, layout, selected, workspaceId, centerTab, onOpenFilesSidebar } = props;
  const area = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<SplitPreview | null>(null);
  const dividers = layout ? layoutDividers(layout) : [];
  const panesOfLayout = layout
    ? layout.panes.flatMap((rect) => {
      const terminal = state.terminals.find((item) => item.backend === "tui" && item.id === rect.paneId);
      return terminal ? [{ terminal, rect }] : [];
    })
    : [];
  const offline = t(`status.${state.status === "connecting" || state.status === "reconnecting" ? state.status : "offline"}` as "status.offline");

  return (
    <div ref={area} data-testid={TESTID.workbench.area} className="relative min-h-0 flex-1">
      {centerTab && workspaceId && <PaneToolHost tab={centerTab} workspaceId={workspaceId} onOpenFilesSidebar={onOpenFilesSidebar} />}
      {layout && panesOfLayout.length > 1 ? (
        <>
          {panesOfLayout.map(({ terminal, rect }) => (
            <Pane key={terminal.key} terminal={terminal} box={paneBox(preview ? previewSplitRect(rect, preview) : rect, layout)} props={props} />
          ))}
          {dividers.map((divider) => (
            <SplitDivider
              key={divider.path.join(".") || "root"}
              divider={divider}
              layout={layout}
              area={area}
              label={t("pane.layout")}
              onPreview={setPreview}
              onCommit={props.onCommitRatio}
            />
          ))}
        </>
      ) : selected ? (
        <Pane key={selected.key} terminal={selected} box={undefined} props={props} />
      ) : state.terminals.length > 0 ? (
        <PaneList state={state} session={session} />
      ) : (
        <EmptyState title={t("status.noPane")} text={state.status === "online" ? t("pane.lane.unknown") : offline} />
      )}
    </div>
  );
}
