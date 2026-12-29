# Jira

Your Jira issues in a panel beside Files, Git, Search and Workers: the sprint, what is assigned to you, what you watch, a search, and an issue's detail — with an agent started on an issue in a new tab. Jira Cloud and Server / Data Center, read-only but for the watch list.

![Jira panel with an issue open, and the agent picker](preview.png)

## What you see

A 38 px header (`Jira`, how many issues, the home project, the site, how long ago the read was, the settings and refresh buttons), a row of four tabs (Sprint, Mine, Watching, Search), a bar of buttons for the status filter (one button opening a multi-select list of the statuses the connected Jira has, read from its own workflow, several ticked at once) and the order (a button naming the field that opens its popup, with an arrow button flipping the direction), the list, and a footer that says what is selected. A row is the priority's mark, the type's mark, the key, the summary and the status in the ink of its category. Search adds a field and its Search button: an issue key in any case, an issue's address pasted whole, `jql:` with your own JQL, or words in the home project. An issue's detail is the key, the type and the priority, the summary, the buttons (Back, Open in Jira, Copy Key, Copy Branch, Watch, An Agent…), the fields, the description as Markdown, the sub-tasks and the newest fifty comments.

## How it behaves

`Cmd+Shift+J` (`Ctrl+Shift+J` on Windows, `Super+Shift+J` on Linux) toggles the panel and hands it the keyboard, as `Cmd+Shift+F` does for Search: pressed while Jira shows, Files takes its place and the keyboard goes back to the terminal. The palette's Jira opens it the same way. Inside the panel every action is a button — the tabs, the filter, the order, a row (click to open it, right-click for its menu), the detail's Back, Open in Jira, Copy Key, Copy Branch, Watch and An Agent…, the header's settings and refresh, the search field's Search, the form's Scan MCP, Test, Save and Cancel — and nothing in it names a key: no tooltip, no footer line, no message. The one key is the one that opens the panel.

Watch is the one write, and it is optimistic: the request goes as the button is pressed and turns back with a toast if Jira says no. Nothing is read while the panel is off screen or Herdr is not the active window; a timer wakes every two seconds to check, and a list older than `refreshSeconds` (180) is read again. Each Jira is paged its own way (Cloud `POST /search/jql` with `nextPageToken`, a server `GET /search` with `startAt`), at most 200 issues per list, and a request has 15 seconds.

## Built from

Install `mods/jira/` and the package keys. In a personal layout put one copy as the last, hidden child of the Files/Changes stack (`jira` in `panel-body`), and a second, always-present copy in a zero-height block at the end of the `work` column with props `{ keys: true }` (`jira-keys`): Herdr reaches a mod's key only through a shown copy, and the panel's block is hidden until the person shows it. The block's visibility (`herdgate-status`'s `feature-blocks.js`) and the switch in Herdgate Settings follow the `jira` feature and the `jira` manifest. The Jira panel is opened by its key and the `jira.open` palette entry. Substitute the actual block IDs if yours differ.

Settings live in `data/jira/config.json` under Herdr's home, written by the panel's own form: `site`, `email` (Cloud), `project`, `tokenEnv`, `tokenCommand`, and optionally `type`, `allowInsecure`, `refreshSeconds`, `branch` and `prompt`. **Scan MCP** fills the form from a Jira MCP server in the machine's MCP configs (Pi, Claude, Cursor, VS Code, Windsurf, Codex, opencode, mya) and points the settings at its file for the token. The token is never typed into Herdr: it is read from the variable in Herdr's environment, on Windows also from the user environment, then from a login shell, then printed by the token command or written in the MCP server's env, and kept in memory only. [Settings and examples](../../docs/jira.md)

## Watch out

Cloud takes `email:token` as Basic auth over `/rest/api/3`; a server takes a Personal Access Token as a Bearer token over `/rest/api/2`, and a server's Sprint field is a string to parse rather than a document. An `http://` address is refused unless the file says `"allowInsecure": true`. Nothing from Jira is drawn as the panel's own: every text run goes through `inert()`, every link through `link()` (only `http(s)` becomes a link), and the description is drawn with raw HTML off. Hide Names makes up the site in the header and the account in the auth box; the issues are content and stay.

A handler's `cx` is valid only for the call that gave it: Test and Save check the form in the handler and do their work in a task with the task's `cx`, since after an await Herdr reports a stale context. The keyboard is asked for through shared state (`jira.ask`), since the keys-only copy and the panel are two copies of the mod; Herdr closes a popup on Esc itself, so the popup gives the keyboard back from `close()`, the call Herdr makes when the overlay goes.

## Done when

Open the panel with the key from a terminal, open an issue by clicking its row, watch and unwatch it with its button, send an issue to an agent already running (it arrives in that tab with `hc send`) or start a new one from the picker, go back with Back, filter and order with the buttons. Toggle the panel away with the key, type in the terminal, and toggle it back. Nothing drawn names a key: tooltips, the footer, the popups (panel.test.mjs sweeps them in every state). Set the panel up from its own form with Test and Save. With names hidden, the header shows a made-up site. Stop Jira mid-session and see the list's box with Retry, the rows under it kept.
