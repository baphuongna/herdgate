"use client";

/*
 * Catalog: browse, preview, source, docs (ticket 10, 05-screens section 9).
 * Layout borrowed from v1's CatalogView (library picker, section chips, a list beside a detail pane) rebuilt on kit
 * and base parts: TextField, Badge, EmptyState, Skeleton; kit TabStrip is not used (three fixed views, plain tabs).
 * Kept: v1's filter (section, used-only, search) via filterCatalog; every library from catalogs.json.
 * Dropped: v1's inspector.css and ItemDocsPane markup; the base icon-button and combobox (04-base-ui: avoid).
 * D14: client-rendered; the item, library and view live in the query string (?lib=&item=&view=) so a link opens it.
 */
import { Badge } from "@tavrix/components/badge";
import { EmptyState } from "@tavrix/components/empty-state";
import { Loading, Skeleton } from "@tavrix/components/skeleton";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useMemo, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import {
  type CatalogItem, type ScopeFilter, SOURCE_NOT_PACKAGED, errorMessage, filterCatalog, importPath, isUsed, itemKey,
  libraries, loadLibraryItems, usedTavrixCount,
} from "@/lib/catalog";
import { type MessageKey, useT } from "@/lib/i18n";
import { DocsPane } from "./DocsPane.tsx";
import { PreviewPane, SourcePane } from "./ItemPanes.tsx";

const SECTIONS = ["components", "screens", "illustrations", "blocks", "motion"] as const;
const VIEWS = ["preview", "source", "docs"] as const;
type View = (typeof VIEWS)[number];
const MAX_ROWS = 400;

type ItemsState =
  | { phase: "loading" } | { phase: "not-packaged" } | { phase: "failed"; message: string }
  | { phase: "ready"; items: readonly CatalogItem[] };

const chip = (active: boolean) =>
  `min-h-11 rounded-full border px-3 text-sm md:min-h-8 ${active ? "border-accent bg-accent/15 text-fg" : "border-line text-muted hover:text-fg"}`;

function readQuery(): { lib: string; item: string; view: View } {
  const params = new URLSearchParams(window.location.search);
  const view = params.get("view");
  return {
    lib: params.get("lib") ?? "tavrix",
    item: params.get("item") ?? "",
    view: (VIEWS as readonly string[]).includes(view ?? "") ? (view as View) : "preview",
  };
}

