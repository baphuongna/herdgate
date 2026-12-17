"use client";

/*
 * Lazy-loaded CodeMirror 6 editor host (only dynamically imported by `FilesEditor.tsx`, adding 0 KB
 * to `/w`'s first-load JS). Uses `--aui-*` CSS tokens exclusively so dark/light themes switch live
 * without color literals.
 */
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { rust } from "@codemirror/lang-rust";
import { sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  HighlightStyle,
  indentOnInput,
  indentUnit as cmIndentUnit,
  StreamLanguage,
  syntaxHighlighting,
} from "@codemirror/language";
import { c, cpp } from "@codemirror/legacy-modes/mode/clike";
import { diff } from "@codemirror/legacy-modes/mode/diff";
import { dockerFile } from "@codemirror/legacy-modes/mode/dockerfile";
import { go } from "@codemirror/legacy-modes/mode/go";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import {
  findNext,
  findPrevious,
  highlightSelectionMatches,
  replaceAll,
  replaceNext,
  search,
  SearchQuery,
  setSearchQuery,
} from "@codemirror/search";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  rectangularSelection,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import type { EditorLangId } from "@/lib/client/editor-lang";
import { indentUnit } from "@/lib/client/files";

export interface CursorInfo {
  readonly line: number;
  readonly col: number;
  readonly selected: number;
}

export interface SearchStats {
  readonly current: number;
  readonly total: number;
  readonly invalidRegex: boolean;
}

export interface CodeEditorHandle {
  focus(): void;
  findNext(): void;
  findPrev(): void;
  replaceOne(): void;
  replaceAll(): void;
  setText(next: string): void;
}

export interface CodeMirrorEditorProps {
  readonly ref?: Ref<CodeEditorHandle>;
  readonly value: string;
  readonly langId: EditorLangId;
  readonly readOnly: boolean;
  readonly wordWrap: boolean;
  readonly ariaLabel: string;
  readonly jumpLine?: number;
  /** The column of the jump (1-based); without it the whole line is selected as before. */
  readonly jumpColumn?: number;
  readonly jumpSeq?: number;
  readonly findQuery: string;
  readonly replaceQuery: string;
  readonly caseSensitive: boolean;
  readonly useRegex: boolean;
  readonly onChange: (next: string) => void;
  readonly onCursor: (info: CursorInfo) => void;
  readonly onSearchStats: (stats: SearchStats) => void;
  readonly onSave: () => void;
  readonly onOpenFind: (withReplace: boolean) => void;
}

function languageExtension(langId: EditorLangId): Extension {
  switch (langId) {
    case "typescript": return javascript({ typescript: true });
    case "tsx": return javascript({ typescript: true, jsx: true });
    case "javascript": return javascript();
    case "jsx": return javascript({ jsx: true });
    case "json": return json();
    case "css": return css();
    case "html": return html();
    case "markdown": return markdown();
    case "rust": return rust();
    case "python": return python();
    case "yaml": return yaml();
    case "sql": return sql();
    case "shell": return StreamLanguage.define(shell);
    case "toml": return StreamLanguage.define(toml);
    case "go": return StreamLanguage.define(go);
    case "c": return StreamLanguage.define(c);
    case "cpp": return StreamLanguage.define(cpp);
    case "dockerfile": return StreamLanguage.define(dockerFile);
    case "diff": return StreamLanguage.define(diff);
    default: return [];
  }
}

const editorTheme = EditorView.theme({
  "&": {
    height: "100%",
    backgroundColor: "var(--aui-page)",
    color: "var(--aui-ink)",
    fontSize: "var(--aui-text-13)",
    fontFamily: "var(--aui-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace)",
  },
  ".cm-scroller": {
    overflow: "auto",
    lineHeight: "1.55",
    fontFamily: "inherit",
  },
  ".cm-content": {
    caretColor: "var(--aui-ink)",
    padding: "8px 0 32px 0",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "var(--aui-ink)",
  },
  "&.cm-focused": {
    outline: "none",
  },
  ".cm-gutters": {
    backgroundColor: "var(--aui-side)",
    color: "var(--aui-muted)",
    borderRight: "1px solid var(--aui-border)",
    userSelect: "none",
  },
  ".cm-activeLine": {
    backgroundColor: "var(--aui-subtle)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "var(--aui-subtle)",
    color: "var(--aui-ink)",
  },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": {
    backgroundColor: "var(--aui-info-soft)",
  },
  ".cm-selectionMatch": {
    backgroundColor: "var(--aui-subtle)",
    outline: "1px solid var(--aui-border-strong)",
  },
  ".cm-searchMatch": {
    backgroundColor: "var(--aui-warning-soft)",
    outline: "1px solid var(--aui-warning)",
  },
  ".cm-searchMatch.cm-searchMatch-selected": {
    backgroundColor: "var(--aui-info-soft)",
    outline: "1px solid var(--aui-focus)",
  },
  ".cm-matchingBracket, .cm-nonmatchingBracket": {
    backgroundColor: "var(--aui-subtle)",
    outline: "1px solid var(--aui-border-strong)",
  },
  ".cm-foldPlaceholder": {
    backgroundColor: "var(--aui-surface)",
    border: "1px solid var(--aui-border)",
    color: "var(--aui-muted)",
    padding: "0 4px",
    borderRadius: "var(--aui-radius-sm)",
  },
});

const tokenHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier, tags.controlKeyword, tags.moduleKeyword, tags.operatorKeyword], color: "var(--aui-purple)" },
  { tag: [tags.string, tags.special(tags.string), tags.regexp], color: "var(--aui-green)" },
  { tag: [tags.number, tags.bool, tags.null, tags.atom, tags.self], color: "var(--aui-orange)" },
  { tag: [tags.comment, tags.lineComment, tags.blockComment, tags.docComment], color: "var(--aui-muted)", fontStyle: "italic" },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.definition(tags.variableName)], color: "var(--aui-blue)" },
  { tag: [tags.typeName, tags.className, tags.namespace, tags.tagName], color: "var(--aui-cyan)" },
  { tag: [tags.propertyName, tags.attributeName], color: "var(--aui-teal)" },
  { tag: [tags.operator, tags.punctuation, tags.bracket], color: "var(--aui-text)" },
  { tag: [tags.heading], color: "var(--aui-ink)", fontWeight: "600" },
  { tag: [tags.emphasis], fontStyle: "italic" },
  { tag: [tags.strong], fontWeight: "600" },
  { tag: [tags.link, tags.url], color: "var(--aui-blue)", textDecoration: "underline" },
  { tag: [tags.deleted, tags.invalid], color: "var(--aui-danger)" },
  { tag: [tags.inserted], color: "var(--aui-success)" },
  { tag: [tags.changed], color: "var(--aui-warning)" },
]);

const MAX_COUNTED_MATCHES = 2_000;

function computeSearchStats(view: EditorView, query: SearchQuery): SearchStats {
  if (!query.search) return { current: 0, total: 0, invalidRegex: false };
  if (!query.valid) return { current: 0, total: 0, invalidRegex: true };
  let total = 0;
  let current = 0;
  const selFrom = view.state.selection.main.from;
  const selTo = view.state.selection.main.to;
  const cursor = query.getCursor(view.state.doc);
  while (total < MAX_COUNTED_MATCHES) {
    const next = cursor.next();
    if (next.done) break;
    total += 1;
    if (next.value.from === selFrom && next.value.to === selTo) {
      current = total;
    } else if (current === 0 && next.value.from >= selFrom) {
      current = total;
    }
  }
  return { current: current === 0 && total > 0 ? 1 : current, total, invalidRegex: false };
}

function cursorOf(state: EditorState): CursorInfo {
  const main = state.selection.main;
  const line = state.doc.lineAt(main.head);
  return { line: line.number, col: main.head - line.from + 1, selected: Math.abs(main.to - main.from) };
}

