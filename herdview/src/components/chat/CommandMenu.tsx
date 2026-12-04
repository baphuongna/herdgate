/*
 * F16, the part with a source: the role/command menu and the `@` file read.
 *
 * Two sources, and one asymmetry that has to stay visible:
 *  - `templates.list` (herdr-core) answers `{templates: TemplateInfo{name, description, command, error?}}`
 *    — "Templates by name and description, so you can pick a role without knowing its command". Picking
 *    one inserts its command into the draft; it never sends, so a role is an edit of what will be sent.
 *  - `file.read` (herdr-core, `{path, cwd, offset, limit, on}`) is how a mention is resolved. There is
 *    **no `file.list`** in the schema, so the panel cannot offer a tree; the suggestion is the path the
 *    person typed, checked by one one-line read, and the panel says so instead of inventing files.
 *
 * The path rule (`$HOME` unless `s7.anyPath`, no relative `..`) is `s7-files.ts`'s, applied before a
 * request exists. A read is a read: it needs no scope, but the endpoint's own list still decides, and
 * `file.write`/`file.edit` are never reachable from here.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Route } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import { Button } from "@tavrix/components/button/index";
import { Dialog } from "@tavrix/components/dialog/index";
import { useHost, useSession } from "@/lib/client/hosts.ts";
import {
  MENTION_NOTE,
  MENTION_NOTE_EN,
  TEMPLATES_BACKEND,
  TEMPLATES_EMPTY,
  TEMPLATES_EMPTY_EN,
  fileReadOf,
  formatBytes,
  mentionAllowed,
  mentionAt,
  pathRefusal,
  pathVerdict,
  readFileParams,
  replaceMention,
  templateInsertion,
  templateUsable,
  templatesOf,
  writeAnyPath,
  readAnyPath,
  subscribeFilesPrefs,
  type CommandTemplate,
  type MentionToken,
} from "@/lib/client/s7-files.ts";
import { errorText } from "@/components/terminal/shared";
import { useT } from "@/lib/i18n";
import "@/styles/s7b.css";

/** The dock's insertion handoff, the same shape the S7a chips use: text in, never a send. */
export interface Insertion {
  /** Put `text` at the caret of the docked pane's draft. */
  insert(text: string): void;
  /** The draft's own field, when it is open and focused (the caret a mention is read from). */
  field(): HTMLTextAreaElement | null;
  /** Write a whole draft back (a mention replaces a token, so it is not a plain insertion). */
  replace(value: string, caret: number): void;
  /** The docked pane's draft, as it stands. */
  draft(): string;
  scope: "read" | "act" | null;
  /** `cwd` of the docked pane, so a relative path means what it means in that pane. */
  cwd?: string;
}

export interface CommandMenuProps {
  target: Insertion;
}

/**
 * The device's home directory, as far as this page can know it. No backend reports one (`hc schema`: no
 * `home` field; Herdr's `AgentInfo` has `cwd`/`foreground_cwd` only), so the page cannot learn it from the
 * host either. What it *does* have is the pane's own `cwd`, and a pane inside the person's home is the
 * common case — so the home is the longest prefix of the pane's cwd that ends in the account's name, or
 * nothing at all. `null` makes the absolute-path rule fail closed, which is the safe direction.
 */
export function paneHome(cwd: string | undefined): string | null {
  if (!cwd || !cwd.startsWith("/")) return null;
  const parts = cwd.split("/").filter(Boolean);
  if (parts.length === 0) return null;
  // /home/<name>/… and /Users/<name>/… are the two shapes a home has on this host's platforms.
  if ((parts[0] === "home" || parts[0] === "Users") && parts.length > 1) return `/${parts[0]}/${parts[1]}`;
  return null;
}

