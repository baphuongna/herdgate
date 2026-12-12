# 05 — Settings on `SettingsShell` and the settings rows

**Status:** needs-info: re-cut to sketch A (K10–K12) after the owner approves the remaining sketches. **Wave:** 3. **Blocked by:** 01, 09. **Blocks:** 08.

The reference is `kit-reference/02-screens-other.md` §settings layout. Import the shared modules
`settings-general/settings-layout.tsx` and `settings-profile/settings-rows.tsx` once (fact 12).

## Acceptance

- [ ] `SettingsShell` with herdview's `groups`. Each section uses `SettingsCard` / `SettingsRow`, with
      skeletons while loading.
- [ ] The rows follow `settings-preferences` (language, appearance), `settings-notifications` (alerts;
      `time-picker` replaces `ClockField`), `settings-privacy` (saved hosts on `data-table`, data) and
      `settings-general` (typed danger confirmation).
- [ ] Diagnostics use `code-block`. Controls are `form-field`, `switch`, `select`, `number-input` and
      `tag-input`. Prefs are saved as today, with the keys unchanged.
- [ ] K7: the language defaults to English. `public/lang-boot.js` stops choosing "vi" from
      `navigator.language`, and a stored "vi" still wins. The i18n-boot tests are updated.
- [ ] Settings suites pass; shots.

## Comments
