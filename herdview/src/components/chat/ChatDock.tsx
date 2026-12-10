/*
 * UX3 (spec §2.5): the chat shell has two shapes, never a column under the pane.
 *
 * 1. A **collapsed row 28 px** at the bottom of the pane: a status chip (the pane's own reported
 *    state), an Open session action, a glyph and a ⌘J hint. That is the *whole* dock while it
 *    is closed, so the terminal keeps the space the old column ate (measured: the phone's scroll
 *    region was ~102 px with the dock open; it is the sheet that pays for the rest).
 * 2. A **sheet** the row opens: a native `<dialog>` + `showModal()` — the top layer, an inert page
 *    behind it and a contained Tab — carrying every S7/S7a/S7b duty as a `<section>` with a plain
 *    (non-uppercase) header: Outcome, Replies, Attach (`@`, `terminal.put`), Session/NewSession,
 *    Roles/Manifests, Dictation, TerminalPeek. `ux.dock` (`"collapsed" | "open"`) is the per-device
 *    shape, restored across reloads; `Esc` (the dialog's own `cancel`), the close ×, a backdrop
 *    press, the grabber's pull-down and `⌘J` all close it and hand the focus back to the row.
 *
 * The draft handoff is unchanged from S7a: a quick reply (F19) and a dictation result (F34) are
 * insertions into the draft the composer sends, never a send of their own; `read` still observes and
 * `act` is still what attach/run need. The dock sits beside its pane inside the terminal panel, and
 * the sheet only reads the textarea belonging to its pane.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { HEADER_SLOT_QUERY } from "@/lib/client/use-phone";
import { createPortal } from "react-dom";
import { ChevronUp, X } from "lucide-react";
import { Button } from "@tavrix/components/button/index";
import { IconButton } from "@tavrix/components/icon-button/index";
import { Kbd } from "@tavrix/components/kbd/index";
import { useT } from "@/lib/i18n";
import { getPref, setPref } from "@/lib/client/prefs.ts";
import { hostLabelOf, useHost, useSession } from "@/lib/client/hosts.ts";
import { speechRecognitionConstructor } from "@/lib/client/speech.ts";
import { caretAfterInsert, insertIntoDraft, knownState, outcomeWordKeyOf } from "@/lib/client/s7-prefs.ts";
import type { Drafts } from "@/components/terminal/shared";
import type { Terminal, TerminalMeta } from "@/lib/model.ts";
import { CommandOutcome } from "./CommandOutcome";
import { OPEN_SESSION_EVENT, type OpenPaneSession } from "./DecisionCard";
import { QuickReplies } from "./QuickReplies";
import { Dictation } from "./Dictation";
import { AgentManifestsButton } from "./AgentManifests";
import { PeekButton } from "./TerminalPeek";
import { AttachButton } from "./Attach";
import { CommandMenu, MentionPanel, type Insertion } from "./CommandMenu";
import { SessionRefButton } from "./SessionRef";
import { NewSessionDialog } from "./NewSession";
import "@/styles/s7.css";

/** UX3: the dock's per-device shape (spec §2.5), read exactly as `prefs.ts` stores it. */
export const DOCK_SHAPE_PREF = "ux.dock";

/** The stored shape, or the default `collapsed` for a value this build does not know. */
export function readDockShape(): "collapsed" | "open" {
  return getPref<string>(DOCK_SHAPE_PREF, "collapsed") === "open" ? "open" : "collapsed";
}

/** How far the grabber must be pulled before the sheet takes it as a dismissal (px). */
const GRAB_DISMISS_PX = 88;

function paneField(dock: HTMLElement | null, key: string): HTMLTextAreaElement | null {
  const composers = dock?.parentElement?.querySelectorAll<HTMLElement>("[data-composer-pane]");
  return [...(composers ?? [])].find((el) => el.dataset.composerPane === key)?.querySelector("textarea") ?? null;
}

