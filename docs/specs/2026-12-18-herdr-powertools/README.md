# Herdr Power Tools in herdgate: vendored, evaluated, extended, installed by `herdgate mods`

**Owner's request, 2026-12-18:** clone `https://github.com/stefanoginella/herdr-powertools` and *"add them as
herdgate herdrapp"* — *"đánh giá kỹ hiệu năng và tính hiệu quả của từng module"*. Then, in order: *"usage thì bổ sung
thêm pi, sql thì thêm oracle"* → *"làm theo đề xuất"*; *"tên các module hiện tại thế nào"*; *"xóa spotify-mini"*;
*"Add a `mods` subcommand to the herdgate CLI (e.g. `herdgate mods list`) that shows the list of available mods, lets
the user pick ones to install, and shows what is already installed"*; *"mods list hiển thị lên danh sách có sẵn trạng
thái luôn, và chọn dòng cái luôn chứ không chia nhiều lệnh như thế"*; *"nó đã có đủ readme và các docs về nó chưa"*.

What Power Tools is: a collection of Herdr app **mods** — an editor, project search, Git panel and diff, a database
browser, agent usage, sidebars — that upstream installs from a clone with its own scripts. herdgate carries a copy
and gives it one command.

## Decisions (owner, 2026-12-18)

| # | Decision |
|---|---|
| Q1 | **Vendored, not a submodule or a dependency.** The tree lives at `herdapp/` (no `.git`, Apache-2.0 `LICENSE` + `NOTICE` kept). The upstream clone is only a reference for diffs and is never modified. See [ADR 0003](../../adr/0003-herdr-powertools-vendored-under-herdapp.md). |
| Q2 | **Mods stay on Herdr's official app-mod surface** (`mods/<name>/mod.json` + `main.js`, gpui-kit JS only, no Node globals). No herdgate-specific mod runtime. |
| Q3 | **Evaluation = measured numbers only**, with the command and the context; anything untested is marked. Upstream's collector design ("rescan everything, merge settled days") is not changed without an owner decision. |
| Q4 | **Pi is a usage-only source** in Agent Usage (`cost: "usd"`, no quota source, no window): counted per file, `.bak-*.jsonl` excluded, zero-usage entries are not replies. The scan-cost cache is a **proposal**, not built (ticket 07). |
| Q5 | **Oracle through pure-Go `go-ora/v2`** in the Database Explorer helper: no read-only transaction, positional binds, per-type filter casts. Statements were shape-checked, not run against a server (ticket 08). |
| Q6 | **`spotify-mini` removed with all its plumbing** — no dead switches, keys, blocks, docs or screenshot steps. |
| Q7 | **`herdgate mods`:** the unit is a **package** (a mod name means its package); in a terminal it is **one live list** (state, mark, apply, result in the same screen), outside a terminal the same steps as plain commands; Herdr's own mods are never touched; a keys merge never overrides a binding that is set; a mod that cannot load on the installed Herdr is installed all the same and reported (exit 1). `l` copies the layout and the mods it names, `s` makes it current; a `yes` row is the home holding the files, not the window showing them — the header names the layout Herdr shows and an installed layout that is not current says so. An apply says what it is doing while it runs (copying package i of n, merging keys, checking mod i of n with the result), and each mod under the cursor shows its own state and last check result (`ok` / `FAIL` with the reason); the plain commands print the same steps. **Bổ sung 2026-12-23 (ticket 13):** gói cũng là đơn vị của layout — layout trong home đi theo những gì đã cài (block của gói thiếu về panel của Herdr hoặc ẩn), nên cài một gói không kéo gói khác theo và gỡ một gói không làm mất layout. |
| Q8 | **Each package's feature page ships with the package** (`herdapp/docs/*.md`, no images); `herdgate mods docs <name>` says where to read it, here and upstream. |

## How to read this spec

| File | What it holds |
|---|---|
| [`docs/research/2026-12-18-herdr-powertools/README.md`](../../research/2026-12-18-herdr-powertools/README.md) | The evaluation (§1–§6: measurements per module, keep/consider/drop, Herdr 0.1.16 compatibility, open items, commands) and what was then built in `herdapp/` (§7: Pi 7.1, Oracle 7.2, the cache proposal 7.3, `spotify-mini` removal 7.5, `herdgate mods` 7.6, docs 7.7) |
| [`mods.manifest.json`](../../../mods.manifest.json) | The 17 packages as data: summary, needs, oldest Herdr each mod loads on, feature page, mods |
| [`herdapp/README.md`](../../../herdapp/README.md) | Upstream's own README, with a paragraph on installing from herdgate |
| [`tickets/`](tickets/) | One file per ticket, numbered from `01` |

Decisions here are **Q**-numbered.

## Frontier

1. [01 — evaluate every module](tickets/01-evaluate.md) — **done**
2. [02 — Pi in Agent Usage](tickets/02-pi-usage.md) — **done**
3. [03 — Oracle in Database Explorer](tickets/03-oracle.md) — **done**
4. [04 — remove `spotify-mini`](tickets/04-remove-spotify.md) — **done**
5. [05 — `herdgate mods`, one live list](tickets/05-herdgate-mods.md) — **done**
6. [06 — docs per the repo's conventions](tickets/06-docs.md) — **done**
7. [07 — Pi scan cost: cache or off by default](tickets/07-pi-scan-cost.md) — `needs-triage` (owner decides)
8. [08 — run the Oracle statements for real](tickets/08-oracle-real.md) — `ready-for-agent`
9. [09 — verify on Herdr 0.1.21](tickets/09-herdr-0-1-21.md) — **done** (2026-12-21: 21 of 21 load)
10. [10 — `machine-stats` under a comma locale](tickets/10-machine-stats-locale.md) — `ready-for-agent`
11. [11 — commit and release](tickets/11-commit-release.md) — committed; the release is `needs-triage`
12. [12 — the layout's steady cost, measured live](tickets/12-mods-performance.md) — **done** (2026-12-21: each mod reads less per draw, fewer redraws)
13. [13 — `herdgate mods`: install one package, remove one package](tickets/13-mods-one-package-at-a-time.md) — **done** (2026-12-23: the layout follows what is installed)
16. [16 — Herdgate Status: a panel beside Files/Git, no sidebar card](tickets/16-status-panel.md) — **done** (2026-12-23: `herdgate-workers` panel, missed band after a day, last release's layout and key moved)
17. [17 — mod resource budget: CPU, child processes, RSS per package](tickets/17-mod-resource-budget.md) — **done** (2026-12-23: measured every package; hidden-panel leak fixed `fbd5fbab`; §9 of the evaluation)
18. [18 — herdgate-status stops polling a 1.8 s-CPU CLI so often](tickets/18-status-poll-cost.md) — `needs-triage` (owner picks cadence / fast CLI path)

Committed 2026-12-18 on `main`, not pushed: `3548a987` (the tree as upstream has it), `0de22e00` (Pi, Oracle, no
`spotify-mini`), `00dd39e7` (`herdgate mods`), then the docs commit. The release is still open (ticket 11).
