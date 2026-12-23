# Agents Sidebar

<a id="mark-agents-unread"></a>

See which agents need you, follow their [tasks](#agent-tasks) and jump to their terminals. Pin an agent to keep it at the top or mark it unread to come back to its answer.

The package folder and mod ID are still `mark-agents-unread`. Existing layouts, shortcuts and task hooks keep working without changes.

## Find an agent

Use the sort button beside the Agents tab or heading to switch between **Priority**, **Grouped by space**, **Grouped by main space** (worktree agents gathered under their repo's main space, or the repo folder when no main space is open), **Grouped by folder** (the Spaces sidebar's folders, named with parent folders first) and **Grouped by prefix** (a prefix such as `PR-12`, `INS-4` or `PLAT-work` at the start of a space or tab name; groups sort alphabetically with **No prefix** last). Priority groups agents under **Needs you**, **Done**, **Working** and **Idle**. Pinned agents come first in every view. Click a group heading to fold or expand it.

Quick status chips under the bar or heading (**All**, **Needs you**, **Done**, **Working**, **Idle**) show how many agents are in each section; click a chip to show only that section, and click it again (or **All**) to clear it. A chip with no agents is hidden unless it is active. The chips count agents that already match the text search and are hidden on the collapsed rail and in very narrow sidebars.

Type in the **Filter agents** field under the bar or heading to show only agents whose space, tab, program or title contains every word you type. With a query, the heading's count shows the matches and **needs you** counts the blocked ones; the Agents tab's badge counts every agent, with every blocked one in its tooltip. Escape clears the search. While [names are hidden](hide-names.md), filtering matches only the made-up names shown. A text query and a status chip combine.

Hover an agent and click the color circle, or right-click it and choose **Mark with a color…** (or **Change color…**), to tint its row in one of eight colors. **No color** removes the mark. The same marks show when agents are under their spaces in the [Spaces Sidebar](spaces-sidebar.md#agents-under-their-spaces).

Rows show what each agent is doing from its title. For **Codex**, the task alone is shown, with the share of its context window used as a percentage at the row's end (green under 50%, amber from 50%, red from 80%); hover the row for the model and effort. A new Codex thread that still has only its id falls back to the tab or program name. **Antigravity** conversation titles read in sentence case.

In **Herdgate Settings → Features**, **Agent names** chooses whether a row uses the tab's name (the default) or the agent's live terminal title when it says something useful, falling back to the tab name. **Glint on working agents** (off by default) adds a moving highlight across the name of an agent that is working; names stay still when it is off. These choices follow you across layouts.

- **Jump to an agent.** Click its row. Cmd+Alt+1 through Cmd+Alt+9 select the first nine agents in list order. The Windows shortcuts are Alt+Shift+1 through Alt+Shift+9.
- **Jump to the next agent needing attention.** Cmd+Alt+P (Windows Alt+Shift+P) runs `mark-agents-unread.next-attention`. It steps through waiting agents, then finished and manually unread replies, in the same order as [Go To](go-to.md). Returning from another pane clears the unread mark and keeps your place for the next jump. If the only unread agent is already focused, selecting it again leaves the mark in place. This works with either sidebar arrangement. The command palette calls it **Go to Next Agent Needing Attention**.
- **Show helpers.** Click the agent's icon or the arrow on its row to fold or expand its helpers. A helper that needs you always shows. Click a helper to open its pane or peek at its terminal.
- **Pin or unpin.** Click the pin that appears when you hover over a row, or right-click the row and choose **Pin to the top** or **Unpin**. The row moves at once. If the pin can't be saved, the row moves back.
- **Close an agent.** Hover over the row or right-click it and choose **Close**. This ends its terminal. Close is available for idle agents with a pane, no pin and no unread mark.
- **Act on several agents.** In the standalone Agents list, Cmd-click or Ctrl-click rows to add or remove them from a selection, or Shift-click for a range in the order drawn; a plain click clears the selection and opens the agent. Right-click a selected row to mark the picked agents as read, mark the idle ones unread, pin or unpin them, or **Close N idle agent(s)** — the bulk close asks for a second click and skips pinned agents. A single agent's menu is unchanged.

In the Herdgate layout, **Settings → Look → Agents** chooses the sidebar arrangement: **Second tab** (the default) puts this list in the **Agents** tab beside **Spaces**; **Separate list** keeps it below the spaces; **Under their spaces** moves agent rows into the [Spaces Sidebar](spaces-sidebar.md#agents-under-their-spaces). **Settings → Look → Space tabs** can also list each space's tabs (and plain terminals) under it in the Spaces tab. Agent names and glint apply to the agent rows in all three arrangements; the quick status chips and text filter belong to the standalone list (they are not drawn while agents are **Under their spaces**). With tabs, the other tab's block stays shown at 0 px, so its shortcuts, unread marks, pins and colors keep working. Pins, unread marks, Close and the row menu work in all three layouts. The numbered shortcuts follow the order drawn. Task lists show under the agents in all three.

## Mark an agent unread

Click the empty ring on an idle agent's row or right-click the row and choose **Mark as unread**. The ring becomes a solid dot. In the priority view, an unpinned agent moves from **Idle** to **Done**.

![An idle agent in the Agents list before and after it is marked unread and moves to Done](images/unread-agents.webp)

Click the dot or choose **Mark as read** to clear the mark. It also clears when you return to the agent after visiting another pane or when the agent starts working again.

The Spaces Sidebar counts a marked agent as done on its space and any folded folder above it. Herdr still treats it as idle for the tab bar and sounds.

For the focused agent, use **Mark Agent Unread / Read** in the command palette or bind `mark-agents-unread.toggle` in `keys.json`.

## Agent tasks

The Agents list shows Claude Code's tasks, Codex's plan and OMP's todos under each agent's row in every sidebar arrangement, and so does the [Spaces Sidebar](spaces-sidebar.md#agents-under-their-spaces) while agents are under their spaces. Edits you make with OMP's `/todo` appear here too. For Claude Code, the sidebar supports both TaskCreate and the older TodoWrite lists. It rebuilds completed lists from the session transcript when Claude Code deletes the task files.

- **The agent you are looking at, and one that needs you,** show the whole list: done tasks ticked and struck through, the one in progress with a spinner, the rest still to do. Past 8 lines the earliest tasks fold into "N earlier", which says how many of them aren't done (hover it to read them, click it for the whole list), and the end into "N more".
- **Any other agent** shows one line under its row while it works, the task it is on, and only its count on its row ("2/5", "✓ 3/3") once it is done.
- **The count on the row** shows or folds the list by hand.
- **A task the agent stopped in the middle of** shows a ✕: a log keeps it "in progress" after the agent was interrupted, so the spinner shows only while the agent works.

The sidebar reads local agents' own task lists every four seconds while Herdr's window is visible. If Herdgate cannot match an agent to a session, it shows no list rather than guessing by project folder. To hide task lists and stop reading them, turn off **Agent tasks** in [Herdgate Settings → Features](herdgate-settings.md).

### Set up task lists

- **Claude Code:** No setup. Start Claude Code in Herdr. The sidebar matches the foreground process to Claude's own session record. If you use `CLAUDE_CONFIG_DIR`, set it in the environment that starts both Herdr and Claude Code.
- **OMP:** Start OMP in Herdr with the bundled extension. It follows `/new`, `/resume`, and `/fork` without restarting OMP:

  ```sh
  omp --extension "$HOME/.config/herdr-app/mods/mark-agents-unread/omp-tasks.ts"
  ```

  With a custom Herdr home, use the installed extension's path instead. You can add the same arguments to your usual OMP launch command.
- **Codex:** Start `codex --no-daemon` in Herdr after the setup below. The embedded server lets the hook verify which terminal owns the session. A shared daemon does not reliably have that terminal identity. If you use `CODEX_HOME`, set it in the environment that starts both Herdr and Codex so the sidebar can find the transcript.

Add the following entries to `$CODEX_HOME/hooks.json` (`~/.codex/hooks.json` by default). Keep existing hooks. If you already have the Herdgate `SessionStart` entry, add only `PostToolUse`. Use the absolute path to the installed `codex-tasks.mjs` in both entries. Forward slashes work on Windows too. `node` and `hc` must be on the hook's PATH.

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"/path/to/herdr-app/mods/mark-agents-unread/codex-tasks.mjs\""
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "^update_plan$",
        "hooks": [
          {
            "type": "command",
            "command": "node \"/path/to/herdr-app/mods/mark-agents-unread/codex-tasks.mjs\""
          }
        ]
      }
    ]
  }
}
```

Enable the plan tool in `$CODEX_HOME/config.toml` (usually `~/.codex/config.toml`). Codex CLI 0.177.4 leaves it off by default.

```toml
[tools.update_plan]
enabled = true
```

In Codex, open `/hooks` to review and trust both hooks, then restart with `codex --no-daemon`. Leave both synchronous so updates arrive in order. Codex may not report the session until you send the first prompt. If a launcher hides the foreground process, launch the native `codex` or `codex.exe` directly.

The list appears when Codex calls `update_plan`. To try it, ask Codex to use that tool for three steps and update it after each step.

`SessionStart` links the terminal to the session. On its own it lets the sidebar read direct plan calls and simple calls with the steps written out in code mode. The optional `PostToolUse` hook also captures steps built from variables. It keeps the latest step names and statuses for each process and session in `~/.cache/herdgate/codex-plans/`. The sidebar prefers this copy while it exists. Each update removes copies older than seven days. You can delete the cache at any time.

If both attempts to report a new session fail, the hook tries to clear the old checklist only when it can identify the new session and verify that the terminal label belongs to an earlier session of the same Codex process. If process lookup fails or Herdr's core cannot read or clear the label, the old checklist can remain until the next successful report.

On native Windows, Claude Code and OMP also work when Herdr reports PowerShell instead of the agent, as long as that shell has one identifiable agent child. If there are multiple direct agent children or an extra launcher hides the agent, launch the native agent directly. Restart an OMP session that was already running before the extension was installed or updated. Reading the lists requires Git for Windows.

Agents on other machines and Copilot CLI show no tasks. Claude Code loads task tools only when needed, and some models need `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` in its environment (under `env` in Claude's `settings.json`). A helper agent with a pane of its own can show its tasks too. While names are hidden, tasks read "Task 1", "Task 2", and so on.

---

[Back to the README](../README.md)
