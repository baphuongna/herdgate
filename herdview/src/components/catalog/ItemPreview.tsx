import { Component, useEffect, useId, useState, type ReactNode, type Ref } from "react";
import { Badge } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { CodeBlock } from "@tavrix/components/code-block/index";
import "@tavrix/components/code-block/index.css";
import {
  errorMessage, hasCss, importPath, isUsed, loadTavrixPreview, loadVendorFileText,
  previewAvailability, resolveVendorSubpath, SOURCE_NOT_PACKAGED, type CatalogItem, type CatalogLibrary,
  type LoadedPreview, type PreviewAvailability,
} from "@/lib/catalog";
import type { DocRef } from "@/components/kit";

import { useT } from "@/lib/i18n";
import { ItemDocsPane } from "./ItemDocsPane";
import "./inspector.css";

type InspectorTab = "preview" | "source" | "css";
const WIDTHS = { Small: "480px", Medium: "768px", Large: "1120px", Full: "100%" } as const;
const face = "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-(--aui-radius) border border-(--aui-border-strong) bg-(--aui-surface) px-2.5 text-sm hover:bg-(--aui-subtle) focus-visible:outline-2 focus-visible:outline-(--aui-focus) md:min-h-9";
const control = `${face} aria-pressed:border-(--aui-focus)`;

type Load<T> = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; value: T };

function Failed({ title, message, retry }: { title: string; message: string; retry: () => void }) {
  return (
    <div className="grid gap-2 rounded-(--aui-radius) border border-(--aui-danger)/45 p-3" data-hv-preview="error">
      <p role="alert" className="text-sm text-(--aui-danger)"><strong>{title}:</strong> {message}</p>
      <button type="button" className={`${control} justify-self-start`} onClick={retry}>Retry</button>
    </div>
  );
}

class PreviewBoundary extends Component<{ children: ReactNode; retry: () => void }, { error: string | null }> {
  state = { error: null };
  static getDerivedStateFromError(error: unknown) { return { error: errorMessage(error) }; }
  render() {
    return this.state.error !== null
      ? <Failed title="Preview error" message={this.state.error} retry={this.props.retry} />
      : this.props.children;
  }
}

function StatusPanel({ title, text, kind }: { title: string; text?: string; kind: string }) {
  return (
    <div data-hv-preview={kind} role={kind === "loading" ? "status" : undefined} className="grid gap-2 rounded-(--aui-radius) border border-(--aui-border) bg-(--aui-surface) p-4">
      <p className="text-sm font-semibold">{title}</p>
      {text && <p className="text-sm text-(--aui-muted)">{text}</p>}
    </div>
  );
}

function LiveDemo({ availability, width, retry }: { availability: Extract<PreviewAvailability, { kind: "live" }>; width: string; retry: () => void }) {
  const [result, setResult] = useState<Load<LoadedPreview>>({ kind: "loading" });
  useEffect(() => {
    let current = true;
    void loadTavrixPreview(availability).then(
      (value) => { if (current) setResult({ kind: "ready", value }); },
      (error: unknown) => { if (current) setResult({ kind: "error", message: errorMessage(error) }); },
    );
    return () => { current = false; };
  }, [availability]);
  if (result.kind === "loading") return <StatusPanel title="Loading preview…" kind="loading" />;
  if (result.kind === "error") return <Failed title="Could not load preview" message={result.message} retry={retry} />;
  const { Component: Demo, exportName, cssWarning } = result.value;
  return (
    <PreviewBoundary retry={retry}>
      <div data-hv-preview="ok" className="mx-auto grid w-full min-w-0 gap-2" style={{ maxWidth: width }}>
        <div data-hv-demo className="min-h-56 min-w-0 overflow-x-auto rounded-(--aui-radius-lg) border border-(--aui-border) bg-(--aui-surface) p-4">
          <Demo />
        </div>
        <p className="text-xs text-(--aui-muted)">Rendering <code>{exportName}</code>{cssWarning ? ` · Stylesheet warning: ${cssWarning}` : ""}</p>
      </div>
    </PreviewBoundary>
  );
}

function languageOf(path: string | null): string {
  return path?.match(/\.(css|json|ts|js|jsx|tsx)$/)?.[1] ?? "tsx";
}

function SourcePane({ library, item, kind }: { library: CatalogLibrary; item: CatalogItem; kind: "source" | "css" }) {
  const { t } = useT();
  const path = kind === "css" ? item.stylePath : item.codePath;
  const resolved = resolveVendorSubpath(path);
  const [result, setResult] = useState<Load<string | null | typeof SOURCE_NOT_PACKAGED>>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    void loadVendorFileText(library.id, path).then(
      (value) => { if (current) setResult({ kind: "ready", value }); },
      (error: unknown) => { if (current) setResult({ kind: "error", message: errorMessage(error) }); },
    );
    return () => { current = false; };
  }, [library.id, path, attempt]);
  return (
    <div className="grid min-w-0 gap-3">
      {Boolean(item.dependencies?.length || item.registryDependencies?.length) && (
        <p className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-(--aui-muted)">Dependencies:</span>
          {item.dependencies?.map((dep) => <Badge key={dep} tone="info">{dep}</Badge>)}
          {item.registryDependencies?.map((dep) => <Badge key={`registry:${dep}`} tone="purple">{dep}</Badge>)}
        </p>
      )}
      {result.kind === "loading" ? <StatusPanel title="Loading file…" kind="loading" />
        : result.kind === "error" ? <Failed title="Could not load file" message={result.message} retry={() => { setResult({ kind: "loading" }); setAttempt((n) => n + 1); }} />
        : result.value === SOURCE_NOT_PACKAGED ? <StatusPanel kind="nosource" title={t("catalog.sourceNotPackaged")} />
        : !result.value?.trim() ? <StatusPanel kind="nosource" title={kind === "css" ? "No stylesheet in the vendor image" : "No source file in the vendor image"} />
        : <CodeBlock code={result.value} language={languageOf(resolved)} filename={`${library.dir}/${resolved}`} showLineNumbers maxHeight="68vh" />}
    </div>
  );
}

