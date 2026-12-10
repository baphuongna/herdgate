"use client";

// /kit: every kit file in every state it has. One section per kit file, each marked `data-kit-section` so the
// browser suite can audit kit-owned text apart from the base's. `?open=confirm|typed` opens that overlay on load
// (the shots and the suite use it); the buttons open the same ones by hand.
import { Button } from "@tavrix/components/button";
import { Skeleton } from "@tavrix/components/skeleton";
import { Toaster } from "@tavrix/components/toaster";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { TESTID } from "../../../../scripts/testids.ts";
import {
  ConfirmGate, HostPicker, KeyBar, SplitPane, StatusPill, TabStrip, WorkspaceTree, ROW_STATES, toast, type ParsedTreeId, type SplitDirection,
  type TreeNaming,
} from "../../../components/kit/index.ts";
import { DEFAULT_KEY_BAR } from "../../../lib/client/keys.ts";
import { useT } from "../../../lib/i18n.ts";
import { STATE_WORD, paneRowState } from "../../../ui/explorer/labels.ts";
import { HOSTS, MACHINES, TABS } from "./fixtures.ts";

function Section({ id, title, note, children }: { id: string; title: string; note: string; children: ReactNode }) {
  return (
    <section data-testid={id} data-kit-section className="mt-10 border-t border-line pt-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 max-w-3xl text-sm text-muted">{note}</p>
      <div className="mt-4 flex flex-col gap-6">{children}</div>
    </section>
  );
}

function State({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{name}</h3>
      {children}
    </div>
  );
}

