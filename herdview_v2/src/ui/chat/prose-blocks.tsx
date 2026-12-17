"use client";

/*
 * An agent's prose drawn from the markdown model (learn-orca-paseo-3 ticket 01, after Paseo's markdown renderer):
 * headings at the chat's scale, quotes behind a 2 px rule, lists with the chat's hanging marker, tables in a box
 * that scrolls on its own, code fences in the tool row's `<pre>` look with a Copy control, file references as links
 * that open the Files tool at the line. Nothing here interprets HTML; a link the model did not call safe stays text.
 */
import { useState, type ReactNode } from "react";
import { fileLinkOf, splitFileLinks, type FileLink } from "@/lib/client/file-links";
import { parseInline, parseMarkdown, type InlineSpan, type MdBlock } from "@/lib/client/markdown-model";
import { useT } from "@/lib/i18n";
// the icon modules directly: `@/screens/app-shell`'s index pulls the shell's CSS, which the node tests cannot load
import { Copy01Icon } from "@/screens/app-shell/icons";
import { HugeiconsIcon } from "@/screens/app-shell/hugeicons";
import { TESTID } from "../../../scripts/testids.ts";

/** Opens a file of the pane's root in the Files tool, at a line and column when the writer named them. */
export type OpenFileAt = (rel: string, line: number | null, column: number | null) => void;

export interface ProseBlocksProps {
  readonly blocks: readonly MdBlock[];
  /** The pane's working directory: a file reference is resolved against it. */
  readonly root: string;
  readonly onOpenFile: OpenFileAt;
}

const MONO = "font-mono text-(length:--aui-text-12)";
const PRE_CLASS = "m-0 max-h-80 overflow-auto rounded-(--aui-radius-sm) bg-(--aui-subtle) p-2.5 whitespace-pre text-(length:--aui-text-12) text-(--aui-ink)";
const HEADING_CLASS: Readonly<Record<1 | 2 | 3 | 4 | 5 | 6, string>> = {
  1: "m-0 text-(length:--aui-text-15) font-semibold text-(--aui-ink)",
  2: "m-0 text-(length:--aui-text-15) font-semibold text-(--aui-ink)",
  3: "m-0 text-(length:--aui-text-13) font-semibold text-(--aui-ink)",
  4: "m-0 text-(length:--aui-text-13) font-medium text-(--aui-ink)",
  5: "m-0 text-(length:--aui-text-13) font-medium text-(--aui-ink)",
  6: "m-0 text-(length:--aui-text-13) font-medium text-(--aui-ink)",
};
/** A table longer than this is cut, and the rows below are counted in words. */
export const TABLE_ROWS_SHOWN = 12;

/** One file reference: an `<a>` whose href names the file and the line, handled here (never a navigation). */
export function FileRef({ link, onOpenFile }: { link: FileLink & { text: string }; onOpenFile: OpenFileAt }) {
  const { t } = useT();
  const title = link.line === null ? t("chat.fileLinkOpen", { file: link.rel }) : t("chat.fileLinkTitle", { file: link.rel, line: link.line });
  const line = link.line ?? "";
  return (
    <a
      href={link.line === null ? `#file=${encodeURIComponent(link.rel)}` : `#file=${encodeURIComponent(link.rel)}&line=${line}`}
      title={title}
      data-testid={TESTID.chat.fileLink}
      data-file={link.rel}
      data-line={line}
      className="underline decoration-(--aui-border) underline-offset-2 hover:decoration-(--aui-ink) focus-visible:outline-2 focus-visible:outline-(--aui-focus)"
      onClick={(event) => { event.preventDefault(); onOpenFile(link.rel, link.line, link.column); }}
    >
      {link.text}
    </a>
  );
}

