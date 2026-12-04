import { useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from "react";
import { useHost, useSession } from "@/lib/client/hosts";
import type { TabLayoutView } from "@/lib/model";
import { previewSplitRect, layoutDividers, type LayoutDivider, type SplitPreview } from "@/components/workbench/s5";
import { opAvailable } from "@/components/workbench/availability";
import "@/styles/s5.css";

const pathKey = (path: readonly boolean[]) => path.map((side) => side ? "1" : "0").join("") || "root";
const clamp = (ratio: number) => Math.max(0.1, Math.min(0.9, ratio));

/** Pane boxes and their hit-only overlays move together locally; only the final ratio is sent. */
export function SplitDividers({ layout, holder, preview, onPreview }: {
  layout: TabLayoutView;
  holder: RefObject<HTMLElement | null>;
  preview: SplitPreview | null;
  onPreview(preview: SplitPreview | null): void;
}) {
  const session = useHost();
  const state = useSession();
  const enabled = opAvailable(state, "layout.split_ratio", session.canAct, "tui") === "ok";
  const cancelDrag = useRef<(() => void) | null>(null);
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dividers = useMemo(() => layoutDividers(layout), [layout]);
  useEffect(() => () => cancelDrag.current?.(), []);

  const write = async (value: SplitPreview) => {
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    setError(null);
    onPreview(value);
    try {
      await session.setSplitRatio(layout.tabId, value.divider.path, value.ratio);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      onPreview(null);
      saving.current = false;
      setPending(false);
    }
  };

  const begin = (event: PointerEvent<HTMLDivElement>, divider: LayoutDivider) => {
    if (!enabled || saving.current || cancelDrag.current || event.button !== 0) return;
    const bounds = holder.current?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return;
    event.preventDefault();
    const target = event.currentTarget;
    const id = event.pointerId;
    const horizontal = divider.direction === "right";
    const origin = horizontal ? event.clientX : event.clientY;
    const pixels = horizontal ? bounds.width * divider.area.width / layout.width : bounds.height * divider.area.height / layout.height;
    // Start at the actual pane edge, preserving where in the grab strip the pointer landed.
    const start = horizontal ? (divider.boundary - divider.area.x) / divider.area.width : (divider.boundary - divider.area.y) / divider.area.height;
    const delta = (e: globalThis.PointerEvent) => (horizontal ? e.clientX : e.clientY) - origin;
    const valueAt = (e: globalThis.PointerEvent) => ({ divider, ratio: clamp(start + delta(e) / pixels) });
    try { target.setPointerCapture(id); } catch { /* window listeners also handle a lost capture */ }
    const cleanup = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", cancel, true);
      window.removeEventListener("blur", abort);
      cancelDrag.current = null;
    };
    const abort = () => { cleanup(); onPreview(null); };
    const cancel = (e: globalThis.PointerEvent) => { if (e.pointerId === id) abort(); };
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerId === id) onPreview(Math.abs(delta(e)) >= 1 ? valueAt(e) : null);
    };
    const end = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== id) return;
      cleanup();
      // Don't write an old path if another client changed the tree during this drag.
      const current = session.state.layouts.find((item) => item.tabId === layout.tabId && item.workspaceId === layout.workspaceId);
      const sameLayout = current && current.width === layout.width && current.height === layout.height && !current.zoomed
        && current.panes.length === layout.panes.length && current.panes.every((pane, i) => {
          const old = layout.panes[i]!;
          return pane.paneId === old.paneId && pane.x === old.x && pane.y === old.y && pane.width === old.width && pane.height === old.height;
        }) && JSON.stringify(current.splits) === JSON.stringify(layout.splits);
      if (sameLayout && Math.abs(delta(e)) >= 2) void write(valueAt(e));
      else onPreview(null);
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", cancel, true);
    window.addEventListener("blur", abort);
    cancelDrag.current = abort;
  };

  if (!dividers.length && !error) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10" data-testid="s5-dividers">
      {error && <p role="alert" className="absolute bottom-1 left-1 m-0 rounded bg-(--aui-surface) px-2 py-1 text-[11px] text-(--aui-danger)">{error}</p>}
      {dividers.map((divider) => {
        const key = pathKey(divider.path);
        const vertical = divider.direction === "right";
        const active = preview !== null && key === pathKey(preview.divider.path);
        const ratio = active ? preview.ratio : divider.ratio;
        const line = vertical
          ? { x: divider.boundary, y: divider.area.y, width: 0, height: divider.area.height }
          : { x: divider.area.x, y: divider.boundary, width: divider.area.width, height: 0 };
        const box = preview ? previewSplitRect(line, preview) : line;
        const style = vertical
          ? { left: `${box.x / layout.width * 100}%`, top: `${box.y / layout.height * 100}%`, height: `${box.height / layout.height * 100}%` }
          : { top: `${box.y / layout.height * 100}%`, left: `${box.x / layout.width * 100}%`, width: `${box.width / layout.width * 100}%` };
        return (
          <div
            key={key}
            className={enabled ? "hv-s5-divider pointer-events-auto" : "hv-s5-divider"}
            data-direction={divider.direction}
            data-dragging={active || undefined}
            data-path={key}
            data-testid={`s5-divider-${key}`}
            style={style}
            role="separator"
            tabIndex={enabled ? 0 : -1}
            aria-orientation={vertical ? "vertical" : "horizontal"}
            aria-label={`Split ratio ${Math.round(ratio * 100)} percent`}
            aria-disabled={!enabled || pending || undefined}
            title={enabled ? "Drag, or use the arrow keys, to change the split ratio" : undefined}
            onPointerDown={(event) => begin(event, divider)}
            onKeyDown={(event) => {
              if (!enabled || saving.current || cancelDrag.current) return;
              const back = vertical ? "ArrowLeft" : "ArrowUp";
              const forward = vertical ? "ArrowRight" : "ArrowDown";
              if (event.key !== back && event.key !== forward) return;
              event.preventDefault();
              event.stopPropagation();
              const next = clamp(Math.round((divider.ratio + (event.key === back ? -0.05 : 0.05)) * 100) / 100);
              if (next !== divider.ratio) void write({ divider, ratio: next });
            }}
          >
            {active && <span className="hv-s5-divider-hint" style={vertical ? { left: 10, top: 2 } : { left: 2, top: 10 }}>{Math.round(ratio * 100)}%</span>}
          </div>
        );
      })}
    </div>
  );
}
