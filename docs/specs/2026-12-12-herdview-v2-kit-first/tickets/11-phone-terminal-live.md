# 11 — Phone: the terminal is live and one pane fills the screen

**Status:** ready-for-human: the config part is live; the code part is built on branch (see below), not deployed.
**Wave:** 6. **Blocked by:** –. **Blocks:** –.

Owner, 2026-12-13, after the deploy of fa52d45e: the terminal's content does not show; check how v1 shows the terminal on a phone.

## Findings

1. **No live terminal on herdview.phuongnb.io.vn.** Every pane said "Offline · Live attach is not available".
   `herdview-v2-operator.service` lacked the drop-in v1's unit has (`herdview-operator.service.d/native-terminal.conf`),
   so the TUI backend had no `HERDVIEW_HERDR_BIN` and reported no `nativeTerminal`. This was a deploy gap, not a code bug.
   Reproduced with a probe operator (own port, temp password, phone Chrome behind a local TLS proxy). Fixed with
   `~/.config/systemd/user/herdview-v2-operator.service.d/native-terminal.conf` (`HERDVIEW_HERDR_BIN`, `HERDR_SOCKET_PATH`,
   `HC_SOCKET`, as v1) and a restart. The probe then showed the pane's content.
2. **A split tab was drawn whole on the phone.** Each pane was ~190 px wide. v1 keeps one pane per screen on a phone
   (`drawnTabOf` returns null when compact; Herdr's mobile UI does the same).

## Acceptance

- [x] Live terminal on the operator (config, live since 2026-12-13).
- [x] Phone shows only the selected pane, full width (branch commit d87dce24). terminal-native's 390 px step expects the
      unselected pane unmounted; workbench, workbench-frame, shell and terminal-native pass; npm test 1421/0.
- [ ] `scripts/deploy.mjs` writes the drop-in itself, so a fresh install has it (not done).
- [ ] Owner checks on the phone after deploy.

## Comments
