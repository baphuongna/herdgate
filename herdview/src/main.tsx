import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/App";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { applyLang, currentLang } from "@/lib/i18n";
import { applyChrome, followDeepLink, parseDeepLink, readChrome, watchChrome } from "@/lib/client/back-layers";
import "@/styles/themes.css";
import "@/styles.css";
// The terminal frame keeps its own geometry under the shell's restyled class names (see the file).
import "@/styles/terminal-frame.css";
import "@/styles/phone-compact.css";

// Before the first paint: the stored theme, density and interface scale on <html>. index.html repeats
// a minimal version of this inline so a light-mode tab does not flash dark while the bundle loads.
const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
applyChrome(readChrome(), systemPrefersDark);
applyLang(currentLang());
watchChrome();

// A deep link may name a pane before the first inventory exists: wait for `current`, then select
// (D01: on the one host the link names, or the one host the fleet leaves). `BackLayers` follows the
// same link through the same resolver and is the one that asks when no host can be picked.
const link = parseDeepLink(location.hash);
if (link !== null && (link.kind === "pane" || link.kind === "host-pane")) followDeepLink(link);

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root");
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary lang={currentLang()}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
