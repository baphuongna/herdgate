import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { Dialog } from "@tavrix/components/dialog/index";
import "@tavrix/components/dialog/index.css";
import { Empty, type DocRef } from "@/components/kit";
import {
  TAVRIX_LIBRARY, SOURCE_NOT_PACKAGED, tavrixCatalog, errorMessage, filterCatalog, hasCss, hasDemo,
  isUsed, itemKey, libraries, loadLibraryItems, loadUpstreamMarkdown, preloadItemDocIndex, usedTavrixCount,
  type CatalogItem, type ScopeFilter,
} from "@/lib/catalog";
import { useT } from "@/lib/i18n";
import { ItemPreview } from "./ItemPreview";

const PAGE_SIZE = 32;
const desktop = () => window.matchMedia("(min-width: 768px)");
function subscribeDesktop(refresh: () => void) {
  const media = desktop();
  media.addEventListener("change", refresh);
  return () => media.removeEventListener("change", refresh);
}
const getDesktop = () => desktop().matches;
const field = "min-h-11 w-full min-w-0 rounded-(--aui-radius) border border-(--aui-border-strong) bg-(--aui-surface) px-2 text-sm focus-visible:outline-2 focus-visible:outline-(--aui-focus) md:min-h-9";
const action = "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-(--aui-radius) border border-(--aui-border-strong) px-2 text-sm focus-visible:outline-2 focus-visible:outline-(--aui-focus) hover:bg-(--aui-subtle) aria-disabled:cursor-default aria-disabled:text-(--aui-muted)";

type LibraryState =
  | { kind: "loading" | "not-packaged" }
  | { kind: "error"; message: string }
  | { kind: "ready"; items: readonly CatalogItem[] };
const EMPTY: readonly CatalogItem[] = [];

