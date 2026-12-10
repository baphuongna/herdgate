/*
 * The kit fixture page (blueprint §6): every recipe rendered once with static data, no App.tsx,
 * no backend. `?touch=1` forces the touch density the way the app will (data-touch on <html>),
 * `?lang=vi` switches the copy. Built by test/ui/kit/vite.config.ts and measured by
 * test/ui/kit-firefox.mjs.
 */
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Copy, Pencil, TerminalSquare, Trash2 } from "lucide-react";

import "@tavrix/components/badge/index.css";
import "@tavrix/components/button/index.css";
import "@tavrix/components/context-menu/index.css";
import "@tavrix/components/dialog/index.css";
import "@tavrix/components/dropdown-menu/index.css";
import "@tavrix/components/empty-state/index.css";
import "@tavrix/components/hover-card/index.css";
import "@tavrix/components/kbd/index.css";
import "@tavrix/components/popover/index.css";
import "@tavrix/components/segmented-control/index.css";
import "@tavrix/components/separator/index.css";
import "@tavrix/components/skeleton/index.css";
import "@tavrix/components/spinner/index.css";
import "@tavrix/components/text-area/index.css";
import "../../../src/styles/themes.css";
import "../../../src/styles.css";
import "../../../src/styles/kit.css";
import { applyLang, setLang, useT } from "../../../src/lib/i18n.ts";
import {
  Composer, ContextMenu, DecisionCard, Dialog, Empty, ErrorState, FilterMenu, Loading, Menu, Peek, Row, RowAction,
  CommitList, Crumbs, SectionHeader, Segmented, Sheet, Spinner, StatusPill, Toaster, useToast, ViewSkeleton,
} from "../../../src/components/kit/index.ts";

