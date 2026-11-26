/**
 * The provider's return to a sign-in this PC's own window started (ownWindow.ts, docs/account.md "Signing in"): the
 * callback page's address carries it once. Reading it takes it out of the address at once, before anything else loads,
 * so a reloaded page, a history entry or a failing chunk never shows it again.
 *
 * Its own module, with nothing of the account plane in it: src/main.tsx takes the return synchronously, as it loads,
 * while the modules that finish and draw it (ownWindow.ts, components/SignInReturn.tsx) are loaded later, and Herdgate's
 * fork (src/lib/fork.ts), which has no sign-in, takes none of them for it.
 */

/** The page the provider's return lands on (RFC 8252 section 7.3: a loopback redirect). */
export const CALLBACK_PATH = "/callback";

export function stateOf(params: string): string | null {
  return new URLSearchParams(params.replace(/^\?/, "")).get("state");
}

/** Whether a callback page's address carried a sign-in's return at all (a reloaded one no longer does). */
export const carriesReturn = (params: string): boolean => stateOf(params) !== null;

/** The callback page's return, read once, with the code taken out of its address at once. */
export function takeReturn(location: Pick<Location, "search">, history: Pick<History, "replaceState">): string {
  const params = location.search;
  history.replaceState(null, "", CALLBACK_PATH);
  return params;
}
