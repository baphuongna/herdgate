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
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ExplorerPanel } from "@/components/explorer/ExplorerPanel";
import { settingsPaletteActions } from "@/components/settings/SettingsLayer";
import { EXPLORER_DEFAULT, EXPLORER_WIDTH_KEY, explorerWidthOf, settingsLink, useBackLayer } from "@/lib/client/back-layers";
import { registerPaletteActions } from "@/lib/client/palette-registry";
import { getPref, setPref } from "@/lib/client/prefs";
import { usePhone } from "@/lib/client/use-phone";
import { useT } from "@/lib/i18n";
import { langSettled, langSettledOnServer, subscribeLangReady } from "@/ui/route/lang-ready";
import { DeepLinkChooser } from "./DeepLinkChooser";
import { NewDialog } from "./NewDialog";
import { PaletteDialog } from "./PaletteDialog";
import { registerScreenPaletteActions } from "./palette-sources";
import { ShellMenu } from "./ShellMenu";
import { shellKeyOf, shellPaletteActions, VIEW_ITEMS, viewPathOf } from "./shell-model";
import { StatusBar } from "./StatusBar";
import { ViewErrorBoundary } from "./ViewErrorBoundary";

export const EXPLORER_OPEN_KEY = "s11.explorerOpen";

/** Chỉ vẽ khi palette gọi "Test the error page": ném trong lúc render để ranh giới lỗi có việc để làm. */
function Bomb(): never {
  throw new Error("Test error thrown by the palette");
}

/** Phím của terminal (Ctrl+K, tiền tố Ctrl+B) thuộc về terminal: shell không nuốt chúng khi focus đang ở đó. */
const inTerminal = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest(`.xterm, [data-testid="workbench-pane-terminal"]`) !== null;

type NewView = "workbench" | "agents" | "machines" | "insights" | "catalog";
const NEW_VIEW: Readonly<Record<string, NewView>> = { "/w": "workbench", "/agents": "agents", "/machines": "machines", "/insights": "insights", "/catalog": "catalog" };

