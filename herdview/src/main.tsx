import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/App";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { applyLang, currentLang, loadLang, requestedLang } from "@/lib/i18n";
import { applyChrome, followDeepLink, parseDeepLink, readChrome, watchChrome } from "@/lib/client/back-layers";
import "@/styles/themes.css";
import "@/styles.css";
// The terminal frame keeps its own geometry under the shell's restyled class names (see the file).
import "@/styles/terminal-frame.css";
import "@/styles/phone-compact.css";

// Before the first paint: the stored theme, density and interface scale on <html>. index.html repeats
// none of this inline (its CSP blocks inline script); its `<html data-theme="dark">` is the stylesheet's
// default until this runs.
const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
applyChrome(readChrome(), systemPrefersDark);
watchChrome();

// A deep link may name a pane before the first inventory exists: wait for `current`, then select
// (D01: on the one host the link names, or the one host the fleet leaves). `BackLayers` follows the
// same link through the same resolver and is the one that asks when no host can be picked.
const link = parseDeepLink(location.hash);
if (link !== null && (link.kind === "pane" || link.kind === "host-pane")) followDeepLink(link);

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root");
// O8-3c: English ships in the entry; Vietnamese is its own chunk. A Vietnamese first screen waits for that chunk (once),
// so the first paint already reads Vietnamese — never a key, never English first. English starts as before, synchronously.
// O8-3d: /lang-boot.ts (index.html, ahead of this entry) already asked for that chunk when the device asks for Vietnamese;
// this import joins the in-flight fetch. It answers `false` — and the first paint is English — when that fetch failed: the
// page remembers a module script that failed to load (lang-boot.ts).
const render = (): void => {
  applyLang(currentLang());
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary lang={currentLang()}>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
};
if (requestedLang() === "vi") void loadLang("vi").then(render, render);
else render();