/** The code of a fence, with Copy in the top trailing corner; the word changes to Copied for a moment after a copy. */
function CodeBlock({ code }: { code: string }) {
  const { t } = useT();
  const [state, setState] = useState<"copy" | "copied" | "failed">("copy");
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("copy"), 1600);
  };
  const word = state === "copied" ? t("chat.copied") : state === "failed" ? t("chat.copyFailed") : t("chat.copy");
  return (
    <div className="group/code relative">
      <pre className={`${PRE_CLASS} pr-20`}>{code}</pre>
      <button
        type="button"
        data-testid={TESTID.chat.copyBlock}
        aria-label={t("chat.copy")}
        onClick={() => void copy()}
        className="absolute top-2 right-2 inline-flex gap-1 items-center min-h-6 rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface) px-1.5 text-(length:--aui-text-11) text-(--aui-muted) hover:bg-(--aui-raise) hover:text-(--aui-ink) focus-visible:outline-2 focus-visible:outline-(--aui-focus)"
      >
        <HugeiconsIcon icon={Copy01Icon} size={12} />
        <span>{word}</span>
      </button>
    </div>
  );
}

/** The model's inline spans; a plain-text run is scanned for file references, a code span is one when it names a file. */
function Inline({ spans, root, onOpenFile }: { spans: readonly InlineSpan[]; root: string; onOpenFile: OpenFileAt }): ReactNode {
  const out: ReactNode[] = [];
  let key = 0;
  const ref = (link: FileLink & { text: string }) => <FileRef key={`f${key++}`} link={link} onOpenFile={onOpenFile} />;
  for (const span of spans) {
    switch (span.kind) {
      case "text":
        for (const part of splitFileLinks(span.text, root)) {
          out.push(part.kind === "link" ? ref(part) : part.text);
        }
        break;
      case "code": {
        const link = fileLinkOf(span.text, root);
        if (link) out.push(ref({ ...link, text: span.text }));
        else out.push(<code key={`c${key++}`} className={`rounded-(--aui-radius-sm) bg-(--aui-subtle) px-1 ${MONO}`}>{span.text}</code>);
        break;
      }
      case "strong": out.push(<strong key={`s${key++}`} className="font-semibold text-(--aui-ink)">{span.text}</strong>); break;
      case "em": out.push(<em key={`e${key++}`}>{span.text}</em>); break;
      case "strike": out.push(<del key={`d${key++}`}>{span.text}</del>); break;
      case "link": {
        // the model keeps only http(s), mailto and `#` hrefs; `#` ones are handled here like a file reference's
        const inner: ReactNode[] = [];
        const asFile = fileLinkOf(span.text, root);
        if (asFile) inner.push(ref({ ...asFile, text: span.text }));
        else inner.push(span.text);
        if (span.href.startsWith("#")) out.push(<a key={`l${key++}`} href={span.href} className="underline decoration-(--aui-border) underline-offset-2" onClick={(event) => event.preventDefault()}>{inner}</a>);
        else out.push(<a key={`l${key++}`} href={span.href} target="_blank" rel="noopener noreferrer" className="underline decoration-(--aui-border) underline-offset-2 hover:decoration-(--aui-ink)">{inner}</a>);
        break;
      }
    }
  }
  return out;
}

