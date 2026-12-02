/*
 * Checklist I03, drawn as FIX-U1 requires: Settings is a **modal** (the shell mounts this inside the
 * confluence `Dialog`), so it never replaces the pane behind it. Inside the modal: a rail of
 * sections (a dropdown where the frame is compact), one section at a time, a search that spans every
 * section, and Back that walks section → index → leave before the browser's own Back closes it.
 *
 * The contents are plain elements plus the S8 stylesheet: the catalog components stay with the
 * workbench, while settings that must work under the operator CSP and inside the error boundary stay
 * dependency-free.
 *
 * It owns no protocol state. Every value comes from `prefs.ts` (`s8.*` here; `s2.*`/`s4.*` shared
 * with the terminal and alert slices) and every message from `i18n.ts`.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Activity, AlertTriangle, ArrowLeft, Bell, ChevronRight, Download, Info, Keyboard, KeyRound, Languages, Monitor,
  Palette, Search, ShieldCheck, Smartphone, Terminal as TerminalIcon, Type, Upload, Wand2, X,
} from "lucide-react";
import { clearPref, getPref, prefKeys, setPref, subscribePrefs, type PrefValue } from "@/lib/client/prefs";
import {
  DENSITIES, DENSITY_KEY, EXPLORER_DEFAULT, EXPLORER_MAX, EXPLORER_MIN, SECTION_META, SETTINGS_SECTIONS, THEME_KEY,
  UI_SCALE_KEY, absoluteLink, applyChrome, explorerWidthOf, matchSections, parsePalette, readChrome, resolveTheme,
  installHintKey, savePalette, settingsLink, uiScaleOf, type BeforeInstallPrompt,
  type Chrome, type Density, type SettingsSection, type ThemePref,
} from "@/lib/client/back-layers";
import { browserCredentialStorage, CloudDevice } from "@/lib/client/cloudCredentials";
import { LANGS, setLang, useT, type LangPref, type MessageKey } from "@/lib/i18n";
import { useSession } from "@/lib/client/session";
import { displayTitle } from "@/lib/model";
import { SetupGuide } from "@/components/SetupGuide";
import { KeyBindingsSection } from "@/components/settings/KeyBindingsSection";
import { useReadingOptions } from "@/components/terminal/ReadingTools";
import {
  DEFAULTS as READING_DEFAULTS, FONT_KEYS, FONT_MAX, FONT_STEP, LINE_HEIGHT_MAX, LINE_HEIGHT_MIN,
  fontMinFor, screenClass, writeFontSize, writeLineHeight,
} from "@/lib/client/read-options";
import "@/styles/s8.css";

/** Replaced at build time by `define` in vite.config.ts (package version, no network read). */
declare const __HV_VERSION__: string;

/** Export format written by "Export preferences" and accepted by "Import preferences" (I07). */
export const PREFS_EXPORT = "herdview.prefs/1";

// Pref keys owned by other slices: this page only stores them, the owning slice reads them.
const ALERT_WAITING_KEY = "s4.waitingHighlight";
const ALERT_SOUND_KEY = "s4.sound";

const SECTIONS = SECTION_META;

const SECTION_ICON: Record<SettingsSection, ReactNode> = {
  appearance: <Palette size={15} aria-hidden="true" />,
  terminal: <Type size={15} aria-hidden="true" />,
  alerts: <Bell size={15} aria-hidden="true" />,
  keybar: <KeyRound size={15} aria-hidden="true" />,
  shortcuts: <Keyboard size={15} aria-hidden="true" />,
  machines: <Monitor size={15} aria-hidden="true" />,
  devices: <ShieldCheck size={15} aria-hidden="true" />,
  language: <Languages size={15} aria-hidden="true" />,
  setup: <Wand2 size={15} aria-hidden="true" />,
  data: <Download size={15} aria-hidden="true" />,
  about: <Info size={15} aria-hidden="true" />,
};

/** Only these values may be written by an import: a pref is display state, never a code path. */
function importablePref(value: unknown): PrefValue | null {
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value as string[];
  return null;
}

/** Slices this page is allowed to write: `s0.`–`s9.` and the shared shell keys. */
const IMPORTABLE_KEY = /^(?:s[0-9]|shell|ui)\.[a-z][\w.]{0,39}$/;

