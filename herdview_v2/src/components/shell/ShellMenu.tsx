"use client";

/*
 * The phone chrome's ⋯ menu and, on desktop, the same list behind the "Menu" button (ticket 11, matrix `ux-frame`):
 * the view switch, the palette, New…, the Tips panel, the install row and the update row. One dialog (a bottom sheet
 * at phone width, from the base dialog) so every control is 44 px and inside the viewport. The update row shows only
 * while a new shell has arrived and offers the one button that reloads at once (the arrival itself needs no press:
 * app/providers/update.ts). Base: dialog, button, tips-panel.
 */
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { TipsPanel, type Tip } from "@tavrix/components/tips-panel";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { updateNow, useUpdateState } from "@/app/providers/UpdateProvider";
import { installHintKey, installStateOf, settingsLink, TIPS_KEY, useBackLayer, type BeforeInstallPrompt } from "@/lib/client/back-layers";
import { setPref } from "@/lib/client/prefs";
import { useT } from "@/lib/i18n";
import { afterLayerClosed } from "./after-layer";
import { VIEW_ITEMS, viewPathOf } from "./shell-model";

interface Props {
  open: boolean;
  pathname: string;
  onClose(): void;
  onPalette(): void;
  onNew(): void;
}

const platformOf = (): "ios" | "android" | "desktop" => {
  const agent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(agent)) return "ios";
  return /Android/.test(agent) ? "android" : "desktop";
};

/** `beforeinstallprompt` fires once, early: keep the event, hand it to whoever asks. */
function useInstallEvent(): BeforeInstallPrompt | null {
  const [event, setEvent] = useState<BeforeInstallPrompt | null>(null);
  useEffect(() => {
    const keep = (raw: Event): void => { raw.preventDefault(); setEvent(raw as unknown as BeforeInstallPrompt); };
    const done = (): void => setEvent(null);
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", done);
    return () => { window.removeEventListener("beforeinstallprompt", keep); window.removeEventListener("appinstalled", done); };
  }, []);
  return event;
}

/** Đóng menu rồi mới chạy việc tiếp: lớp cũ phải đóng xong để focus và back-layer không dẫm nhau. */
const closeThen = (onClose: () => void, next: () => void): void => { onClose(); afterLayerClosed(next); };

function ViewLinks({ current, onClose }: { current: string; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  // Opening the menu is the intent (the phone's view switch lives here): the other views are prefetched now, not on load.
  useEffect(() => { for (const item of VIEW_ITEMS) if (item.path !== current) router.prefetch(item.path); }, [router, current]);
  return (
    <nav aria-label={t("shell.views")} className="flex flex-col gap-1">
      {VIEW_ITEMS.map((item) => (
        <Link
          key={item.path}
          href={item.path}
          prefetch={false}
          aria-current={item.path === current ? "page" : undefined}
          data-testid={TESTID.shell.navLink}
          onClick={(event) => { event.preventDefault(); closeThen(onClose, () => router.push(item.path)); }}
          className="flex min-h-11 items-center rounded-md px-3 hover:bg-(--aui-subtle) aria-[current=page]:font-semibold aria-[current=page]:bg-(--aui-subtle)"
        >
          {t(item.labelKey)}
        </Link>
      ))}
    </nav>
  );
}

interface ActionProps { onClose(): void; onPalette(): void; onNew(): void; onTips(): void }

function MenuActions({ onClose, onPalette, onNew, onTips }: ActionProps) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" className="min-h-11" onClick={() => closeThen(onClose, onPalette)}>{t("palette.commands")}</Button>
      <Button variant="secondary" size="sm" className="min-h-11" onClick={() => closeThen(onClose, onNew)}>{t("palette.new")}</Button>
      <Button variant="ghost" size="sm" className="min-h-11" data-testid={TESTID.shell.tipsOpen} onClick={onTips}>{t("tips.show")}</Button>
      <Button variant="ghost" size="sm" className="min-h-11" onClick={() => closeThen(onClose, () => { window.location.hash = settingsLink(); })}>{t("shell.settings")}</Button>
    </div>
  );
}

