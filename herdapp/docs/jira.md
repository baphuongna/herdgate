# Jira

Your Jira issues in the side panel, beside Files, Git, Search and Workers: the sprint, what is assigned to you, what you watch, a search, an issue's detail — and an agent started on an issue, in a new tab, with the issue as its first message.

It talks to the Jira site itself over its REST API, Cloud and Server / Data Center alike, with a token that is never typed into Herdr: the panel reads it from a variable, from your login shell or from a keyring's own program, when the first request needs it, and keeps it in memory for as long as the panel lives. Nothing else is written: an issue's status, assignee and comments stay in Jira, where the workflow is. The one write is the watch list.

## What you see

**The Jira panel** is a side panel in the column of Files, Git, Databases, Search and Workers, with the grammar they share: a 38 px header, a 32 px row for the tabs, the list, and a 28 px footer. It is opened by the **Jira** button in the tab bar's toolbar, by <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>J</kbd> (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>J</kbd> on Windows, <kbd>Super</kbd>+<kbd>Shift</kbd>+<kbd>J</kbd> on Linux, where Herdr's Cmd is the Super key), or by **Jira** in the command palette. The key toggles, as <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> does for Search: pressed while Jira is showing, it puts the panel away (Files takes its place) and gives the keyboard back to the terminal; pressed again, Jira is back. The key and the palette entry also hand the panel the keyboard, so the arrows and <kbd>Enter</kbd> work at once; after the button, click in the panel first. The layout ships its block hidden (`jira` in the panel stack), as it ships Database Explorer's: Herdgate Settings → Features shows it (**Jira**) once the package is installed, and the toolbar button appears then.

- **The header**: the mark, `Jira`, what the list holds (`12 · WEB · example.atlassian.net · 3m`: how many issues, the home project, the site, how long ago the read was) and the settings and refresh buttons. When a read fails, the list's place says so in a box with the reason and a **Retry** button, and what was read before stays under it.
- **The tabs**: **Sprint**, **Mine**, **Watching**, **Search**, by <kbd>1</kbd>–<kbd>4</kbd>. Picking **Search**, by <kbd>4</kbd>, <kbd>/</kbd> or its button, puts the keyboard in its field. *Sprint* is the home project's open sprints, grouped **To Do**, **In Progress**, **Done** in Jira's rank order; it needs a project key in the settings, and says so without one. *Mine* is everything assigned to you that is not done, newest first. *Watching* is what you watch, not done. *Search* adds a field: an issue key in any case (`web-12`), an issue's address pasted whole, `jql:` followed by your own JQL, or words, searched in the home project when there is one — then <kbd>Enter</kbd>.
- **A row**: the priority's mark (`⇈ ↑ = ↓ ⇊`), the type's mark in Jira's own colour (Epic, Story, Bug, Task, a sub-task, a spike), the key, the summary, and the status in the ink of its category. The tooltip has the key, the summary, the status, the priority, the type, the assignee and when it was last updated.
- **Clicking a row** selects it; <kbd>Enter</kbd>, or a second click, opens its detail. **Right-clicking a row** opens its menu — **Open in Jira**, **Copy Key**, **Copy Branch Name**, **Start an Agent…** — drawn like Herdr's own menu.

**The detail** is the issue under the header: the key (a click opens it in Jira), the type and the priority, the summary, then the buttons — **Open in Jira**, **Copy Key**, **Copy Branch**, **Watch** / **Watching**, **Start an Agent** — and the fields: status, assignee, reporter, sprint (the active one, or the last), the parent when there is one, labels, when it was updated and created. Under them the description as Markdown (headings, lists, tables, code, quotes, panels and expands from a Cloud document; wiki markup from a server), the sub-tasks as rows a click opens, and the newest fifty comments, newest first, with their author and age. A description is drawn with raw HTML off, and nothing in it can make the panel load a picture or open a link that is not `http(s)`.

**Start an Agent** opens the picker of the agents Herdr knows about (as the <kbd>+</kbd> menu lists them); a choice starts one in a new tab on the issue: the tab's first message is the issue — key, title, address, the description as plain text — and the branch name the panel made from the title. The branch is `feature/WEB-12-fix-login` by default and the message is the template in the settings file; both are copied with <kbd>b</kbd> (branch) and <kbd>c</kbd> (key) in the detail. <kbd>Esc</kbd> closes the picker or the menu and gives the keyboard back to the panel.

