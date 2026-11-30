import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { CaseSensitive, ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { IconButton } from "@confluence/components/icon-button/index";
import "@confluence/components/icon-button/index.css";
import { TextField } from "@confluence/components/text-field/index";
import "@confluence/components/text-field/index.css";
import { findLabel, type TerminalFinder } from "@/lib/client/find-keys";

/**
 * Find in a terminal's rows (checklist A13): Enter/Shift+Enter step forward and back, Esc closes
 * and hands focus back to the terminal. Nothing here is sent to the backend: the query only ever
 * touches xterm's buffer. `focusToken` is bumped by the pane whenever the shortcut is pressed, so
 * Mod+F with the bar already open brings the focus back to the query.
 */
export function TerminalFindBar({ finder, onClose, focusToken = 0 }: { finder: TerminalFinder | null; onClose(): void; focusToken?: number }) {
  const [query, setQuery] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [results, setResults] = useState({ index: -1, count: 0 });
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(finder);
  const latest = useRef({ query, caseSensitive });
  latest.current = { query, caseSensitive };
  const rerunWhenFound = useRef(false);
  useEffect(() => { mounted.current = finder; }, [finder]);
  useEffect(() => { input.current?.focus(); input.current?.select(); }, [focusToken]);
  useEffect(() => finder?.onResults((results) => {
    setResults(results);
    // Highlights that appeared after a re-run on an empty buffer (the addon re-highlights a cached term
    // once output arrives) have no active match yet: step once more so the count reads "1/N" again.
    if (results.index >= 0) rerunWhenFound.current = false;
    else if (results.count > 0 && rerunWhenFound.current) {
      rerunWhenFound.current = false;
      finder.next(latest.current.query, { caseSensitive: latest.current.caseSensitive });
    }
  }), [finder]);
  // A stream reopened under an open bar is a new finder over a new buffer: the query runs again so
  // the highlights come back, and a finder that went away leaves no stale count behind.
  useEffect(() => {
    if (!finder) { setResults({ index: -1, count: 0 }); return; }
    rerunWhenFound.current = false;
    if (latest.current.query) rerunWhenFound.current = !finder.next(latest.current.query, { caseSensitive: latest.current.caseSensitive });
  }, [finder]);
  // Closing the bar (or unmounting the pane) drops the highlights; the addon is disposed with xterm.
  useEffect(() => () => mounted.current?.clear(), []);

  const run = (direction: "next" | "previous", text: string, sensitive: boolean): void => {
    if (!text) {
      mounted.current?.clear();
      setResults({ index: -1, count: 0 });
      return;
    }
    mounted.current?.[direction](text, { caseSensitive: sensitive });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) run(event.shiftKey ? "previous" : "next", query, caseSensitive);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <div className="flex items-center gap-1.5 border-b border-(--aui-border) bg-(--hv-rail)/80 px-2 py-1" role="search" aria-label="Find in pane">
      <TextField
        ref={input}
        size="sm"
        className="min-w-0 flex-1"
        aria-label="Find in pane"
        placeholder="Find in pane…"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        prefix={<Search className="size-3.5" aria-hidden="true" />}
        value={query}
        onChange={(event) => { setQuery(event.target.value); run("next", event.target.value, caseSensitive); }}
        onKeyDown={onKeyDown}
      />
      <span className="min-w-[4.5ch] text-center font-(--aui-font-mono) text-[11px] text-(--aui-muted)" aria-live="polite">
        {query && finder ? findLabel(results.index, results.count) : ""}
      </span>
      <IconButton size="sm" label="Previous match" icon={<ChevronUp className="size-3.5" aria-hidden="true" />} disabled={!query} onClick={() => run("previous", query, caseSensitive)} />
      <IconButton size="sm" label="Next match" icon={<ChevronDown className="size-3.5" aria-hidden="true" />} disabled={!query} onClick={() => run("next", query, caseSensitive)} />
      <IconButton size="sm" pressed={caseSensitive} label={caseSensitive ? "Match case: on" : "Match case: off"} icon={<CaseSensitive className="size-3.5" aria-hidden="true" />} onClick={() => { const next = !caseSensitive; setCaseSensitive(next); run("next", query, next); }} />
      <IconButton size="sm" label="Close find" icon={<X className="size-3.5" aria-hidden="true" />} onClick={onClose} />
    </div>
  );
}
