"use client";

/*
 * Settings > Data and About (ticket 09). Layout borrowed from the base `settings-general` screen (T3, read, not imported).
 * Built from T2: base button, badge; kit ConfirmGate (reset asks for a typed word).
 * Data: export every preference as JSON, import one (validated by `parsePrefsImport`, only preference keys are written),
 * clear caches, reset everything. About: the real build version (`NEXT_PUBLIC_HV_VERSION`, inlined by `next.config.ts`),
 * the connection facts, Diagnostics, the setup guide and the tips.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { useRef, useState, useSyncExternalStore } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, toast } from "@/components/kit";
import { installHintKey } from "@/lib/client/back-layers";
import { clearSavedBridgeUrl } from "@/lib/client/bridge-url";
import { useSession } from "@/lib/client/hosts";
import { clearInstallOffer, getInstallOffer, subscribeInstallOffer } from "@/lib/client/install-prompt";
import { clearPref, prefKeys, setPref } from "@/lib/client/prefs";
import { clearAllDrafts } from "@/lib/client/composer-draft";
import { buildPrefsExport, CACHE_PREF_KEYS, collectPrefs, IMPORTABLE_KEY, parsePrefsImport, PREF_PREFIX } from "@/lib/client/settings-data";
import { useT } from "@/lib/i18n";
import { countCached, errorText, usePrefsVersion } from "@/ui/settings/shared";
import { DiagnosticsDialog } from "./DiagnosticsDialog.tsx";
import { openGuide, openTips } from "./GuideTips.tsx";
import { AdvancedRows, Group, SettingBlockRow, SettingRow } from "./settings-ui.tsx";

export const BUILD_VERSION: string = process.env.NEXT_PUBLIC_HV_VERSION ?? "unknown";

/** Every preference this page may write or clear: the same namespaces an import accepts, never a credential. */
const ownKeys = (): string[] => prefKeys().filter((key) => IMPORTABLE_KEY.test(key));

type Translate = ReturnType<typeof useT>["t"];

const EXPORT_FILE_NAME = "herdview-preferences.json";
const IMPORT_PROBLEM_KEY = { size: "set4.data.tooBig", json: "set4.data.badJson", format: "set4.data.badFormat", empty: "set4.data.nothing" } as const;