/** The role menu's rows, read once per connection (and again on request). */
export function useTemplates(): {
  rows: CommandTemplate[];
  at: number | null;
  error: string | null;
  reading: boolean;
  read(): Promise<void>;
} {
  const session = useHost();
  const [rows, setRows] = useState<CommandTemplate[]>([]);
  const [at, setAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const read = useCallback(async (): Promise<void> => {
    setReading(true);
    setError(null);
    try {
      const answer = await session.listTemplates();
      setRows(templatesOf(answer));
      setAt(Date.now());
    } catch (thrown) {
      setError(errorText(thrown));
    } finally {
      setReading(false);
    }
  }, []);
  return { rows, at, error, reading, read };
}

/**
 * The role chips plus the panel that explains itself. A template inserts its own command; a template hc
 * reports an `error` for is listed and not offered, because inserting a command that cannot run is worse
 * than saying the file is unusable.
 */
export function CommandMenu({ target }: CommandMenuProps) {
  const { hello, status, inventory } = useSession();
  const { rows, at, error, reading, read } = useTemplates();
  const [open, setOpen] = useState(false);
  const hcOnline = hello?.backends.some((backend) => backend.backend === TEMPLATES_BACKEND && backend.online) ?? false;
  const usable = rows.filter(templateUsable);
  const readOnce = useRef(false);
  // One read per connection, and only when this panel is looked at: a page that never opens the menu makes
  // no templates.list call at all.
  useEffect(() => {
    if (!open || readOnce.current || !hcOnline || status !== "online") return;
    readOnce.current = true;
    void read();
  }, [open, hcOnline, status, read]);
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        aria-haspopup="dialog"
        aria-label="Roles and commands"
        onClick={() => setOpen(true)}
        icon={<Route className="size-3" aria-hidden="true" />}
      >
        Roles{usable.length > 0 ? ` (${usable.length})` : ""}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} size="md" title="Roles and commands"
        description="herdr-core's own templates: a role you can pick without knowing its command.">
        <div className="hv-s7-panel" data-testid="s7b-templates">
          <div className="hv-s7-row">
            <span className="hv-s7-row__label">templates.list</span>
            {at !== null && <span className="hv-s7-note">read {new Date(at).toLocaleTimeString()}</span>}
            <Badge size="sm" tone={inventory.hc === "current" ? "success" : "neutral"}>{inventory.hc}</Badge>
            <Button size="sm" variant="secondary" className="ml-auto" loading={reading} disabled={!hcOnline} onClick={() => void read()}
              icon={<RefreshCw className="size-3" aria-hidden="true" />}>
              Check again
            </Button>
          </div>
          {error && <p className="hv-s7-error" role="alert">{error}</p>}
          {!hcOnline ? (
            <p className="hv-s7-note" data-testid="s7b-templates-unavailable">
              herdr-core is not connected, and <code>templates.list</code> is its own method: a Herdr TUI session has none.
            </p>
          ) : rows.length === 0 ? (
            <p className="hv-s7-note" data-testid="s7b-templates-empty">
              {reading ? "Reading herdr-core's templates…" : error ? "The read failed; the reason is above." : <>{TEMPLATES_EMPTY}<br /><span lang="en">{TEMPLATES_EMPTY_EN}</span></>}
            </p>
          ) : (
            <ul className="hv-s7b-list" aria-label="herdr-core templates">
              {rows.map((template) => (
                <li key={template.name} className="hv-s7b-list__item" data-template={template.name} data-usable={templateUsable(template) || undefined}>
                  <div className="hv-s7b-list__head">
                    <strong>{template.name}</strong>
                    <code>{template.command}</code>
                  </div>
                  {template.description && <p className="hv-s7-note">{template.description}</p>}
                  {template.error && <p className="hv-s7-error">{template.error}</p>}
                  <Button size="sm" variant="secondary" disabled={!templateUsable(template)}
                    aria-label={`Insert ${template.name}`}
                    onClick={() => target.insert(templateInsertion(template))}>
                    Insert
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <p className="hv-s7-fixed">
            A role fills the draft; it never sends. {target.scope === "read" ? "This connection is read only, so Send stays blocked." : "You still press Send."}
          </p>
        </div>
      </Dialog>
    </>
  );
}

/** One resolved mention: what was typed, what was read, and whether it was put into the draft. */
interface Resolved {
  typed: string;
  path: string;
  preview: string;
  truncated: boolean;
  totalLines: number;
}

export interface MentionProps {
  target: Insertion;
  /** The draft's own text, live: the token is read from it, not from a copy. */
  draft: string;
  /** Where the caret is in the composer's field, when it has it. */
  caret: number | null;
}

/**
 * The suggestion row under the composer: the token under the caret, one `file.read` to check it, and what
 * the answer means. A read happens on an explicit gesture (the row's own button, or Enter on it), not on
 * every keystroke: the brief forbids reading a file without a gesture, and a live read per character
 * would be one request per letter typed.
 */
export function MentionPanel({ target, draft, caret }: MentionProps) {
  const session = useHost();
  const { status, hello } = useSession();
  const { t } = useT();
  const [token, setToken] = useState<MentionToken | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolved, setResolved] = useState<Resolved | null>(null);
  const [anyPath, setAnyPath] = useState<boolean>(readAnyPath);
  const [edited, setEdited] = useState("");
  useEffect(() => subscribeFilesPrefs(() => setAnyPath(readAnyPath())), []);
  const home = useMemo(() => paneHome(target.cwd), [target.cwd]);
  const hcOnline = hello?.backends.some((backend) => backend.backend === "hc" && backend.online) ?? false;

  // The token comes from the *draft*, so the panel follows the person's typing without a second state.
  useEffect(() => {
    setToken(caret === null ? null : mentionAt(draft, caret));
  }, [draft, caret]);

  useEffect(() => {
    if (token) setEdited(token.path);
    else {
      setResolved(null);
      setError(null);
    }
  }, [token?.start, token?.path]);

  const verdict = token ? pathVerdict(edited || token.path, { home, anyPath }) : "empty";
  const refusal = token ? pathRefusal(verdict, edited || token.path, home) : null;

  const check = async (): Promise<void> => {
    if (!token || refusal || busy) return;
    setBusy(true);
    setError(null);
    setResolved(null);
    try {
      const path = (edited || token.path).trim();
      // A lookup is one line: enough to prove the path is a readable text file, and cheap enough to press.
      // The head of the file is read only after the person chose to put it into the draft.
      const params = readFileParams(path, { cwd: target.cwd, lookup: true });
      const answer = fileReadOf(await session.readFile(path, { cwd: target.cwd, offset: params["offset"] as number, limit: params["limit"] as number }));
      if (!answer) {
        setError("herdr-core answered with something that is not a file read (no text/first/last/lines).");
        return;
      }
      const allowed = mentionAllowed(answer);
      if (!allowed.ok) {
        setError(allowed.reason);
        return;
      }
      setResolved({ typed: path, path, preview: allowed.preview, truncated: allowed.truncated, totalLines: allowed.totalLines });
    } catch (thrown) {
      setError(errorText(thrown));
    } finally {
      setBusy(false);
    }
  };

  const use = (): void => {
    if (!token) return;
    const path = (edited || token.path).trim();
    const next = replaceMention(target.draft(), token, path);
    target.replace(next.draft, next.caret);
    setResolved(null);
    setError(null);
  };

  return (
    <div className="hv-s7b-mention" data-testid="s7b-mention" data-state={token ? verdict : "idle"}>
      <div className="hv-s7-row">
        {token ? (
          <>
            <input
              className="hv-s7b-mention__path"
              aria-label="Path after @"
              value={edited}
              disabled={!hcOnline || busy}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              onChange={(event) => { setEdited(event.target.value); setResolved(null); setError(null); }}
              onKeyDown={(event) => {
                if (event.key === "Enter") { event.preventDefault(); void check(); }
              }}
            />
            <Button size="sm" variant="secondary" loading={busy} disabled={!hcOnline || refusal !== null || busy} onClick={() => void check()}>
              Read one line
            </Button>
            <Button size="sm" variant="primary" disabled={!resolved} onClick={use}>Use in draft</Button>
          </>
        ) : (
          <span className="hv-s7-note">Type <code>@</code> and a path in the composer to read a file here.</span>
        )}
        <label className="hv-s7b-check ml-auto">
          <input type="checkbox" checked={anyPath} onChange={(event) => {
            setAnyPath(event.target.checked);
            writeAnyPath(event.target.checked);
          }} />
          <span title={t("attach.allowAllPathsHint")}>
            {t("attach.allowAllPaths")}
          </span>
        </label>
      </div>

      {token && refusal && <p className="hv-s7-error" role="alert" data-testid="s7b-mention-refusal">{refusal}</p>}
      {token && !refusal && !resolved && !error && (
        <p className="hv-s7-note" data-testid="s7b-mention-suggestion">
          Suggestion: <code>{edited || token.path}</code> — the only path offered, because herdr-core has no
          directory listing; the read below is what confirms it exists.
        </p>
      )}
      {error && <p className="hv-s7-error" role="alert" data-testid="s7b-mention-error">{error}</p>}
      {resolved && (
        <div className="hv-s7b-preview" data-testid="s7b-mention-preview">
          <p className="hv-s7-note">
            <code>{resolved.path}</code> · {resolved.totalLines} line{resolved.totalLines === 1 ? "" : "s"} in the file
            {resolved.truncated ? ` · showing the first ${formatBytes(resolved.preview.length)}` : ""}
          </p>
          <pre className="hv-s7b-preview__text" aria-label="File head">{resolved.preview}</pre>
        </div>
      )}
      <p className="hv-s7-note" aria-live="polite">
        {status !== "online" ? "Not connected." : !hcOnline ? "herdr-core is not connected: file.read is its own method." : ""}
      </p>
      {/* UX3: the two long vi+en sentences fold to one truncated line with a "more" affordance;
          the full text stays in the DOM under the same testid. */}
      <details className="hv-s7-fold" data-testid="s7b-mention-note">
        <summary className="hv-s7-fold__summary">
          <span className="hv-s7-fold__line">{MENTION_NOTE}</span>
        </summary>
        <p className="hv-s7-note">{MENTION_NOTE}</p>
        <p className="hv-s7-note" lang="en">{MENTION_NOTE_EN}</p>
      </details>
    </div>
  );
}
