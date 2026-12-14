/*
 * Captures the browser's `beforeinstallprompt` event once at app boot so Settings > About can offer
 * an Install button even after client-side navigation. Pure store with useSyncExternalStore support.
 */
import type { BeforeInstallPrompt } from "./back-layers.ts";

export interface InstallOffer {
  readonly ready: boolean;
  readonly prompt: BeforeInstallPrompt | null;
}

const EMPTY: InstallOffer = { ready: false, prompt: null };
let offer: InstallOffer = EMPTY;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function getInstallOffer(): InstallOffer {
  return offer;
}

export function subscribeInstallOffer(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function clearInstallOffer(): void {
  if (!offer.ready && offer.prompt === null) return;
  offer = EMPTY;
  emit();
}

/** Attach global listeners once from AppShell; returns cleanup. */
export function watchInstallPrompt(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onPrompt = (event: Event): void => {
    event.preventDefault();
    offer = { ready: true, prompt: event as unknown as BeforeInstallPrompt };
    emit();
  };
  const onInstalled = (): void => clearInstallOffer();
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}