export function Gallery() {
  const { t } = useT();
  const [last, setLast] = useState("none");
  const [tabs, setTabs] = useState(TABS);
  const [active, setActive] = useState<string | null>("agent");
  const [ratios, setRatios] = useState<Record<SplitDirection, number>>({ right: 0.5, down: 0.4 });
  const [host, setHost] = useState<string | null>("desk");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [ctrl, setCtrl] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [typedOpen, setTypedOpen] = useState(false);
  const [hostsLoaded, setHostsLoaded] = useState(false);

  useEffect(() => {
    const open = new URLSearchParams(window.location.search).get("open");
    if (open === "confirm") setConfirmOpen(true);
    if (open === "typed") setTypedOpen(true);
    // "Loading" is a real state of the host list; it settles a moment after mount, as a socket would.
    const timer = window.setTimeout(() => setHostsLoaded(true), 400);
    return () => window.clearTimeout(timer);
  }, []);

  const naming = useMemo<TreeNaming>(
    () => ({ machineLabel: (m) => m.name, spaceLabel: (s) => s.label, tabLabel: (tab) => tab.label, paneLabel: (p) => p.label, laneOf: paneRowState }),
    [],
  );
  const stateWords = useMemo(() => ({
    online: t(STATE_WORD.online), connecting: t(STATE_WORD.connecting), offline: t(STATE_WORD.offline), saved: t(STATE_WORD.saved),
  }), [t]);
  const closeTab = (id: string) => {
    setTabs((list) => list.filter((tab) => tab.id !== id));
    setActive((current) => (current === id ? null : current));
    setLast(`closed ${id}`);
  };
  const picked = (item: ParsedTreeId) => setLast(`picked ${item.kind} ${item.keys.join("/")}`);

  return (
    <>
      <Toaster />
      <p data-testid={TESTID.kit.lastEvent} className="sr-only" aria-live="polite">{last}</p>

      <Section id={TESTID.kit.sectionPill} title="StatusPill" note="Adapts the base badge. Pill with its word, the dot alone (word as accessible name), both sizes.">
        <State name="pill, every state">
          <div className="flex flex-wrap items-center gap-3">{ROW_STATES.map((state) => <StatusPill key={state} state={state} />)}</div>
        </State>
        <State name="dot only, md">
          <div className="flex flex-wrap items-center gap-3">{ROW_STATES.map((state) => <StatusPill key={state} state={state} dot size="md" />)}</div>
        </State>
      </Section>

      <Section id={TESTID.kit.sectionToast} title="toast" note="Adapts the base toaster. ok and info settle after 3 s, warning, danger and anything with an action stay 8 s.">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" data-testid={TESTID.kit.toastOk} onClick={() => toast({ tone: "ok", message: "Saved: Theme" })}>ok</Button>
          <Button variant="secondary" size="sm" onClick={() => toast({ tone: "info", message: "Checked again just now." })}>info</Button>
          <Button variant="secondary" size="sm" onClick={() => toast({ tone: "warning", message: "pi-worker needs you" })}>warning</Button>
          <Button variant="secondary" size="sm" data-testid={TESTID.kit.toastDanger} onClick={() => toast({ tone: "danger", message: "Could not save notes.md" })}>danger</Button>
          <Button variant="secondary" size="sm" onClick={() => toast({ tone: "ok", message: "Tab closed", action: { label: t("kit.toaster.undo"), onSelect: () => setLast("undo") } })}>with action</Button>
        </div>
      </Section>

      <Section id={TESTID.kit.sectionTabs} title="TabStrip" note="New: the base has no tabs. Lane dot, waiting count, close button; arrows, Home and End move and select.">
        <State name="live, closable (focus a tab and press arrows)">
          <TabStrip tabs={tabs} activeId={active} onSelect={(id) => { setActive(id); setLast(`select ${id}`); }} onClose={closeTab} label="Tabs" closeLabel={(tab) => `${t("tab.close")}: ${tab.label}`} />
        </State>
        <State name="empty">
          <TabStrip tabs={[]} activeId={null} onSelect={() => undefined} label="No tabs" closeLabel={() => ""} />
          <p className="mt-1 text-sm text-muted">No tabs open.</p>
        </State>
        <State name="nothing active">
          <TabStrip tabs={TABS.slice(0, 2)} activeId={null} onSelect={() => undefined} label="Inactive tabs" closeLabel={(tab) => tab.label} />
        </State>
      </Section>

      <Section id={TESTID.kit.sectionSplit} title="SplitPane" note="Adapts the base resizable. Herdr's ratio and right/down; neither half goes below 10%. Drag, arrow keys, double-click to reset.">
        {(["right", "down"] as const).map((direction) => (
          <State key={direction} name={`${direction}, ratio ${ratios[direction].toFixed(2)}`}>
            <div className="h-40 rounded-md border border-line">
              <SplitPane
                direction={direction}
                ratio={ratios[direction]}
                onRatioChange={(ratio) => setRatios((current) => ({ ...current, [direction]: ratio }))}
                dividerLabel={`Divider ${direction}`}
                first={<div className="h-full p-3 text-sm">first</div>}
                second={<div className="h-full p-3 text-sm">second</div>}
              />
            </div>
          </State>
        ))}
        <Button variant="secondary" size="sm" onClick={() => setRatios({ right: 0.5, down: 0.4 })}>reset ratios (from outside)</Button>
      </Section>

      <Section id={TESTID.kit.sectionTree} title="WorkspaceTree" note="Adapts the base tree-view. Host, space, tab, pane from the explorer model; lane and connection dots, waiting counts.">
        <State name="populated">
          <WorkspaceTree machines={MACHINES} naming={naming} stateWord={(state) => stateWords[state]} aria-label={t("explorer.spacesAndPanesAria")} emptyText="Empty" expanded={expanded} onExpandedChange={setExpanded} onPick={picked} />
        </State>
        <State name="empty">
          <WorkspaceTree machines={[]} naming={naming} stateWord={(state) => stateWords[state]} aria-label="No machines" emptyText={t("explorer.emptyNothingTitle")} />
          <p className="mt-1 text-sm text-muted">{t("explorer.emptyNothingTitle")}</p>
        </State>
      </Section>

      <Section id={TESTID.kit.sectionHost} title="HostPicker" note="Adapts the base select. A host's name, state dot and address (never a token).">
        <State name="loading">
          {hostsLoaded ? <p className="text-sm text-muted">Loaded.</p> : <Skeleton height={32} />}
        </State>
        <State name="populated">
          <HostPicker hosts={HOSTS} value={host} onChange={(id) => { setHost(id); setLast(`host ${id}`); }} words={stateWords} label="Host" placeholder="Choose a host" />
        </State>
        <State name="empty">
          <HostPicker hosts={[]} value={null} onChange={() => undefined} words={stateWords} label="Host (none paired)" placeholder="No hosts" />
        </State>
        <State name="error">
          <HostPicker hosts={HOSTS} value={null} onChange={() => undefined} words={stateWords} label="Host (error)" placeholder="Choose a host" error="Pick a host to continue." />
        </State>
        <State name="disabled">
          <HostPicker hosts={HOSTS} value="desk" onChange={() => undefined} words={stateWords} label="Host (disabled)" placeholder="Choose a host" disabled />
        </State>
      </Section>

      <Section id={TESTID.kit.sectionConfirm} title="ConfirmGate" note="Adapts the base dialog. The single gate is the base AlertDialog; the typed word is the second gate.">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" data-testid={TESTID.kit.openConfirm} onClick={() => setConfirmOpen(true)}>open: single gate</Button>
          <Button variant="destructive" size="sm" data-testid={TESTID.kit.openConfirmTyped} onClick={() => setTypedOpen(true)}>open: typed gate</Button>
        </div>
        <ConfirmGate open={confirmOpen} onOpenChange={setConfirmOpen} title="Close tab?" description="Its panes will stop." confirmLabel="Close tab" danger onConfirm={() => setLast("confirmed single")} />
        <ConfirmGate open={typedOpen} onOpenChange={setTypedOpen} title="Reset all settings?" description="This cannot be undone." confirmLabel="Reset all settings" danger typedIntent="reset" onConfirm={() => setLast("confirmed typed")} />
      </Section>

      <Section id={TESTID.kit.sectionKeys} title="KeyBar" note="New: the phone key row. Ctrl and Alt are sticky (aria-pressed); keys and spoken names come from lib/client/keys.ts.">
        <State name="default row">
          <KeyBar keys={DEFAULT_KEY_BAR} ctrl={ctrl} onKey={(key) => { if (key === "Ctrl") setCtrl((value) => !value); setLast(`key ${key}`); }} label={t("keybar.keys")} />
        </State>
        <State name="disabled">
          <KeyBar keys={DEFAULT_KEY_BAR.slice(0, 6)} onKey={() => undefined} label="Terminal keys (disabled)" disabled />
        </State>
        <State name="empty">
          <KeyBar keys={[]} onKey={() => undefined} label="No keys" />
          <p className="mt-1 text-sm text-muted">No keys chosen.</p>
        </State>
      </Section>
    </>
  );
}
