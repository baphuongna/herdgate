"use client";

/*
 * Catalog docs pane (ticket 10). Reads one item's documentation (split per item by codegen, loaded by URL).
 * Borrowed: v1 ItemDocsPane's section order (when to use, usage, props, accessibility, keyboard). Kept: normalizeItemDoc
 * as the one parser. Dropped: v1's inspector.css (colours here are utilities over --aui-* tokens). T2: none.
 */
import { Loading, Skeleton } from "@tavrix/components/skeleton";
import { useEffect, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { type CatalogItem, errorMessage, loadItemDoc, normalizeItemDoc } from "@/lib/catalog";
import { useT } from "@/lib/i18n";
import type { ItemDocsData } from "@/ui/types";

type State = { phase: "loading" } | { phase: "none" } | { phase: "failed"; message: string } | { phase: "ready"; doc: ItemDocsData };

function List({ title, lines }: { title: string; lines: readonly string[] }) {
  if (lines.length === 0) return null;
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="list-disc pl-5 text-sm text-muted">
        {lines.map((line, i) => <li key={i}>{line}</li>)}
      </ul>
    </section>
  );
}

export function DocsPane({ item }: { item: Pick<CatalogItem, "section" | "id"> }) {
  const { t } = useT();
  const [state, setState] = useState<State>({ phase: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState({ phase: "loading" });
    loadItemDoc(item)
      .then((raw) => {
        if (cancelled) return;
        setState(raw ? { phase: "ready", doc: normalizeItemDoc(raw) } : { phase: "none" });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ phase: "failed", message: errorMessage(error) });
      });
    return () => { cancelled = true; };
  }, [item.section, item.id]);

  return (
    <div data-testid={TESTID.catalog.docs} data-state={state.phase} className="flex flex-col gap-4 p-4">
      {state.phase === "loading" && <Loading label={t("catalog.docs.title")}><Skeleton height={64} radius={8} /></Loading>}
      {state.phase === "none" && <p className="text-sm text-muted">{t("catalog.docs.none")}</p>}
      {state.phase === "failed" && <p role="alert" className="text-sm text-danger">{t("catalog.docs.loadFailed")} {state.message}</p>}
      {state.phase === "ready" && (
        <>
          <List title={t("catalog.docs.whenToUse")} lines={state.doc.whenToUse} />
          <List title={t("catalog.docs.whenNotToUse")} lines={state.doc.whenNotToUse.map((line) => line.text)} />
          {state.doc.usage && (
            <section className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold">{t("catalog.docs.usage")}</h3>
              <pre className="overflow-x-auto rounded-lg border border-line p-3 text-xs"><code>{state.doc.usage}</code></pre>
            </section>
          )}
          {state.doc.props.length > 0 && (
            <section className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold">{t("catalog.docs.props")}</h3>
              <ul className="flex flex-col gap-1 text-sm">
                {state.doc.props.map((prop) => (
                  <li key={prop.name}><code>{prop.name}</code>{prop.type ? <span className="text-muted">{`: ${prop.type}`}</span> : null} <span className="text-muted">{prop.description}</span></li>
                ))}
              </ul>
            </section>
          )}
          <List title={t("catalog.docs.accessibility")} lines={state.doc.accessibility} />
          <List title={t("catalog.docs.keyboard")} lines={state.doc.keyboard} />
          <List title={t("catalog.docs.requirements")} lines={state.doc.requirements} />
        </>
      )}
    </div>
  );
}
