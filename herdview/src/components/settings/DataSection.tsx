/*
 * Settings → Data (§13.5): export every `herdview.pref.*` value as one JSON file, import such a file
 * (validated by `settings-data.ts`; only pref namespaces are ever written), reset everything, and
 * clear the host caches. Every outcome — including a failure — is a toast; nothing here throws.
 */
import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { ConfirmDialog, SettingRow, SettingsSection, toast } from "@/components/kit";
import { clearPref, prefKeys, setPref } from "@/lib/client/prefs";
import { CACHE_PREF_KEYS, PREF_PREFIX, buildPrefsExport, collectPrefs, parsePrefsImport, type ImportProblem } from "@/lib/client/settings-data";
import { useT, type MessageKey } from "@/lib/i18n";
import { errorText, paintChrome, usePrefsVersion } from "./shared";

const PROBLEM: Record<ImportProblem, MessageKey> = {
  size: "set4.data.tooBig",
  json: "set4.data.badJson",
  format: "set4.data.badFormat",
  empty: "set4.data.nothing",
};

function readRaw(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(PREF_PREFIX + key) ?? null;
  } catch {
    return null;
  }
}

export function DataSection() {
  const { t } = useT();
  usePrefsVersion();
  const file = useRef<HTMLInputElement>(null);
  const [confirm, setConfirm] = useState<"reset" | "cache" | null>(null);
  const keys = prefKeys();
  const cacheKeys = keys.filter((key) => CACHE_PREF_KEYS.includes(key));

  const exportFile = () => {
    try {
      const prefs = collectPrefs(keys.map((key) => [key, readRaw(key)] as const));
      const url = URL.createObjectURL(new Blob([buildPrefsExport(prefs)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "herdview-prefs.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      toast({ tone: "ok", message: t("set4.data.exported", { n: Object.keys(prefs).length }) });
    } catch (error) {
      toast({ tone: "danger", message: t("set4.data.exportFailed", { reason: errorText(error) }) });
    }
  };

  const importFile = async (chosen: File) => {
    let text: string;
    try {
      text = await chosen.text();
    } catch (error) {
      toast({ tone: "danger", message: t("set4.error.read", { reason: errorText(error) }) });
      return;
    }
    const result = parsePrefsImport(text);
    if (!result.ok) {
      const reason = t(PROBLEM[result.problem]);
      toast({ tone: "danger", message: t("set4.data.importFailed", { reason: result.detail ? `${reason} (${result.detail})` : reason }) });
      return;
    }
    for (const [key, value] of Object.entries(result.prefs)) setPref(key, value);
    paintChrome();
    const n = Object.keys(result.prefs).length;
    toast(result.skipped.length > 0
      ? { tone: "warning", message: t("set4.data.importedSkipped", { n, skipped: result.skipped.join(", ") }) }
      : { tone: "ok", message: t("data.imported", { n }) });
  };

  const resetAll = () => {
    for (const key of prefKeys()) clearPref(key);
    paintChrome();
    toast({ tone: "ok", message: t("set4.data.resetDone") });
  };

  const clearCaches = () => {
    for (const key of CACHE_PREF_KEYS) clearPref(key);
    toast({ tone: "ok", message: t("set4.data.cacheDone") });
  };

  return (
    <>
      <SettingsSection title={t("set4.data.backup")} description={t("set4.data.count", { n: keys.length })} testId="set4-data-backup">
        <SettingRow label={t("data.export")} hint={t("set4.data.exportHint")}>
          <button type="button" className="hv-set4-btn" onClick={exportFile} disabled={keys.length === 0} data-testid="s8-prefs-export">
            <Download size={14} aria-hidden="true" /> {t("data.export")}
          </button>
        </SettingRow>
        <SettingRow label={t("data.import")} hint={t("set4.data.importHint")}>
          <button type="button" className="hv-set4-btn" onClick={() => file.current?.click()} data-testid="s8-prefs-import">
            <Upload size={14} aria-hidden="true" /> {t("data.import")}
          </button>
          <input ref={file} type="file" accept="application/json,.json" hidden data-testid="s8-prefs-file"
            onChange={(event) => {
              const chosen = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (chosen) void importFile(chosen);
            }} />
        </SettingRow>
      </SettingsSection>

      <SettingsSection title={t("set4.data.clean")} testId="set4-data-clean">
        <SettingRow label={t("set4.data.cache")} hint={t("set4.data.cacheHint", { n: cacheKeys.length })}>
          <button type="button" className="hv-set4-btn" onClick={() => setConfirm("cache")} disabled={cacheKeys.length === 0} data-testid="set4-data-cache">
            {t("set4.data.cache")}
          </button>
        </SettingRow>
        <SettingRow label={t("set4.data.resetAll")} hint={t("set4.data.resetHint")}>
          <button type="button" className="hv-set4-btn" data-tone="danger" onClick={() => setConfirm("reset")} disabled={keys.length === 0} data-testid="s8-prefs-reset">
            {t("set4.data.resetAll")}
          </button>
        </SettingRow>
      </SettingsSection>

      {/* Reset-all is the one action here with no way back (a cleared cache rebuilds itself), so it asks
          for the word as well as a press — measured 10/12/2026: before this the dialog was two buttons. */}
      <ConfirmDialog
        open={confirm === "reset"}
        onOpenChange={(open) => { if (!open) setConfirm(null); }}
        title={t("set4.data.resetTitle")}
        description={t("set4.data.resetConfirm", { n: keys.length })}
        confirmLabel={t("set4.data.resetAll")}
        typedIntent={t("set4.data.resetWord")}
        typedIntentLabel={t("set4.data.resetType")}
        danger
        onConfirm={() => { resetAll(); setConfirm(null); }}
        testId="set4-data-reset-confirm"
      />
      <ConfirmDialog
        open={confirm === "cache"}
        onOpenChange={(open) => { if (!open) setConfirm(null); }}
        title={t("set4.data.cache")}
        description={t("set4.data.cacheConfirm")}
        confirmLabel={t("set4.data.cache")}
        onConfirm={() => { clearCaches(); setConfirm(null); }}
        testId="set4-data-cache-confirm"
      />
    </>
  );
}