function InstallRow({ installEvent }: { installEvent: BeforeInstallPrompt | null }) {
  const { t } = useT();
  const ready = installStateOf(installEvent).state === "ready";
  return (
    <div data-testid={TESTID.shell.installRow} className="flex flex-col gap-1 rounded-md border border-(--aui-border) p-3">
      <strong className="font-medium">{t("install.title")}</strong>
      <span className="text-(--aui-muted)">{ready ? t("install.desc") : t(installHintKey(platformOf()))}</span>
      {ready ? (
        <Button variant="primary" size="sm" className="min-h-11 self-start" data-testid={TESTID.shell.installButton} onClick={() => void installEvent?.prompt()}>{t("install.button")}</Button>
      ) : null}
    </div>
  );
}

function UpdateRow() {
  const { t } = useT();
  return (
    <div data-testid={TESTID.shell.updateRow} role="status" className="flex items-center justify-between gap-2 rounded-md border border-(--aui-border) p-3">
      <span>{t("shell.updateReady")}</span>
      <Button variant="primary" size="sm" className="min-h-11" data-testid={TESTID.shell.updateNow} onClick={updateNow}>{t("shell.reload")}</Button>
    </div>
  );
}

/** Hai mẹo của panel Tips: mở palette và mở Workbench; mỗi mẹo đóng panel + menu rồi mới chạy. */
function useMenuTips(props: Pick<Props, "onClose" | "onPalette">, closeTipsPanel: () => void): Tip[] {
  const { t } = useT();
  const router = useRouter();
  const { onClose, onPalette } = props;
  return useMemo<Tip[]>(() => [
    { id: "palette", title: t("tips.openPalette"), description: t("tips.palette", { keys: "Ctrl K" }), action: t("tips.openPalette"), primary: true, onAction: () => { closeTipsPanel(); closeThen(onClose, onPalette); } },
    { id: "find", title: t("view.workbench"), description: t("tips.find", { keys: "Ctrl F" }), action: t("tips.openWorkbench"), onAction: () => { closeTipsPanel(); closeThen(onClose, () => router.push("/w")); } },
  ], [t, onClose, onPalette, router, closeTipsPanel]);
}

export function ShellMenu({ open, pathname, onClose, onPalette, onNew }: Props) {
  const { t } = useT();
  const update = useUpdateState();
  const installEvent = useInstallEvent();
  const [tipsOpen, setTipsOpen] = useState(false);
  useBackLayer(open, onClose);
  const standalone = typeof window !== "undefined" && window.matchMedia?.("(display-mode: standalone)").matches === true;
  const closeTipsPanel = useCallback(() => setTipsOpen(false), []);
  const tips = useMenuTips({ onClose, onPalette }, closeTipsPanel);
  const closeTips = (): void => { setPref(TIPS_KEY, true); setTipsOpen(false); onClose(); };

  return (
    <>
      <Dialog open={open && !tipsOpen} onOpenChange={(next) => { if (!next) onClose(); }} title={t("shell.menu")} size="sm" closeLabel={t("common.close")} data-testid={TESTID.shell.menu}>
        <div className="flex flex-col gap-3 text-sm">
          <ViewLinks current={viewPathOf(pathname)} onClose={onClose} />
          <MenuActions onClose={onClose} onPalette={onPalette} onNew={onNew} onTips={() => setTipsOpen(true)} />
          {!standalone ? <InstallRow installEvent={installEvent} /> : null}
          {update.ready ? <UpdateRow /> : null}
        </div>
      </Dialog>
      <Dialog open={open && tipsOpen} onOpenChange={(next) => { if (!next) closeTips(); }} title={t("tips.title")} size="sm" closeLabel={t("common.close")} data-testid={TESTID.shell.tips}>
        <TipsPanel title={t("tips.title")} tips={tips} onClose={closeTips} closeLabel={t("common.close")} />
      </Dialog>
    </>
  );
}
