/*
 * The Docs pane of the Catalog's inspector (2026-12-10, 01-learn.md §5): the vendor's documentation of the open item,
 * loaded one item at a time (loadItemDoc) and drawn by the kit's `ItemDocs`. Beside the preview on a wide inspector,
 * under it on a narrow one (inspector.css) — the same reading order either way. While the chunk is on its way the kit's
 * `Loading` holds the place; a chunk that failed gets the kit's `ErrorState` and "Read again", which asks for the file
 * under a new URL (a browser will not re-fetch a module whose import failed — see loadItemDoc).
 */
import { useEffect, useState } from "react";
import { Empty, ErrorState, Loading, ItemDocs, type DocRef, type ItemDocsData } from "@/components/kit";
import { errorMessage, loadItemDoc, normalizeItemDoc, type CatalogItem } from "@/lib/catalog";
import { useT } from "@/lib/i18n";

type DocState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; doc: ItemDocsData | null };

export function ItemDocsPane({ item, importPath, onOpen }: {
  item: CatalogItem;
  /** What a Herdview recipe imports (`@tavrix/<section>/<id>`): the note under the usage snippet names it. */
  importPath: string;
  /** Opens another item — an alternative under "when not to use", or a related one. */
  onOpen: (ref: DocRef) => void;
}) {
  const { t } = useT();
  const [state, setState] = useState<DocState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    void loadItemDoc(item, attempt).then(
      (raw) => { if (current) setState({ status: "ready", doc: raw == null ? null : normalizeItemDoc(raw) }); },
      (error: unknown) => { if (current) setState({ status: "error", message: errorMessage(error) }); },
    );
    return () => { current = false; };
  }, [item, attempt]);
  return (
    <div className="hv-docs-pane" data-hv-docs={state.status} data-testid="item-docs-pane">
      {state.status === "loading" && <Loading rows={12} testId="item-docs-loading" />}
      {state.status === "error" && (
        <ErrorState
          testId="item-docs-error"
          what={t("catalog.docs.loadFailed")}
          why={state.message}
          next={{ label: t("kit.docs.readAgain"), onSelect: () => setAttempt((n) => n + 1) }}
        />
      )}
      {state.status === "ready" && state.doc === null && <Empty message={t("catalog.docs.none")} testId="item-docs-none" />}
      {state.status === "ready" && state.doc !== null && <ItemDocs doc={state.doc} importPath={importPath} onOpen={onOpen} testId="item-docs" />}
    </div>
  );
}