export function ChatDock({ terminal, meta, drafts }: {
  terminal: Terminal;
  meta?: TerminalMeta;
  drafts: Drafts;
}) {
  const { hello } = useSession();
  const { t } = useT();
  const scope = hello?.scope ?? null;
  const key = terminal.key;
  const [preview, setPreview] = useState("");
  const dock = useRef<HTMLElement>(null);
  const row = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const sheetId = useId();
  // A pane switch starts a clean preview; the draft itself belongs to the pane and stays.
  useEffect(() => setPreview(""), [key]);
  const [open, setOpen] = useState(readDockShape);
  const [short, setShort] = useState(() => window.matchMedia(HEADER_SLOT_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(HEADER_SLOT_QUERY);
    const sync = (): void => setShort(query.matches);
    sync(); query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  const setDockOpen = (next: boolean): void => {
    setOpen(next ? "open" : "collapsed");
    setPref(DOCK_SHAPE_PREF, next ? "open" : "collapsed");
  };
  const closeSheet = (): void => {
    // The page is inert until the native dialog closes.
    dock.current?.querySelector("dialog")?.close();
    setDockOpen(false);
    const trigger = opener.current?.isConnected ? opener.current : row.current;
    trigger?.focus({ preventScroll: true });
    opener.current = null;
  };
  const openSheet = (trigger = row.current): void => {
    opener.current = trigger;
    trigger?.focus({ preventScroll: true });
    setDockOpen(true);
  };
  useEffect(() => {
    const panel = dock.current?.parentElement;
    const onOpen = (event: Event): void => {
      const { key: pane, opener: trigger } = (event as CustomEvent<OpenPaneSession>).detail;
      if (pane === key) openSheet(trigger);
    };
    panel?.addEventListener(OPEN_SESSION_EVENT, onOpen);
    return () => panel?.removeEventListener(OPEN_SESSION_EVENT, onOpen);
  }, [key]);

  /**
   * `⌘J`/`⌃J` toggles the sheet (spec §2.5): never stolen from the terminal's own keys, never fired
   * under another modal, and never when the browser or an earlier listener already handled the key.
   */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "j") return;
      if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229) return;
      const target = event.target;
      if (target instanceof Element && target.closest(".xterm")) return;
      // Behind another dialog (Roles, manifests, the wizard): that one owns the keys for now.
      const host = target instanceof Element ? target.closest("dialog[open]") : null;
      if (host !== null && host.id !== sheetId) return;
      event.preventDefault();
      if (open === "open") closeSheet();
      else openSheet();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, sheetId]); // eslint-disable-line react-hooks/exhaustive-deps

  const setDraft = (value: string): void => {
    if (value) drafts.values.set(key, value);
    else drafts.values.delete(key);
    drafts.changed();
  };
  /**
   * Insert into the draft *at the caret* when the composer's field has it, and at the end otherwise.
   * The value is written back through the shared map, so the composer's own field re-renders with it.
   * The field is the docked pane's own, so a split view never reads or moves
   * the caret of the *other* pane's composer — the first one a document-wide query would find when
   * this pane's bar is closed.
   */
  const insert = (text: string): void => {
    const field = paneField(dock.current, key);
    const selection = field && document.activeElement === field && typeof field.selectionStart === "number"
      ? { start: field.selectionStart, end: field.selectionEnd ?? field.selectionStart }
      : undefined;
    const before = drafts.values.get(key) ?? "";
    setDraft(insertIntoDraft(before, text, selection));
    const caret = caretAfterInsert(before, text, selection);
    if (field && document.activeElement === field) {
      queueMicrotask(() => {
        try {
          field.setSelectionRange(caret, caret);
        } catch {
          /* the field is gone: the draft already has the text */
        }
      });
    }
  };

  const state = knownState(terminal.status?.state ?? null);
  const paneName = meta?.name ?? terminal.label;

  const trigger = (
      <button
        ref={row}
        type="button"
        className="hv-s7-collapsed"
        aria-expanded={open === "open"}
        aria-controls={sheetId}
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+J Control+J"
        title={t("session.open")}
        aria-label={t("session.open")}
        onClick={() => openSheet()}
      >
        {/* A pane with no reported state says nothing here: "No status yet · Nothing is waiting" was
            two lines of noise on every idle shell (03/12/2026, owner: the footer is too busy). */}
        {state !== null && <span className="hv-s7-collapsed__status" data-state={state}>{t(outcomeWordKeyOf(terminal.status?.state))}</span>}
        <span className="hv-s7-collapsed__action">{t("session.open")}</span>
        <span className="hv-s7-collapsed__glyph">
          <ChevronUp className="size-3.5" aria-hidden="true" />
        </span>
        <span className="hv-s7-collapsed__kbd">
          <Kbd keys={["mod", "j"]} />
        </span>
      </button>
  );
  const target = short ? document.getElementById("hv-landscape-session") : null;
  return (
    <section ref={dock} className="hv-s7-dock" data-testid="s7-dock" aria-label={t("dockTitle", { pane: paneName })}>
      {target ? createPortal(trigger, target) : (
        /* The folded status-bar chip docks beside the row on a coarse phone: the screen corner has
           no free 44 px box (the keybar's corner zones reach the edge), so the chip shares this
           row instead of floating over the keys. */
        <div className="hv-s7-dock-row">
          {trigger}
          <span id="hv-dock-status" />
        </div>
      )}
      {open === "open" && (
        <DockSheet
          id={sheetId}
          terminal={terminal}
          meta={meta}
          drafts={drafts}
          dock={dock}
          insert={insert}
          setDraft={setDraft}
          preview={preview}
          setPreview={setPreview}
          scope={scope}
          paneName={paneName}
          onClose={closeSheet}
        />
      )}
    </section>
  );
}