function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Writes the chrome immediately so a control's effect is visible before the next paint. */
function paintChrome(): void {
  applyChrome(readChrome(), systemPrefersDark());
}

export interface SettingsViewProps {
  open: boolean;
  onClose: () => void;
  section: SettingsSection | null;
  onSection: (section: SettingsSection | null) => void;
  /** Opens the error page on purpose (About → Test the error page). */
  onThrow?: () => void;
  compact?: boolean;
  /** Where "Machines / Key bar" links go: the workbench view. */
  onOpenWorkbench?: () => void;
  /** I01: the captured `beforeinstallprompt` event, when the browser offered one. */
  install?: { ready: boolean; prompt: Event | null };
  /**
   * FIX-U2: true when the shell mounts this inside the confluence `Dialog`, whose header already
   * carries the title, the description and the ×. The rail then repeats none of them, and its
   * in-page Back exists only inside a section (at the index the modal's own Esc/×/backdrop are
   * the ways out). False keeps the standalone page's own header for any other mount.
   */
  inDialog?: boolean;
}

export function SettingsView({ open, onClose, section, onSection, onThrow, compact = false, onOpenWorkbench, install, inDialog = false }: SettingsViewProps) {
  const { t, lang } = useT();
  const state = useSession();
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  // Version counter: a pref write re-renders the controls that read it.
  const [, bump] = useState(0);
  useEffect(() => subscribePrefs(() => bump((n) => n + 1)), []);

  const search = useRef<HTMLInputElement>(null);
  // Also focus on mount if the dialog opened before this lazy chunk was ready.
  useLayoutEffect(() => {
    const input = search.current;
    if (open && input?.closest("dialog[open]")) input.focus({ preventScroll: true });
  }, [open]);

  // The page's own history entry belongs to the shell (`BackLayers`), which is the component that
  // mounts and unmounts this page: a second entry here would push twice for one page and make the
  // first browser Back only unwind half of it.

  // The address bar (and therefore the deep link) is owned by the shell: `BackLayers` writes the
  // section into the page's single history entry. A write from here would land before that entry
  // exists on the first commit, rewriting the app's own entry instead.

  const matches = useMemo(() => matchSections(query), [query]);
  const chrome = readChrome();
  const meta = section ? SECTIONS.find((item) => item.id === section) ?? null : null;

  const announce = useCallback((tone: "ok" | "bad", text: string) => setMessage({ tone, text }), []);
  const go = useCallback((next: SettingsSection | null) => {
    setQuery("");
    setMessage(null);
    onSection(next);
  }, [onSection]);
  /**
   * Leaving the page. The shell (`BackLayers`) owns the page's history entry and drops the
   * `#settings` hash when it closes, so this only reports the intent — rewriting the URL here too
   * would fight that owner and leave the hash behind (the page would reopen on the next popstate).
   */
  const close = useCallback(() => onClose(), [onClose]);
  /** In-page Back: a section returns to the index, the index leaves Settings. */
  const back = useCallback(() => {
    if (section !== null) go(null);
    else close();
  }, [section, go, close]);

  return (
    <div className="hv-s8-settings" data-compact={compact || undefined} data-testid="s8-settings" data-lang={lang}>
      <aside className="hv-s8-rail" aria-label={t("settings.title")}>
        {/* FIX-U2 (A): inside the Dialog the header already names the page and owns the close, so
            the row below repeats neither; it exists only for a section's in-page Back. */}
        {(!inDialog || section !== null) && (
          <div className="hv-s8-row" data-spread>
            {!inDialog && <h2 className="hv-s8-title">{t("settings.title")}</h2>}
            <div className="hv-s8-row">
              <button
                type="button"
                className="hv-s8-button"
                onClick={() => (section === null ? close() : back())}
                aria-label={t("settings.back")}
                data-testid="s8-settings-back"
              >
                <ArrowLeft size={14} aria-hidden="true" /> {t("settings.back")}
              </button>
              {/* Outside a dialog this is the only way out; inside one it would be a second ×. */}
              {!inDialog && (
                <button type="button" className="hv-s8-button" onClick={close} aria-label={t("settings.close")} data-testid="s8-settings-close">
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
        <label className="hv-s8-field">
          <span className="hv-s8-sr">{t("settings.search")}</span>
          <span className="relative flex items-center">
            <Search size={14} aria-hidden="true" className="pointer-events-none absolute left-2 opacity-70" />
            <input
              ref={search}
              data-autofocus
              type="search"
              className="hv-s8-search"
              style={{ paddingLeft: 28 }}
              value={query}
              placeholder={t("settings.searchHint")}
              aria-label={t("settings.search")}
              onChange={(event) => setQuery(event.currentTarget.value)}
              data-testid="s8-settings-search"
            />
          </span>
        </label>
        {/* Compact: the section list is a dropdown, so the modal's one column is all content. */}
        {compact ? (
          <label className="hv-s8-field">
            <span className="hv-s8-sr">{t("settings.title")}</span>
            <select
              className="hv-s8-select"
              value={section ?? ""}
              aria-label={t("settings.title")}
              data-testid="s8-settings-sections"
              onChange={(event) => go((event.currentTarget.value || null) as SettingsSection | null)}
            >
              <option value="">{t("settings.index")}</option>
              {SECTIONS.filter((item) => matches.includes(item.id)).map((item) => (
                <option key={item.id} value={item.id}>{t(item.label)}</option>
              ))}
            </select>
          </label>
        ) : (
          <ul className="hv-s8-list">
            <li>
              <button type="button" className="hv-s8-item" aria-current={section === null ? "page" : undefined} onClick={() => go(null)}>
                <Activity size={15} aria-hidden="true" /> {t("settings.index")}
              </button>
            </li>
            {SECTIONS.filter((item) => matches.includes(item.id)).map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="hv-s8-item"
                  aria-current={section === item.id ? "page" : undefined}
                  onClick={() => go(item.id)}
                  data-section={item.id}
                >
                  {SECTION_ICON[item.id]}
                  <span>
                    {t(item.label)}
                    <span className="hv-s8-item-desc">{t(item.desc)}</span>
                  </span>
                  <ChevronRight size={14} aria-hidden="true" className="ml-auto opacity-60" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {matches.length === 0 && <p className="hv-s8-hint" data-testid="s8-settings-nomatch">{t("settings.noMatch", { q: query })}</p>}
        <p className="hv-s8-hint hv-s8-rail-foot">Esc {t("settings.close")}</p>
      </aside>

      <div className="hv-s8-main">
        {/* One polite live region for the page: every control reports its outcome here. */}
        <p role="status" aria-live="polite" className={message ? "hv-s8-hint" : "hv-s8-sr"} data-testid="s8-settings-status" data-tone={message?.tone ?? "idle"}>
          {message?.text ?? ""}
        </p>
        {meta === null ? (
          <div>
            <h2 className="hv-s8-heading" data-testid="s8-settings-heading">{t("settings.index")}</h2>
            <p className="hv-s8-hint" style={{ marginBottom: 12 }}>{t("settings.sectionCount", { n: SECTIONS.length })}</p>
            <ul className="hv-s8-list">
              {SECTIONS.map((item) => (
                <li key={item.id}>
                  <button type="button" className="hv-s8-item" onClick={() => go(item.id)}>
                    {SECTION_ICON[item.id]}
                    <span>{t(item.label)}<span className="hv-s8-item-desc">{t(item.desc)}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <h2 className="hv-s8-heading" data-testid="s8-settings-heading">{t(meta.label)}</h2>
            <p className="hv-s8-hint" style={{ marginBottom: 14 }}>{t(meta.desc)}</p>
            {meta.id === "appearance" && <AppearanceSection chrome={chrome} announce={announce} />}
            {meta.id === "terminal" && <TerminalSection announce={announce} />}
            {meta.id === "alerts" && <AlertsSection />}
            {meta.id === "keybar" && <KeyBarSection onOpenWorkbench={onOpenWorkbench} />}
            {meta.id === "shortcuts" && <KeyBindingsSection />}
            {meta.id === "machines" && <MachinesSection onOpenWorkbench={onOpenWorkbench} status={state.status} backends={state.hello?.backends ?? []} gate={state.url} />}
            {meta.id === "devices" && <DevicesSection announce={announce} gate={state.url} />}
            {meta.id === "language" && <LanguageSection announce={announce} />}
            {meta.id === "setup" && <SetupGuide embedded />}
            {meta.id === "data" && <DataSection announce={announce} />}
            {meta.id === "about" && <AboutSection onThrow={onThrow} install={install} />}
          </>
        )}
      </div>
    </div>
  );
}

/* ---------- Appearance: theme, density, scale, palette import (I05, I06) ---------- */

function AppearanceSection({ chrome, announce }: { chrome: Chrome; announce: (tone: "ok" | "bad", text: string) => void }) {
  const { t } = useT();
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const resolved = resolveTheme(chrome.theme, systemPrefersDark());

  const setTheme = (pref: ThemePref) => { setPref(THEME_KEY, pref); paintChrome(); };
  const setDensity = (value: Density) => { setPref(DENSITY_KEY, value); paintChrome(); };
  const setScale = (value: number) => { setPref(UI_SCALE_KEY, uiScaleOf(value)); paintChrome(); };

  const applyFile = async (chosen: File) => {
    const parsed = parsePalette(await chosen.text());
    if (!parsed.ok) {
      setError(parsed.reason);
      announce("bad", t("palette.invalid", { reason: parsed.reason }));
      return;
    }
    setError(null);
    savePalette(parsed.palette);
    paintChrome();
    announce("ok", t("palette.applied", { name: parsed.palette.name }));
  };

  return (
    <>
      <div className="hv-s8-card">
        <h3 className="hv-s8-heading">{t("theme.label")}</h3>
        <div className="hv-s8-row" role="group" aria-label={t("theme.label")}>
          {(["system", "light", "dark"] as const).map((pref) => (
            <button key={pref} type="button" className="hv-s8-button" aria-pressed={chrome.theme === pref}
              onClick={() => setTheme(pref)} data-testid={`s8-theme-${pref}`}>
              {t(pref === "system" ? "theme.system" : pref === "light" ? "theme.light" : "theme.dark")}
            </button>
          ))}
        </div>
        <p className="hv-s8-hint" data-testid="s8-theme-resolved" data-theme-name={resolved}>
          {t("theme.hint")} · {t(resolved === "light" ? "theme.light" : "theme.dark")}
        </p>
      </div>

      <div className="hv-s8-card">
        <h3 className="hv-s8-heading">{t("density.label")}</h3>
        <div className="hv-s8-row" role="group" aria-label={t("density.label")}>
          {DENSITIES.map((value) => (
            <button key={value} type="button" className="hv-s8-button" aria-pressed={chrome.density === value}
              onClick={() => setDensity(value)} data-testid={`s8-density-${value}`}>
              {t(value === "compact" ? "density.compact" : "density.cozy")}
            </button>
          ))}
        </div>
        <p className="hv-s8-hint">{t("density.hint")}</p>
        <label className="hv-s8-field">
          <span>{t("uiScale.label")} · <span data-testid="s8-scale-value">{chrome.uiScale}%</span></span>
          <input type="range" min={90} max={120} step={5} value={chrome.uiScale} aria-label={t("uiScale.label")}
            onChange={(event) => setScale(Number(event.currentTarget.value))} data-testid="s8-ui-scale" />
          <span className="hv-s8-hint">{t("uiScale.hint")}</span>
        </label>
        <label className="hv-s8-field">
          <span>{t("explorerWidth.label")} · <span data-testid="s8-explorer-value">{explorerWidthOf(getPref<number>("s8.explorerWidth", EXPLORER_DEFAULT))}%</span></span>
          <input type="range" min={EXPLORER_MIN} max={EXPLORER_MAX} step={1}
            value={explorerWidthOf(getPref<number>("s8.explorerWidth", EXPLORER_DEFAULT))}
            aria-label={t("explorerWidth.label")}
            onChange={(event) => setPref("s8.explorerWidth", explorerWidthOf(Number(event.currentTarget.value)))}
            data-testid="s8-explorer-width" />
          <span className="hv-s8-hint">{t("explorerWidth.hint")}</span>
        </label>
      </div>

      <div className="hv-s8-card">
        <h3 className="hv-s8-heading">{t("palette.title")}</h3>
        <p className="hv-s8-hint">{t("palette.hint")}</p>
        <div className="hv-s8-row">
          <button type="button" className="hv-s8-button" onClick={() => file.current?.click()} data-testid="s8-palette-import">
            <Upload size={14} aria-hidden="true" /> {t("palette.import")}
          </button>
          {chrome.palette && (
            <button type="button" className="hv-s8-button" data-testid="s8-palette-reset"
              onClick={() => { savePalette(null); paintChrome(); announce("ok", t("palette.reset")); }}>
              <X size={14} aria-hidden="true" /> {t("palette.reset")}
            </button>
          )}
          <input ref={file} type="file" accept="application/json,.json" hidden data-testid="s8-palette-file"
            onChange={(event) => {
              const chosen = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (chosen) void applyFile(chosen);
            }} />
        </div>
        <p className="hv-s8-hint" data-testid="s8-palette-name">
          {chrome.palette ? `${chrome.palette.name} · ${Object.keys(chrome.palette.tokens).length} tokens` : ""}
        </p>
        {error && <p className="hv-s8-hint" style={{ color: "var(--aui-danger)" }} role="alert" data-testid="s8-palette-error">{error}</p>}
      </div>
    </>
  );
}

/* ---------- Terminal: the s2.* keys the terminal slice reads ---------- */

function TerminalSection({ announce }: { announce: (tone: "ok" | "bad", text: string) => void }) {
  const { t } = useT();
  // One source with the pane's own reading tools: the size is this screen class's (phone, tablet or
  // desk keep their own), clamped to the same floor and ceiling, so Settings and the pane never disagree.
  const reading = useReadingOptions();
  const screen = screenClass();
  return (
    <div className="hv-s8-card">
      <label className="hv-s8-field">
        <span>{t("terminal.fontSize")} ({screen}) · <span data-testid="s8-terminal-size-value">{reading.fontSize}</span> px</span>
        <input type="range" min={fontMinFor(screen)} max={FONT_MAX} step={FONT_STEP} value={reading.fontSize} aria-label={t("terminal.fontSize")}
          onChange={(event) => writeFontSize(Number(event.currentTarget.value), screen)}
          data-testid="s8-terminal-size" />
      </label>
      <label className="hv-s8-field">
        <span>{t("terminal.lineHeight")} · <span data-testid="s8-terminal-line-value">{reading.lineHeight.toFixed(2)}</span></span>
        <input type="range" min={LINE_HEIGHT_MIN} max={LINE_HEIGHT_MAX} step={0.1} value={reading.lineHeight} aria-label={t("terminal.lineHeight")}
          onChange={(event) => writeLineHeight(Number(event.currentTarget.value))}
          data-testid="s8-terminal-line" />
      </label>
      <div className="hv-s8-row">
        <button type="button" className="hv-s8-button"
          onClick={() => {
            for (const key of FONT_KEYS) clearPref(key);
            writeLineHeight(READING_DEFAULTS.lineHeight);
            announce("ok", t("data.resetById", { id: "s2.*" }));
          }}>
          {t("data.reset")}
        </button>
      </div>
      <p className="hv-s8-hint">{t("terminal.hint")}</p>
    </div>
  );
}

/* ---------- Alerts: the s4.* keys the agents slice will read ---------- */

function AlertsSection() {
  const { t } = useT();
  const [waiting, setWaiting] = useState(() => getPref<boolean>(ALERT_WAITING_KEY, true));
  const [sound, setSound] = useState(() => getPref<boolean>(ALERT_SOUND_KEY, false));
  return (
    <div className="hv-s8-card">
      <label className="hv-s8-row">
        <input type="checkbox" checked={waiting} data-testid="s8-alert-waiting"
          onChange={(event) => { const next = event.currentTarget.checked; setWaiting(next); setPref(ALERT_WAITING_KEY, next); }} />
        {t("alerts.waiting")}
      </label>
      <label className="hv-s8-row">
        <input type="checkbox" checked={sound} data-testid="s8-alert-sound"
          onChange={(event) => { const next = event.currentTarget.checked; setSound(next); setPref(ALERT_SOUND_KEY, next); }} />
        {t("alerts.sound")}
      </label>
      <p className="hv-s8-hint">{t("alerts.hint")}</p>
    </div>
  );
}

/* ---------- Key bar: a link; the keys live where the bar is shown ---------- */

function KeyBarSection({ onOpenWorkbench }: { onOpenWorkbench?: () => void }) {
  const { t } = useT();
  return (
    <div className="hv-s8-card">
      <p className="hv-s8-hint">{t("keybar.desc")}</p>
      <div className="hv-s8-row">
        <button type="button" className="hv-s8-button" onClick={onOpenWorkbench} disabled={!onOpenWorkbench} data-testid="s8-keybar-open">
          {t("keybar.open")}
        </button>
      </div>
    </div>
  );
}

/* ---------- Machines: the current host, and a link to the connection dialog ---------- */

function MachinesSection({ onOpenWorkbench, status, backends, gate }: { onOpenWorkbench?: () => void; status: string; backends: readonly { backend: string; online: boolean }[]; gate: string | null }) {
  const { t } = useT();
  const onlineOf = (name: string) => backends.some((backend) => backend.backend === name && backend.online);
  return (
    <div className="hv-s8-card">
      <p className="hv-s8-hint">{t("machines.desc")}</p>
      <dl className="hv-s8-field">
        <dt>{t("machines.status")}</dt>
        <dd data-testid="s8-machines-status">
          {status === "online" ? t("machines.online") : t("machines.offline")} · hc {onlineOf("hc") ? "on" : "off"} · tui {onlineOf("tui") ? "on" : "off"}
        </dd>
        <dt>{t("devices.gate")}</dt>
        <dd className="break-all">{gate ?? "—"}</dd>
      </dl>
      <div className="hv-s8-row">
        <button type="button" className="hv-s8-button" onClick={onOpenWorkbench} disabled={!onOpenWorkbench} data-testid="s8-machines-open">
          {t("machines.open")}
        </button>
      </div>
    </div>
  );
}

/* ---------- Paired devices (H02, H05) ---------- */

function DevicesSection({ announce, gate }: { announce: (tone: "ok" | "bad", text: string) => void; gate: string | null }) {
  const { t } = useT();
  const [pending, setPending] = useState<string | null>(null);
  const [version, bump] = useState(0);
  const devices = useMemo(() => {
    if (!gate) return [];
    try {
      return CloudDevice.saved(gate, browserCredentialStorage());
    } catch {
      return [];
    }
  }, [gate, version]);

  const forget = (device: CloudDevice) => {
    const ok = device.forget(browserCredentialStorage());
    device.discard();
    setPending(null);
    bump((n) => n + 1);
    announce(ok ? "ok" : "bad", ok ? t("devices.forgotten") : t("devices.hint"));
  };

  return (
    <div className="hv-s8-card">
      {devices.length === 0
        ? <p className="hv-s8-hint" data-testid="s8-devices-empty">{t("devices.empty")}</p>
        : (
          <ul className="hv-s8-list" data-testid="s8-devices">
            {devices.map((device) => (
              <li key={device.id} className="hv-s8-card" style={{ margin: 0 }}>
                <div className="hv-s8-row" data-spread>
                  <span className="inline-flex items-center gap-2"><Smartphone size={14} aria-hidden="true" />{device.name}</span>
                  <button type="button" className="hv-s8-button hv-s8-button-danger" onClick={() => setPending(device.id)}
                    aria-expanded={pending === device.id} data-testid="s8-device-forget">
                    {t("devices.forget")}
                  </button>
                </div>
                <p className="hv-s8-hint break-all">{t("devices.id")}: {device.id} · {t("devices.gate")}: {device.gate}</p>
                {pending === device.id && (
                  <div className="hv-s8-row" role="alertdialog" aria-label={t("devices.forgetConfirm", { name: device.name })}>
                    <p className="hv-s8-hint" style={{ flex: 1 }}>{t("devices.forgetConfirm", { name: device.name })}</p>
                    <button type="button" className="hv-s8-button" onClick={() => setPending(null)} data-testid="s8-device-forget-cancel">{t("settings.back")}</button>
                    <button type="button" className="hv-s8-button hv-s8-button-danger" onClick={() => forget(device)} data-testid="s8-device-forget-confirm">
                      {t("devices.forget")}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      <p className="hv-s8-hint">{t("devices.hint")}</p>
      <p className="hv-s8-hint" data-testid="s8-devices-stranger">{t("devices.stranger")}</p>
      <div className="hv-s8-row">
        <button type="button" className="hv-s8-button" onClick={() => bump((n) => n + 1)}>{t("devices.name")} ↻</button>
      </div>
    </div>
  );
}

/* ---------- Language (I04) ---------- */

function LanguageSection({ announce }: { announce: (tone: "ok" | "bad", text: string) => void }) {
  const { t, lang } = useT();
  const [pref, setPrefValue] = useState<LangPref>(() => {
    const raw = getPref<string>("s8.lang", "system");
    return raw === "en" || raw === "vi" ? raw : "system";
  });
  const choose = (next: LangPref) => {
    setPrefValue(next);
    setLang(next);
    announce("ok", t("lang.hint"));
  };
  return (
    <div className="hv-s8-card">
      <h3 className="hv-s8-heading">{t("lang.label")}</h3>
      <div className="hv-s8-row" role="group" aria-label={t("lang.label")}>
        {(["system", ...LANGS] as const).map((value) => (
          <button key={value} type="button" className="hv-s8-button" aria-pressed={pref === value}
            data-testid={`s8-lang-${value}`} onClick={() => choose(value as LangPref)}>
            {value === "system" ? t("lang.system") : value === "en" ? "English" : "Tiếng Việt"}
          </button>
        ))}
      </div>
      <p className="hv-s8-hint">{t("lang.hint")} · <span data-testid="s8-lang-current">{lang}</span></p>
    </div>
  );
}

/* ---------- Data: export / import / reset (I07) ---------- */

function DataSection({ announce }: { announce: (tone: "ok" | "bad", text: string) => void }) {
  const { t } = useT();
  const file = useRef<HTMLInputElement>(null);
  const [, bump] = useState(0);
  useEffect(() => subscribePrefs(() => bump((n) => n + 1)), []);
  const keys = prefKeys();

  const exportFile = () => {
    const prefs: Record<string, PrefValue> = {};
    for (const key of keys) {
      let raw: string | null = null;
      try {
        raw = globalThis.localStorage?.getItem(`herdview.pref.${key}`) ?? null;
      } catch {
        raw = null;
      }
      if (raw === null) continue;
      try {
        const value = importablePref(JSON.parse(raw));
        if (value !== null) prefs[key] = value;
      } catch { /* a malformed entry is skipped, not fatal */ }
    }
    const body = JSON.stringify({ format: PREFS_EXPORT, exportedAt: new Date().toISOString(), prefs }, null, 2);
    const url = URL.createObjectURL(new Blob([body], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "herdview-prefs.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    announce("ok", t("data.prune"));
  };

  const importFile = async (chosen: File) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(await chosen.text());
    } catch {
      announce("bad", t("data.invalid"));
      return;
    }
    const box = parsed as { format?: unknown; prefs?: unknown } | null;
    if (!box || typeof box !== "object" || box.format !== PREFS_EXPORT || typeof box.prefs !== "object" || box.prefs === null) {
      announce("bad", t("data.invalid"));
      return;
    }
    let n = 0;
    for (const [key, raw] of Object.entries(box.prefs as Record<string, unknown>)) {
      // Only pref namespaces: an import can never write a cloud credential or a URL.
      if (!IMPORTABLE_KEY.test(key)) continue;
      const value = importablePref(raw);
      if (value === null) continue;
      setPref(key, value);
      n++;
    }
    announce(n > 0 ? "ok" : "bad", n > 0 ? t("data.imported", { n }) : t("data.invalid"));
  };

  return (
    <div className="hv-s8-card">
      <p className="hv-s8-hint" data-prefs-count={keys.length} data-testid="s8-prefs-list">
        {keys.length === 0 ? t("data.empty") : `${keys.length} · ${keys.join(", ")}`}
      </p>
      <div className="hv-s8-row">
        <button type="button" className="hv-s8-button" onClick={exportFile} data-testid="s8-prefs-export" disabled={keys.length === 0}>
          <Download size={14} aria-hidden="true" /> {t("data.export")}
        </button>
        <button type="button" className="hv-s8-button" onClick={() => file.current?.click()} data-testid="s8-prefs-import">
          <Upload size={14} aria-hidden="true" /> {t("data.import")}
        </button>
        <button type="button" className="hv-s8-button hv-s8-button-danger" data-testid="s8-prefs-reset"
          onClick={() => {
            for (const key of prefKeys()) if (key.startsWith("s8.")) clearPref(key);
            announce("ok", t("data.reset"));
          }}>
          {t("data.reset")}
        </button>
        <input ref={file} type="file" accept="application/json,.json" hidden data-testid="s8-prefs-file"
          onChange={(event) => {
            const chosen = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (chosen) void importFile(chosen);
          }} />
      </div>
      <p className="hv-s8-hint">{t("data.prune")}</p>
    </div>
  );
}

/* ---------- About: build info, deep links, the error-page probe ---------- */

export const OPERATOR = import.meta.env.VITE_HERDVIEW_OPERATOR === "1";

/** I01: install guidance. The button only exists when the browser announced an install prompt. */
function InstallSection({ install }: { install?: { ready: boolean; prompt: Event | null } }) {
  const { t } = useT();
  const [installed, setInstalled] = useState(false);
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const platform = /iPhone|iPad|iPod/i.test(ua) ? "ios" : /Android/i.test(ua) ? "android" : "desktop";
  const standalone = typeof window !== "undefined" &&
    (window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
  const show = standalone || installed;
  return (
    <div className="hv-s8-card" data-testid="s8-install">
      <h2 className="hv-s8-heading">{t("install.title")}</h2>
      <p className="hv-s8-hint">{show ? t("install.done") : t("install.desc")}</p>
      <p className="hv-s8-hint" data-testid="s8-install-hint">{t(installHintKey(platform))}</p>
      {!show && install?.ready && install.prompt && (
        <button
          type="button"
          className="hv-s8-button hv-s8-button-primary"
          data-testid="s8-install-button"
          onClick={async () => {
            const event = install.prompt as unknown as BeforeInstallPrompt;
            await event.prompt();
            const choice = await event.userChoice?.catch(() => null) as { outcome?: string } | null | undefined;
            if (choice?.outcome === "accepted") setInstalled(true);
          }}
        >
          {t("install.button")}
        </button>
      )}
      {!show && !install?.ready && <p className="hv-s8-hint">{t("install.unavailable")}</p>}
    </div>
  );
}

function AboutSection({ onThrow, install }: { onThrow?: () => void; install?: { ready: boolean; prompt: Event | null } }) {
  const { t } = useT();
  const state = useSession();
  const primary = state.terminals.find((item) => item.key === state.selected) ?? state.terminals[0];
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (hash: string) => {
    const link = absoluteLink(hash);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(t("about.copied"));
    } catch {
      setCopied(link);
    }
  };
  return (
    <div className="hv-s8-card">
      <dl className="hv-s8-field">
        <dt>{t("about.version")}</dt>
        <dd data-testid="s8-about-version">{__HV_VERSION__} · {OPERATOR ? t("about.operator") : t("about.web")}</dd>
        <dt>{t("about.linkPane")}</dt>
        <dd className="break-all">
          {primary ? <code data-testid="s8-about-pane-link">{absoluteLink(`#pane=${encodeURIComponent(primary.key)}`)}</code> : "—"}
          {primary && <button type="button" className="hv-s8-button" style={{ marginLeft: 8 }} onClick={() => void copy(`#pane=${encodeURIComponent(primary.key)}`)}>{t("about.copy")}</button>}
        </dd>
        <dt>{t("about.linkSettings")}</dt>
        <dd className="break-all">
          <code data-testid="s8-about-settings-link">{absoluteLink(settingsLink("appearance"))}</code>
          <button type="button" className="hv-s8-button" style={{ marginLeft: 8 }} onClick={() => void copy(settingsLink("appearance"))}>{t("about.copy")}</button>
        </dd>
      </dl>
      {copied && <p className="hv-s8-hint" role="status" aria-live="polite" data-testid="s8-about-copied">{copied}</p>}
      <div className="hv-s8-row">
        <button type="button" className="hv-s8-button" onClick={onThrow} data-testid="s8-test-error" disabled={!onThrow}>
          <AlertTriangle size={14} aria-hidden="true" /> {t("about.testError")}
        </button>
      </div>
      <p className="hv-s8-hint">{t("about.testErrorHint")}</p>
      <p className="hv-s8-hint">{primary ? displayTitle(primary, undefined) : t("setup.noPane")}</p>
      <InstallSection install={install} />
    </div>
  );
}

/** The section list, for tests and for a caller that wants to validate a route. */
export const SETTINGS_SECTION_IDS: readonly SettingsSection[] = SETTINGS_SECTIONS;
