"use client";

/* Thanh trên của shell: nút Explorer, chuyển view (link thật), palette, New…, menu ⋯. */
import { Button } from "@tavrix/components/button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TESTID } from "../../../scripts/testids.ts";
import { useT } from "@/lib/i18n";
import { VIEW_ITEMS } from "./shell-model";

const ICON_BUTTON_CLASS = "min-h-9 min-w-9! pointer-coarse:min-h-11 pointer-coarse:min-w-11!";
const NAV_LINK_CLASS = "flex min-h-9 items-center whitespace-nowrap rounded-md px-3 text-sm hover:bg-(--aui-subtle) focus-visible:outline-2 focus-visible:outline-(--aui-focus) aria-[current=page]:bg-(--aui-subtle) aria-[current=page]:font-semibold";

interface HeaderProps {
  /** Chưa biết ngôn ngữ thì chỉ vẽ khung rỗng (quy tắc O8): không để lộ chữ tiếng Anh. */
  readonly ready: boolean;
  readonly phone: boolean;
  readonly current: string;
  readonly explorerOpen: boolean;
  readonly onToggleExplorer: () => void;
  readonly onPalette: () => void;
  readonly onNew: () => void;
  readonly onMenu: () => void;
}

function ViewSwitch({ phone, current }: { phone: boolean; current: string }) {
  const { t } = useT();
  const router = useRouter();
  // Prefetch on intent, not on sight (owner, 2026-12-11): a view's code is fetched when the pointer or the focus reaches
  // its link, so the first move is quick on a slow link while the first load stays as light as v1's (O2).
  const intent = (path: string) => () => router.prefetch(path);
  if (phone) return <span className="min-w-0 flex-1 truncate px-1 text-sm font-medium">{t(VIEW_ITEMS.find((item) => item.path === current)?.labelKey ?? "view.workbench")}</span>;
  return (
    <nav aria-label={t("shell.views")} className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
      {VIEW_ITEMS.map((item) => (
        <Link key={item.path} href={item.path} prefetch={false} onPointerEnter={intent(item.path)} onFocus={intent(item.path)} onTouchStart={intent(item.path)} data-testid={TESTID.shell.navLink} aria-current={item.path === current ? "page" : undefined} className={NAV_LINK_CLASS}>
          {t(item.labelKey)}
        </Link>
      ))}
    </nav>
  );
}

function HeaderButtons({ phone, current, explorerOpen, onToggleExplorer, onPalette, onNew, onMenu }: Omit<HeaderProps, "ready">) {
  const { t } = useT();
  return (
    <>
      <Button
        variant="ghost" size="sm" className={ICON_BUTTON_CLASS}
        data-testid={TESTID.shell.explorerToggle} aria-pressed={explorerOpen}
        aria-label={explorerOpen ? t("nav.hideExplorer") : t("nav.showExplorer")} onClick={onToggleExplorer}
      >
        ☰
      </Button>
      <ViewSwitch phone={phone} current={current} />
      {!phone ? (
        <>
          <Button variant="ghost" size="sm" data-testid={TESTID.shell.paletteOpen} onClick={onPalette}>{t("palette.commands")}</Button>
          <Button variant="secondary" size="sm" data-testid={TESTID.shell.newOpen} onClick={onNew}>{t("palette.new")}</Button>
        </>
      ) : null}
      <Button variant="ghost" size="sm" className={ICON_BUTTON_CLASS} data-testid={TESTID.shell.menuOpen} aria-label={t("shell.menuAria")} onClick={onMenu}>⋯</Button>
    </>
  );
}

export function ShellHeader({ ready, ...buttons }: HeaderProps) {
  return (
    <header data-testid={TESTID.shell.nav} className="flex min-h-11 shrink-0 items-center gap-1 border-b border-(--aui-border) px-2">
      {ready ? <HeaderButtons {...buttons} /> : null}
    </header>
  );
}
