/*
 * Checklist D08 (layers + Back) and D12 (deep links) for the app shell.
 *
 * One mount point in the header renders four things, so `App.tsx` only grows an import and this
 * element:
 *  1. the Settings nav button (it sits in the header's own control cluster);
 *  2. Settings as a *modal* (the tavrix `Dialog`) with one history entry — the browser's Back
 *     closes the modal instead of leaving the app, and the in-modal Back walks section → index →
 *     leave; it never replaces the pane under it;
 *  3. the deep-link router: a `#pane=<key>` or `#host=<fp>&pane=<key>` link selects its pane once
 *     its inventory is `current` — on the one host the link names, or the one host the fleet
 *     leaves (D01) — and otherwise asks with the chooser (`DeepLinkChooser`); `#settings/<section>`
 *     opens the page without a reload;
 *  4. the "Update ready" chip from the shell worker (I02).
 *
 * Session state is read here rather than passed in, which is why `App` needs no new props.
 */

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, Settings as SettingsIcon } from "lucide-react";
import { Dialog } from "@tavrix/components/dialog/index";
import "@tavrix/components/dialog/index.css";
import { Sheet } from "@/components/kit/Sheet";
import { SettingsSkeleton } from "@/components/kit";
import "@/styles/kit.css";
import {
  EXPLORER_DEFAULT, EXPLORER_WIDTH_KEY, SECTION_META, currentWorkspace, documentTitleFor, explorerWidthOf, faviconHref, followDeepLink, paneLink,
  LEGACY_SECTIONS, parseDeepLink, settingsLink, useBackLayer, type DeepLink, type DeepLinkAsk, type LegacySettingsSection, type SettingsSection,
} from "@/lib/client/back-layers";
import { getPref } from "@/lib/client/prefs";
import { useT } from "@/lib/i18n";
import { useHost, useSession, type PaneRef } from "@/lib/client/hosts";
import { DeepLinkChooser } from "@/components/DeepLinkChooser";
import "@/styles/s8.css";

/**
 * The Settings page is a separate chunk: it is only reachable from the header button (or a
 * `#settings` deep link), so a cold workbench load must not pay for it (checklist I13).
 */
const SettingsView = lazy(() => import("@/components/SettingsView").then((module) => ({ default: module.SettingsView })));

/**
 * Explorer width for `ResizablePanel.defaultSize`, read here so `App.tsx` needs one import for both
 * the mount point and this value (the slice's two-line rule for `App.tsx`).
 */
export function explorerSize(): number {
  return explorerWidthOf(getPref<number>(EXPLORER_WIDTH_KEY, EXPLORER_DEFAULT));
}

const PHONE = "(width < 768px)";

export interface ShellStatus {
  /** Why the worker is not active, for Settings/About to show honestly. */
  state: "unsupported" | "registered" | "failed";
  detail?: string;
  /** A new worker is installed and waiting for `reload`. */
  updateReady: boolean;
}

/**
 * Registers the same app-shell worker (I01, I02) on every secure origin. The worker respects
 * the server's `no-store` policy for authenticated shares.
 *
 * Push while the app is closed (F30) is not implemented: it needs VAPID keys and a server that can
 * reach an offline device, neither of which Herdview has.
 */
