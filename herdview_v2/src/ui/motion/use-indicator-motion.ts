"use client";

/*
 * learn-04 02: one motion decision for every indicator. Moving while the tab is visible and the mark is shown;
 * held when the tab is hidden or the mark is off screen (nothing animates unseen); resting under reduced motion,
 * and resting outranks held. One matchMedia listener and one visibilitychange listener per document, attached on
 * first read and kept for the page's life (permanent, not reference-counted: no mount/unmount churn in StrictMode).
 */
import { useSyncExternalStore } from "react";

export type IndicatorMotion = "moving" | "held" | "resting";

export interface MotionInputs {
  readonly reduced: boolean;
  readonly visible: boolean;
  readonly showing: boolean;
}

/** The rule: reduced motion rests, a hidden tab or an unshown mark holds, otherwise it moves. */
export function motionState({ reduced, visible, showing }: MotionInputs): IndicatorMotion {
  if (reduced) return "resting";
  if (!visible || !showing) return "held";
  return "moving";
}

const QUERY = "(prefers-reduced-motion: reduce)";

interface Environment {
  readonly reduced: boolean;
  readonly visible: boolean;
}

/** The server knows neither setting: nothing moves until the client can see the tab. */
const SERVER: Environment = { reduced: false, visible: false };
const subscribers = new Set<() => void>();
let query: MediaQueryList | null = null;
let environment: Environment | null = null;
let attached = false;

/** The single matchMedia query for this document, made on first use (absent during server render). */
function mediaQuery(): MediaQueryList | null {
  const supported = typeof window !== "undefined" && typeof window.matchMedia === "function";
  if (!supported) return null;
  query ??= window.matchMedia(QUERY);
  return query;
}

function readEnvironment(): Environment {
  return {
    reduced: mediaQuery()?.matches === true,
    visible: typeof document === "undefined" || document.visibilityState === "visible",
  };
}

function same(a: Environment | null, b: Environment): boolean {
  return a !== null && a.reduced === b.reduced && a.visible === b.visible;
}

function refresh(): void {
  const next = readEnvironment();
  if (same(environment, next)) return;
  environment = next;
  subscribers.forEach((notify) => notify());
}

function attach(): void {
  if (attached) return;
  attached = true;
  mediaQuery()?.addEventListener("change", refresh);
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", refresh);
}

function subscribe(onChange: () => void): () => void {
  subscribers.add(onChange);
  attach();
  return () => {
    subscribers.delete(onChange);
  };
}

/** Stable by value: the same cached object until the two flags move. */
function getSnapshot(): Environment {
  const next = readEnvironment();
  if (same(environment, next)) return environment!;
  environment = next;
  return environment;
}

function getServerSnapshot(): Environment {
  return SERVER;
}

/** The device's reduced-motion answer from the same query the hook listens to (scroll behaviour reads this too). */
export function reducedMotion(): boolean {
  return mediaQuery()?.matches === true;
}

export function useIndicatorMotion(showing = true): IndicatorMotion {
  const env = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return motionState({ reduced: env.reduced, visible: env.visible, showing });
}
