"use client";

/* Catalog state: the route (?lib=&item=&view=), the library's items, and the shared view vocabulary. */
import { useEffect, useRef, useState, type RefObject } from "react";
import { type CatalogItem, SOURCE_NOT_PACKAGED, errorMessage, loadLibraryItems } from "@/lib/catalog";
import { type MessageKey, useT } from "@/lib/i18n";

export const SECTIONS = ["components", "screens", "illustrations", "blocks", "motion"] as const;
export const VIEWS = ["preview", "source", "docs"] as const;
export type View = (typeof VIEWS)[number];
const DEFAULT_LIBRARY = "tavrix";
const PHONE_QUERY = "(max-width: 767px)";

export type ItemsState =
  | { phase: "loading" } | { phase: "not-packaged" } | { phase: "failed"; message: string }
  | { phase: "ready"; items: readonly CatalogItem[] };

export const chip = (active: boolean): string =>
  `min-h-11 rounded-full border px-3 text-sm md:min-h-8 ${active ? "border-accent bg-accent/15 text-fg" : "border-line text-muted hover:text-fg"}`;

/** Label of a section chip or row: known sections are translated, library-specific ones print as they are. */
export function useSectionLabel(): (name: string) => string {
  const { t } = useT();
  return (name) => ((SECTIONS as readonly string[]).includes(name) || name === "all" ? t(`catalog.section.${name}` as MessageKey) : name);
}

function readQuery(): { lib: string; item: string; view: View } {
  const params = new URLSearchParams(window.location.search);
  const view = params.get("view");
  return {
    lib: params.get("lib") ?? DEFAULT_LIBRARY,
    item: params.get("item") ?? "",
    view: (VIEWS as readonly string[]).includes(view ?? "") ? (view as View) : "preview",
  };
}

export interface CatalogRoute {
  readonly libraryId: string;
  readonly setLibraryId: (id: string) => void;
  readonly selected: string;
  readonly setSelected: (key: string) => void;
  readonly view: View;
  readonly setView: (view: View) => void;
}

/** Library, item and view live in the query string so a link opens them; the first client render reads it. */
export function useCatalogRoute(): CatalogRoute {
  const [libraryId, setLibraryId] = useState(DEFAULT_LIBRARY);
  const [selected, setSelected] = useState("");
  const [view, setView] = useState<View>("preview");

  useEffect(() => {
    const initial = readQuery();
    setLibraryId(initial.lib);
    setSelected(initial.item);
    setView(initial.view);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (libraryId !== DEFAULT_LIBRARY) params.set("lib", libraryId);
    if (selected) { params.set("item", selected); params.set("view", view); }
    const search = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${search ? `?${search}` : ""}`);
  }, [libraryId, selected, view]);

  return { libraryId, setLibraryId, selected, setSelected, view, setView };
}

export function useLibraryItems(libraryId: string): ItemsState {
  const [itemsState, setItemsState] = useState<ItemsState>({ phase: "loading" });
  useEffect(() => {
    let cancelled = false;
    setItemsState({ phase: "loading" });
    loadLibraryItems(libraryId)
      .then((items) => { if (!cancelled) setItemsState(items === SOURCE_NOT_PACKAGED ? { phase: "not-packaged" } : { phase: "ready", items }); })
      .catch((error: unknown) => { if (!cancelled) setItemsState({ phase: "failed", message: errorMessage(error) }); });
    return () => { cancelled = true; };
  }, [libraryId]);
  return itemsState;
}

/** One column at phone width: the detail sits below the list, so picking an item brings it into view. */
export function useScrollDetailIntoView(selected: string, phase: ItemsState["phase"]): RefObject<HTMLElement | null> {
  const detail = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selected && window.matchMedia(PHONE_QUERY).matches) detail.current?.scrollIntoView({ block: "start" });
  }, [selected, phase]);
  return detail;
}