export async function installShell(onUpdate: (ready: boolean) => void): Promise<ShellStatus> {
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
  const [status, setStatus] = useState<ShellStatus>({ state: "unsupported", updateReady: false });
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
  openSettings: (section?: SettingsSection | LegacySettingsSection | null) => void;
  closeSettings: () => void;
} {
  const hashOf = (): string => (typeof location === "undefined" ? "" : location.hash);
  const initial = parseDeepLink(hashOf());
  const [section, setSection] = useState<SettingsSection | null>(initial?.kind === "settings" ? initial.section : null);
  const [open, setOpen] = useState(initial?.kind === "settings");

  // Neither opening nor closing rewrites the *current* entry's URL: the page's history entry is the
  // one `useBackLayer` pushes, and `SettingsView` writes the section into that entry. Rewriting the
  // entry that existed before the page opened would make the layer's own `history.back()` land on
  // the same `#settings` URL again, which re-opens the page it just closed.
  const closeSettings = useCallback(() => {
    setOpen(false);
    setSection(null);
  }, []);

  const openSettings = useCallback((next: SettingsSection | LegacySettingsSection | null = null) => {
    // A pre-round-4 id ("keybar") opens the section that folded it in, the way a pasted link does.
    const section = next == null ? null : (LEGACY_SECTIONS[next as LegacySettingsSection] ?? next);
    setSection(section);
    setOpen(true);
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

/**
 * The error page's own probe: Settings → About asks for this and the boundary (`main.tsx` wraps
 * `<App />`) shows the error page; its Retry re-mounts the tree with this flag already cleared.
 */
function CrashProbe(): never {
  throw new Error("Herdview test error from Settings → About");
}

/** True for the two pane links (the old `#pane=` and D01's `#host=&pane=`). */
const isPaneLink = (link: DeepLink): boolean => link !== null && (link.kind === "pane" || link.kind === "host-pane");

/** The settings route for the rest of the shell: opening through it adds no history entry of its own. */
export interface SettingsRouteApi {
  openSettings: (section?: SettingsSection | LegacySettingsSection | null) => void;
  closeSettings: () => void;
}

export function BackLayers({ onRoute }: { onRoute?: (api: SettingsRouteApi) => void } = {}) {
  const [crash, setCrash] = useState(false);
  const [installable, setInstallable] = useState(false);
  const promptRef = useRef<Event | null>(null);
  const route = useSettingsRoute();
  const shell = useShell();
  const { t } = useT();
  const state = useSession();
  const host = useHost();
  const [compact, setCompact] = useState(() => typeof window !== "undefined" && window.matchMedia(PHONE).matches);
  // D01: the question a pane link leaves when it cannot pick its host, and whether a link is still
  // being followed (the address bar is not rewritten under a link that has not opened yet).
  const [ask, setAsk] = useState<DeepLinkAsk | null>(null);
  const [following, setFollowing] = useState(false);
  const closeAsk = useCallback(() => setAsk(null), []);

  // One history entry for the page: Back closes it before the browser leaves the app (D08).
  // This runs before the two effects below, so the entry is pushed onto a *normalised* URL.
  useBackLayer(route.open, route.closeSettings);
  // The chooser is a layer too: browser Back closes it before leaving the app.
  useBackLayer(ask !== null, closeAsk);

  // Menus, the palette, the guide and the tips open Settings through the route. Writing `#settings`
  // into the address bar instead would add an entry *below* the layer's own, so Back (and Escape,
  // which closes through the layer) would land on `#settings` again and reopen what it just closed.
  useEffect(() => { onRoute?.({ openSettings: route.openSettings, closeSettings: route.closeSettings }); }, [onRoute, route.openSettings, route.closeSettings]);

  /*
   * A reload or a pasted `#settings/<section>` link leaves that hash on the app's own history entry.
   * If the page then pushed its layer and later walked back to that entry, the hash would re-open
   * the page it just closed. So the app entry is normalised once, on mount, before any layer entry
   * exists; the layer's own entry is the only one that ever carries `#settings`.
   */
  useEffect(() => {
    if (typeof history === "undefined") return;
    if (parseDeepLink(location.hash)?.kind !== "settings") return;
    history.replaceState(history.state, "", location.pathname + location.search);
  }, []);

  /** The address bar follows the open section, on the layer's entry (never a new history entry). */
  useEffect(() => {
    if (!route.open || typeof history === "undefined") return;
    const target = settingsLink(route.section);
    if (location.hash !== target) history.replaceState(history.state, "", target);
  }, [route.open, route.section]);

  useEffect(() => {
    const media = window.matchMedia(PHONE);
    const onChange = (): void => setCompact(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  // A pane link: select only what the current inventory confirms, never before it is current, and
  // never on a guessed host (D01). `main.tsx` follows the same link before the first paint for the
  // case that needs no question; a question can only be asked from here.
  useEffect(() => {
    let stop: (() => void) | null = null;
    const run = (): void => {
      const link = parseDeepLink(location.hash);
      stop?.();
      stop = null;
      setAsk(null);
      if (!isPaneLink(link)) {
        setFollowing(false);
        return;
      }
      setFollowing(true);
      stop = followDeepLink(link, {
        onResult: (result) => {
          setFollowing(false);
          if (result.kind === "ask") setAsk(result);
        },
      });
    };
    run();
    window.addEventListener("hashchange", run);
    return () => {
      window.removeEventListener("hashchange", run);
      stop?.();
    };
  }, []);

  // G12: the tab says which workspace this window is for, and the favicon carries its initial. Both
  // come from the confirmed inventory (`state.workspaces`), never from terminal output.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const openWorkspaceId = state.terminals.find((terminal) => terminal.key === state.selected)?.workspaceId ?? null;
    document.title = documentTitleFor(state.workspaces, openWorkspaceId);
    const href = faviconHref(currentWorkspace(state.workspaces, openWorkspaceId)?.label ?? "Herdview");
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      link.type = "image/svg+xml";
      document.head.append(link);
    }
    link.href = href;
  }, [state.workspaces, state.terminals, state.selected]);

  // I01: Chrome/Edge announce installability with `beforeinstallprompt`. It never fires on iOS or
  // Firefox, and it may have fired before React mounted, so "not announced" is not "cannot be
  // installed": Settings always shows the platform's manual steps as well.
  useEffect(() => {
    const onPrompt = (event: Event): void => {
      event.preventDefault();
      promptRef.current = event;
      setInstallable(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  // Keep the address bar on the selected pane, without pushing history entries. D01: the link
  // written is `#host=<fingerprint>&pane=<key>` of the host on screen, so a copied URL keeps its
  // host; a link still being followed, or one whose question is open, is left as it arrived
  // (the pane the page shows meanwhile is the remembered one, not the link's).
  useEffect(() => {
    if (following || ask !== null || route.open || !state.selected || typeof history === "undefined") return;
    if (!isPaneLink(parseDeepLink(location.hash))) return;
    history.replaceState(history.state, "", paneLink({ host: host.id, key: state.selected }));
  }, [state.selected, host.id, route.open, following, ask]);

  // A pick in the chooser. The chooser is a history layer: closing it walks back to the app's own
  // entry, and the link is written *there*, on that popstate — written now, it would land on the
  // entry the layer is leaving and be gone with it.
  const picked = useCallback((ref: PaneRef) => {
    window.addEventListener("popstate", () => {
      if (isPaneLink(parseDeepLink(location.hash))) history.replaceState(history.state, "", paneLink(ref));
    }, { once: true });
    setAsk(null);
  }, []);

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

      {crash && <CrashProbe />}

      {/* D01: the link could not pick its host; one row per candidate, one tap to open, nothing picked on its own. */}
      {ask && <DeepLinkChooser ask={ask} onClose={closeAsk} onPick={picked} compact={compact} />}

      {/*
       * Settings is a **modal**, not a screen: the tavrix `Dialog` (size `lg`, a close ×, Esc and
       * a backdrop press all close it) sits over whatever pane was open, so closing it returns to that
       * pane with its terminal, scroll and focus untouched. The contents are capped at 900×80vh.
       * S2f: a compact frame mounts the same modal as the kit Sheet recipe (bottom dock, 70dvh, grab
       * handle, a 44 header with the ×) instead of the centered card. The wrapper carries the s8
       * stylesheet's scope class on the sheet too (the kit Dialog owns its own class); it is
       * `display: contents`, so the sheet's dialog body still parents the page's grid.
       */}
      {(() => {
        // While the page's chunk is on the wire the dialog shows the shape of the page: the section list
        // and the open section's own title and note come out of SECTION_META in the entry (kit recipe 26).
        const pending = SECTION_META.find((item) => item.id === (route.section ?? "appearance")) ?? SECTION_META[0];
        const body = (
          <Suspense fallback={pending && <SettingsSkeleton sections={SECTION_META} title={pending.label} description={pending.desc} label={t("settings.title")} />}>
            {route.open && (
              <SettingsView
                open={route.open}
                onClose={route.closeSettings}
                section={route.section}
                onSection={(next) => route.openSettings(next)}
                onThrow={() => setCrash(true)}
                install={{ ready: installable, prompt: promptRef.current }}
                compact={compact}
                inDialog
                onOpenWorkbench={route.closeSettings}
              />
            )}
          </Suspense>
        );
        return compact ? (
          <div className="hv-s8-settings-dialog hv-s8-settings-sheet">
            <Sheet
              open={route.open}
              onOpenChange={(open) => { if (!open) route.closeSettings(); }}
              title={t("settings.title")}
              size="lg"
              closeOnBackdrop
              testId="s8-settings-layer"
            >
              {body}
            </Sheet>
          </div>
        ) : (
          <Dialog
            open={route.open}
            onOpenChange={(open) => { if (!open) route.closeSettings(); }}
            title={t("settings.title")}
            description={t("settings.subtitle")}
            size="lg"
            className="hv-s8-settings-dialog"
            closeLabel={t("common.close")}
            closeOnBackdrop
            data-testid="s8-settings-layer"
          >
            {body}
          </Dialog>
        );
      })()}
    </>
  );
}