/** The sheet's own props: everything the sections need, plus the one way out. */
interface DockSheetProps {
  id: string;
  terminal: Terminal;
  meta?: TerminalMeta;
  drafts: Drafts;
  dock: { readonly current: HTMLElement | null };
  insert(text: string): void;
  setDraft(value: string): void;
  preview: string;
  setPreview(text: string): void;
  scope: "read" | "act" | null;
  paneName: string;
  onClose(): void;
}

/**
 * The sheet itself: a native modal dialog (§3.3's third portal kind — `<dialog>` with
 * `place-items: end stretch` on a phone). `showModal()` is what buys the tier: the top layer over
 * every z-index, an inert page behind it and a Tab that cannot leave, so no focus trap of our own
 * and no `--z-*` bookkeeping; `Esc` arrives as the dialog's own `cancel` event.
 */
function DockSheet({ id, terminal, meta, drafts, dock, insert, setDraft, preview, setPreview, scope, paneName, onClose }: DockSheetProps): ReactNode {
  const { t } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const grab = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;

  // Open into the top layer once, on mount; the state (not the dialog) owns the way out.
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    el.querySelector<HTMLElement>(".hv-s7-sheet__close")?.focus({ preventScroll: true });
    return () => {
      if (el.open) el.close();
    };
  }, []);

  // Esc: the browser fires `cancel` on a modal dialog; we keep the element open and close by state,
  // so the sheet never unmounts out from under a focus that is owed to the row.
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const onCancel = (event: Event): void => {
      event.preventDefault();
      close.current();
    };
    el.addEventListener("cancel", onCancel);
    return () => el.removeEventListener("cancel", onCancel);
  }, []);

  // The grabber: a pull past GRAB_DISMISS_PX dismisses, a shorter one snaps back (the panel's own
  // transform transition); `pointerup`/`pointercancel` end the drag wherever the pointer went.
  useEffect(() => {
    const handle = grab.current;
    if (!handle) return;
    const panel = (): HTMLElement | null => handle.closest<HTMLElement>(".hv-s7-sheet__panel");
    let dragging = false;
    let startY = 0;
    let dy = 0;
    const down = (event: PointerEvent): void => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      dragging = true;
      startY = event.clientY;
      dy = 0;
      panel()?.style.setProperty("transition", "none");
    };
    const move = (event: PointerEvent): void => {
      if (!dragging) return;
      dy = Math.max(0, event.clientY - startY);
      panel()?.style.setProperty("transform", `translateY(${dy}px)`);
    };
    const up = (): void => {
      if (!dragging) return;
      dragging = false;
      const el = panel();
      if (el) {
        el.style.removeProperty("transition");
        el.style.removeProperty("transform");
      }
      const dismiss = dy > GRAB_DISMISS_PX;
      dy = 0;
      if (dismiss) close.current();
    };
    handle.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      handle.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  // A press that starts and ends on the sheet's own backdrop closes it, like every modal here.
  const onBackdrop = (event: React.MouseEvent<HTMLDialogElement>): void => {
    if (event.target === event.currentTarget) close.current();
  };

  return (
    <dialog
      ref={dialog}
      id={id}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="hv-s7-sheet"
      data-testid="s7-sheet"
      data-pane={terminal.key}
      onClick={onBackdrop}
    >
      <div className="hv-s7-sheet__panel">
        <div ref={grab} className="hv-s7-sheet__grab" aria-hidden="true" />
        <header className="hv-s7-sheet__head">
          <h2 id={titleId} className="hv-s7-sheet__title">{t("dockTitle", { pane: paneName })}</h2>
          <IconButton
            size="sm"
            className="hv-s7-sheet__close"
            label={t("dockClose")}
            title={t("dockClose")}
            icon={<X className="size-3.5" aria-hidden="true" />}
            onClick={() => close.current()}
          />
        </header>
        <div className="hv-s7-sheet__body">
          <SheetSections
            terminal={terminal}
            meta={meta}
            drafts={drafts}
            dock={dock}
            insert={insert}
            setDraft={setDraft}
            preview={preview}
            setPreview={setPreview}
            scope={scope}
          />
        </div>
      </div>
    </dialog>
  );
}

