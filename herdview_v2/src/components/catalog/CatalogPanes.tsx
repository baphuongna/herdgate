"use client";

/* Catalog list (left) and detail (right) columns. */
import { Badge } from "@tavrix/components/badge";
import { EmptyState } from "@tavrix/components/empty-state";
import { Loading, Skeleton } from "@tavrix/components/skeleton";
import type { ReactElement, RefObject } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { type CatalogItem, importPath, isUsed, itemKey, libraries } from "@/lib/catalog";
import { type MessageKey, useT } from "@/lib/i18n";
import { DocsPane } from "./DocsPane.tsx";
import { PreviewPane, SourcePane } from "./ItemPanes.tsx";
import { type ItemsState, VIEWS, type View, chip, useSectionLabel } from "./use-catalog.ts";

const MAX_ROWS = 400;
const SKELETON_ROWS = 5;
const SKELETON_HEIGHT = 44;
const SKELETON_RADIUS = 8;
type Library = (typeof libraries)[number];

interface ItemRowProps { readonly libraryId: string; readonly item: CatalogItem; readonly selected: string; readonly onSelect: (key: string) => void }

function ItemRow({ libraryId, item, selected, onSelect }: ItemRowProps): ReactElement {
  const { t } = useT();
  const sectionLabel = useSectionLabel();
  const key = `${item.section}/${item.id}`;
  return (
    <li>
      <button type="button" data-testid={TESTID.catalog.row} data-item={key} aria-current={key === selected} onClick={() => onSelect(key)}
        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm ${key === selected ? "border-accent bg-accent/10" : "border-line hover:bg-surface"}`}>
        <span className="min-w-0 truncate">{item.name}</span>
        <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
          {isUsed(libraryId, item) ? <Badge>{t("catalog.used")}</Badge> : null}
          {sectionLabel(item.section)}
        </span>
      </button>
    </li>
  );
}

interface ItemListProps {
  readonly libraryId: string;
  readonly itemsState: ItemsState;
  readonly shown: readonly CatalogItem[];
  readonly total: number;
  readonly selected: string;
  readonly onSelect: (key: string) => void;
}

export function ItemList({ libraryId, itemsState, shown, total, selected, onSelect }: ItemListProps): ReactElement {
  const { t } = useT();
  return (
    <section aria-label={t("catalog.listAria")} className="flex min-h-0 flex-col gap-2">
      <p data-testid={TESTID.catalog.count} className="text-xs text-muted">{t("catalog.count", { shown: shown.length, total })}</p>
      {itemsState.phase === "loading" && <Loading label={t("catalog.listAria")} className="flex flex-col gap-2">{Array.from({ length: SKELETON_ROWS }, (_, i) => <Skeleton key={i} height={SKELETON_HEIGHT} radius={SKELETON_RADIUS} />)}</Loading>}
      {itemsState.phase === "not-packaged" && <p className="text-sm text-muted">{t("catalog.sourceNotPackaged")}</p>}
      {itemsState.phase === "failed" && <p role="alert" className="text-sm text-danger">{itemsState.message}</p>}
      {itemsState.phase === "ready" && shown.length === 0 && <div data-testid={TESTID.catalog.empty}><EmptyState title={t("catalog.empty")} /></div>}
      {itemsState.phase === "ready" && shown.length > 0 && (
        <ul data-testid={TESTID.catalog.list} className="flex max-h-[50vh] min-h-0 flex-col gap-1 overflow-y-auto md:max-h-none">
          {shown.slice(0, MAX_ROWS).map((item) => <ItemRow key={itemKey(libraryId, item)} libraryId={libraryId} item={item} selected={selected} onSelect={onSelect} />)}
        </ul>
      )}
    </section>
  );
}

interface ItemViewProps { readonly libraryId: string; readonly library: Library; readonly item: CatalogItem; readonly view: View }

function ItemView({ libraryId, library, item, view }: ItemViewProps): ReactElement {
  if (view === "docs" && library.docs) return <DocsPane item={item} />;
  if (view === "source" || !library.livePreview) return <SourcePane libraryId={libraryId} item={item} />;
  return <PreviewPane key={itemKey(libraryId, item)} item={item} />;
}

interface ItemDetailProps extends ItemViewProps { readonly onView: (view: View) => void }

function ItemDetail({ libraryId, library, item, view, onView }: ItemDetailProps): ReactElement {
  const { t } = useT();
  const tabs = VIEWS.filter((name) => name !== "preview" || library.livePreview).filter((name) => name !== "docs" || library.docs);
  return (
    <>
      <div className="flex flex-col gap-1 border-b border-line p-4">
        <h2 className="text-lg font-semibold">{item.name}</h2>
        {item.description ? <p className="text-sm text-muted">{item.description}</p> : null}
        <p className="text-xs text-muted">{t("catalog.import")}: <code data-testid={TESTID.catalog.importPath}>{importPath(libraryId, item)}</code></p>
      </div>
      <div role="tablist" aria-label={t("catalog.tabs")} className="flex gap-2 border-b border-line px-4 py-2">
        {tabs.map((name) => (
          <button key={name} type="button" role="tab" data-testid={TESTID.catalog.tab} data-tab={name} aria-selected={view === name} onClick={() => onView(name)} className={chip(view === name)}>{t(`catalog.tab.${name}` as MessageKey)}</button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <ItemView libraryId={libraryId} library={library} item={item} view={view} />
      </div>
    </>
  );
}

interface DetailPaneProps extends ItemViewProps { readonly current: CatalogItem | undefined; readonly detail: RefObject<HTMLElement | null>; readonly onView: (view: View) => void }

export function DetailPane({ current, detail, ...rest }: Omit<DetailPaneProps, "item">): ReactElement {
  const { t } = useT();
  return (
    <section ref={detail} data-testid={TESTID.catalog.detail} className="flex min-h-0 min-w-0 flex-col rounded-lg border border-line">
      {current ? <ItemDetail item={current} {...rest} /> : <p className="p-4 text-sm text-muted">{t("catalog.pick")}</p>}
    </section>
  );
}
