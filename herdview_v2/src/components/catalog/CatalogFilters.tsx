"use client";

/* Catalog filters: library picker, search + scope, section chips (kit-free plain chips, see CatalogScreen). */
import { TextField } from "@tavrix/components/text-field";
import type { ReactElement } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { type CatalogItem, type ScopeFilter, libraries, usedTavrixCount } from "@/lib/catalog";
import { useT } from "@/lib/i18n";
import { chip, useSectionLabel } from "./use-catalog.ts";

interface LibraryChipsProps { readonly libraryId: string; readonly onPick: (id: string) => void }

export function LibraryChips({ libraryId, onPick }: LibraryChipsProps): ReactElement {
  const { t } = useT();
  return (
    <div role="group" aria-label={t("catalog.libraryAria")} data-testid={TESTID.catalog.library} className="flex flex-wrap gap-2">
      {libraries.map((entry) => (
        <button key={entry.id} type="button" aria-pressed={entry.id === libraryId} onClick={() => onPick(entry.id)} className={chip(entry.id === libraryId)}>
          {entry.name} <span className="text-muted">{entry.obtained}</span>
        </button>
      ))}
    </div>
  );
}

interface SearchRowProps {
  readonly showScope: boolean;
  readonly query: string;
  readonly onQuery: (query: string) => void;
  readonly scope: ScopeFilter;
  readonly onScope: (scope: ScopeFilter) => void;
}

export function SearchRow({ showScope, query, onQuery, scope, onScope }: SearchRowProps): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-48 flex-1">
        <TextField data-testid={TESTID.catalog.search} type="search" aria-label={t("catalog.search")} placeholder={t("catalog.search")} value={query} onChange={(event) => onQuery(event.target.value)} clearable onClear={() => onQuery("")} />
      </div>
      {showScope && (
        <div role="group" aria-label={t("catalog.scope.all")} data-testid={TESTID.catalog.scope} className="flex gap-2">
          <button type="button" aria-pressed={scope === "all"} onClick={() => onScope("all")} className={chip(scope === "all")}>{t("catalog.scope.all")}</button>
          <button type="button" aria-pressed={scope === "used"} onClick={() => onScope("used")} className={chip(scope === "used")}>{t("catalog.scope.used")} {usedTavrixCount()}</button>
        </div>
      )}
    </div>
  );
}

interface SectionChipsProps {
  readonly items: readonly CatalogItem[];
  readonly sections: readonly string[];
  readonly section: string;
  readonly onSection: (name: string) => void;
}

export function SectionChips({ items, sections, section, onSection }: SectionChipsProps): ReactElement {
  const { t } = useT();
  const sectionLabel = useSectionLabel();
  return (
    <div role="group" aria-label={t("catalog.sectionAria")} data-testid={TESTID.catalog.section} className="flex flex-wrap gap-2">
      {sections.map((name) => {
        const total = name === "all" ? items.length : items.filter((item) => item.section === name).length;
        return <button key={name} type="button" data-section={name} aria-pressed={name === section} onClick={() => onSection(name)} className={chip(name === section)}>{sectionLabel(name)} <span className="text-muted">{total}</span></button>;
      })}
    </div>
  );
}