function ListBlock({ block, root, onOpenFile }: { block: Extract<MdBlock, { kind: "list" }>; root: string; onOpenFile: OpenFileAt }) {
  if (block.ordered) {
    return (
      <ol className="flex list-none flex-col gap-1 m-0 pl-1">
        {block.items.map((item, index) => (
          <li key={index} className="grid grid-cols-[auto_1fr] gap-x-2">
            <span className="select-none tabular-nums text-(--aui-muted)" aria-hidden="true">{index + 1}.</span>
            <span className="whitespace-pre-wrap break-words min-w-0"><Inline spans={item} root={root} onOpenFile={onOpenFile} /></span>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ul className="flex list-none flex-col gap-1 m-0 pl-3">
      {block.items.map((item, index) => (
        <li key={index} className="grid grid-cols-[auto_1fr] gap-x-2">
          <span className="select-none text-(--aui-muted)" aria-hidden="true">•</span>
          <span className="whitespace-pre-wrap break-words min-w-0"><Inline spans={item} root={root} onOpenFile={onOpenFile} /></span>
        </li>
      ))}
    </ul>
  );
}

/** The table in its own box: it scrolls sideways inside the column; below `TABLE_ROWS_SHOWN` rows the rest is counted. */
function TableBlock({ block, root, onOpenFile }: { block: Extract<MdBlock, { kind: "table" }>; root: string; onOpenFile: OpenFileAt }) {
  const { t } = useT();
  const shown = block.rows.slice(0, TABLE_ROWS_SHOWN);
  const hidden = block.rows.length - shown.length;
  const cell = "px-2 py-1 text-left align-top whitespace-nowrap";
  return (
    <div className="max-w-full overflow-x-auto rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface) text-(length:--aui-text-12)" data-testid="chat-table">
      <table className="m-0 border-collapse">
        <thead>
          <tr>{block.head.map((cell0, index) => <th key={index} className={`${cell} font-semibold text-(--aui-ink)`}><Inline spans={cell0} root={root} onOpenFile={onOpenFile} /></th>)}</tr>
        </thead>
        <tbody>
          {shown.map((row, index) => (
            <tr key={index} className="border-t border-(--aui-border)">{row.map((cell0, j) => <td key={j} className={cell}><Inline spans={cell0} root={root} onOpenFile={onOpenFile} /></td>)}</tr>
          ))}
        </tbody>
      </table>
      {hidden > 0 ? <p className="m-0 border-t border-(--aui-border) px-2 py-1 text-(length:--aui-text-11) text-(--aui-muted)">{t("chat.tableMore", { n: hidden })}</p> : null}
    </div>
  );
}

/** The blocks with one gap between them and none after the last. */
export function ProseBlocks({ blocks, root, onOpenFile }: ProseBlocksProps) {
  return (
    <div className="gap-2 flex min-w-0 flex-col">
      {blocks.map((block, index) => {
        const key = index;
        switch (block.kind) {
          case "heading": return <div key={key} role="heading" aria-level={block.level} className={HEADING_CLASS[block.level]}><Inline spans={block.spans} root={root} onOpenFile={onOpenFile} /></div>;
          case "code": return <CodeBlock key={key} code={block.code} />;
          case "hr": return <hr key={key} className="m-0 border-(--aui-border)" />;
          case "quote":
            return (
              <blockquote key={key} className="m-0 border-l-2 border-(--aui-border) pl-3 text-(--aui-text)">
                {block.lines.map((line, j) => <p key={j} className="whitespace-pre-wrap m-0 break-words"><Inline spans={line} root={root} onOpenFile={onOpenFile} /></p>)}
              </blockquote>
            );
          case "list": return <ListBlock key={key} block={block} root={root} onOpenFile={onOpenFile} />;
          case "table": return <TableBlock key={key} block={block} root={root} onOpenFile={onOpenFile} />;
          case "paragraph": {
            // the lines the writer broke are kept as breaks, each parsed on its own (the model's spans join them)
            const lines = block.lines ?? [block.spans.map((span) => span.text).join("")];
            return (
              <p key={key} className="break-words whitespace-pre-wrap m-0">
                {lines.map((line, j) => (
                  <span key={j}>
                    {j > 0 ? <br /> : null}
                    <Inline spans={block.lines ? parseInline(line) : block.spans} root={root} onOpenFile={onOpenFile} />
                  </span>
                ))}
              </p>
            );
          }
        }
      })}
    </div>
  );
}
/** The blocks from a text: the model's parse with the lines kept (the chat's paragraph rule). */
export function proseBlocksOf(text: string): MdBlock[] {
  return parseMarkdown(text, { keepLines: true });
}
