/*
 * The phone breakpoint as a React value. Sheets, the compact workbench and the folded pane chrome all
 * switch at the same width, so the query lives in one place.
 */
import { useSyncExternalStore } from "react";

export const PHONE_QUERY = "(max-width: 560px)";

/**
 * Where the chat dock's row and the folded status chip move into the app header instead of taking a
 * footer row: a short landscape frame, and (03/12/2026) any phone — the footer row costs the
 * terminal 44 px for one button.
 */
export const HEADER_SLOT_QUERY = "(height < 500px), (max-width: 560px)";

function phoneMedia(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(PHONE_QUERY) : null;
}

function subscribe(listener: () => void): () => void {
  const media = phoneMedia();
  media?.addEventListener("change", listener);
  return () => media?.removeEventListener("change", listener);
}

const isPhoneNow = (): boolean => phoneMedia()?.matches ?? false;

/** True while the viewport is phone-wide; re-renders when it crosses the breakpoint. */
export function usePhone(): boolean {
  return useSyncExternalStore(subscribe, isPhoneNow, () => false);
}

const COARSE_QUERY = "(pointer: coarse)";

function subscribeCoarse(listener: () => void): () => void {
  const media = typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(COARSE_QUERY) : null;
  const phone = phoneMedia();
  media?.addEventListener("change", listener);
  phone?.addEventListener("change", listener);
  return () => {
    media?.removeEventListener("change", listener);
    phone?.removeEventListener("change", listener);
  };
}

const touchNow = (): boolean => isPhoneNow() || (typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(COARSE_QUERY).matches);

/**
 * Whether the pane draws its key row: a phone-wide screen or a finger pointer. A desk keyboard
 * already has Esc, Tab, Ctrl and the arrows, so a fine-pointer desktop gets no row at all.
 */
export function useTouchKeys(): boolean {
  return useSyncExternalStore(subscribeCoarse, touchNow, () => false);
}
