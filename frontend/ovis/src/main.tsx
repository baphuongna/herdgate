// first: every module below may call a built-in older browsers lack (lib/builtins.ts)
import "./lib/builtins.ts";
// then: every module below may read browser storage as it loads
import "./lib/legacyStorage.ts";
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";

// the faces the tokens name, then styles.css before any component: it holds the primitives
// (.btn, .input, .menu…) that component stylesheets override, and Vite emits CSS in import order
import "./fonts/fonts.css";
import "./styles.css";
import { App } from "./App.tsx";
import { AppCrash, AppLoadFailed, CrashProbe } from "./components/AppCrash.tsx";
import { FileReader } from "./components/FileReader.tsx";
import { RenderBoundary } from "./components/RenderBoundary.tsx";
import { forkWorkerGate } from "./lib/fork.ts";
import { readerFromSearch, reloadWhenReaderChanges } from "./lib/fileReader.ts";
import { pageSearch } from "./lib/pageQuery.ts";
import { reloadRestoredAppPage } from "./lib/pageRestore.ts";
import { SettingsProvider } from "./lib/settings.ts";
import { shellMode } from "./lib/shellMode.ts";
import { isReportableWindowError } from "./lib/uncaughtErrors.ts";
import "./lib/viewport.ts";
import { watchSheetExits } from "./lib/sheets.ts";

watchSheetExits();
reloadRestoredAppPage();

// the build-time flag as a literal in THIS module (vite.config.ts `define`): an imported binding is not folded, so the
// dynamic imports below would stay in the fork's bundle as dead branches
declare const __HERDGATE_FORK__: boolean;
const HERDGATE_FORK = __HERDGATE_FORK__;
/** lib/account/ownWindow.ts CALLBACK_PATH: spelled here so that module stays out of the fork's bundle (test/main-fork.test.ts checks the two agree). */
const SIGN_IN_RETURN_PATH = "/callback";

const container = document.getElementById("root");
if (!container) throw new Error("#root is missing from index.html");
const mount: HTMLElement = container;

// the provider's return to a sign-in this PC's own window started (lib/account/ownWindow.ts): read once, then out of the
// address. Herdgate's fork (src/lib/fork.ts) has no account sign-in and no hosted shell, so it takes no module of either
// plane: ownWindow, SignInReturn, bootRelayShell and all they import are not in its bundle, and /callback is any other path
const signInReturn: Promise<string | null> = HERDGATE_FORK || shellMode() === "relay" ? Promise.resolve(null)
  : window.location.pathname === SIGN_IN_RETURN_PATH ? import("./lib/account/ownWindow.ts").then(({ takeReturn }) => takeReturn(window.location, window.history)) : Promise.resolve(null);
const reader = readerFromSearch(pageSearch());
reloadWhenReaderChanges(reader);

window.addEventListener("error", (event) => {
  if (isReportableWindowError(event.error, event.message)) console.error("Ovis: uncaught error", event.error ?? event.message);
});
window.addEventListener("unhandledrejection", (event) => console.error("Ovis: unhandled rejection", event.reason));

// A render error the parts below do not catch would unmount the whole tree and leave the page
// blank, and an installed web app has no reload button: AppCrash offers one. It sits outside
// SettingsProvider, which may be what threw.
/** What the root draws: the provider's sign-in return when this address carries one, else a file reader, else the app. */
async function rootTree(): Promise<ReactNode> {
  const returned = await signInReturn;
  if (returned !== null) {
    const { SignInReturn } = await import("./components/SignInReturn.tsx");
    return <SignInReturn params={returned} />;
  }
  return reader !== null ? <FileReader target={reader} /> : <App />;
}

function renderApp(tree: ReactNode): Root {
  const root = createRoot(mount);
  root.render(
    <StrictMode>
      <RenderBoundary resetKey={null} fallback={(_retry, error) => <AppCrash error={error} />}>
        <CrashProbe region="root" />
        <SettingsProvider>{tree}</SettingsProvider>
      </RenderBoundary>
    </StrictMode>,
  );
  return root;
}

/** The hosted shell's `renderApp` (lib/relay/boot.ts): the shell sets the transport, then the app mounts as for any PC (a reader address opens its reader). */
function renderShellApp(): Root {
  return renderApp(reader !== null ? <FileReader target={reader} /> : <App />);
}

// What the fork shows when the worker that controls the page is not its own within the bound (src/lib/fork.ts): a
// non-product state with the way to try again, and nothing of the app drawn under a worker it cannot vouch for
function renderWorkerGateFailed(retry: () => void): Root {
  const root = createRoot(mount);
  root.render(<AppLoadFailed retry={retry} />);
  return root;
}

// the hosted shell (app.ovis.sh) reaches its PC through the relay: it pairs or picks the PC first,
// sets the transport, and only then mounts the app; the build a PC serves has no such meta and
// mounts the app as before. Herdgate's fork has no hosted shell: it never takes that module
const relayShell = shellMode() === "relay" && !HERDGATE_FORK;
void (relayShell ? import("./lib/relay/boot.ts").then(({ bootRelayShell }) => bootRelayShell(mount, renderShellApp)) : Promise.resolve()).then(async () => {
  if (relayShell) return;
  // the fork's page draws no product data and opens no socket until its controller proves it is the fork's worker
  if (!HERDGATE_FORK) { renderApp(await rootTree()); return; }
  const workers = "serviceWorker" in navigator ? navigator.serviceWorker : undefined;
  const gate = await forkWorkerGate(workers);
  if (gate.ok) { renderApp(await rootTree()); return; }
  console.error(`Ovis: the fork's service worker did not take control of this page (${gate.reason}); nothing was drawn under another worker`);
  renderWorkerGateFailed(() => window.location.reload());
});
