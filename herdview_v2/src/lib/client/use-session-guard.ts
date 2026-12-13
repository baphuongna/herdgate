"use client";
import { useEffect } from "react";
import { publishShareWindow, readShareExpiry, SESSION_POLL_MS, shareExpired, type ShareExpiry } from "./session-expiry.ts";

/**
 * Ticket 14, after v1's App.tsx: behind the operator, the page asks `/__operator/session` every 60 s, when the tab
 * comes back and when the network returns. A 401/410 (expired, signed out elsewhere, server restarted) or a known
 * deadline that has passed sends the tab to the sign-in page (`/`, which the operator serves to anyone without a
 * session), so nothing stale stays on screen and no bare 401 is ever left to the browser. The local server answers
 * 404 there ("none"), so on 7475 and in tests this never navigates.
 */
export function useSessionGuard(): void {
  useEffect(() => {
    let stopped = false;
    let generation = 0;
    let deadline: number | undefined;
    const leave = () => {
      if (stopped) return;
      stopped = true;
      window.location.replace("/");
    };
    const check = (result: ShareExpiry) => {
      publishShareWindow(result);
      if (shareExpired(result, Date.now())) return leave();
      window.clearTimeout(deadline);
      if (result.kind === "at") deadline = window.setTimeout(leave, Math.max(0, result.at - Date.now()));
    };
    const poll = () => {
      const sequence = ++generation;
      void readShareExpiry().then((result) => { if (!stopped && sequence === generation) check(result); });
    };
    const visible = () => { if (document.visibilityState === "visible") poll(); };
    poll();
    const every = window.setInterval(poll, SESSION_POLL_MS);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", poll);
    window.addEventListener("pageshow", poll);
    return () => {
      stopped = true;
      window.clearInterval(every);
      window.clearTimeout(deadline);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", poll);
      window.removeEventListener("pageshow", poll);
    };
  }, []);
}
