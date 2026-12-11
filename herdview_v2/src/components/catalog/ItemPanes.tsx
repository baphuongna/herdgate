"use client";

/*
 * Catalog preview and source panes (ticket 10, jobs "preview an item live" and "read its source").
 * Borrowed: v1 ItemPreview's states (loading, ok, empty, error, none) and its two-frame "did it draw" check, as the
 * `data-preview` contract the render check reads. Kept: previewAvailability + loadTavrixPreview from lib/catalog.
 * Dropped: PreviewFixtures (v1 fed demo props to blocked items; every item now renders as is or states its reason).
 * Source comes from the /herdview/vendor route (containment-checked); a Gateway package without it says so.
 */
import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import {
  type CatalogItem, SOURCE_NOT_PACKAGED, errorMessage, loadTavrixPreview, loadVendorFileText, previewAvailability,
} from "@/lib/catalog";
import { useT } from "@/lib/i18n";

class Boundary extends Component<{ onError: (message: string) => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true }; }
  override componentDidCatch(error: unknown): void { this.props.onError(errorMessage(error)); }
  override render(): ReactNode { return this.state.failed ? null : this.props.children; }
}

type PreviewState =
  | { phase: "loading" } | { phase: "none" } | { phase: "unavailable"; reason: string }
  | { phase: "error"; message: string } | { phase: "ready"; Item: ComponentType };

export function PreviewPane({ item }: { item: CatalogItem }) {
  const { t } = useT();
  const [state, setState] = useState<PreviewState>({ phase: "loading" });
  const [drawn, setDrawn] = useState<"pending" | "ok" | "empty">("pending");
  const [crash, setCrash] = useState<string | null>(null);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setState({ phase: "loading" });
    setDrawn("pending");
    setCrash(null);
    const availability = previewAvailability(item);
    if (availability.kind === "no-source") { setState({ phase: "none" }); return; }
    if (availability.kind === "unavailable") { setState({ phase: "unavailable", reason: availability.reason }); return; }
    loadTavrixPreview(availability)
      .then(({ Component: Item }) => { if (!cancelled) setState({ phase: "ready", Item }); })
      .catch((error: unknown) => { if (!cancelled) setState({ phase: "error", message: errorMessage(error) }); });
    return () => { cancelled = true; };
  }, [item]);

  // Two frames after mount: effects and first paint have run, so an empty host means the item drew nothing.
  useEffect(() => {
    if (state.phase !== "ready") return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setDrawn(host.current && host.current.childElementCount > 0 ? "ok" : "empty"));
    });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [state]);

  const phase = state.phase === "ready" ? (crash !== null ? "error" : drawn === "pending" ? "loading" : drawn) : state.phase;
  const message = crash ?? (state.phase === "error" ? state.message : "");

  return (
    <section data-testid={TESTID.catalog.preview} data-preview={phase} className="p-4">
      {state.phase === "ready" && crash === null ? (
        <div ref={host} className="min-h-24 overflow-auto">
          <Boundary onError={setCrash}><state.Item /></Boundary>
        </div>
      ) : null}
      {phase === "loading" && state.phase !== "ready" ? <p className="text-sm text-muted">{t("catalog.preview.loading")}</p> : null}
      {phase === "none" ? <p className="text-sm text-muted">{t("catalog.preview.none")}</p> : null}
      {state.phase === "unavailable" ? <p className="text-sm text-muted">{t("catalog.preview.unavailable", { reason: state.reason })}</p> : null}
      {phase === "empty" ? <p className="text-sm text-warning">{t("catalog.preview.error", { message: "empty" })}</p> : null}
      {phase === "error" ? <p role="alert" className="break-words font-mono text-sm text-danger">{t("catalog.preview.error", { message })}</p> : null}
    </section>
  );
}

type SourceState =
  | { phase: "loading" } | { phase: "missing" } | { phase: "not-packaged" }
  | { phase: "failed"; message: string } | { phase: "ready"; text: string };

export function SourcePane({ libraryId, item }: { libraryId: string; item: CatalogItem }) {
  const { t } = useT();
  // v1's own pair: the code file and its stylesheet (a companion library has only the code path).
  const files = [item.codePath, item.stylePath].filter((name): name is string => Boolean(name));
  const firstFile = files[0];
  const [file, setFile] = useState(firstFile);
  const [state, setState] = useState<SourceState>({ phase: "loading" });

  useEffect(() => { setFile(firstFile); }, [item.section, item.id]);
  useEffect(() => {
    let cancelled = false;
    if (!file) { setState({ phase: "missing" }); return; }
    setState({ phase: "loading" });
    loadVendorFileText(libraryId, file)
      .then((text) => {
        if (cancelled) return;
        if (text === SOURCE_NOT_PACKAGED) setState({ phase: "not-packaged" });
        else setState(text === null ? { phase: "missing" } : { phase: "ready", text });
      })
      .catch((error: unknown) => { if (!cancelled) setState({ phase: "failed", message: errorMessage(error) }); });
    return () => { cancelled = true; };
  }, [libraryId, file]);

  return (
    <section data-testid={TESTID.catalog.source} data-state={state.phase} className="flex flex-col gap-3 p-4">
      {files.length > 1 && (
        <label className="flex items-center gap-2 text-sm text-muted">
          {t("catalog.source.file")}
          <select value={file} onChange={(event) => setFile(event.target.value)} className="rounded-md border border-line bg-surface px-2 py-1 text-sm">
            {files.map((name) => <option key={name} value={name}>{name.replace(/^\/?catalog\//, "")}</option>)}
          </select>
        </label>
      )}
      {state.phase === "loading" && <p className="text-sm text-muted">{t("catalog.source.loading")}</p>}
      {state.phase === "missing" && <p className="text-sm text-muted">{t("catalog.source.missing")}</p>}
      {state.phase === "not-packaged" && <p className="text-sm text-muted">{t("catalog.sourceNotPackaged")}</p>}
      {state.phase === "failed" && <p role="alert" className="text-sm text-danger">{t("catalog.source.failed", { message: state.message })}</p>}
      {state.phase === "ready" && <pre className="max-h-[60vh] overflow-auto rounded-lg border border-line p-3 text-xs"><code>{state.text}</code></pre>}
    </section>
  );
}
