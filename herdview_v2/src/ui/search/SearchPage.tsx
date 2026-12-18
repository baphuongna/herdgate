"use client";

/*
 * The Search page (learn-orca-paseo-3 ticket 05): one field over every session file of THIS machine, through the
 * adapter's `transcript.search` (act scope; the core refuses it through the gate at any scope). The session's own
 * law (`search-session.ts`) decides the list: pending says Searching…, "No matches" only once landed, the same
 * words asked again keep every placed row and land only what is new below them. A hit names its pane (or says
 * closed session with the file's folder), the snippet with the match marked, and the age of its entry when the
 * format carried one. Clicking a row opens the pane at the entry through the same `#host=…&pane=…&entry=` link
 * the ticket-03 push uses; the Workbench chat reveals the entry once its transcript has loaded.
 */
import { TextField } from "@tavrix/components/text-field";
import { useRouter } from "next/navigation";
import type * as ReactNS from "react";
import { useState, useRef, useCallback } from "react";

type ReactNode = ReactNS.ReactNode;
import { TESTID } from "../../../scripts/testids.ts";
import { PageFrame } from "@/components/kit";
import { AgentMark } from "@/components/shell/AgentMark";
import { paneLink } from "@/lib/client/back-layers";
import { formatSince } from "@/lib/client/agent-clock";
import { fileLinkOf } from "@/lib/client/file-links";
import { useHost } from "@/lib/client/hosts";
import { type SearchHit, findMatch } from "@/lib/protocol/transcript-search";
import { useT } from "@/lib/i18n";
import { MIN_SEARCH_CHARS } from "@/lib/protocol/transcript-search";
import { createSearchSession, readSearchReply, rowKey, type SearchErrorRow, type SearchRow, type SearchSnapshot } from "./search-session";

/** Safari reports a composing press as keyCode 229 where `isComposing` can lie (the chat field's own two checks). */
const IME_PRESS = 229;

/** Enter asks only when no IME composition is under way: a composing Enter is left to the IME, never swallowed. */
function enterAsks(event: { key: string; keyCode: number; nativeEvent: { isComposing: boolean } }): boolean {
  if (event.nativeEvent.isComposing || event.keyCode === IME_PRESS) return false;
  return event.key === "Enter";
}

/** The folder a hit's file sits in: the last path segment dropped, so a closed session still says where it lives. */
function folderOf(file: string): string {
  const cut = file.lastIndexOf("/");
  return cut <= 0 ? file : file.slice(0, cut);
}

/** The hit's snippet with the matched words wrapped in <mark>, the rest plain. */
function Snippet({ hit, query }: { hit: SearchHit; query: string }): ReactNode {
  const match = findMatch(hit.snippet, query);
  if (match === null) return <span>{hit.snippet}</span>;
  return (
    <span>
      {hit.snippet.slice(0, match.at)}
      <mark className="hv-search-mark">{hit.snippet.slice(match.at, match.end)}</mark>
      {hit.snippet.slice(match.end)}
    </span>
  );
}