interface SheetSectionsProps {
  terminal: Terminal;
  meta?: TerminalMeta;
  drafts: Drafts;
  dock: { readonly current: HTMLElement | null };
  insert(text: string): void;
  setDraft(value: string): void;
  preview: string;
  setPreview(text: string): void;
  scope: "read" | "act" | null;
}

/**
 * The sheet's host line, following `screens/agent-chat-rail` (`:11–19`): a rail says plainly when it is
 * offline or reconnecting, so a person reading a stale sheet is never left to guess. Nothing is drawn
 * while the host is online with a current inventory — the ordinary case costs no row. Both facts come
 * from `useSession()`, which draws `HostSession.state`; nothing here re-derives a state.
 */
function DockHostBanner(): ReactNode {
  const { t } = useT();
  const host = useHost();
  const { status, syncStatus } = useSession();
  const down = status !== "online";
  if (!down && syncStatus === "ready") return null;
  const name = hostLabelOf(host, t("explorer4.localHost"));
  // `stale` is syncStatus's own word for "the last answer is behind"; `syncing` is its own too. A
  // sync state the status bar already names reads through the same keys, never a new vocabulary.
  const syncWord = syncStatus === "syncing" ? t("status.syncing") : t("status.stale");
  return (
    <div className="hv-s7-banner" role="status" data-state={down ? status : "stale"} data-testid="s7-host-banner">
      {down
        ? <>
            <strong>{t("dock.banner")}</strong>
            <span>{t("dock.hostBanner", { host: name, state: t(`status.${status}`) })}</span>
            {(status === "reconnecting" || status === "connecting") && <span>{t("dock.reconnecting")}</span>}
          </>
        : <span>{t("dock.hostBanner.stale", { sync: syncWord })}</span>}
    </div>
  );
}

/**
 * The sheet's body: the S7/S7a/S7b groups as `<section aria-labelledby>` with plain 32 px headers
 * (40 px on a phone). The groups are the old dock's rows, so nothing the slices shipped is lost —
 * only the column they were stacked in.
 */