## Setting it up

Until the settings say which Jira, the panel is its own form: **Site**, **Email**, **Project**, **Token variable**, **Token command**, with **Test** (asks Jira who the token is, with what the form holds; nothing is saved) and **Save**. What it saves is `data/jira/config.json` under Herdr's home (`~/.config/herdr-app`):

```json
{
  "site": "https://example.atlassian.net",
  "type": "",
  "email": "you@example.com",
  "project": "WEB",
  "tokenEnv": "JIRA_API_TOKEN"
}
```

- **site**: `example.atlassian.net` or `https://example.atlassian.net` for Jira Cloud; your server's own address, with its context path (`https://jira.corp.example/jira`), for Server or Data Center. An address with a user name or a password in it, or with a query, is refused: the token would travel beside it. `http://` is refused too unless the file also says `"allowInsecure": true`, since the token would travel in clear text.
- **type**: `cloud` or `server`; empty reads it from the address (an `atlassian.net` host is Cloud).
- **email**: the Atlassian account the token is for. Cloud only: Cloud's Basic auth is `email:token`; a server takes a Personal Access Token as a Bearer token and no email.
- **project**: the home project's key. Its active sprint is the Sprint list, and a word search looks there first.
- **tokenEnv** (`JIRA_API_TOKEN`): the variable the token is read from. **tokenCommand**: a program that prints it, as a list of words — a keyring's own CLI, as `secret-tool lookup service jira` (libsecret), `security find-generic-password -s jira -w` (macOS Keychain) or `pass show jira`. A token typed where the program belongs is refused.
- **refreshSeconds** (180): how long a list or the detail may be shown before it is read again, 30 to 3600. **branch** (`feature/{key}-{slug}`) and **prompt**: templates with `{key}`, `{title}`, `{url}`, `{slug}`, `{branch}` and `{body}`; the branch and the prompt need a `{key}`.

**Where the token comes from**, in order: the variable in Herdr's own environment (`printenv JIRA_API_TOKEN`); the same variable in a login shell (`sh -lc`, as a terminal would have it — a Herdr started from the desktop has none of the profile's variables); then the token command. Only a program's output is read, never its error output, and a program that cannot start is skipped, not failed. The token is kept in memory, shown nowhere, logged nowhere, and written nowhere; when Jira refuses it (HTTP 401) it is forgotten, and **Retry** looks for it again — the other places first, so a stale one cannot mask a newer.

## How it behaves

