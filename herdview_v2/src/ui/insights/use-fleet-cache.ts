/*
 * D14: reads the Insights fleet this device last saw confirmed (once, as the screen mounts, so the first frame already
 * has it) and keeps it current while a host confirms live data. The rules live in `insights-cache.ts`.
 */
import { useEffect, useRef, useState } from "react";
import {
  FLEET_CACHE_PREF, FLEET_CACHE_RESTAMP_MS, fleetCacheBody, fleetCacheMayRead, fleetCacheMayWrite, parseFleetCache,
  serializeFleetCache, toCachedFleet, type CachedFleet,
} from "@/lib/client/insights-cache";
import { consentOf, NOTES_SAVE_PREF } from "@/lib/client/notes-store";
import { clearPref, getPref, setPref } from "@/lib/client/prefs";
import { useShareWindow } from "@/lib/client/share-window";
import { usePrefState } from "@/ui/settings/shared";
import type { InsightsData } from "./useInsights";

/** The cache to draw while nothing live is confirmed, or null. `live`: a host confirmed this render's data and is online. */
export function useFleetCache(data: InsightsData, live: boolean): CachedFleet | null {
  const [consentRaw] = usePrefState<string>(NOTES_SAVE_PREF, "");
  const consent = consentOf(consentRaw);
  const share = useShareWindow();
  // Read once: what this device had when the page opened. Later writes are this page's own live data.
  const [stored] = useState(() => parseFleetCache(getPref<string>(FLEET_CACHE_PREF, "")));
  const mayWrite = fleetCacheMayWrite(consent, share);

  // Device storage turned off: what was cached goes, as notes would.
  useEffect(() => {
    if (!consent && getPref<string>(FLEET_CACHE_PREF, "") !== "") clearPref(FLEET_CACHE_PREF);
  }, [consent]);

  // What would be stored, without its stamp: a write is due when it changes, and the stamp is renewed while live.
  const body = live && mayWrite ? fleetCacheBody(toCachedFleet(data.counts, data.fleet, 0)) : "";
  const latest = useRef(data);
  latest.current = data;
  useEffect(() => {
    if (body === "") return;
    const write = (): void => {
      const text = serializeFleetCache(toCachedFleet(latest.current.counts, latest.current.fleet, Date.now()));
      if (text !== null) setPref(FLEET_CACHE_PREF, text);
    };
    write();
    const every = window.setInterval(write, FLEET_CACHE_RESTAMP_MS);
    return () => window.clearInterval(every);
  }, [body]);

  return stored !== null && fleetCacheMayRead(consent, share) ? stored : null;
}