function SheetSections({ terminal, meta, drafts, dock, insert, setDraft, preview, setPreview, scope }: SheetSectionsProps): ReactNode {
  const { t } = useT();
  const { hello, inventory } = useSession();
  const key = terminal.key;
  const [caret, setCaret] = useState<number | null>(null);
  const [wizard, setWizard] = useState(false);
  // Web Speech decides whether the Dictation section exists at all (Firefox: it does not).
  const [speech] = useState(() => speechRecognitionConstructor() !== null);
  const outcomeHead = useId();
  const repliesHead = useId();
  const attachHead = useId();
  const sessionHead = useId();
  const rolesHead = useId();
  const dictationHead = useId();
  const peekHead = useId();
  // The caret a mention is read from is the docked pane's own field, never another pane's: the
  // listener sits on the document because the composer's bar can open after this sheet mounts, and
  // `paneField` keeps the read to this pane's field. The read no longer requires the field
  // to hold the focus — the sheet is modal, so the composer behind it is inert while it is open; the
  // field's own `selectionStart` is the caret the person left there, and it is what a mention needs.
  useEffect(() => {
    const read = (): void => {
      const field = paneField(dock.current, key);
      setCaret(field ? field.selectionStart : null);
    };
    read();
    document.addEventListener("keyup", read, true);
    document.addEventListener("click", read, true);
    document.addEventListener("select", read, true);
    return () => {
      document.removeEventListener("keyup", read, true);
      document.removeEventListener("click", read, true);
      document.removeEventListener("select", read, true);
    };
  }, [dock, key]);

  const target: Insertion = {
    insert,
    field: () => paneField(dock.current, key),
    replace: (value: string, next: number): void => {
      setDraft(value);
      const field = paneField(dock.current, key);
      queueMicrotask(() => { try { field?.setSelectionRange(next, next); } catch { /* the field is gone */ } });
    },
    draft: () => drafts.values.get(key) ?? "",
    scope: hello?.scope ?? null,
    cwd: meta?.foregroundCwd ?? terminal.cwd,
  };

  return (
    <>
      <DockHostBanner />
      <section className="hv-s7-sheet__section" aria-labelledby={outcomeHead}>
        <h3 className="hv-s7-sheet__section-head" id={outcomeHead}>{t("outcome")}</h3>
        <div className="hv-s7-row">
          <CommandOutcome terminal={terminal} />
          <span className="hv-s7-note" data-testid="s7-outcome-source">
            {inventory[terminal.backend] === "current"
              ? t("dock.note.status")
              : `${t("dock.note.status")} ${t("dock.note.inventory", { backend: terminal.backend, state: inventory[terminal.backend] })}`}
          </span>
        </div>
        <span className="hv-s7-note" data-testid="s7-state">
          {t("dock.paneReports", { state: t(outcomeWordKeyOf(terminal.status?.state)) })}
        </span>
      </section>

      <section className="hv-s7-sheet__section" aria-labelledby={repliesHead}>
        <h3 className="hv-s7-sheet__section-head" id={repliesHead}>{t("replies")}</h3>
        <QuickReplies
          onInsert={insert}
          labelId={repliesHead}
          note={scope === "read" ? t("replies.noteRead") : t("replies.note")}
        />
      </section>

      <section className="hv-s7-sheet__section" aria-labelledby={attachHead}>
        <h3 className="hv-s7-sheet__section-head" id={attachHead}>{t("attach")}</h3>
        <div className="hv-s7-row" data-testid="s7b-row">
          <AttachButton terminal={terminal} onInsert={insert} />
        </div>
        <MentionPanel target={target} draft={target.draft()} caret={caret} />
      </section>

      <section className="hv-s7-sheet__section" aria-labelledby={sessionHead}>
        <h3 className="hv-s7-sheet__section-head" id={sessionHead}>Session</h3>
        <div className="hv-s7-row">
          <SessionRefButton terminal={terminal} meta={meta} />
          <Button size="sm" variant="ghost" aria-haspopup="dialog" onClick={() => setWizard(true)}>{t("session.new")}</Button>
        </div>
        <NewSessionDialog open={wizard} onOpenChange={setWizard} />
      </section>

      <section className="hv-s7-sheet__section" aria-labelledby={rolesHead}>
        <h3 className="hv-s7-sheet__section-head" id={rolesHead}>Roles and commands</h3>
        <div className="hv-s7-row">
          <CommandMenu target={target} />
          <AgentManifestsButton />
        </div>
      </section>

      {speech && (
        <section className="hv-s7-sheet__section" aria-labelledby={dictationHead}>
          <h3 className="hv-s7-sheet__section-head" id={dictationHead}>Dictation</h3>
          <Dictation onInsert={insert} onPreview={setPreview} scope={scope} />
          {preview && (
            <span className="hv-s7-note" data-testid="s7-dictation-preview">hearing: {preview}</span>
          )}
        </section>
      )}

      <section className="hv-s7-sheet__section" aria-labelledby={peekHead}>
        <h3 className="hv-s7-sheet__section-head" id={peekHead}>Terminal peek</h3>
        <div className="hv-s7-row">
          <PeekButton terminal={terminal} meta={meta} frame={dock.current} />
        </div>
      </section>
    </>
  );
}
