/*
 * I01 install guidance, as one Settings row: the platform's steps, and the Install button only when
 * the browser announced an install prompt. Kept from S8; moved under Settings → About in round 4.
 */
import { useState } from "react";
import { SettingRow, toast } from "@/components/kit";
import { installHintKey, type BeforeInstallPrompt } from "@/lib/client/back-layers";
import { useT } from "@/lib/i18n";
import { errorText } from "./shared";

export type InstallOffer = { ready: boolean; prompt: Event | null };

export function InstallRow({ install }: { install?: InstallOffer }) {
  const { t } = useT();
  const [installed, setInstalled] = useState(false);
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const platform = /iPhone|iPad|iPod/i.test(ua) ? "ios" : /Android/i.test(ua) ? "android" : "desktop";
  const standalone = typeof window !== "undefined" &&
    (window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
  const done = standalone || installed;

  const run = async () => {
    try {
      const event = install?.prompt as unknown as BeforeInstallPrompt;
      await event.prompt();
      const choice = await event.userChoice?.catch(() => null) as { outcome?: string } | null | undefined;
      if (choice?.outcome === "accepted") setInstalled(true);
    } catch (error) {
      toast({ tone: "danger", message: t("set4.about.installFailed", { reason: errorText(error) }) });
    }
  };

  return (
    <SettingRow
      label={t("install.title")}
      hint={<span data-testid="s8-install-hint">{done ? t("install.done") : t(installHintKey(platform))}</span>}
      testId="s8-install"
    >
      {!done && install?.ready && install.prompt ? (
        <button type="button" className="hv-set4-btn" data-tone="primary" data-testid="s8-install-button" onClick={() => void run()}>
          {t("install.button")}
        </button>
      ) : (
        <span className="hv-set4-hint">{done ? "" : t("set4.about.installNone")}</span>
      )}
    </SettingRow>
  );
}
