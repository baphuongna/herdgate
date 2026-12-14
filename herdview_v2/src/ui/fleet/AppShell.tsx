"use client";

/*
 * App-shell pieces every screen shares and none owns (ticket 06): the fleet boots once in the browser, and the base
 * Toaster is mounted once so the kit's `toast()` has somewhere to draw, and `notify.ts` (the one way lib code reports a
 * result or a failure) is given that toast as its sink. Base: toaster. Nothing here has copy.
 */
import { Toaster } from "@tavrix/components/toaster";
import { GuideHost } from "@/components/settings/GuideTips";
import { SettingsLayer } from "@/components/settings/SettingsLayer";
import { useEffect } from "react";
import { watchChrome } from "@/lib/client/back-layers";
import { adoptMachineCredentials } from "@/lib/client/credential-sync";
import { bootFleet, syncFleet } from "@/lib/client/fleet-boot";
import { watchInstallPrompt } from "@/lib/client/install-prompt";
import { setToastSink } from "@/lib/client/notify";
import { toast } from "@/components/kit/toast";
import { subscribePrefs } from "@/lib/client/prefs";
import { startAttention, stopAttention } from "@/lib/client/attention-store";

/** `?offline` keeps the page from dialling the local bridge and saved hosts (a shot of the cached state). */
const OFFLINE_QUERY = "offline";

export function AppShell() {
  useEffect(() => watchChrome(), []);
  useEffect(() => {
    // Without a sink every notifyOk/notifyError is a no-op: "Paired", a failed pair, a failed health check were silent.
    setToastSink((next) => toast(next));
    const offline = new URLSearchParams(globalThis.location?.search ?? "").has(OFFLINE_QUERY);
    bootFleet({ offline });
    // learn-07: the attention store reads the fleet's statuses itself; started once with the fleet.
    startAttention();
    if (!offline) void adoptMachineCredentials().catch(() => { /* machine mode off or unreachable: the browser's own copy stays */ });
    const stopPrefs = subscribePrefs(syncFleet);
    const stopInstall = watchInstallPrompt();
    globalThis.addEventListener("storage", syncFleet);
    return () => {
      setToastSink(null);
      stopAttention();
      stopPrefs();
      stopInstall();
      globalThis.removeEventListener("storage", syncFleet);
    };
  }, []);
  return (
    <>
      <Toaster />
      <SettingsLayer />
      <GuideHost />
    </>
  );
}
