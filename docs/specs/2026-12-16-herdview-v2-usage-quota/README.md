# herdview v2: the provider quota behind each agent, per machine

**Owner's request, 2026-12-16:** *"sao lại subagent nhỉ nó là usage của từng agent cơ mà … agent ở đây là claude,
codex, pi, agy (antigravity)"* — *"nó hiển thị theo từng machine khác nhau, vì agent mỗi máy là khác nhau, nếu không
quá lớn thì hiển thị ở right sidebar mới"* — *"tab riêng"* — *"không phải do số liệu mà là usage, quota của provider
ấy, hãy tham khảo orca và paseo"* — *"được theo hướng này — bạn cũng có thể học hỏi thêm ~/source/my_pi/pi-crew"*.

The learn-usage spec (`../2026-12-15-herdview-v2-learn-usage/`) read "usage" as what a herdgate **worker** used —
tokens, cost, context of a dispatched Pi subagent — and built five tickets on it. That was the wrong noun. What
the owner wants is what **Orca's and Paseo's quota panels** show: how much of the provider's allowance the agent
on this machine has burnt (the 5-hour window, the weekly window, the plan), and when it resets — so a person
looking at the right sidebar knows which agent on which machine still has room.

## Decisions (owner, 2026-12-16)

| # | Decision |
|---|---|
| Q1 | Agents first: **Pi, Claude, Codex**; **Antigravity** (`agy`) next once its source is known. |
| Q2 | A **separate "Usage" tab** in the Workbench right sidebar (`RightSidePanel`), not inside the Agent tab. |
| Q3 | The worker-usage work of learn-usage 03–05 is **removed** (it cannot be seen: a closed worker has no row). Ticket 01. What a ticket of that spec built that the quota tab reuses — the formatters, the reset words, the clock, the figures — stays. |
| Q4 | The read runs **on the machine where the agent's credentials live**; only percentages, reset times and the plan cross the wire. A remote machine is read through its own `herdgate`. |
| Q5 | No polling storms: read when the tab opens and on a slow clock; back off on 429 as Paseo does. |

## How to read this spec

| File | What it holds |
|---|---|
| [01-learn.md](01-learn.md) | What Paseo's `*-usage-source` plugins, Orca's usage pane and pi-crew's quota code do, with file:line; what is on this machine |
| [03-sources.md](03-sources.md) | What the host can read today: Claude, Codex, Pi → z.ai live shapes; chiase, cliproxy, Antigravity and why not yet |
| [02-spec.md](02-spec.md) | The contract the tickets share: the read (`herdgate usage --json`), the normalized shape, the sources, the tab's layout and words, i18n, testids, suites |
| [`tickets/`](tickets/) | One file per ticket, numbered from `01` |

Decisions here are **Q**-numbered. The K-series (kit first), L-series (learn orca/paseo) and U-series (learn-usage)
stay in force where their modules stay.

## Frontier

1. [01 — remove the worker-usage surfaces](tickets/01-remove-worker-usage.md) — `ready-for-agent`
2. [02 — learn the remaining sources](tickets/02-learn-sources.md) — **done**, result in [03-sources.md](03-sources.md)
3. [03 — `herdgate usage --json` on the host](tickets/03-host-quota-read.md) — `ready-for-agent`
4. [04 — the Usage tab in the right sidebar](tickets/04-usage-tab.md) — blocked by 03

## Release note

`v0.18.0` (`a4461c44`, tagged and pushed, **not published**) carries learn-usage 03–05. The owner's call: do not
publish it; the quota tab and the removal ship together as the next version.