export function CatalogScreen() {
  const { t } = useT();
  const [libraryId, setLibraryId] = useState("tavrix");
  const [section, setSection] = useState("all");
  const [scope, setScope] = useState<ScopeFilter>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [view, setView] = useState<View>("preview");
  const [itemsState, setItemsState] = useState<ItemsState>({ phase: "loading" });
  const detail = useRef<HTMLElement>(null);

  useEffect(() => {
    const initial = readQuery();
    setLibraryId(initial.lib);
    setSelected(initial.item);
    setView(initial.view);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setItemsState({ phase: "loading" });
    loadLibraryItems(libraryId)
      .then((items) => { if (!cancelled) setItemsState(items === SOURCE_NOT_PACKAGED ? { phase: "not-packaged" } : { phase: "ready", items }); })
      .catch((error: unknown) => { if (!cancelled) setItemsState({ phase: "failed", message: errorMessage(error) }); });
    return () => { cancelled = true; };
  }, [libraryId]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (libraryId !== "tavrix") params.set("lib", libraryId);
    if (selected) { params.set("item", selected); params.set("view", view); }
    const search = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${search ? `?${search}` : ""}`);
  }, [libraryId, selected, view]);

  // One column at phone width: the detail sits below the list, so picking an item brings it into view.
  useEffect(() => {
    if (selected && window.matchMedia("(max-width: 767px)").matches) detail.current?.scrollIntoView({ block: "start" });
  }, [selected, itemsState.phase]);

  const items = itemsState.phase === "ready" ? itemsState.items : [];
  const shown = useMemo(() => filterCatalog(items, libraryId, section, scope, query), [items, libraryId, section, scope, query]);
  const library = libraries.find((entry) => entry.id === libraryId) ?? libraries[0]!;
  const current = items.find((item) => `${item.section}/${item.id}` === selected);
  const sections = useMemo(() => ["all", ...new Set(items.map((item) => item.section))], [items]);
  const sectionLabel = (name: string): string =>
    (SECTIONS as readonly string[]).includes(name) || name === "all" ? t(`catalog.section.${name}` as MessageKey) : name;

  const pickLibrary = (id: string) => { setLibraryId(id); setSection("all"); setScope("all"); setSelected(""); };

  return (
    <main data-view="catalog" data-testid={TESTID.catalog.screen} className="flex min-h-0 flex-1 flex-col gap-3 p-4 md:p-6">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-xl font-semibold">{t("view.catalog")}</h1>
        <p className="text-sm text-muted">{t(library.livePreview ? "catalog.browseHintLive" : "catalog.browseHintSource")}</p>
      </header>

      <div role="group" aria-label={t("catalog.libraryAria")} data-testid={TESTID.catalog.library} className="flex flex-wrap gap-2">
        {libraries.map((entry) => (
          <button key={entry.id} type="button" aria-pressed={entry.id === libraryId} onClick={() => pickLibrary(entry.id)} className={chip(entry.id === libraryId)}>
            {entry.name} <span className="text-muted">{entry.obtained}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-48 flex-1">
          <TextField data-testid={TESTID.catalog.search} type="search" aria-label={t("catalog.search")} placeholder={t("catalog.search")} value={query} onChange={(event) => setQuery(event.target.value)} clearable onClear={() => setQuery("")} />
        </div>
        {library.id === "tavrix" && (
          <div role="group" aria-label={t("catalog.scope.all")} data-testid={TESTID.catalog.scope} className="flex gap-2">
            <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")} className={chip(scope === "all")}>{t("catalog.scope.all")}</button>
            <button type="button" aria-pressed={scope === "used"} onClick={() => setScope("used")} className={chip(scope === "used")}>{t("catalog.scope.used")} {usedTavrixCount()}</button>
          </div>
        )}
      </div>

      <div role="group" aria-label={t("catalog.sectionAria")} data-testid={TESTID.catalog.section} className="flex flex-wrap gap-2">
        {sections.map((name) => {
          const total = name === "all" ? items.length : items.filter((item) => item.section === name).length;
          return <button key={name} type="button" data-section={name} aria-pressed={name === section} onClick={() => setSection(name)} className={chip(name === section)}>{sectionLabel(name)} <span className="text-muted">{total}</span></button>;
        })}
      </div>

      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[minmax(16rem,22rem)_1fr]">
        <section aria-label={t("catalog.listAria")} className="flex min-h-0 flex-col gap-2">
          <p data-testid={TESTID.catalog.count} className="text-xs text-muted">{t("catalog.count", { shown: shown.length, total: items.length })}</p>
          {itemsState.phase === "loading" && <Loading label={t("catalog.listAria")} className="flex flex-col gap-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} height={44} radius={8} />)}</Loading>}
          {itemsState.phase === "not-packaged" && <p className="text-sm text-muted">{t("catalog.sourceNotPackaged")}</p>}
          {itemsState.phase === "failed" && <p role="alert" className="text-sm text-danger">{itemsState.message}</p>}
          {itemsState.phase === "ready" && shown.length === 0 && <div data-testid={TESTID.catalog.empty}><EmptyState title={t("catalog.empty")} /></div>}
          {itemsState.phase === "ready" && shown.length > 0 && (
            <ul data-testid={TESTID.catalog.list} className="flex max-h-[50vh] min-h-0 flex-col gap-1 overflow-y-auto md:max-h-none">
              {shown.slice(0, MAX_ROWS).map((item) => {
                const key = `${item.section}/${item.id}`;
                return (
                  <li key={itemKey(libraryId, item)}>
                    <button type="button" data-testid={TESTID.catalog.row} data-item={key} aria-current={key === selected} onClick={() => setSelected(key)}
                      className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm ${key === selected ? "border-accent bg-accent/10" : "border-line hover:bg-surface"}`}>
                      <span className="min-w-0 truncate">{item.name}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                        {isUsed(libraryId, item) ? <Badge>{t("catalog.used")}</Badge> : null}
                        {sectionLabel(item.section)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section ref={detail} data-testid={TESTID.catalog.detail} className="flex min-h-0 min-w-0 flex-col rounded-lg border border-line">
          {!current ? <p className="p-4 text-sm text-muted">{t("catalog.pick")}</p> : (
            <>
              <div className="flex flex-col gap-1 border-b border-line p-4">
                <h2 className="text-lg font-semibold">{current.name}</h2>
                {current.description ? <p className="text-sm text-muted">{current.description}</p> : null}
                <p className="text-xs text-muted">{t("catalog.import")}: <code data-testid={TESTID.catalog.importPath}>{importPath(libraryId, current)}</code></p>
              </div>
              <div role="tablist" aria-label={t("catalog.tabs")} className="flex gap-2 border-b border-line px-4 py-2">
                {VIEWS.filter((name) => name !== "preview" || library.livePreview).filter((name) => name !== "docs" || library.docs).map((name) => (
                  <button key={name} type="button" role="tab" data-testid={TESTID.catalog.tab} data-tab={name} aria-selected={view === name} onClick={() => setView(name)} className={chip(view === name)}>{t(`catalog.tab.${name}` as MessageKey)}</button>
                ))}
              </div>
              <div className="min-h-0 flex-1 overflow-auto">
                {view === "docs" && library.docs ? <DocsPane item={current} />
                  : view === "source" || !library.livePreview ? <SourcePane libraryId={libraryId} item={current} />
                  : <PreviewPane key={itemKey(libraryId, current)} item={current} />}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