export default function CodeMirrorEditor({
  ref,
  value,
  langId,
  readOnly,
  wordWrap,
  ariaLabel,
  jumpLine,
  jumpColumn,
  jumpSeq,
  findQuery,
  replaceQuery,
  caseSensitive,
  useRegex,
  onChange,
  onCursor,
  onSearchStats,
  onSave,
  onOpenFind,
}: CodeMirrorEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langComp = useRef(new Compartment());
  const readOnlyComp = useRef(new Compartment());
  const wrapComp = useRef(new Compartment());
  const indentComp = useRef(new Compartment());
  const ariaComp = useRef(new Compartment());
  const syncing = useRef(false);

  const cbRef = useRef({ onChange, onCursor, onSearchStats, onSave, onOpenFind });
  cbRef.current = { onChange, onCursor, onSearchStats, onSave, onOpenFind };
  const queryRef = useRef<SearchQuery>(new SearchQuery({ search: "" }));

  const refreshStats = (view: EditorView) => {
    cbRef.current.onSearchStats(computeSearchStats(view, queryRef.current));
  };

  useImperativeHandle(ref, () => ({
    focus: () => viewRef.current?.focus(),
    findNext: () => {
      const view = viewRef.current;
      if (!view) return;
      findNext(view);
      refreshStats(view);
    },
    findPrev: () => {
      const view = viewRef.current;
      if (!view) return;
      findPrevious(view);
      refreshStats(view);
    },
    replaceOne: () => {
      const view = viewRef.current;
      if (!view) return;
      replaceNext(view);
      refreshStats(view);
    },
    replaceAll: () => {
      const view = viewRef.current;
      if (!view) return;
      replaceAll(view);
      refreshStats(view);
    },
    setText: (next: string) => {
      const view = viewRef.current;
      if (!view) return;
      const cur = view.state.doc.toString();
      if (cur === next) return;
      view.dispatch({ changes: { from: 0, to: cur.length, insert: next } });
    },
  }));

  useEffect(() => {
    const parent = hostRef.current;
    if (!parent) return;

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        foldGutter(),
        drawSelection(),
        rectangularSelection(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        highlightSelectionMatches(),
        search(),
        syntaxHighlighting(tokenHighlight),
        editorTheme,
        langComp.current.of(languageExtension(langId)),
        readOnlyComp.current.of([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
        wrapComp.current.of(wordWrap ? EditorView.lineWrapping : []),
        indentComp.current.of(cmIndentUnit.of(indentUnit(value))),
        ariaComp.current.of(EditorView.contentAttributes.of({ "aria-label": ariaLabel, spellcheck: "false" })),
        keymap.of([
          { key: "Mod-s", run: () => { cbRef.current.onSave(); return true; } },
          { key: "Mod-f", run: () => { cbRef.current.onOpenFind(false); return true; } },
          { key: "Mod-h", run: () => { cbRef.current.onOpenFind(true); return true; } },
          indentWithTab,
          ...closeBracketsKeymap,
          ...foldKeymap,
          ...historyKeymap,
          ...defaultKeymap,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !syncing.current) {
            cbRef.current.onChange(update.state.doc.toString());
          }
          if (update.docChanged || update.selectionSet) {
            cbRef.current.onCursor(cursorOf(update.state));
            if (queryRef.current.search) refreshStats(update.view);
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;
    cbRef.current.onCursor(cursorOf(state));
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Mount once per tab instance (parent keys the editor by root+file).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external doc updates (e.g. Reload from host or initial async load completion).
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === value) return;
    syncing.current = true;
    try {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
        effects: indentComp.current.reconfigure(cmIndentUnit.of(indentUnit(value))),
      });
    } finally {
      syncing.current = false;
    }
  }, [value]);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: langComp.current.reconfigure(languageExtension(langId)) });
  }, [langId]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: readOnlyComp.current.reconfigure([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
    });
  }, [readOnly]);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: wrapComp.current.reconfigure(wordWrap ? EditorView.lineWrapping : []) });
  }, [wordWrap]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: ariaComp.current.reconfigure(EditorView.contentAttributes.of({ "aria-label": ariaLabel, spellcheck: "false" })),
    });
  }, [ariaLabel]);

  // Apply SearchQuery highlighting + stats whenever Find/Replace controls change.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const q = new SearchQuery({ search: findQuery, replace: replaceQuery, caseSensitive, regexp: useRegex });
    queryRef.current = q;
    view.dispatch({ effects: setSearchQuery.of(q) });
    cbRef.current.onSearchStats(computeSearchStats(view, q));
  }, [findQuery, replaceQuery, caseSensitive, useRegex]);

  // Jump to line (e.g. from fs.search content hit).
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !jumpLine || jumpLine < 1) return;
    const lineNum = Math.min(jumpLine, view.state.doc.lines);
    const line = view.state.doc.line(lineNum);
    // with a column (learn-orca-paseo-3 ticket 01) the cursor lands there; without one the line is selected as before
    const anchor = jumpColumn && jumpColumn > 1 ? Math.min(line.from + jumpColumn - 1, line.to) : line.from;
    view.dispatch({
      selection: { anchor, head: jumpColumn ? anchor : line.to },
      effects: EditorView.scrollIntoView(anchor, { y: "center" }),
    });
    view.focus();
  }, [jumpLine, jumpColumn, jumpSeq]);

  return (
    <div
      ref={hostRef}
      data-testid={TESTID.files.editor}
      className="min-h-0 flex-1 overflow-hidden"
    />
  );
}
