/*
 * Settings → About (§13.5): the herdview build, the live connection and what the gate's `hello`
 * reported about its backends, Diagnostics, the setup guide, install, the Catalog (dev builds only)
 * and the error-page probe. Read-only: nothing here changes a preference.
 */
import { useState } from "react";
import { Activity, AlertTriangle, BookOpen } from "lucide-react";
import { SettingRow, SettingsSection, StatusPill } from "@/components/kit";
import { DiagnosticsDialog } from "@/components/DiagnosticsDialog";
import { SetupGuide } from "@/components/SetupGuide";
import { absoluteLink } from "@/lib/client/back-layers";
import { hostOf } from "@/lib/client/machines";
import { formatRoute } from "@/lib/client/route";
import { useSession } from "@/lib/client/session";
import { useT, type MessageKey } from "@/lib/i18n";
import { InstallRow, type InstallOffer } from "./InstallRow";

/** Replaced at build time by `define` in vite.config.ts (package version, no network read). */
declare const __HV_VERSION__: string;

export const OPERATOR = import.meta.env.VITE_HERDVIEW_OPERATOR === "1";
const SHOW_CATALOG = import.meta.env.DEV && !OPERATOR;

const STATUS: Record<string, { label: MessageKey; tone: "success" | "info" | "danger" | "neutral" }> = {
  online: { label: "machines.online", tone: "success" },
  connecting: { label: "set4.about.connecting", tone: "info" },
  reconnecting: { label: "set4.about.reconnecting", tone: "info" },
  offline: { label: "set4.about.offline", tone: "danger" },
  idle: { label: "machines.offline", tone: "neutral" },
};

export type AboutSectionProps = {
  onThrow?: () => void;
  install?: InstallOffer;
  /** Opens the app's Diagnostics dialog; without it, the section mounts its own copy. */
  onOpenDiagnostics?: () => void;
};

export function AboutSection({ onThrow, install, onOpenDiagnostics }: AboutSectionProps) {
  const { t } = useT();
  const state = useSession();
  const [diagnostics, setDiagnostics] = useState(false);
  const status = STATUS[state.status] ?? STATUS["idle"]!;
  const backends = state.hello?.backends ?? [];

  return (
    <>
      <SettingsSection title={t("set4.about.build")} testId="set4-about-build">
        <SettingRow label={t("set4.about.herdview")}>
          <span className="hv-set4-value" data-testid="s8-about-version">
            {__HV_VERSION__} · {OPERATOR ? t("about.operator") : t("about.web")}
          </span>
        </SettingRow>
      </SettingsSection>

      <SettingsSection title={t("machines.status")} testId="set4-about-connection">
        <SettingRow label={t("set4.about.state")} hint={state.status === "online" ? undefined : state.detail ?? undefined}>
          <StatusPill label={t(status.label)} tone={status.tone} live={state.status === "connecting" || state.status === "reconnecting"} testId="set4-about-status" />
        </SettingRow>
        <SettingRow label={t("devices.gate")}>
          <span className="hv-set4-value" data-testid="set4-about-gate">{state.url ? hostOf(state.url) : t("set4.about.none")}</span>
        </SettingRow>
        {state.hello && (
          <SettingRow label={t("set4.about.scope")}>
            <span className="hv-set4-value">{state.hello.scope === "act" ? t("set4.about.scopeAct") : t("set4.about.scopeRead")}</span>
          </SettingRow>
        )}
        {backends.map((backend) => (
          <SettingRow key={backend.backend} label={t("set4.about.backend", { name: backend.backend })} hint={backend.detail}>
            <StatusPill label={backend.online ? t("set4.about.backendOn") : t("set4.about.backendOff")} tone={backend.online ? "success" : "neutral"}
              testId={`set4-about-backend-${backend.backend}`} />
          </SettingRow>
        ))}
      </SettingsSection>

      <SettingsSection title={t("set4.about.tools")} testId="set4-about-tools">
        <SettingRow label={t("set4.about.diagnostics")} hint={t("set4.about.diagnosticsHint")}>
          <button type="button" className="hv-set4-btn" data-testid="set4-about-diagnostics"
            onClick={() => (onOpenDiagnostics ? onOpenDiagnostics() : setDiagnostics(true))}>
            <Activity size={14} aria-hidden="true" /> {t("set4.about.openDiagnostics")}
          </button>
        </SettingRow>
        {SHOW_CATALOG && (
          <SettingRow label={t("set4.about.catalog")} hint={t("set4.about.catalogHint")}>
            <a className="hv-set4-btn" href={absoluteLink(formatRoute({ view: "catalog" }))} target="_blank" rel="noopener" data-testid="set4-about-catalog">
              <BookOpen size={14} aria-hidden="true" /> {t("set4.about.openCatalog")}
            </a>
          </SettingRow>
        )}
        <InstallRow install={install} />
        <SettingRow label={t("about.testError")} hint={t("about.testErrorHint")}>
          <button type="button" className="hv-set4-btn" onClick={onThrow} disabled={!onThrow} data-testid="s8-test-error">
            <AlertTriangle size={14} aria-hidden="true" /> {t("about.testError")}
          </button>
        </SettingRow>
      </SettingsSection>

      <SettingsSection title={t("section.setup")} description={t("section.setup.desc")} testId="set4-about-setup">
        <SetupGuide embedded />
      </SettingsSection>

      {!onOpenDiagnostics && <DiagnosticsDialog open={diagnostics} onOpenChange={setDiagnostics} />}
    </>
  );
}