export function ShellFrame({ children }: { children: ReactNode }) {
  const ready = useSyncExternalStore(subscribeLangReady, langSettled, langSettledOnServer);
  const pathname = usePathname();
  const router = useRouter();
  const phone = usePhone();
  const { t } = useT();
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [explorerWidth, setExplorerWidth] = useState(EXPLORER_DEFAULT);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [boom, setBoom] = useState(false);
  const current = viewPathOf(pathname);

  // Cạnh Explorer đọc sau khi mount (HTML tĩnh không biết pref của thiết bị): rộng thì mở sẵn, điện thoại thì đóng.
  useEffect(() => {
    setExplorerWidth(explorerWidthOf(getPref(EXPLORER_WIDTH_KEY, EXPLORER_DEFAULT)));
  }, []);
  // Điện thoại: Explorer là tấm trượt, luôn đóng khi vào và khi qua ngưỡng; pref chỉ của khung rộng.
  useEffect(() => {
    setExplorerOpen(phone ? false : getPref(EXPLORER_OPEN_KEY, true));
  }, [phone]);
  const toggleExplorer = useCallback(() => {
    setExplorerOpen((open) => { if (!phone) setPref(EXPLORER_OPEN_KEY, !open); return !open; });
  }, [phone]);

  // Nhóm "go" và "app" của palette; 08 và 09 đăng ký nhóm của họ riêng (palette-registry.ts).
  useEffect(() => registerPaletteActions("shell", () => shellPaletteActions({
    go: (path) => router.push(path),
    toggleExplorer,
    openSettings: () => { window.location.hash = settingsLink(); },
    throwTest: () => setBoom(true),
  })), [router, toggleExplorer]);
  // Nhóm "agents" (08) và "settings" (09): dữ liệu thuần của họ, nối ở palette-sources.ts.
  useEffect(() => registerScreenPaletteActions((href) => router.push(href), settingsPaletteActions), [router]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const key = shellKeyOf(event);
      if (!key || inTerminal(event.target)) return;
      event.preventDefault();
      if (key.kind === "palette") setPaletteOpen(true);
      else if (key.kind === "explorer") toggleExplorer();
      else router.push(key.path);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, toggleExplorer]);

  const sheetOpen = phone && explorerOpen;
  useBackLayer(sheetOpen, () => setExplorerOpen(false));
  const newView = useMemo<NewView>(() => NEW_VIEW[current] ?? "workbench", [current]);

  return (
    <div data-testid={TESTID.shell.frame} className="flex h-dvh min-h-0 flex-col bg-(--aui-page) text-(--aui-text)">
      <header data-testid={TESTID.shell.nav} className="flex min-h-11 shrink-0 items-center gap-1 border-b border-(--aui-border) px-2">
        {ready ? (
          <>
            <Button
              variant="ghost" size="sm" className="min-h-9 min-w-9! pointer-coarse:min-h-11 pointer-coarse:min-w-11!"
              data-testid={TESTID.shell.explorerToggle} aria-pressed={explorerOpen}
              aria-label={explorerOpen ? t("nav.hideExplorer") : t("nav.showExplorer")} onClick={toggleExplorer}
            >
              ☰
            </Button>
            {phone ? <span className="min-w-0 flex-1 truncate px-1 text-sm font-medium">{t(VIEW_ITEMS.find((item) => item.path === current)?.labelKey ?? "view.workbench")}</span> : (
              <nav aria-label={t("shell.views")} className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                {VIEW_ITEMS.map((item) => (
                  <Link
                    key={item.path} href={item.path} data-testid={TESTID.shell.navLink} aria-current={item.path === current ? "page" : undefined}
                    className="flex min-h-9 items-center whitespace-nowrap rounded-md px-3 text-sm hover:bg-(--aui-subtle) focus-visible:outline-2 focus-visible:outline-(--aui-focus) aria-[current=page]:bg-(--aui-subtle) aria-[current=page]:font-semibold"
                  >
                    {t(item.labelKey)}
                  </Link>
                ))}
              </nav>
            )}
            {!phone ? (
              <>
                <Button variant="ghost" size="sm" data-testid={TESTID.shell.paletteOpen} onClick={() => setPaletteOpen(true)}>{t("palette.commands")}</Button>
                <Button variant="secondary" size="sm" data-testid={TESTID.shell.newOpen} onClick={() => setNewOpen(true)}>{t("palette.new")}</Button>
              </>
            ) : null}
            <Button variant="ghost" size="sm" className="min-h-9 min-w-9! pointer-coarse:min-h-11 pointer-coarse:min-w-11!" data-testid={TESTID.shell.menuOpen} aria-label={t("shell.menuAria")} onClick={() => setMenuOpen(true)}>⋯</Button>
          </>
        ) : null}
      </header>

      <div className="flex min-h-0 flex-1">
        {ready && explorerOpen && !phone ? (
          <div className="shell-explorer min-h-0 shrink-0 overflow-hidden border-r border-(--aui-border)" style={{ width: `${explorerWidth}%`, minWidth: 220 }}>
            <ExplorerPanel />
          </div>
        ) : null}
        <div data-testid={TESTID.shell.content} className="shell-content min-h-0 min-w-0 flex-1 overflow-y-auto">
          <ViewErrorBoundary view={current} onReset={() => setBoom(false)}>{boom ? <Bomb /> : children}</ViewErrorBoundary>
        </div>
      </div>

      {ready ? <StatusBar /> : null}

      {ready ? (
        <>
          <Dialog open={sheetOpen} onOpenChange={(next) => { if (!next) setExplorerOpen(false); }} title={t("shell5.explorerTitle")} size="sm" closeLabel={t("common.close")}>
            <ExplorerPanel onNavigate={() => setExplorerOpen(false)} />
          </Dialog>
          <PaletteDialog open={paletteOpen} onClose={() => setPaletteOpen(false)} />
          <NewDialog open={newOpen} view={newView} onClose={() => setNewOpen(false)} />
          <ShellMenu open={menuOpen} pathname={pathname} onClose={() => setMenuOpen(false)} onPalette={() => setPaletteOpen(true)} onNew={() => setNewOpen(true)} />
          <DeepLinkChooser />
        </>
      ) : null}
    </div>
  );
}
