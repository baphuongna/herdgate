# 06 — Workbench on `app-shell-flat`, with the terminal composed

**Status:** needs-info: re-cut to sketch A (K10–K12) after the owner approves the remaining sketches. **Wave:** 3. **Blocked by:** 01, 09. **Blocks:** 08.

The terminal, find and key bar have no kit item (K2c). `session.ts`, `attach.ts` and the terminal
frame stay frozen (Q6).

## Acceptance

- [ ] The frame is `app-shell` with `layout="flat"`. Git, files and the chat sheet are `useWorkArea`
      page tabs (`newTab:false`, kept mounted).
- [ ] Splits use `resizable` through `kit/SplitPane.tsx`; `SplitDivider.tsx` is deleted.
      `TabStrip`'s close button is an `icon-button`.
- [ ] The explorer is the shell's `groups` with `tree-view` inside (host → space → pane);
      `context-menu` handles row actions, and Shift+F10 is kept.
- [ ] Composer: fork `chat-composer` for a controlled draft, a read-only state and a configurable Add
      menu. The shell, text and key modes stay.
- [ ] Around the composer:
  - `decision-card` above it;
  - `agent-monitor` for the outcome;
  - `code-block` for peek;
  - `voice-orb` for dictation;
  - `dropzone` (export) for attach;
  - `prompt-library` for quick replies.
- [ ] Chat sheet layout, connection banner and away card follow `agent-thread` (layout).
- [ ] Git history and branch switching use `commit-trail` (export). Reading a file uses `code-block`
      and `breadcrumb`.
- [ ] With no pane open: `EmptyState` + `tab-overload`.
- [ ] The workbench, IME and local-echo suites pass with unchanged behaviour; shots.

## Comments