- The keys below are read while the panel has the keyboard: from the key or the palette that opened it, after a click in it, or after one of its popups has closed. <kbd>↑</kbd> and <kbd>↓</kbd> move the selection; they work in the search field too, so a list can be narrowed and walked without leaving it. <kbd>Enter</kbd> opens the selected issue. In the search field <kbd>Enter</kbd> searches, and <kbd>Enter</kbd> again, once the list is the answer to the text as it stands, opens the selected issue (the footer says which). <kbd>/</kbd> goes to the search field. <kbd>1</kbd>–<kbd>4</kbd> switch the tabs. <kbd>r</kbd> reads the settings again and the list now. <kbd>s</kbd> is the settings form (<kbd>Enter</kbd> saves, <kbd>Esc</kbd> cancels). In the detail: <kbd>o</kbd> opens it in Jira, <kbd>c</kbd> copies the key, <kbd>b</kbd> the branch, <kbd>w</kbd> watches or stops watching, <kbd>a</kbd> starts an agent, <kbd>r</kbd> reads it again, <kbd>Esc</kbd> goes back.
- The selection follows its issue: a refresh that moves an issue keeps it selected, and a list that has changed under a load says so by being due again.
- **Watching** is Jira's own: the request is made as the button is pressed and the row turns at once; if Jira says no, it turns back and a toast says why (`Couldn't watch WEB-12: …`). The Watching list is marked out of date by it.
- A read that fails keeps what was shown and says why: `Jira had a problem (HTTP 503)`, `Jira is rate limiting; try again in a minute`, `Field "lables" does not exist.` (Jira's own words), `Can't reach https://example.atlassian.net: fetching /rest/api/3/search/jql failed`, `Jira didn't answer within 15 s`. A token Jira refused puts the whole panel in its auth state — **Jira refused the token for you@example.com · Token from $JIRA_API_TOKEN.** — and a token found nowhere says so and where it looked, with **Retry**. The panel does not retry on its own while refused.
- **Hide Names** (<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>H</kbd>, see [Hide Names](hide-names.md)) makes up the site in the header and the account in the auth box, as it makes up a machine's name and an account label elsewhere. The issues (keys, summaries, people) are content and stay, as the Git panel's commits do; so does the settings form, which shows what it edits, as a rename dialog does.
- Nothing is read while the panel is off screen or Herdr is not the active window; a timer wakes every two seconds to check, and the first wake with the panel back in front reads at once. Lists are kept in memory for as long as the panel lives and nowhere else.
- Each Jira is asked the way it pages: Cloud with `POST /rest/api/3/search/jql` and a `nextPageToken` until `isLast`, a server with `GET /rest/api/2/search` and `startAt` until `total`; at most 200 issues per list, and a page that comes back empty ends it whatever the token says. Comments are asked for once, and again for the last page when there are more than fifty. A request has 15 seconds; a late answer is dropped.

## Where it lives

- `herdapp/packages/jira/mods/jira/`: `main.js` picks the panel, a popup or the keys-only copy from the props Herdr gave; `panel.js` is the panel (settings, lists, detail, keys); `menu.js` the popups (`props { menu: { issue } }`, `props { agents: { issue } }`, opened by the panel itself with `openOverlay`); `ui.js` the panel grammar it shares with the panels beside it; `place.js` finds the panel's block in the running layout, opens it as the tab bar's buttons do, puts it away (`toggle()`) and asks it for the keyboard.
- `config.js` reads and writes the settings file, with every refusal in words. `core.js` is everything pure: the JQL of each tab, the search box's reading, the issues and comments as the panel shows them, each Jira's paging, the sprint field on both Jiras, Jira's error bodies, the branch name's slug, the ages, base64, and the text: an Atlassian document and wiki markup to Markdown with nothing a renderer would act on. `client.js` is one site over its REST API, taking `fetch`, a timeout and a way to the token, so node can test it with fakes. `token.js` is the token's three places.
- `fieldkeys.js` installs the search field's arrows under a text field's key context, the copy the other mods with a field carry. `sh.js` is the `sh()` that also works on Windows, the same file as in the other mods that run programs; `docs/check-shared.py` keeps the copies the same.
- `alias.js` is Hide Names' made-up names, the copy every mod that hides a name carries; `docs/check-shared.py` keeps the copies the same.
- `keys.json` binds `cmd-shift-j` (`ctrl-shift-j` on Windows) to `jira.toggle` and the field's arrows in `mod:jira > Input`. `mod.json` declares the palette entry `jira.open`, no overlay.
- `herdapp/layouts/herdgate-mods.json` has the panel's block as a hidden child of `panel-body` (`jira`) and the keys-only copy as a 0 px block at the root (`jira-keys`, props `{ keys: true }`), as Project Search's: Herdr reaches a mod's command only through a shown copy, and the panel's block is hidden until the person shows it. `herdapp/packages/hide-names/mods/tabs-names/panels.js` adds the toolbar button (**Jira**, `mods/jira/jira.svg`, 66 px); `hide-names/feature-blocks.js` and Herdgate Settings → Features show and hide the block by the `jira` switch.

## Behavior to preserve

- **The token is never typed, shown, logged or written.** It comes from `token.js`'s three places, lives in `panel.js`'s memory, and goes into one header. An error names the site, never a header; a token command's error output is never read.
- **Read-only, but the watchers.** No status, assignee, comment or field is ever written: `client.js` has two writes, `watch` and `unwatch`.
- **Nothing from Jira can make the panel draw something of its own.** Every text run goes through `inert()`, every link through `link()` (only `http(s)` becomes a link; anything else is written out), and the description is drawn with `raw_html(false)`. Code keeps its text as it is, fenced.
- **A hidden panel reads nothing, and neither copy while Herdr is not the active window.** `place()` is asked on every wake.
- **Read `props()` once.** `main.js` keeps the props it was given, since after an `await` `props()` may answer for another copy.
- Before changing a mark or a row's grammar, read the Git panel (`packages/git-panel/mods/git-panel/panel.js`) and Herdgate Status's panel: this mod follows them rather than inventing a look.
