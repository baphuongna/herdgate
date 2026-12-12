"use client";

/*
 * Catalog: browse, preview, source, docs (ticket 10, 05-screens section 9).
 * Layout borrowed from v1's CatalogView (library picker, section chips, a list beside a detail pane) rebuilt on kit
 * and base parts: TextField, Badge, EmptyState, Skeleton; kit TabStrip is not used (three fixed views, plain tabs).
 * Kept: v1's filter (section, used-only, search) via filterCatalog; every library from catalogs.json.
 * Dropped: v1's inspector.css and ItemDocsPane markup; the base icon-button and combobox (04-base-ui: avoid).
 * D14: client-rendered; the item, library and view live in the query string (?lib=&item=&view=) so a link opens it.
 * State lives in `use-catalog.ts`; the chips in `CatalogFilters.tsx`; the list and detail columns in `CatalogPanes.tsx`.
 */
import { useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { PhoneDrawerButton, PhoneMoreMenu } from "@/components/shell/PhoneNavChrome";
import { useShellChrome } from "@/components/shell/shell-chrome";
import { type ScopeFilter, filterCatalog, libraries } from "@/lib/catalog";
import { useT } from "@/lib/i18n";
import { LibraryChips, SearchRow, SectionChips } from "./CatalogFilters.tsx";
import { DetailPane, ItemList } from "./CatalogPanes.tsx";
import { useCatalogRoute, useLibraryItems, useScrollDetailIntoView } from "./use-catalog.ts";

export function CatalogScreen() {
  const { t } = useT();
  const chrome = useShellChrome();
  const route = useCatalogRoute();
  const { libraryId, selected } = route;
  const [section, setSection] = useState("all");
  const [scope, setScope] = useState<ScopeFilter>("all");
  const [query, setQuery] = useState("");
  const itemsState = useLibraryItems(libraryId);
  const detail = useScrollDetailIntoView(selected, itemsState.phase);

  const items = itemsState.phase === "ready" ? itemsState.items : [];
  const shown = useMemo(() => filterCatalog(items, libraryId, section, scope, query), [items, libraryId, section, scope, query]);
  const library = libraries.find((entry) => entry.id === libraryId) ?? libraries[0]!;
  const sections = useMemo(() => ["all", ...new Set(items.map((item) => item.section))], [items]);

  const pickLibrary = (id: string): void => { route.setLibraryId(id); setSection("all"); setScope("all"); route.setSelected(""); };

  return (
    <main data-view="catalog" data-testid={TESTID.catalog.screen} className="flex min-h-0 flex-1 flex-col gap-3 p-4 md:p-6">
      {chrome.phone ? (
        <div className="-mx-4 -mt-4 flex h-11 shrink-0 items-center gap-1.5 border-b border-(--aui-border) px-1.5">
          <PhoneDrawerButton />
          <span className="min-w-0 flex-1 truncate text-(length:--aui-text-15) font-semibold text-(--aui-ink)">{t("view.catalog")}</span>
          <PhoneMoreMenu current="other" />
        </div>
      ) : null}
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-xl font-semibold">{t("view.catalog")}</h1>
        <p className="text-sm text-muted">{t(library.livePreview ? "catalog.browseHintLive" : "catalog.browseHintSource")}</p>
      </header>
      <LibraryChips libraryId={libraryId} onPick={pickLibrary} />
      <SearchRow showScope={library.id === "tavrix"} query={query} onQuery={setQuery} scope={scope} onScope={setScope} />
      <SectionChips items={items} sections={sections} section={section} onSection={setSection} />
      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[minmax(16rem,22rem)_1fr]">
        <ItemList libraryId={libraryId} itemsState={itemsState} shown={shown} total={items.length} selected={selected} onSelect={route.setSelected} />
        <DetailPane current={items.find((item) => `${item.section}/${item.id}` === selected)} detail={detail} libraryId={libraryId} library={library} view={route.view} onView={route.setView} />
      </div>
    </main>
  );
}