export function ItemPreview({ library, item, headingRef, backAction, onOpenUpstream, onOpenDoc }: {
  library: CatalogLibrary;
  item: CatalogItem;
  headingRef: Ref<HTMLHeadingElement>;
  backAction?: ReactNode;
  onOpenUpstream: () => void;
  /** Follows a link in the item's documentation to another item (an alternative, a related one). */
  onOpenDoc: (ref: DocRef) => void;
}) {
  const { t } = useT();
  const docsId = useId();
  const [tab, setTab] = useState<InspectorTab>(library.livePreview ? "preview" : "source");
  // The documentation is on from the start; turning it off gives the pane the whole width (a wide demo, long source).
  const [docs, setDocs] = useState(true);
  const [availability] = useState(() => library.livePreview ? previewAvailability(item) : null);
  const [size, setSize] = useState<keyof typeof WIDTHS>("Medium");
  const [attempt, setAttempt] = useState(0);
  const [copyStatus, setCopyStatus] = useState("");
  const options: { value: InspectorTab; label: string }[] = [
    ...(library.livePreview ? [{ value: "preview" as const, label: "Preview" }] : []),
    { value: "source", label: "Source" },
    ...(hasCss(item) ? [{ value: "css" as const, label: "CSS" }] : []),
  ];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(importPath(library.id, item));
      setCopyStatus("Path copied.");
    } catch {
      setCopyStatus("Could not copy the path.");
    }
  };
  return (
    <article className="min-w-0">
      <header className="sticky top-0 z-10 border-b border-(--aui-border) bg-(--hv-page) empty:hidden md:hidden">
        {backAction && <div className="px-3 py-1">{backAction}</div>}
      </header>
      <header className="grid gap-2 border-b border-(--aui-border) px-3 py-3">
        <h2 ref={headingRef} tabIndex={-1} className="text-base font-semibold wrap-anywhere focus-visible:outline-2 focus-visible:outline-(--aui-focus)">{item.name}</h2>
        <div className="flex flex-wrap items-center gap-1.5">
          <code className="text-xs wrap-anywhere text-(--aui-muted)">{item.id}</code>
          <Badge>{library.name}</Badge>
          <Badge>{item.section}</Badge>
          {isUsed(library.id, item) && <Badge tone="success" dot>in use</Badge>}
        </div>
        {item.description && <p className="text-sm text-(--aui-muted)">{item.description}</p>}
        {item.license && <p className="text-xs text-(--aui-muted)">{item.license}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {options.length > 1 && (
            <div role="group" aria-label="Inspector mode" className="flex flex-wrap gap-1">
              {options.map(({ value, label }) => (
                <button key={value} type="button" aria-pressed={tab === value} className={control} onClick={() => setTab(value)}>{label}</button>
              ))}
            </div>
          )}
          {library.docs && (
            <button type="button" aria-pressed={docs} aria-controls={docs ? docsId : undefined} className={`${face} hv-docs-toggle`}
              onClick={() => setDocs((on) => !on)}>{t("catalog.docs.title")}</button>
          )}
          {tab === "preview" && availability?.kind === "live" && (
            <select aria-label="Maximum preview width" value={size} className={control} onChange={(e) => setSize(e.target.value as keyof typeof WIDTHS)}>
              {Object.keys(WIDTHS).map((label) => <option key={label}>{label}</option>)}
            </select>
          )}
          <button type="button" className={control} title={importPath(library.id, item)} onClick={() => void copy()}>Copy path</button>
          {item.homepage && <a href={item.homepage} className={control} target="_blank" rel="noreferrer">Docs</a>}
          <button type="button" className={control} onClick={onOpenUpstream}>Upstream</button>
          {copyStatus && <span role="status" className="text-xs">{copyStatus}</span>}
        </div>
      </header>
      <div className="hv-inspector-frame p-3">
        <div className="hv-inspector" data-docs={library.docs && docs ? "on" : undefined}>
          <div className="min-w-0" data-hv-pane={tab}>
            {tab !== "preview" ? <SourcePane key={tab} library={library} item={item} kind={tab} />
              : availability?.kind === "live" ? <LiveDemo key={attempt} availability={availability} width={WIDTHS[size]} retry={() => setAttempt((n) => n + 1)} />
              : availability?.kind === "unavailable" ? <StatusPanel title="Live preview unavailable" text={`${availability.reason} Open Source to inspect the code.`} kind="unavailable" />
              : <StatusPanel title="No source file in the vendor image" text="This catalog entry is a placeholder without executable source." kind="nosource" />}
          </div>
          {library.docs && docs && (
            <aside id={docsId} className="min-w-0" aria-label={t("catalog.docs.title")}>
              <ItemDocsPane item={item} importPath={importPath(library.id, item)} onOpen={onOpenDoc} />
            </aside>
          )}
        </div>
      </div>
    </article>
  );
}