export function CatalogView() {
  const { t } = useT();
  const [libraryId, setLibraryId] = useState(TAVRIX_LIBRARY.id);
  const library = libraries.find(({ id }) => id === libraryId) ?? TAVRIX_LIBRARY;
  const [data, setData] = useState<LibraryState>({ kind: "ready", items: tavrixCatalog });
  const [attempt, setAttempt] = useState(0);
  const [section, setSection] = useState("all");
  const [scope, setScope] = useState<ScopeFilter>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [selection, setSelection] = useState<CatalogItem | null>(null);
  const [detail, setDetail] = useState(false);
  const [notice, setNotice] = useState<{ title: string; text: string } | null>(null);
  const noticeRequest = useRef(0);
  const wide = useSyncExternalStore(subscribeDesktop, getDesktop);
  const showDetail = !wide && detail && !!selection;
  const list = useRef<HTMLDivElement>(null);
  const filters = useRef<HTMLDivElement>(null);
  const inspector = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const listScroll = useRef(0);
  const pendingFocus = useRef<"detail" | "list" | "jump" | null>(null);
  const listId = useId();

  // The docs index (5 KB gz) once the view is up and the main thread is idle: the first item opened then costs one
  // round trip, not two. Only when nothing is running; a busy page opens it on demand, as before.
  useEffect(() => {
    if (typeof window.requestIdleCallback !== "function") return;
    const handle = window.requestIdleCallback(() => preloadItemDocIndex());
    return () => window.cancelIdleCallback(handle);
  }, []);

  useEffect(() => {
    if (libraryId === TAVRIX_LIBRARY.id) return;
    let current = true;
    void loadLibraryItems(libraryId).then(
      (items) => { if (current) setData(items === SOURCE_NOT_PACKAGED ? { kind: "not-packaged" } : { kind: "ready", items }); },
      (error: unknown) => { if (current) setData({ kind: "error", message: errorMessage(error) }); },
    );
    return () => { current = false; };
  }, [libraryId, attempt]);

  const rawItems = data.kind === "ready" ? data.items : EMPTY;
  const sections = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of rawItems) counts.set(item.section, (counts.get(item.section) ?? 0) + 1);
    return [...counts];
  }, [rawItems]);
  const items = useMemo(() => filterCatalog(rawItems, libraryId, section, scope, query), [rawItems, libraryId, section, scope, query]);
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const first = page * PAGE_SIZE;
  const shown = items.slice(first, first + PAGE_SIZE);
  const usedCount = usedTavrixCount();

  const changeLibrary = (id: string) => {
    setLibraryId(id);
    setData(id === TAVRIX_LIBRARY.id ? { kind: "ready", items: tavrixCatalog } : { kind: "loading" });
    setSection("all");
    setScope("all");
    setPage(0);
    setSelection(null);
    setDetail(false);
    opener.current = null;
  };
  const openUpstream = () => {
    const request = ++noticeRequest.current;
    const title = `${library.dir}/UPSTREAM.md`;
    setNotice({ title, text: "Loading upstream notice…" });
    void loadUpstreamMarkdown(libraryId).then(
      (text) => { if (noticeRequest.current === request) setNotice({ title, text: text === SOURCE_NOT_PACKAGED ? t("catalog.sourceNotPackaged") : text }); },
      (error: unknown) => { if (noticeRequest.current === request) setNotice({ title, text: `Could not load the notice: ${errorMessage(error)}` }); },
    );
  };
  const closeUpstream = () => { noticeRequest.current++; setNotice(null); };

  const pick = (item: CatalogItem, button: HTMLButtonElement) => {
    opener.current = button;
    if (list.current) listScroll.current = list.current.scrollTop;
    if (!wide) pendingFocus.current = "detail";
    if (inspector.current) inspector.current.scrollTop = 0;
    setSelection(item);
    setDetail(true);
  };
  const back = () => {
    pendingFocus.current = "list";
    setDetail(false);
  };
  // A link inside the open item's documentation (an alternative, a related item) opens that item, and the list shows
  // it: on its page when it is among the filtered items, otherwise the filters are cleared for it to be there.
  const openDocRef = ({ key }: DocRef) => {
    // The key is the documentation's own `section/id` (the same as the chunk's), not the list's library-prefixed one.
    const [part, slug] = key.split("/");
    const target = rawItems.find((item) => item.section === part && item.id === slug);
    if (!target) return;
    const among = items.includes(target);
    if (!among) { setQuery(""); setSection("all"); setScope("all"); }
    setPage(Math.floor((among ? items : rawItems).indexOf(target) / PAGE_SIZE));
    if (list.current) listScroll.current = list.current.scrollTop;
    if (inspector.current) inspector.current.scrollTop = 0;
    opener.current = null;
    pendingFocus.current = wide ? "jump" : "detail";
    setSelection(target);
    setDetail(true);
  };
  useLayoutEffect(() => {
    if (pendingFocus.current === "detail" && showDetail) heading.current?.focus({ preventScroll: true });
    if (pendingFocus.current === "list" && !showDetail) {
      if (list.current) list.current.scrollTop = listScroll.current;
      (opener.current?.isConnected ? opener.current : search.current)?.focus({ preventScroll: true });
    }
    if (pendingFocus.current === "jump") {
      // The inspector reads from the new item's name; the list brings its row into view (a new page, most likely).
      heading.current?.focus({ preventScroll: true });
      list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
    }
    pendingFocus.current = null;
  }, [showDetail, selection, page]);

  // Standard list of native buttons: Tab/Shift+Tab and Enter/Space work without a synthetic
  // listbox. Arrow/Home/End are a convenience within the current page and move actual focus.
  const onListKey = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const rows = [...event.currentTarget.querySelectorAll("button")];
    const index = rows.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    const next = event.key === "ArrowDown" ? index + 1 : event.key === "ArrowUp" ? index - 1
      : event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    rows[Math.max(0, Math.min(rows.length - 1, next))]?.focus();
  };
  const changePage = (next: number) => {
    if (next < 0 || next >= pages) return;
    setPage(next);
    if (list.current && filters.current) list.current.scrollTop = Math.min(list.current.scrollTop, filters.current.offsetHeight);
  };

  return (
    <section className="grid min-h-0 min-w-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] md:grid-cols-[clamp(16rem,30%,24rem)_minmax(0,1fr)]" aria-label="Catalog">
      <div hidden={showDetail} ref={list} className="min-h-0 min-w-0 overflow-auto scroll-pt-24 md:border-r md:border-(--aui-border)">
        <div ref={filters} className="grid gap-2 border-b border-(--aui-border) p-3">
          <label className="grid gap-1 text-xs text-(--aui-muted)">
            Vendored UI library
            <select value={libraryId} onChange={(e) => changeLibrary(e.target.value)} className={field}>
              {libraries.map((entry) => <option value={entry.id} key={entry.id}>{entry.name} ({entry.items})</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-(--aui-muted)">
            Search catalog items
            <input ref={search} type="search" className={field} value={query} placeholder="Name, id, or dependency…" onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            {sections.length > 1 && (
              <label className="grid min-w-0 gap-1 text-xs text-(--aui-muted)">
                Section
                <select value={section} onChange={(e) => { setSection(e.target.value); setPage(0); }} className={`${field} capitalize`}>
                  <option value="all">All sections</option>
                  {sections.map(([name, count]) => <option value={name} key={name}>{name[0]?.toUpperCase()}{name.slice(1)} ({count})</option>)}
                </select>
              </label>
            )}
            {library.livePreview && (
              <label className="grid min-w-0 gap-1 text-xs text-(--aui-muted)">
                Usage
                <select value={scope} onChange={(e) => { setScope(e.target.value as ScopeFilter); setPage(0); }} className={field}>
                  <option value="all">All items</option>
                  <option value="used">In use ({usedCount})</option>
                </select>
              </label>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-(--aui-muted)">
            <span>{library.license}</span>
            <button type="button" onClick={openUpstream} className={`${action} border-transparent underline`}>Upstream</button>
          </div>
        </div>
        {data.kind === "loading" && <p role="status" className="p-3">Loading {library.name} catalog…</p>}
        {data.kind === "not-packaged" && <p role="status" className="p-3">{t("catalog.sourceNotPackaged")}</p>}
        {data.kind === "error" && (
          <div className="grid justify-items-start gap-2 p-3 text-sm">
            <p role="alert">{data.message}</p>
            <button type="button" className={action} onClick={() => { search.current?.focus(); setData({ kind: "loading" }); setAttempt((n) => n + 1); }}>Retry catalog</button>
          </div>
        )}
        {data.kind === "ready" && (
          <>
            <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-(--hv-page) px-3 py-2">
              <p role="status" className="text-xs tabular-nums text-(--aui-muted)">
                {items.length ? `${items.length} of ${rawItems.length} items` : `No matching items (of ${rawItems.length})`}
                {pages > 1 && <><br />Page {page + 1} of {pages}</>}
              </p>
              {pages > 1 && (
                <nav aria-label="Catalog pages" className="flex gap-1">
                  <button type="button" aria-label="Previous page" aria-controls={listId} aria-disabled={page === 0} className={action} onClick={() => changePage(page - 1)}><ChevronLeft size={16} aria-hidden="true" /></button>
                  <button type="button" aria-label="Next page" aria-controls={listId} aria-disabled={page + 1 >= pages} className={action} onClick={() => changePage(page + 1)}><ChevronRight size={16} aria-hidden="true" /></button>
                </nav>
              )}
            </div>
            {items.length > 0 && (
              <ul id={listId} role="list" aria-label="Catalog items" onKeyDown={onListKey} className="grid gap-1 p-2 pt-0">
                {shown.map((item) => (
                  <li key={itemKey(libraryId, item)}>
                    <button
                      type="button"
                      aria-current={selection === item ? "true" : undefined}
                      onClick={(e) => pick(item, e.currentTarget)}
                      className="grid min-h-11 w-full min-w-0 cursor-pointer gap-1 rounded-(--aui-radius) border border-transparent px-2.5 py-1.5 text-left hover:bg-(--aui-subtle) focus-visible:outline-2 focus-visible:outline-(--aui-focus) aria-current:border-(--aui-border-strong) aria-current:bg-(--aui-subtle)"
                    >
                      <span className="text-sm font-medium wrap-anywhere">{item.name}</span>
                      <code className="text-xs wrap-anywhere text-(--aui-muted)">{item.id}</code>
                      <span className="flex flex-wrap items-center gap-1">
                        {section === "all" && <Badge>{item.section}</Badge>}
                        {hasDemo(libraryId, item) && <Badge tone="info">demo</Badge>}
                        {hasCss(item) && <Badge>css</Badge>}
                        {!!item.dependencies?.length && <Badge>{item.dependencies.length} deps</Badge>}
                        {isUsed(libraryId, item) && <Badge tone="success" dot>in use</Badge>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {(wide || showDetail) && (
        <div ref={inspector} className="flex min-h-0 min-w-0 flex-col overflow-auto [scrollbar-gutter:stable]">
          {selection ? (
            <ItemPreview key={itemKey(libraryId, selection)} library={library} item={selection} headingRef={heading} onOpenUpstream={openUpstream}
              onOpenDoc={openDocRef}
              backAction={showDetail && <button type="button" className={`${action} justify-self-start`} onClick={back}><ArrowLeft size={16} aria-hidden="true" /> Back to catalog</button>} />
          ) : (
            <div className="grid min-h-full content-center p-5" data-hv-preview="empty">
              <Empty art="nothing" message={t("catalog.browse", { name: library.name })} testId="catalog-empty"
                text={t(library.livePreview ? "catalog.browseHintLive" : "catalog.browseHintSource")} />
            </div>
          )}
        </div>
      )}
      <Dialog open={notice !== null} onOpenChange={(open) => { if (!open) closeUpstream(); }} title={notice?.title ?? "Upstream"}
        description="Provenance and license of the vendored library." width={720}
        footer={<button type="button" className={action} onClick={closeUpstream}>Close</button>}>
        <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap wrap-anywhere text-xs" tabIndex={0}>{notice?.text}</pre>
      </Dialog>
    </section>
  );
}
