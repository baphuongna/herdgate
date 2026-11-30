/*
 * Checklist D08 (layers + Back) and D12 (deep links) for the app shell.
 *
 * One mount point in the header renders four things, so `App.tsx` only grows an import and this
 * element:
 *  1. the Settings nav button (it sits in the header's own control cluster);
 *  2. the Settings page as an overlay layer with one history entry — the browser's Back closes the
 *     page instead of leaving the app, and the in-page Back walks section → index → leave;
 *  3. the deep-link router: `#pane=<key>` selects that pane once its inventory is `current`, and
 *     `#settings/<section>` opens the page without a reload;
 *  4. the "Update ready" chip from the shell worker (I02).
 *
 * Session state is read here rather than passed in, which is why `App` needs no new props.
 */

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Settings as SettingsIcon } from "lucide-react";
import { SettingsView } from "@/components/SettingsView";
import {
  applyPaneDeepLink, paneLink, parseDeepLink, settingsLink, useBackLayer, type SettingsSection,
} from "@/lib/client/back-layers";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/client/session";
import "@/styles/s8.css";

export const OPERATOR_BUILD = import.meta.env.VITE_HERDVIEW_OPERATOR === "1";

const PHONE = "(width < 768px)";

export interface ShellStatus {
  /** Why the worker is not active, for Settings/About to show honestly. */
  state: "operator" | "unsupported" | "registered" | "failed";
  detail?: string;
  /** A new worker is installed and waiting for `reload`. */
  updateReady: boolean;
}

/**
 * Registers the app-shell worker (I01, I02). The operator build registers nothing:
 * `server/operator.ts` serves the app with `default-src 'none'; script-src 'self'` and `private,
 * no-store`, and a shell cache would defeat the no-store policy.
 *
 * Push while the app is closed (F30) is not implemented: it needs VAPID keys and a server that can
 * reach an offline device, neither of which Herdview has.
 */
export async function installShell(onUpdate: (ready: boolean) => void): Promise<ShellStatus> {
  if (OPERATOR_BUILD) return { state: "operator", detail: "the operator build serves the shell no-store", updateReady: false };
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return { state: "unsupported", updateReady: false };
  if (typeof window !== "undefined" && !window.isSecureContext) return { state: "unsupported", detail: "needs a secure context", updateReady: false };
  try {
    const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    const check = (): void => onUpdate(registration.waiting !== null);
    check();
    registration.addEventListener("updatefound", () => {
      const installing = registration.installing;
      installing?.addEventListener("statechange", () => {
        // A controller means this page is already running a worker; a new one is then an update.
        if (installing.state === "installed" && navigator.serviceWorker.controller) onUpdate(true);
      });
    });
    navigator.serviceWorker.addEventListener("controllerchange", () => onUpdate(false));
    void registration.update().catch(() => {});
    return { state: "registered", updateReady: registration.waiting !== null };
  } catch (error) {
    return { state: "failed", detail: error instanceof Error ? error.message : String(error), updateReady: false };
  }
}

/** Hands the waiting worker the reload click, then reloads once. */
export function reloadForUpdate(): void {
  void navigator.serviceWorker?.getRegistration().then((registration) => {
    registration?.waiting?.postMessage({ type: "hv-skip-waiting" });
  });
  navigator.serviceWorker?.addEventListener("controllerchange", () => location.reload(), { once: true });
  // First install has no controller change; reload after a short beat either way.
  setTimeout(() => location.reload(), 900);
}

/** Installs the worker on mount and exposes its update state. */
export function useShell(): ShellStatus & { reload: () => void } {
  const [status, setStatus] = useState<ShellStatus>({ state: OPERATOR_BUILD ? "operator" : "unsupported", updateReady: false });
  useEffect(() => {
    let live = true;
    void installShell((ready) => {
      if (live) setStatus((prev) => (prev.updateReady === ready ? prev : { ...prev, updateReady: ready }));
    }).then((result) => {
      if (live) setStatus((prev) => ({ ...result, updateReady: prev.updateReady || result.updateReady }));
    });
    return () => { live = false; };
  }, []);
  return { ...status, reload: reloadForUpdate };
}

