/*
 * Editor văn bản của tab Files: một textarea monospace có cột số dòng — không thêm thư viện.
 *
 * - Không ngắt dòng (wrap off) để số dòng luôn khớp; cột số cuộn theo textarea.
 * - Tab chèn thụt lề theo kiểu file đang dùng (tab hoặc 2 dấu cách); Esc rời editor để Tab bàn phím
 *   lại đi tới nút kế tiếp (không bẫy focus).
 * - Ctrl/⌘+S lưu.
 * Chèn bằng `insertText` để Ctrl+Z vẫn hoàn tác được; trình duyệt không có thì dùng setRangeText.
 */
import { useMemo, useRef, type KeyboardEvent } from "react";
import { indentUnit, lineCount } from "@/lib/client/files";

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  label: string;
  readOnly?: boolean;
}

function insertAtCaret(area: HTMLTextAreaElement, text: string, onChange: (value: string) => void): void {
  // execCommand đã cũ nhưng là cách duy nhất giữ lịch sử hoàn tác của textarea.
  if (document.execCommand?.("insertText", false, text)) return;
  area.setRangeText(text, area.selectionStart, area.selectionEnd, "end");
  onChange(area.value);
}

export function CodeEditor({ value, onChange, onSave, label, readOnly = false }: CodeEditorProps) {
  const gutter = useRef<HTMLPreElement>(null);
  const lines = lineCount(value);
  const numbers = useMemo(() => Array.from({ length: lines }, (_, index) => index + 1).join("\n"), [lines]);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.nativeEvent.isComposing) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      onSave();
      return;
    }
    if (event.key === "Escape") {
      event.currentTarget.blur();
      return;
    }
    if (event.key === "Tab" && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && !readOnly) {
      event.preventDefault();
      insertAtCaret(event.currentTarget, indentUnit(value), onChange);
    }
  };

  return (
    <div className="hv-code" data-testid="files-editor">
      <pre className="hv-code__gutter" ref={gutter} aria-hidden="true">{numbers}</pre>
      <textarea
        className="hv-code__input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        onScroll={(event) => { if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop; }}
        aria-label={label}
        readOnly={readOnly}
        wrap="off"
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        data-testid="files-editor-input"
      />
    </div>
  );
}
