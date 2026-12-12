# 01 — Frame and home screen as sketch A (K10–K12)

**Status:** ready-for-human: built on branch herdview-v2-kit-first (368e9220..08ebf885), owner review pending. **Wave:** 1. **Blocked by:** –. **Blocks:** 02–08.

Re-cut on 2026-12-12 after the owner chose sketch A and approved the remaining sketches. The pictures
are the target: [`sketches/a.jpg`](../sketches/a.jpg), [`sketches/a-chat.jpg`](../sketches/a-chat.jpg),
[`sketches/phones.jpg`](../sketches/phones.jpg); their HTML (`sketches/a.html`, `p1.html`, `p2.html`,
`base.css`) gives exact sizes and colours. The kit supplies the frame, components and look
(`kit-reference/`); kit SaaS screens are not imported (K12). This ticket also carries ticket 09's look
(O1–O3 settled with the owner's approval of the sketches: kit token values, fork app-shell with a small
diff, review stays read-only).

## Acceptance

- [ ] **Frame:** a fork of the kit's `app-shell` in `src/screens/app-shell/`, diff kept small: a
      `commands` prop so ⌘K lists herdview's panes/hosts/actions (not the demo `commandGroups`), the
      user menu's Language (English default, Vietnamese opt-in) and Theme really act, no Log out /
      Billing, an error state.
- [ ] **Sidebar (left):** "Needs you · N" on top (agents waiting on any host, with the expected answer
      hint), then the tree machine → space → pane with agent pixel marks and status dots; offline
      machines dimmed with "offline · 14m". Footer: Activity and Settings. Data comes from herdview's
      existing stores, not kit sample data (no kit default props may leak).
- [ ] **Centre:** breadcrumb host › space › pane with status pill; Terminal | Chat switch; pane tabs;
      the existing terminal (`attach.ts`/`session.ts` unchanged — Q6 frozen); key bar (Esc, Tab, Ctrl,
      arrows, 1–3, Enter) and the input with Shell / Text / Key, wired to what the composer does today.
- [ ] **Chat view (K11):** the same pane shown as messages; tool calls fold to one row each; a waiting
      question becomes a card with numbered buttons; sending types into the pane. Built from herdview's
      existing agent/transcript data; if a piece of data does not exist, leave it out and list it in the
      ticket's Comments rather than inventing it.
- [ ] **Agent panel (right):** the question the agent waits on as numbered choices (answers go to the
      pane), subagents, session summary. Collapsible; hidden for plain shells.
- [ ] **Phone (390):** terminal full screen, key bar and input below, Terminal⇄Chat in the top bar,
      bottom tabs Panes · Needs you (badge) · Machines · Settings.
- [ ] **Look (K8, ticket 09):** tokens in `src/app/tokens.css` back to the kit's values (muted .45/.46,
      placeholder .3, borders .08/.14, surface #fff/#1c1c1e), 13/12/11 px type, Hugeicons, 2 px grid,
      reduced motion honoured. Contrast checked on the shots.
- [ ] Old shell pieces this replaces (`ShellHeader`, `ShellMenu`, `StatusBar`, the pilot's
      agent-inbox-board route) are removed; deep links and the New dialog still work.
- [ ] Shots at 1440 and 390, dark and light, compared with the sketches; `npm test` and
      `verify --only shell` pass.

## Comments

- 2026-12-12, worker kit-01 (zai/glm-5.4, max), checked by the parent: typecheck clean; `npm test` 1399
  pass, 1 fail (`cloud-gateway.test.ts`: the worktree has no root `node_modules`, package `ws`; not
  this change); `verify --only shell,shell-contrast,workbench,workbench-chat,s4-agents` 5/5 pass.
  Shots on the branch under `tickets/01-shots/`.
- Data the sketch shows that herdview does not have, left out: a structured chat transcript for
  arbitrary panes (Chat shows sent messages, `agents.timeline` tool rows for Herdgate Agents workers,
  and the waiting card); tool arguments and diff counts; the agent's own answer choices (the panel
  uses the configured Quick Replies yes/no/continue/stop/explain, not the agent's 1/2/3); model,
  branch and context for unmatched panes; `lastSeen` for live offline hosts.
- Open: the terminal palette tokens (`--aui-term-*`) exist but `attach.ts`/`find.ts` still hard-code
  colours (Q6, owner approval needed). Phone: terminal lines wrap mid-word and the key bar is cut at
  390.
- 2026-12-12, follow-up (83cd9859..08ebf885), checked by the parent:
  - Answer choices come from the numbered list on the pane's screen and send the number key; Quick
    Replies remain only when no list is seen. Before the fix, choice 1 typed "yes" + Enter (worker's
    test on the fake backend).
  - Phone: the mid-word wrap was the fake backend ignoring `cols`; the key bar now scrolls with ‹ ›.
  - Owner approved: `attach.ts` and `find.ts` read the `--aui-term-*` tokens (palette only; diff read).
  - `npm test` 1408 pass, 1 fail (`cloud-gateway`, same env cause); verify shell, shell-contrast,
    workbench, workbench-chat, s4-agents pass; `workbench-frame` passes once `herdview/` has its
    `node_modules`.
  - Not proven: `workbench-frame` reads no key labels from v1 (`v1=[]`), so key-row parity with v1 is
    not compared. The terminal palette follows `data-theme` changes only, so a "System" theme that
    flips with the OS may keep the old palette until reload.
