"use client";

/*
 * The shell (ticket 11, 05-screens §10): the frame every view sits in. A top bar (view switch as real links, the palette,
 * New…, the Explorer toggle, the menu), the Explorer beside the view on a wide screen or as a sheet on a phone, the view
 * itself inside an error boundary, and the status bar. It owns the palette's global keys, the palette, the New… dialog
 * and the deep-link question; the views own nothing of it. Static: it reads no data on the server and draws no words
 * until the stored language is in memory (the same O8 rule as ViewMount), so a Vietnamese device never sees English.
 * The Workbench's own frame and phone chrome are NOT touched: it keeps its h-dvh main, which `.shell-content` resizes
 * to the space the bar leaves it (globals.css).
 */
import { Dialog } from "@tavrix/components/dialog";
import { usePathname } from "next/navigation";
import { useCallback, useState, useSyncExternalStore, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ExplorerPanel } from "@/components/explorer/ExplorerPanel";
import { useBackLayer } from "@/lib/client/back-layers";
import { usePhone } from "@/lib/client/use-phone";
import { useT } from "@/lib/i18n";
import { langSettled, langSettledOnServer, subscribeLangReady } from "@/ui/route/lang-ready";
import { AwayNotice } from "./AwayNotice";
import { DeepLinkChooser } from "./DeepLinkChooser";
import { NewDialog } from "./NewDialog";
import { PaletteDialog } from "./PaletteDialog";
import { ShellHeader } from "./ShellHeader";
import { ShellMenu } from "./ShellMenu";
import { EXPLORER_OPEN_KEY, useExplorerState, useShellKeys, useShellPaletteSources, type ExplorerState } from "./shell-state";
import { viewPathOf } from "./shell-model";
import { StatusBar } from "./StatusBar";
import { ViewErrorBoundary } from "./ViewErrorBoundary";

export { EXPLORER_OPEN_KEY };

const EXPLORER_MIN_WIDTH_PX = 220;
/** Views whose frame is the kit's `screens/app-shell` (kit-first K3); the rest keep this frame until their ticket. */
const KIT_FRAMED: ReadonlySet<string> = new Set(["/agents"]);

/** Chỉ vẽ khi palette gọi "Test the error page": ném trong lúc render để ranh giới lỗi có việc để làm. */
function Bomb(): never {
  throw new Error("Test error thrown by the palette");
}

type NewView = "workbench" | "agents" | "machines" | "insights" | "catalog";
const NEW_VIEW: Readonly<Record<string, NewView>> = { "/w": "workbench", "/agents": "agents", "/machines": "machines", "/insights": "insights", "/catalog": "catalog" };

interface OverlayProps {
  readonly sheetOpen: boolean;
  readonly explorer: ExplorerState;
  readonly pathname: string;
  readonly newView: NewView;
  readonly paletteOpen: boolean;
  readonly setPaletteOpen: (open: boolean) => void;
  readonly newOpen: boolean;
  readonly setNewOpen: (open: boolean) => void;
  readonly menuOpen: boolean;
  readonly setMenuOpen: (open: boolean) => void;
}

/** Mọi hộp thoại của shell: tấm Explorer (điện thoại), palette, New…, menu ⋯, câu hỏi deep-link, thẻ vắng mặt. */
function ShellOverlays(props: OverlayProps) {
  const { t } = useT();
  const { sheetOpen, explorer, pathname, newView, paletteOpen, setPaletteOpen, newOpen, setNewOpen, menuOpen, setMenuOpen } = props;
  return (
    <>
      <Dialog open={sheetOpen} onOpenChange={(next) => { if (!next) explorer.close(); }} title={t("shell5.explorerTitle")} size="sm" closeLabel={t("common.close")}>
        <ExplorerPanel onNavigate={explorer.close} />
      </Dialog>
      <PaletteDialog open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <NewDialog open={newOpen} view={newView} onClose={() => setNewOpen(false)} />
      <ShellMenu open={menuOpen} pathname={pathname} onClose={() => setMenuOpen(false)} onPalette={() => setPaletteOpen(true)} onNew={() => setNewOpen(true)} />
      <DeepLinkChooser />
      <AwayNotice />
    </>
  );
}

export function ShellFrame({ children }: { children: ReactNode }) {
  const ready = useSyncExternalStore(subscribeLangReady, langSettled, langSettledOnServer);
  const pathname = usePathname();
  const phone = usePhone();
  const explorer = useExplorerState(phone);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [boom, setBoom] = useState(false);
  const current = viewPathOf(pathname);
  const throwTest = useCallback(() => setBoom(true), []);
  const openPalette = useCallback(() => setPaletteOpen(true), []);

  useShellPaletteSources(explorer.toggle, throwTest);
  useShellKeys(openPalette, explorer.toggle);
  const sheetOpen = phone && explorer.open;
  useBackLayer(sheetOpen, explorer.close);

  const overlays = ready ? (
    <ShellOverlays
      sheetOpen={sheetOpen} explorer={explorer} pathname={pathname} newView={NEW_VIEW[current] ?? "workbench"}
      paletteOpen={paletteOpen} setPaletteOpen={setPaletteOpen} newOpen={newOpen} setNewOpen={setNewOpen}
      menuOpen={menuOpen} setMenuOpen={setMenuOpen}
    />
  ) : null;

  // kit-first K3: a view built on a kit screen brings `screens/app-shell` as its frame; the old bar, Explorer and status
  // bar step aside for it, the palette, New…, deep-link question and away notice stay.
  if (KIT_FRAMED.has(current)) {
    return (
      <div data-testid={TESTID.shell.frame} data-frame="kit" className="h-dvh min-h-0 bg-(--aui-page) text-(--aui-text)">
        <div data-testid={TESTID.shell.content} className="h-full min-h-0">
          <ViewErrorBoundary view={current} onReset={() => setBoom(false)}>{boom ? <Bomb /> : children}</ViewErrorBoundary>
        </div>
        {overlays}
      </div>
    );
  }

  return (
    <div data-testid={TESTID.shell.frame} className="flex h-dvh min-h-0 flex-col bg-(--aui-page) text-(--aui-text)">
      <ShellHeader
        ready={ready} phone={phone} current={current} explorerOpen={explorer.open}
        onToggleExplorer={explorer.toggle} onPalette={openPalette} onNew={() => setNewOpen(true)} onMenu={() => setMenuOpen(true)}
      />
      <div className="flex min-h-0 flex-1">
        {ready && explorer.open && !phone ? (
          <div className="shell-explorer min-h-0 shrink-0 overflow-hidden border-r border-(--aui-border)" style={{ width: `${explorer.width}%`, minWidth: EXPLORER_MIN_WIDTH_PX }}>
            <ExplorerPanel />
          </div>
        ) : null}
        <div data-testid={TESTID.shell.content} className="shell-content min-h-0 min-w-0 flex-1 overflow-y-auto">
          <ViewErrorBoundary view={current} onReset={() => setBoom(false)}>{boom ? <Bomb /> : children}</ViewErrorBoundary>
        </div>
      </div>
      {ready ? <StatusBar /> : null}
      {overlays}
    </div>
  );
}