/** Xuất mọi preference của app thành file JSON để tải xuống, rồi báo kết quả bằng toast. */
function exportPrefsFile(keys: readonly string[], t: Translate): void {
  try {
    const entries = keys.map((key) => [key, localStorage.getItem(PREF_PREFIX + key)] as const);
    const prefs = collectPrefs(entries);
    const url = URL.createObjectURL(new Blob([buildPrefsExport(prefs)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = EXPORT_FILE_NAME;
    link.click();
    URL.revokeObjectURL(url);
    toast({ tone: "ok", message: t("set4.data.exported", { n: Object.keys(prefs).length }) });
  } catch (error) {
    toast({ tone: "danger", message: t("set4.data.exportFailed", { reason: errorText(error) }) });
  }
}

/** Nhập file JSON đã chọn: parsePrefsImport kiểm tra, chỉ khoá preference hợp lệ mới được ghi. */
async function importPrefsFile(file: File, t: Translate): Promise<void> {
  try {
    const result = parsePrefsImport(await file.text());
    if (!result.ok) {
      toast({ tone: "danger", message: t("set4.data.importFailed", { reason: t(IMPORT_PROBLEM_KEY[result.problem]) }) });
      return;
    }
    for (const [key, value] of Object.entries(result.prefs)) setPref(key, value);
    toast({ tone: "ok", message: t("set4.data.importedSkipped", { n: Object.keys(result.prefs).length, skipped: result.skipped.join(", ") || "-" }) });
  } catch (error) {
    toast({ tone: "danger", message: t("set4.data.importFailed", { reason: errorText(error) }) });
  }
}

function BackupGroup({ keyCount, onExport }: { keyCount: number; onExport: () => void }) {
  const { t } = useT();
  const picker = useRef<HTMLInputElement>(null);
  const onPick = async (input: HTMLInputElement): Promise<void> => {
    const file = input.files?.[0];
    if (!file) return;
    try { await importPrefsFile(file, t); } finally { if (picker.current) picker.current.value = ""; }
  };
  return (
    <Group title={t("set4.data.backup")} hint={t("set4.data.count", { n: keyCount })}>
      <SettingBlockRow>
        <p className="text-xs text-(--aui-text)">{t("set4.data.exportHint")}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" data-testid={TESTID.settings.dataExport} onClick={onExport}>{t("set9.export")}</Button>
          <Button size="sm" variant="secondary" data-testid={TESTID.settings.dataImport} onClick={() => picker.current?.click()}>{t("set9.import")}</Button>
          <input ref={picker} type="file" accept="application/json,.json" hidden onChange={(event) => void onPick(event.currentTarget)} />
        </div>
      </SettingBlockRow>
    </Group>
  );
}

interface CleanGroupProps { readonly cached: number; readonly onClear: () => void; readonly onReset: () => void }

/** Clearing the caches and resetting every preference are rare and destructive, so they sit under the fold at the end
 *  of the section (learn-09 step 5); export and import stay on the page where a reader looks for them. */
function CleanRows({ cached, onClear, onReset }: CleanGroupProps) {
  const { t } = useT();
  return (
    <AdvancedRows>
      <SettingBlockRow>
        <p className="text-xs text-(--aui-text)">{t("set4.data.cacheHint", { n: cached })}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" disabled={cached === 0} onClick={onClear}>{t("set4.data.cache")}</Button>
          <Button size="sm" variant="destructive" data-testid={TESTID.settings.dataReset} onClick={onReset}>{t("set4.data.resetAll")}</Button>
        </div>
        <p className="text-xs text-(--aui-text)">{t("set4.data.resetHint")}</p>
      </SettingBlockRow>
    </AdvancedRows>
  );
}

export function DataSection() {
  const { t } = useT();
  const version = usePrefsVersion();
  const [resetting, setResetting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const keys = ownKeys();
  const cached = (void version, countCached());

  return (
    <div className="flex flex-col gap-5">
      <BackupGroup keyCount={keys.length} onExport={() => exportPrefsFile(keys, t)} />
      <CleanRows cached={cached} onClear={() => setClearing(true)} onReset={() => setResetting(true)} />
      <ConfirmGate
        open={clearing}
        onOpenChange={setClearing}
        title={t("set4.data.cache")}
        description={t("set4.data.cacheConfirm")}
        confirmLabel={t("set4.data.cache")}
        onConfirm={() => { CACHE_PREF_KEYS.forEach(clearPref); toast({ tone: "ok", message: t("set4.data.cacheDone") }); }}
      />
      <ConfirmGate
        open={resetting}
        onOpenChange={setResetting}
        title={t("set4.data.resetTitle")}
        description={t("set4.data.resetConfirm", { n: keys.length })}
        confirmLabel={t("set4.data.resetAll")}
        danger
        typedIntent={t("set4.data.resetWord")}
        onConfirm={() => { ownKeys().forEach(clearPref); CACHE_PREF_KEYS.forEach(clearPref); clearAllDrafts(); clearSavedBridgeUrl(); toast({ tone: "ok", message: t("set4.data.resetDone") }); }}
      />
    </div>
  );
}

function InstallRow() {
  const { t } = useT();
  const offer = useSyncExternalStore(subscribeInstallOffer, getInstallOffer, getInstallOffer);
  const [installed, setInstalled] = useState(false);
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const platform = /iPhone|iPad|iPod/i.test(ua) ? "ios" : /Android/i.test(ua) ? "android" : "desktop";
  const standalone = typeof window !== "undefined"
    && (window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
  const done = standalone || installed;

  const runInstall = async (): Promise<void> => {
    if (!offer.prompt) return;
    try {
      await offer.prompt.prompt();
      const choice = await offer.prompt.userChoice?.catch(() => null) as { outcome?: string } | null | undefined;
      if (choice?.outcome === "accepted") {
        setInstalled(true);
        clearInstallOffer();
      }
    } catch (error) {
      toast({ tone: "danger", message: t("set4.about.installFailed", { reason: errorText(error) }) });
    }
  };

  return (
    <div data-testid={TESTID.shell.installRow}>
      <SettingRow
        label={t("install.title")}
        hint={done ? t("install.done") : t(installHintKey(platform))}
      >
        {!done && offer.ready && offer.prompt ? (
          <Button size="sm" variant="primary" data-testid={TESTID.shell.installButton} onClick={() => void runInstall()}>
            {t("install.button")}
          </Button>
        ) : (
          <span className="text-xs text-(--aui-muted)">{done ? "" : t("set4.about.installNone")}</span>
        )}
      </SettingRow>
    </div>
  );
}

export function AboutSection() {
  const { t } = useT();
  const state = useSession();
  const [diagnostics, setDiagnostics] = useState(false);
  const status = state.status === "online" ? "set4.machines.connected" : (`set4.about.${state.status === "connecting" || state.status === "reconnecting" ? state.status : "offline"}` as "set4.about.offline");
  return (
    <div className="flex flex-col gap-5">
      <Group title={t("set4.about.build")}>
        <SettingRow label={t("about.version")}>
          <code data-testid={TESTID.settings.version} className="font-mono text-sm text-(--aui-ink)">{BUILD_VERSION}</code>
        </SettingRow>
        <SettingRow label={t("set4.about.herdview")}>
          <span className="text-sm text-(--aui-ink)">Herdview</span>
        </SettingRow>
        <InstallRow />
      </Group>
      <Group title={t("set4.about.state")}>
        <SettingBlockRow>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge>{t(status)}</Badge>
            {state.hello ? <Badge>{state.hello.scope === "act" ? t("set4.about.scopeAct") : t("set4.about.scopeRead")}</Badge> : null}
            {(state.hello?.backends ?? []).map((backend) => <Badge key={backend.backend}>{t("set4.about.backend", { name: backend.backend })}: {backend.online ? t("set4.about.backendOn") : t("set4.about.backendOff")}</Badge>)}
          </div>
        </SettingBlockRow>
      </Group>
      {/* Diagnostics, the setup guide and the tips are read once and rarely again: the fold keeps About's page short. */}
      <AdvancedRows>
        <SettingBlockRow>
          <p className="text-xs text-(--aui-text)">{t("set4.about.diagnosticsHint")}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" data-testid={TESTID.settings.diagnosticsOpen} onClick={() => setDiagnostics(true)}>{t("set4.about.openDiagnostics")}</Button>
            <Button size="sm" variant="secondary" onClick={openGuide}>{t("setup.reopen")}</Button>
            <Button size="sm" variant="secondary" onClick={openTips}>{t("tips.show")}</Button>
          </div>
        </SettingBlockRow>
      </AdvancedRows>
      <DiagnosticsDialog open={diagnostics} onOpenChange={setDiagnostics} />
    </div>
  );
}
