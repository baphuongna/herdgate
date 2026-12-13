# 13 — Phone: the page grows past the screen after a while

**Status:** ready-for-human: built on branch (2f05ab8c), deployed 2026-12-13 11:56 on main (32ef5798). **Wave:** 6. **Blocked by:** –. **Blocks:** –.

Owner, 2026-12-13, after the deploy of 7da0834a: after using it for a while on the phone, the page suddenly gets bigger
than the phone's screen.

## Finding

No element overflows sideways at 390 on any page; the page is 390 wide. But four fields were 13px: the terminal's
hidden helper textarea (focused by a tap on the terminal), the composer input (ticket 10), and the Machines and Settings
search fields. iOS zooms the page in when a field under 16px takes the focus, and does not zoom back. v1 sets its phone
composer to 16px for this reason (herdview/src/components/workbench/workbench.css).

## Acceptance

- [x] On a touch screen every text field is 16px (globals.css, no !important). Measured in phone Chrome: all five fields 16px.
- [x] `--hv-usable-height` is never taller than `window.innerHeight` (ticket 12's hook).
- [x] npm test 1421/0, typecheck 0, verify --real 41/41.
- [ ] Owner checks on the phone: taps on the terminal, ⌨ and the search fields do not zoom the page.

## Comments
