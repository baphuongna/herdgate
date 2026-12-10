# 09 — The screen pattern (written by ticket 06, read by 07–11)

Source of truth for how a screen is built on the base. The reference implementation is
`herdview_v2/src/components/machines/MachinesScreen.tsx` with its suite `test/ui/s6-machines-firefox.mjs`.
Honest scope: ticket 06 shipped the **list** and the pattern; the other Machines jobs are listed in the ticket's
Comments as not done. The rules below hold for what was built and were checked against it.

## 1. Declaring tokens and kit components (D18)

- A screen is a client component in `src/components/<screen>/` mounted by the route's `page.tsx` under `ViewMount`
  (the page stays a server file, static; it passes **no function props** to the client screen).
- Its leading comment states: which T3 base screen the layout was borrowed from, what was kept, what was dropped, and
  which T2 items it is built from (base `@tavrix/components/...` and kit `@/components/kit`). That comment is the
  declaration; there is no registry file.
- Colour, radius, spacing come only from utilities or `var(--aui-*)`. No hex/rgb literal, no `!important`
  (lint-tested). Cards and rows use `border-[var(--aui-border)]`, not a custom class.
- Import the kit from `@/components/kit`. Pass translated words into the kit; the kit holds no copy.
- Avoid base `icon-button` (hoists a `<style precedence>`, a CSP problem) and the minified `combobox`.
- **Base components ship demo defaults.** `StatCard` draws a sparkline and "up 16.5% vs last week" when a prop is
  missing. Wrap it once (`Stat` in `MachinesScreen`): `change={NaN} changeLabel="" chart={<span />}` and hide
  `.ui-statc__chart`. Check every base item you use for the same trap by rendering it with only your props.
- Mount order is app-level: `src/ui/fleet/AppShell.tsx` (in `layout.tsx`) boots the fleet once, keeps it in step with
  prefs and `storage`, and mounts the one `<Toaster/>`. A screen never boots the fleet itself.

## 2. Testids (D24) and where suites and shots live

- Keys live in `scripts/testids.ts`, one group per screen (`TESTID.machines.*`). TSX imports it with a relative path
  (`../../../scripts/testids.ts`); `.mjs` suites import it too. No testid string is typed twice.
- A list row also carries `data-key`, `data-kind`, `data-health` so a suite asserts state without text matching.
- `test/kit-lint.test.ts` now checks the `kit-` prefix on the kit group only, and uniqueness across all groups.
- A suite is `test/ui/<name>-firefox.mjs`, serves the app with `startApp({ fixture: "fake", seed })` from
  `test/helpers.ts` (production Next behind the real bridge and adapter; `seed(hc)` sets the FakeBackend's answers, so
  an inventory can be confirmed and a host can be **Online**), registers a row in `test/ui/manifest.json`, writes its
  own shots to `docs/specs/<spec>/tickets/<NN>-shots/<screen>-<width>-<theme>.png` (1440 and 390, dark and light).
- The suite polls with a local `waitFor` (the harness page has none). It sets `document.documentElement.dataset.theme`
  to switch theme.

## 3. What the screen shows before live data (D14)

1. Server and first client paint: `ViewMount` skeleton (no copy until the language settles).
2. Reading: base `Loading` + `Skeleton` rows while the Gate roster is being read and there are no rows.
3. A saved host with no live session: drawn from the cache, dimmed, "Cached · last seen …", state **Offline**.
4. **Never "Online" from a cache.** Online needs a session whose inventory is confirmed (`activeHealth`); a
   connected host without a confirmed inventory reads "Saved"/unknown, not Online. `?offline` skips dialling and the
   suite asserts no row says Online.
5. A Gate that cannot be read says so with its cause (`machines.gate.probeFailed`), as an `alert`.

## 4. Borrowed vs different

- Borrowed from base `agent-fleet`/`data-table`: header, stat cards, one dense list that stacks at phone width.
- Different: no sparklines (no honest history), the rows are the fleet's own `MachineNode`/`HostRow` model
  (`machineTableRows`), hosts are acted on in place (Connect, Disconnect, Check again, Forget via kit `ConfirmGate`),
  host search is on the screen itself because the palette belongs to ticket 11.
- Old logic reused unchanged: `lib/client/machines*.ts`, `useMachineSources`, `useGateRoster`, `fleet-counts`.
  Nothing from the old `herdview/src/components` or its styles was copied.

## 5. Decision: the fleet board

**Built as sections of one screen.** `/machines` stacks, in order: list with stat cards, remembered pairings, host
health, the herdr-core fleet board (`FleetSection`: add, rename, remove asking twice), and the Herdr SSH machines
(`HerdrSection`, read-only). A machine's detail is its own static route, `/machines/<node id>` (the id is read in the
browser with `usePathname()`; `generateStaticParams` returns `_`). The connection dialog is opened by the client
`MachinesScreen` itself, because a server `page.tsx` cannot pass function props to a client screen.

## Traps found

- A dynamic route breaks the CSP (postbuild hashes per static route). Keep routes static.
- `FakeBackend` answers `null` to every rpc, so a host is never Online until `seed` gives `rpcResult = { terminals: [{ address }] }`.
- `toast()` takes one object (`{ tone, message }`), not (message, options).
- Run one Next app per test process (`fakeHcApp`); a second instance in the same process trips an invariant. Inject
  failures through the live `app.fail` map, not a second app.
- `FakeBackend.rpcHandler(method, params)` answers hc calls (`machine.add`, `machine.rm`, ...); `seedTui` adds a second
  backend for Herdr's own `server.machines`; `startApp({credentials})` takes a `DeviceStore` for remembered pairings.
- Base `StatCard` carries demo defaults (change, chart): wrap it (`Stat`) and blank them. Avoid base `icon-button` and
  `combobox`; the base `Select` is a custom listbox, not a native `<select>`.
- The `2f471ce5` rule: a row menu closes (and returns focus) before the dialog it opens; the dialog owns the single
  `request` state, so closing the menu cannot close the dialog. Guarded by `s6c-machines`.
- Secrets (owner token, device secret) are never drawn back: cleared on success, kept in state only on error for Try
  again, and checked absent from `innerText`/HTML by `s6d-connection` and `credentials`.
- Dialogs become a bottom sheet under 560 px through classes on the base `Dialog` (no `!important`, no hex in app CSS).
- Tab inside a native `<dialog>` leaves it after the last control; assert the controls, not an endless cycle.