function HitRow({ row, query, onOpen, onCopy, copied }: {
  row: SearchRow;
  query: string;
  onOpen: (hit: SearchHit) => void;
  onCopy: (hit: SearchHit) => void;
  copied: string | null;
}) {
  const { t } = useT();
  const hit = row.hit;
  const fileLink = fileLinkOf(hit.file, folderOf(hit.file));
  const age = hit.at === null ? "" : formatSince(Math.max(0, Date.now() - Date.parse(hit.at)));
  const paneWord = hit.pane ? hit.pane.title : t("search.closedSession");
  const placed = hit.pane ? hit.pane.paneKey : folderOf(hit.file);
  return (
    <li
      data-testid={TESTID.search.row}
      data-key={row.key}
      data-agent={hit.agent ?? ""}
      data-pane={hit.pane ? hit.pane.paneKey : ""}
      data-line={hit.line}
      className="hv-search-row"
    >
      <div className="hv-search-line">
        <AgentMark tone={hit.pane ? "done" : "idle"} seed={hit.pane ? hit.pane.paneKey : hit.file} showing />
        <div className="hv-search-main">
          <div className="hv-search-head">
            <button
              type="button"
              className="hv-search-open"
              onClick={() => onOpen(hit)}
            >{paneWord}</button>
            <span className="hv-search-where">{placed}</span>
            <span data-testid={TESTID.search.line} className="hv-search-at"> · {hit.line}</span>
            {age ? <span className="hv-search-age">{age}</span> : null}
          </div>
          <p data-testid={TESTID.search.hit} className="hv-search-hit">
            <Snippet hit={hit} query={query} />
          </p>
          <div className="hv-search-actions">
            <button type="button" className="hv-search-action" onClick={() => onCopy(hit)}>
              {copied === row.key ? t("search.copied") : t("search.copyPath")}
            </button>
            {fileLink ? (
              <button type="button" className="hv-search-action" onClick={() => onOpen(hit)}>
                {t("search.openFile")}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}

/** An error row's words in the page's language: the refusal codes the page knows by name, else the source's own. */
function errorWords(error: SearchErrorRow, t: ReturnType<typeof useT>["t"]): string {
  if (error.code === "search_query_short") return t("search.tooShort");
  if (error.code === "search_remote") return t("search.remote");
  if (error.code === "search_local_only") return t("search.gateRefused");
  if (error.code === "search_bad_reply") return t("search.badReply");
  return error.message;
}

/** The status line's words: pending → "Searching…"; "No matches" only when landed; truncated says what was not opened. */
function statusWords(snapshot: SearchSnapshot, t: ReturnType<typeof useT>["t"]): string {
  if (snapshot.errors.length > 0) return errorWords(snapshot.errors[0]!, t);
  if (snapshot.pending && !snapshot.landed) return t("search.searching");
  if (snapshot.pending && snapshot.landed) return t("search.stillSearching", { n: snapshot.unopened });
  if (!snapshot.landed) return "";
  if (snapshot.truncated) return t("search.truncated", { n: snapshot.unopened });
  if (snapshot.rows.length === 0) return t("search.noMatches");
  return t("search.count", { n: snapshot.rows.length, files: snapshot.files });
}

export function SearchPage(): ReactNode {
  const { t } = useT();
  const host = useHost();
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [snapshot, setSnapshot] = useState<SearchSnapshot>(() => ({
    q: "", rows: [], files: 0, ms: 0, truncated: false, unopened: 0, pending: false, landed: false, errors: [],
  }));
  const [copied, setCopied] = useState<string | null>(null);
  const [localRefusal, setLocalRefusal] = useState<string | null>(null);
  const local = host.kind === "local";
  const canAct = host.canAct;

  // The session model holds the law (rows keyed file:line, a replaced ask dropped, one error row); the page only
  // renders its snapshot. Its source reads the host through a ref, so a host switch needs no new model.
  const hostRef = useRef(host);
  hostRef.current = host;
  const modelRef = useRef<ReturnType<typeof createSearchSession> | null>(null);
  if (modelRef.current === null) {
    modelRef.current = createSearchSession({
      search: async (query: string, limit: number) => {
        const raw = await hostRef.current.rpc("tui", "transcript.search", { q: query, limit });
        const read = readSearchReply(raw);
        if (!read.ok) throw Object.assign(new Error("the search answer could not be read"), { code: "search_bad_reply" });
        return read.reply;
      },
    });
  }
  const model = modelRef.current;

  const ask = useCallback((words: string): void => {
    if (!canAct) return;
    if ([...words.normalize("NFKC").trim()].length < MIN_SEARCH_CHARS) {
      setLocalRefusal(t("search.tooShort"));
      return;
    }
    setLocalRefusal(null);
    const run = model.ask(words);
    setSnapshot(model.snapshot());
    void run.then(() => setSnapshot(model.snapshot()));
  }, [model, canAct, t]);

  const onOpen = useCallback((hit: SearchHit) => {
    if (!hit.pane) return;
    const link = paneLink({ host: hit.pane.hostId, key: hit.pane.paneKey });
    const entry = hit.entry ? `&entry=${encodeURIComponent(hit.entry)}` : "";
    router.push(`/w${link}${entry}`);
  }, [router]);

  const onCopy = useCallback((hit: SearchHit) => {
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard.writeText(hit.file).then(() => {
      setCopied(rowKey(hit));
      setTimeout(() => setCopied(null), 2000);
    }, () => {});
  }, []);

  const status = localRefusal ?? statusWords(snapshot, t);
  const empty = snapshot.rows.length === 0 && !snapshot.landed && !snapshot.pending;

  return (
    <PageFrame title={t("search.title")} testId="search-page">
      <div className="hv-search-body">
        <form className="hv-search-form" onSubmit={(event) => { event.preventDefault(); ask(draft); }}>
          <TextField
            data-testid={TESTID.search.input}
            label={t("search.placeholder")}
            placeholder={t("search.placeholder")}
            value={draft}
            maxLength={200}
            onChange={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (!enterAsks(event)) return;
              event.preventDefault();
              ask(draft);
            }}
          />
        </form>
        <p data-testid={TESTID.search.status} role="status" className="hv-search-status">
          {status}
        </p>
        {!local ? (
          <p className="hv-search-remote">{t("search.remote")}</p>
        ) : null}
        {empty ? (
          <p className="hv-search-empty">{t("search.empty")}</p>
        ) : null}
        {empty && !canAct ? (
          <p className="hv-search-act">{t("search.gateRefused")}</p>
        ) : null}
        <ul className="hv-search-list">
          {snapshot.rows.map((row) => (
            <HitRow key={row.key} row={row} query={snapshot.q} onOpen={onOpen} onCopy={onCopy} copied={copied} />
          ))}
        </ul>
      </div>
    </PageFrame>
  );
}
