import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useHost, useSession } from "@/lib/client/hosts";
import { displayTitle, type TabLayoutView, type Terminal, type TerminalMeta } from "@/lib/model";
import type { Hello } from "@/lib/protocol";
import { TuiTerminalView } from "@/components/terminal/TuiTerminalView";
import { XtermView } from "@/components/terminal/XtermView";
import { BandToolbar, PaneToolbarBand } from "@/components/terminal/PaneToolbar";
import type { Drafts } from "@/components/terminal/shared";
import { SplitDividers } from "@/components/workbench-ops/SplitDividers";
import { previewSplitRect, type SplitPreview } from "@/components/workbench/s5";
import "@/styles/s5.css";

/**
 * Every pane of a Herdr tab, drawn at Herdr's own rectangle (`layouts[].panes`, in cells), the way
 * the TUI shows the tab. Desktop only: a phone keeps one pane per screen (Herdr's mobile UI does
 * the same). One reading toolbar serves the whole tab from a band above the panes: it is the focused
 * pane's own (its state lives in that pane, published to the band), so the panes are uniform bare
 * mirrors and the band acts on whichever pane has the focus. Moving the focus inside the tab changes
 * what the header and the band show and nothing else: the frame, the band's toolbar and every mirror
 * stay mounted, so nothing blinks in again. The focused pane wears an accent frame. A pointer on
 * another pane moves the focus. The split lines are `SplitDividers`: overlays that write
 * `layout.set_split_ratio`, so a divider never takes a row or a column from a pane.
 */
export function TabLayout({
  layout,
  focused,
  canAct,
  hello,
  drafts,
  metaByKey,
  onDrop,
}: {
  layout: TabLayoutView;
  focused: Terminal;
  canAct: boolean;
  hello: Hello | null;
  drafts: Drafts;
  metaByKey: Record<string, TerminalMeta>;
  onDrop(message: string): void;
}) {
  const session = useHost();
  const { terminals } = useSession();
  const native = hello?.scope === "act" && hello.backends.some((b) => b.backend === "tui" && b.online && b.nativeTerminal);
  // The band each pane publishes its toolbar to, and the panes' own box (the dividers measure
  // against it, not against the band).
  const [band] = useState(() => new PaneToolbarBand());
  const area = useRef<HTMLDivElement>(null);
  const [resize, setResize] = useState<{ geometry: string; value: SplitPreview } | null>(null);
  const geometry = useMemo(() => JSON.stringify([layout.width, layout.height, layout.panes.map(({ paneId, x, y, width, height }) => [paneId, x, y, width, height])]), [layout]);
  // A confirmed snapshot may arrive before the write promise settles. Don't apply the preview
  // twice, and don't map it onto stale coordinates if the layout changes elsewhere mid-drag.
  const preview = resize?.geometry === geometry ? resize.value : null;
  useLayoutEffect(() => { band.serve(focused.key); }, [band, focused.key]);
  const panes = useMemo(
    () => layout.panes.flatMap((rect) => {
      const terminal = terminals.find((item) => item.key === `tui:${rect.paneId}`);
      return terminal ? [{ rect, terminal }] : [];
    }),
    [layout, terminals],
  );
  const pct = (value: number, total: number) => `${total > 0 ? (value / total) * 100 : 0}%`;
  return (
    <div className="hv-tab-layout absolute inset-0 flex flex-col" data-testid="s5-tab-layout">
      <div className="hv-tab-band" data-testid="s5-tab-toolbar"><BandToolbar band={band} /></div>
      <div ref={area} className="relative min-h-0 flex-1" role="group" aria-label="Panes of this tab">
      {panes.map(({ rect, terminal }) => {
        const isFocused = terminal.key === focused.key;
        const meta = metaByKey[terminal.key];
        // Only the CSS box follows the pointer. The mirror uses Herdr's confirmed cell grid.
        const box = preview ? previewSplitRect(rect, preview) : rect;
        // A headless or unknown layout falls back to 120×40, as the single-pane frame does.
        const grid = rect.width > 1 && rect.height > 1 ? { cols: rect.width, rows: rect.height } : { cols: 120, rows: 40 };
        return (
          <div
            key={terminal.key}
            className="hv-tab-pane"
            data-testid="s5-tab-pane"
            data-pane={terminal.id}
            data-focused={isFocused || undefined}
            style={{
              left: pct(box.x, layout.width),
              top: pct(box.y, layout.height),
              width: pct(box.width, layout.width),
              height: pct(box.height, layout.height),
            }}
            onPointerDown={() => { if (!isFocused) session.select(terminal.key); }}
          >
            {/* The other panes name themselves under the pointer; the focused one is named by the header
             * and served by the band above. */}
            {!isFocused && (
              <span className="hv-tab-pane-name" aria-hidden="true">{displayTitle(terminal, meta)}</span>
            )}
            {native ? <XtermView terminal={terminal} meta={meta} canAct={canAct} autoFocus={isFocused} hello={hello}
              drafts={drafts} band={band} onFocused={() => session.select(terminal.key)} /> : <TuiTerminalView
              terminal={terminal}
              meta={meta}
              canAct={canAct}
              drafts={drafts}
              autoFocus={isFocused}
              compact={false}
              grid={grid}
              onDrop={onDrop}
              band={band}
              fit
              onFocused={() => session.select(terminal.key)}
            />}
          </div>
        );
      })}
      <SplitDividers layout={layout} holder={area} preview={preview}
        onPreview={(value) => setResize(value ? { geometry, value } : null)} />
      </div>
    </div>
  );
}