/** The settings route, mirrored in the address bar so a section is copyable and Back works. */
export function useSettingsRoute(): {
  open: boolean;
  section: SettingsSection | null;
  openSettings: (section?: SettingsSection | null) => void;
  closeSettings: () => void;
} {
  const hashOf = (): string => (typeof location === "undefined" ? "" : location.hash);
  const initial = parseDeepLink(hashOf());
  const [section, setSection] = useState<SettingsSection | null>(initial?.kind === "settings" ? initial.section : null);
  const [open, setOpen] = useState(initial?.kind === "settings");

  const closeSettings = useCallback(() => {
    setOpen(false);
    setSection(null);
    if (typeof history !== "undefined" && location.hash.startsWith("#settings")) {
      history.replaceState(history.state, "", location.pathname + location.search);
    }
  }, []);

  const openSettings = useCallback((next: SettingsSection | null = null) => {
    setSection(next ?? null);
    setOpen(true);
    if (typeof history !== "undefined") {
      const hash = settingsLink(next ?? null);
      if (location.hash !== hash) history.replaceState(history.state, "", hash);
    }
  }, []);

  // A pasted `#settings/terminal`, the browser's forward button, or a shortcut all land here.
  useEffect(() => {
    const onHash = (): void => {
      const link = parseDeepLink(location.hash);
      if (link?.kind === "settings") {
        setOpen(true);
        setSection(link.section);
        return;
      }
      // Leaving the settings hash (Back to `/` or to a pane link) closes the page.
      setOpen(false);
      setSection(null);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return { open, section, openSettings, closeSettings };
}

export function BackLayers({ onThrow }: { onThrow?: () => void }) {
  const route = useSettingsRoute();
  const shell = useShell();
  const { t } = useT();
  const state = useSession();
  const [compact, setCompact] = useState(() => typeof window !== "undefined" && window.matchMedia(PHONE).matches);

  // One history entry for the page: Back closes it before the browser leaves the app (D08).
  useBackLayer(route.open, route.closeSettings);

  useEffect(() => {
    const media = window.matchMedia(PHONE);
    const onChange = (): void => setCompact(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  // `#pane=<key>`: select only what the current inventory confirms, and never before it is current.
  useEffect(() => {
    let stop: (() => void) | null = null;
    const run = (): void => {
      const link = parseDeepLink(location.hash);
      stop?.();
      stop = null;
      if (link?.kind === "pane") stop = applyPaneDeepLink(link.target);
    };
    run();
    window.addEventListener("hashchange", run);
    return () => {
      window.removeEventListener("hashchange", run);
      stop?.();
    };
  }, []);

  // Keep the address bar on the selected pane, without pushing history entries.
  useEffect(() => {
    if (route.open || !state.selected || typeof history === "undefined") return;
    if (parseDeepLink(location.hash)?.kind === "pane") history.replaceState(history.state, "", paneLink(state.selected));
  }, [state.selected, route.open]);

  return (
    <>
      <button
        type="button"
        className="hv-header-action"
        aria-label={t("settings.open")}
        aria-haspopup="dialog"
        aria-expanded={route.open}
        title={t("nav.settings")}
        data-testid="s8-settings-open"
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          if (route.open) route.closeSettings();
          else route.openSettings(null);
        }}
      >
        <SettingsIcon size={16} aria-hidden="true" />
      </button>

      {shell.updateReady && (
        <button
          type="button"
          className="hv-s8-chip hv-s8-safe"
          data-tone="update"
          data-testid="s8-update-chip"
          style={{ position: "fixed", right: 12, bottom: "calc(12px + env(safe-area-inset-bottom))", zIndex: 50 }}
          onClick={shell.reload}
        >
          <RefreshCw size={13} aria-hidden="true" /> {t("shell.updateReady")} · {t("shell.reload")}
        </button>
      )}

      {route.open && (
        <div
          className="hv-s8-layer"
          data-testid="s8-settings-layer"
          role="dialog"
          aria-modal="true"
          aria-label={t("settings.title")}
          style={{ position: "fixed", inset: 0, zIndex: 60, background: "var(--hv-page)" }}
        >
          <SettingsView
            open={route.open}
            onClose={route.closeSettings}
            section={route.section}
            onSection={(next) => route.openSettings(next)}
            onThrow={onThrow}
            compact={compact}
            onOpenWorkbench={route.closeSettings}
          />
        </div>
      )}
    </>
  );
}
