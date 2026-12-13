# 14 — An expired session goes to sign-in, not a download

**Status:** ready-for-human: built on branch (cc32f7c0), deployed 2026-12-13 11:56 on main (32ef5798). **Wave:** 6. **Blocked by:** –. **Blocks:** –.

Owner, 2026-12-13: when the auth ends, the browser downloads the page by default; block all of that and send the user to
the right place.

## Finding

Without a session the operator answered every path but `/` with an empty `401` and no content type. Safari (and
Chrome at times) saves such a response as a file. Next's router turns a failed RSC fetch into a full page load, so any
tap after the session ended ended in that download. v2 also lacked v1's session poll (`App.tsx`, 60 s, lock on 401/410).

## Acceptance

- [x] No session + a page load (`Sec-Fetch-Mode: navigate`, or an HTML GET that is not an RSC fetch) → `303 /`, the sign-in page.
- [x] No session + anything else (RSC, assets, sw.js, API) → `401 text/plain` with a body; every operator error has a type and a body.
- [x] `useSessionGuard` in ShellFrame: `/__operator/session` every 60 s, on tab shown, on `online` and `pageshow`; 401/410 or a
      passed deadline → `location.replace("/")`. The local server answers 404 there, so 7475 and the suites never navigate.
- [x] Probe operator + phone Chrome, sessions wiped by a restart: tab shown again → sign-in; deep link `/needs-you` → sign-in;
      in-app navigation (router.push) → sign-in. No page errors.
- [x] New operator test (page loads 303, others typed 401); operator tests 18/18; npm test 1422/0; typecheck 0; kit-usage passed;
      verify --real 41/41.
- [ ] Owner checks on the phone after a session ends.

## Comments
