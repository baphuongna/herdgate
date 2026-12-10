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
import { useEffect, useMemo, useState } from "react";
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

export function ShellMenu({ open, pathname, onClose, onPalette, onNew }: Props) {
  const { t } = useT();
  const router = useRouter();
  const update = useUpdateState();
  const installEvent = useInstallEvent();
  const install = installStateOf(installEvent);
  const [tipsOpen, setTipsOpen] = useState(false);
  useBackLayer(open, onClose);
  const current = viewPathOf(pathname);
  const standalone = typeof window !== "undefined" && window.matchMedia?.("(display-mode: standalone)").matches === true;

  const tips = useMemo<Tip[]>(() => [
    { id: "palette", title: t("tips.openPalette"), description: t("tips.palette", { keys: "Ctrl K" }), action: t("tips.openPalette"), primary: true, onAction: () => { setTipsOpen(false); onClose(); afterLayerClosed(onPalette); } },
    { id: "find", title: t("view.workbench"), description: t("tips.find", { keys: "Ctrl F" }), action: t("tips.openWorkbench"), onAction: () => { setTipsOpen(false); onClose(); afterLayerClosed(() => router.push("/w")); } },
  ], [t, onClose, onPalette, router]);

  const closeTips = (): void => { setPref(TIPS_KEY, true); setTipsOpen(false); onClose(); };

  return (
    <>
      <Dialog open={open && !tipsOpen} onOpenChange={(next) => { if (!next) onClose(); }} title={t("shell.menu")} size="sm" closeLabel={t("common.close")} data-testid={TESTID.shell.menu}>
        <div className="flex flex-col gap-3 text-sm">
          <nav aria-label={t("shell.views")} className="flex flex-col gap-1">
            {VIEW_ITEMS.map((item) => (
              <Link
                key={item.path}
                href={item.path}
                aria-current={item.path === current ? "page" : undefined}
                data-testid={TESTID.shell.navLink}
                onClick={(event) => { event.preventDefault(); onClose(); afterLayerClosed(() => router.push(item.path)); }}
                className="flex min-h-11 items-center rounded-md px-3 hover:bg-(--aui-subtle) aria-[current=page]:font-semibold aria-[current=page]:bg-(--aui-subtle)"
              >
                {t(item.labelKey)}
              </Link>
            ))}
          </nav>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" className="min-h-11" onClick={() => { onClose(); afterLayerClosed(onPalette); }}>{t("palette.commands")}</Button>
            <Button variant="secondary" size="sm" className="min-h-11" onClick={() => { onClose(); afterLayerClosed(onNew); }}>{t("palette.new")}</Button>
            <Button variant="ghost" size="sm" className="min-h-11" data-testid={TESTID.shell.tipsOpen} onClick={() => setTipsOpen(true)}>{t("tips.show")}</Button>
            <Button variant="ghost" size="sm" className="min-h-11" onClick={() => { onClose(); afterLayerClosed(() => { window.location.hash = settingsLink(); }); }}>{t("shell.settings")}</Button>
          </div>
          {!standalone ? (
            <div data-testid={TESTID.shell.installRow} className="flex flex-col gap-1 rounded-md border border-(--aui-border) p-3">
              <strong className="font-medium">{t("install.title")}</strong>
              <span className="text-(--aui-muted)">{install.state === "ready" ? t("install.desc") : t(installHintKey(platformOf()))}</span>
              {install.state === "ready" ? (
                <Button variant="primary" size="sm" className="min-h-11 self-start" data-testid={TESTID.shell.installButton} onClick={() => void installEvent?.prompt()}>{t("install.button")}</Button>
              ) : null}
            </div>
          ) : null}
          {update.ready ? (
            <div data-testid={TESTID.shell.updateRow} role="status" className="flex items-center justify-between gap-2 rounded-md border border-(--aui-border) p-3">
              <span>{t("shell.updateReady")}</span>
              <Button variant="primary" size="sm" className="min-h-11" data-testid={TESTID.shell.updateNow} onClick={updateNow}>{t("shell.reload")}</Button>
            </div>
          ) : null}
        </div>
      </Dialog>
      <Dialog open={open && tipsOpen} onOpenChange={(next) => { if (!next) closeTips(); }} title={t("tips.title")} size="sm" closeLabel={t("common.close")} data-testid={TESTID.shell.tips}>
        <TipsPanel title={t("tips.title")} tips={tips} onClose={closeTips} closeLabel={t("common.close")} />
      </Dialog>
    </>
  );
}