function KitPage() {
  const { t } = useT();
  const { toast } = useToast();
  const [dialog, setDialog] = useState<null | "sm" | "md" | "lg">(null);
  const [view, setView] = useState("viewport");
  const [pick, setPick] = useState("");
  const [opened, setOpened] = useState("");
  const [undo, setUndo] = useState(0);
  const [errorRetry, setErrorRetry] = useState(0);
  const [slash, setSlash] = useState({ count: 0, text: "" });
  const [sent, setSent] = useState(0);
  const [sending, setSending] = useState(false);
  const [filter, setFilter] = useState<Record<string, string[]>>({ state: [] });

  const send = () => {
    if (sending) return;
    setSending(true);
    window.setTimeout(() => {
      setSending(false);
      setSent((n) => n + 1);
    }, 250);
  };

  return (
    <main style={{ maxWidth: 680, margin: "0 auto", padding: "16px 12px 160px", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
      {/* 1 — Row */}
      <SectionHeader as="h2" label="Panes" count={4} testId="kit-sechead" />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "var(--hv-space-2xs)" }}>
        <Row
          state="waiting" label="pi-worker" meta="4 min" testId="kit-row-waiting"
          actions={<>
            <RowAction label={t("kit.decision.open")} icon={<TerminalSquare size={12} />} onSelect={() => setOpened("open")} testId="kit-row-action-open" />
            <RowAction label="Copy pane ID" icon={<Copy size={12} />} onSelect={() => { void toast({ tone: "ok", message: "Pane ID copied" }); }} testId="kit-row-action-copy" />
            <RowAction label="Close pane" icon={<Trash2 size={12} />} danger onSelect={() => setOpened("close")} testId="kit-row-action-close" />
          </>}
        />
        <Row state="running" label="vite dev" meta="12 min" testId="kit-row-running" />
        <Row state="idle" label="main" meta="/home/demo/development/projects/herdgate-sample-app-1" testId="kit-row-idle" />
        <Row state="off" label="build-9" testId="kit-row-off" />
        <Row
          state="running" label="worker-2" meta="2 min" selected pinned testId="kit-row-selected"
          actions={<RowAction label="Rename…" icon={<Pencil size={12} />} onSelect={() => setOpened("rename")} testId="kit-row-action-rename" />}
        />
      </div>
      <SectionHeader as="h3" label="Waiting" count={1} testId="kit-sechead-h3" />

      {/* 2+3 — pill and segmented share the header band */}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <StatusPill tone="warning" label={t("pane.lane.waiting")} count={3} testId="kit-pill" />
        <Segmented
          label="Pane view" kind="tabs" value={view} onChange={setView} testId="kit-segmented"
          options={[
            { value: "viewport", label: "Viewport", ariaLabel: "Viewport" },
            { value: "history", label: "History", ariaLabel: "History" },
            { value: "live", label: "Live", ariaLabel: "Live" },
          ]}
        />
      </div>

      {/* 5 — Menu (dropdown) and ContextMenu (right press on the row) */}
      <div style={{ display: "flex", gap: 8 }}>
        <Menu
          label="Pane actions"
          groups={[
            { entries: [{ label: "Split right", onSelect: () => {} }, { label: "Copy pane ID", onSelect: () => {} }] },
            { entries: [{ label: "Close pane", danger: true, onSelect: () => {} }] },
          ]}
          trigger={({ toggle, triggerProps }) => (
            <button type="button" data-testid="kit-menu-open" {...triggerProps}>Menu</button>
          )}
        />
        <ContextMenu
          label="Row actions"
          groups={[{ entries: [{ label: "Rename…", onSelect: () => {} }, { label: "Close pane", danger: true, onSelect: () => {} }] }]}
        >
          <button type="button" data-testid="kit-context-target">Row menu target</button>
        </ContextMenu>
      </div>

      {/* 6 — Dialog ladder */}
      <div style={{ display: "flex", gap: 8 }}>
        {(["sm", "md", "lg"] as const).map((size) => (
          <button key={size} type="button" data-testid={`kit-dialog-${size}-open`} onClick={() => setDialog(size)}>
            {size}
          </button>
        ))}
        {dialog != null && (
          <Dialog
            testId={`kit-dialog-${dialog}`}
            size={dialog}
            open
            onOpenChange={(next) => { if (!next) setDialog(null); }}
            title={dialog === "sm" ? "Close pane?" : dialog === "md" ? "New pane" : "Settings"}
            description={dialog === "sm" ? "The pane keeps its scrollback." : undefined}
            footerSecondary={<button type="button" data-testid="kit-dialog-cancel">Cancel</button>}
            footerPrimary={<button type="button" data-testid="kit-dialog-confirm" onClick={() => setDialog(null)}>Confirm</button>}
          >
            {dialog !== "sm" && <input aria-label="Pane name" data-testid={`kit-dialog-${dialog}-input`} />}
          </Dialog>
        )}
      </div>

      {/* 7 — Sheet */}
      <div>
        <Sheet
          testId="kit-sheet"
          trigger={<button type="button" data-testid="kit-sheet-open">Open sheet</button>}
          title="New pane"
          footerPrimary={<button type="button" data-testid="kit-sheet-confirm">Create</button>}
        >
          <input aria-label="Pane name" data-testid="kit-sheet-input" />
        </Sheet>
      </div>

      {/* 8 — Composer */}
      <Composer pane="main" sending={sending} testId="kit-composer" onSubmit={() => send()} onSlash={(text) => {
        setSlash((prev) => ({ count: text === "" ? prev.count : prev.count + 1, text }));
      }} />
      <div>
        <span data-testid="kit-composer-sent">{sent}</span>
        <span data-testid="kit-composer-slash-count">{slash.count}</span>
        <span data-testid="kit-composer-slash-text">{slash.text}</span>
      </div>

      {/* 9 — DecisionCard */}
      <DecisionCard
        testId="kit-decision"
        who="pi-worker" ago="4 min"
        question="What should I do with the failing test?"
        options={[
          { id: "rerun", label: "Run it again", onSelect: () => setPick("rerun") },
          { id: "log", label: "Read the log", onSelect: () => setPick("log") },
          { id: "explain", label: "Explain…", onSelect: () => setPick("explain") },
          { id: "extra", label: "Show another option", onSelect: () => setPick("extra") },
        ]}
        onOpenSession={() => setOpened("session")}
      />
      <div>
        <span data-testid="kit-decision-pick">{pick}</span>
        <span data-testid="kit-decision-opened">{opened}</span>
      </div>

      {/* 10 — Peek, both modes */}
      <div style={{ display: "flex", gap: 12, paddingBottom: 120 }}>
        <Peek content="4 panes · 1 waiting for you">
          <button type="button" aria-label="Peek the tab" data-testid="kit-peek-hover">i</button>
        </Peek>
        <Peek mode="click" label="Pinned preview" content={<button type="button" data-testid="kit-peek-control">Open pane</button>}>
          <button type="button" aria-label="Pin the peek" data-testid="kit-peek-click">pin</button>
        </Peek>
      </div>

      {/* 11 — Toaster */}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" data-testid="kit-toast-ok" onClick={() => { void toast({ tone: "ok", message: "Pane ID copied" }); }}>ok</button>
        <button type="button" data-testid="kit-toast-danger" onClick={() => { void toast({ tone: "danger", message: "Bridge offline" }); }}>danger</button>
        <button
          type="button" data-testid="kit-toast-undo"
          onClick={() => { void toast({ tone: "info", message: "Moved pane 2", action: { label: t("kit.toaster.undo"), onSelect: () => setUndo((n) => n + 1) } }); }}
        >undo</button>
        <span data-testid="kit-toaster-undo">{undo}</span>
      </div>
      <Toaster testId="kit-toaster" />

      {/* 18 — FilterMenu: a trigger in the row, the card in the top layer */}
      <div role="toolbar" aria-label="Filter" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <FilterMenu title="Filter panes" groups={[{ id: "state", label: "State", options: [{ id: "waiting", label: "Waiting for you" }, { id: "running", label: "Running" }, { id: "done", label: "Done" }] }]}
          value={filter} onChange={setFilter} testId="kit-filter" />
        <input aria-label="Name" placeholder="Search name" style={{ flex: "1 1 12rem", minWidth: 0 }} />
      </div>

      {/* 12 — Feedback */}
      <Empty message="No panes match the filter." action={<button type="button" data-testid="kit-empty-action">New space</button>} testId="kit-empty" />
      <Empty art="quiet" message="No agent is running." text="Start one from the Workbench; it shows up here on its own." testId="kit-empty-art" />
      <Empty compact message="No release evidence on this host." text="The proof store has no record yet. Nothing here creates a tag or starts a release." testId="kit-empty-compact" />
      <ErrorState
        testId="kit-error"
        what="The bridge is offline."
        why="The local bridge process is not running."
        next={{ label: "Retry", onSelect: () => setErrorRetry((n) => n + 1) }}
      />
      <span data-testid="kit-error-retry">{errorRetry}</span>
      <Loading rows={3} testId="kit-loading" />
      <Spinner testId="kit-spinner" />

      {/* 22 — ViewSkeleton */}
      <ViewSkeleton view="agents" label="Agents" testId="kit-view-skeleton" />

      {/* 23 — CommitList */}
      <CommitList
        items={[
          { hash: "a1b2c3d4e5f6", subject: "feat(agents): a lane for waiting", author: "Bom", at: 0, refs: ["HEAD -> main", "tag: v1.0.0"] },
          { hash: "0f0e0d0c0b0a", subject: "herdview: W2 — the commit list on the kit's row, with the kind pill, the author's colour and the refs as chips", author: "hv-s7a worker", at: 0, refs: ["origin/main"] },
          { hash: "1111111222222", subject: "docs: a page", author: "agent", agent: true, at: 0, refs: [] },
        ]}
        selected="0f0e0d0c0b0a" onPick={() => {}} age={() => "3 hours ago"} ariaLabel="Commits" testId="kit-commit-list"
      />

      {/* 24 — Crumbs */}
      <Crumbs root="herdgate" folder={["src", "components", "kit"]} file="Row.tsx" onOpen={() => {}} ariaLabel="Path" testId="kit-crumbs" />
    </main>
  );
}

const params = new URLSearchParams(location.search);
if (params.get("touch") === "1") document.documentElement.dataset.touch = "1";
const lang = params.get("lang");
if (lang === "vi" || lang === "en") setLang(lang);
applyLang();

const root = document.getElementById("root");
if (root === null) throw new Error("#root missing");
createRoot(root).render(
  <StrictMode>
    <KitPage />
  </StrictMode>,
);
