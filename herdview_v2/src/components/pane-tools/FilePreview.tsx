"use client";

/*
 * Non-code / rendered preview modes for a Workbench File tab:
 *   - Image viewer (`data:<mime>;base64,...`, CSP-safe under `img-src 'self' data:`) with zoom & download
 *   - Markdown preview (pure React AST from `markdown-model.ts`, zero `dangerouslySetInnerHTML`)
 *   - Binary inspector (MIME, byte size, 4 KiB hex+ASCII dump, download)
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { useMemo, useState, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { formatByteSize, hexDump } from "@/lib/client/files";
import { parseMarkdown, type InlineSpan, type MdBlock } from "@/lib/client/markdown-model";
import { baseNameOf } from "@/lib/client/workbench-dock";
import { useT } from "@/lib/i18n";

function renderSpans(spans: readonly InlineSpan[]): ReactNode {
  return spans.map((span, idx) => {
    switch (span.kind) {
      case "text": return <span key={idx}>{span.text}</span>;
      case "code": return <code key={idx} className="rounded-(--aui-radius-sm) bg-(--aui-surface) px-1 py-0.5 font-mono text-xs text-(--aui-ink)">{span.text}</code>;
      case "strong": return <strong key={idx} className="font-semibold text-(--aui-ink)">{span.text}</strong>;
      case "em": return <em key={idx}>{span.text}</em>;
      case "strike": return <del key={idx} className="text-(--aui-muted)">{span.text}</del>;
      case "link":
        return (
          <a key={idx} href={span.href} target="_blank" rel="noreferrer noopener" className="text-(--aui-blue) underline underline-offset-2">
            {span.text}
          </a>
        );
    }
  });
}

function renderBlock(block: MdBlock, idx: number): ReactNode {
  switch (block.kind) {
    case "heading": {
      const size = block.level === 1 ? "text-xl font-semibold border-b border-(--aui-border) pb-1.5" : block.level === 2 ? "text-lg font-semibold" : "text-sm font-semibold";
      return <div key={idx} role="heading" aria-level={block.level} className={`mt-4 mb-2 text-(--aui-ink) ${size}`}>{renderSpans(block.spans)}</div>;
    }
    case "code":
      return (
        <pre key={idx} className="my-2 overflow-auto rounded-(--aui-radius) border border-(--aui-border) bg-(--aui-side) p-3 font-mono text-xs leading-5 text-(--aui-ink)">
          <code>{block.code}</code>
        </pre>
      );
    case "hr":
      return <hr key={idx} className="my-4 border-(--aui-border)" />;
    case "quote":
      return (
        <blockquote key={idx} className="my-2 border-l-2 border-(--aui-border-strong) pl-3 text-(--aui-muted)">
          {block.lines.map((line, i) => <p key={i} className="my-1">{renderSpans(line)}</p>)}
        </blockquote>
      );
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      const cls = block.ordered ? "m-0 my-2 list-decimal space-y-1 pl-5" : "m-0 my-2 list-disc space-y-1 pl-5";
      return (
        <Tag key={idx} className={cls}>
          {block.items.map((item, i) => <li key={i}>{renderSpans(item)}</li>)}
        </Tag>
      );
    }
    case "table":
      return (
        <div key={idx} className="my-3 overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-(--aui-border) bg-(--aui-side)">
                {block.head.map((cell, c) => <th key={c} className="px-2.5 py-1.5 font-semibold text-(--aui-ink)">{renderSpans(cell)}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-(--aui-border)">
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => <td key={c} className="px-2.5 py-1.5">{renderSpans(cell)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "paragraph":
      return <p key={idx} className="my-2 leading-6">{renderSpans(block.spans)}</p>;
  }
}

export function MarkdownPreview({ text }: { readonly text: string }) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return (
    <article data-testid={TESTID.files.preview} className="min-h-0 flex-1 overflow-auto bg-(--aui-page) px-6 py-4 text-sm text-(--aui-text)">
      <div className="mx-auto max-w-3xl">{blocks.map(renderBlock)}</div>
    </article>
  );
}

const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3] as const;

export function ImagePreview({ file, mime, base64, size }: { readonly file: string; readonly mime: string; readonly base64: string; readonly size: number }) {
  const { t } = useT();
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const src = `data:${mime};base64,${base64}`;
  const name = baseNameOf(file);

  const stepZoom = (delta: 1 | -1) => {
    setZoom((cur) => {
      const value = cur === "fit" ? 1 : cur;
      const nextIdx = ZOOM_STEPS.findIndex((s) => (delta > 0 ? s > value : s >= value));
      if (delta > 0) return nextIdx >= 0 ? ZOOM_STEPS[nextIdx]! : ZOOM_STEPS[ZOOM_STEPS.length - 1]!;
      return nextIdx > 0 ? ZOOM_STEPS[nextIdx - 1]! : ZOOM_STEPS[0]!;
    });
  };

  return (
    <div data-testid={TESTID.files.preview} className="flex min-h-0 flex-1 flex-col bg-(--aui-page)">
      <div className="flex flex-wrap items-center gap-2 border-b border-(--aui-border) bg-(--aui-side) px-3 py-1.5 text-xs text-(--aui-muted)">
        <Badge>{mime}</Badge>
        <span>{formatByteSize(size)}</span>
        {dims ? <span className="tabular-nums">{dims.w} × {dims.h}</span> : null}
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" variant="ghost" aria-label={t("files.previewZoomOut")} onClick={() => stepZoom(-1)}>−</Button>
          <Button size="sm" variant="ghost" onClick={() => setZoom(zoom === "fit" ? 1 : "fit")}>
            {zoom === "fit" ? t("files.previewZoomFit") : `${Math.round(zoom * 100)}%`}
          </Button>
          <Button size="sm" variant="ghost" aria-label={t("files.previewZoomIn")} onClick={() => stepZoom(1)}>+</Button>
          <a
            href={src}
            download={name}
            data-testid={TESTID.files.previewDownload}
            className="inline-flex h-7 items-center rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface) px-2.5 text-xs font-medium text-(--aui-ink) hover:bg-(--aui-subtle)"
          >
            {t("files.previewDownload")}
          </a>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-(--aui-surface) p-6">
        <img
          src={src}
          alt={name}
          data-testid={TESTID.files.previewImage}
          onLoad={(e) => setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          style={zoom === "fit" ? undefined : { width: dims ? `${Math.round(dims.w * zoom)}px` : undefined, maxWidth: "none" }}
          className={zoom === "fit" ? "max-h-full max-w-full rounded-(--aui-radius-sm) border border-(--aui-border) object-contain" : "rounded-(--aui-radius-sm) border border-(--aui-border)"}
        />
      </div>
    </div>
  );
}

function decodeBase64Prefix(base64: string, maxBytes: number): Uint8Array {
  const chars = Math.min(base64.length, Math.ceil(maxBytes / 3) * 4);
  const raw = atob(base64.slice(0, chars));
  const out = new Uint8Array(Math.min(raw.length, maxBytes));
  for (let i = 0; i < out.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export function BinaryPreview({
  file,
  mime,
  base64,
  size,
  truncated,
  onDownloadFull,
  downloading,
}: {
  readonly file: string;
  readonly mime: string;
  readonly base64: string;
  readonly size: number;
  readonly truncated: boolean;
  readonly onDownloadFull?: () => void;
  readonly downloading?: boolean;
}) {
  const { t } = useT();
  const name = baseNameOf(file);
  const hex = useMemo(() => hexDump(decodeBase64Prefix(base64, 4096), 4096), [base64]);
  const shown = Math.min(size, 4096);

  return (
    <div data-testid={TESTID.files.preview} className="flex min-h-0 flex-1 flex-col bg-(--aui-page)">
      <div className="flex flex-wrap items-center gap-2 border-b border-(--aui-border) bg-(--aui-side) px-3 py-2 text-xs text-(--aui-muted)">
        <span className="font-medium text-(--aui-ink)">{t("files.previewBinaryTitle")}</span>
        <Badge>{mime}</Badge>
        <span>{formatByteSize(size)}</span>
        <div className="ml-auto">
          {truncated && onDownloadFull ? (
            <Button size="sm" variant="secondary" disabled={downloading} data-testid={TESTID.files.previewDownload} onClick={onDownloadFull}>
              {t("files.previewDownload")}
            </Button>
          ) : (
            <a
              href={`data:${mime};base64,${base64}`}
              download={name}
              data-testid={TESTID.files.previewDownload}
              className="inline-flex h-7 items-center rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface) px-2.5 text-xs font-medium text-(--aui-ink) hover:bg-(--aui-subtle)"
            >
              {t("files.previewDownload")}
            </a>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        <p className="mb-2 text-xs text-(--aui-muted)">{t("files.previewHexPrefix", { shown: formatByteSize(shown), total: formatByteSize(size) })}</p>
        {truncated ? <p className="mb-2 text-xs text-(--aui-muted)">{t("files.previewTruncated")}</p> : null}
        <pre className="m-0 overflow-auto rounded-(--aui-radius) border border-(--aui-border) bg-(--aui-side) p-3 font-mono text-xs leading-5 text-(--aui-text)">
          {hex}
        </pre>
      </div>
    </div>
  );
}
