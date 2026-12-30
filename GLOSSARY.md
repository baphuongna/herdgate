# Glossary

The words herdgate uses for what it is: the **Gate**, the host side, **Herdview v2**, releases, the teams
feature and Herdr's mods — each with the words to avoid. A definition says what a thing *is*; how it is
built lives in the code and the specs.

> Gate, Host, and Herdview terms describe the frozen stack. The current distribution targets Herdr TUI and Herdr App.

## The Gate and its legs

**Gate**:
The relay that every **Host** and every **Device** dials out to; the one part of herdgate the public
Internet can reach, and the place each connection proves which of the three identities it is.
_Avoid_: cloud (outside the command `herdgate cloud` and the Cloud archive), server, gateway, hub

**Account**:
A person at the **Gate**: the one who approves a **Host**'s pairing, owns its **Room**, and opens the
**Admin page**.
_Avoid_: user, owner (an "owner token" is an account's token)

**Host**:
A machine with a **Room** of its own at the **Gate**, paired by an **Account**, that runs a **Publisher**.
_Avoid_: agent (that word belongs to the LLM side — **Herdgate Agents**), publisher host

**Room**:
A **Host**'s place at the **Gate**: what its **Publisher** publishes into and what **Devices** pair into.
_Avoid_: session (a room carries a session's view; it is not the session), channel

**Publisher**:
The process on a **Host** that holds the **Room**'s token, publishes the session's view, and answers
**Devices** through the **Gate**.
_Avoid_: agent, server, bridge

**Agent leg**:
The connection from a **Publisher** to the **Gate**, authenticated first of all by the **Room**'s token.
_Avoid_: host leg, publisher socket

**Device leg**:
The connection from a **Device** to the **Gate**, authenticated by an **Account**'s token, a
**Device secret** or a **Sign-in key**.
_Avoid_: browser leg, client socket

**Payload**:
The application's own message inside a frame. The **Gate** forwards it and never reads it.
_Avoid_: body, data

**SSH leg**:
The channel on which a **Device**'s SSH ends at the **Gate** and rides the **Agent leg** to a **Host**;
what the Herdr phone app and a remote Herdr TUI speak. It is not end-to-end between device and host.
_Avoid_: SSH bridge, tunnel (a tunnel is cloudflared's)

**TCP edge**:
A small forwarder on a VPS that carries SSH from Herdr Mobile to the **Gate**'s **SSH leg** over
cellular, holding no **Room** or **Account** credential.
_Avoid_: VPN, proxy

**Tunnel**:
A cloudflared connection that publishes one loopback port of a machine under a public hostname.
_Avoid_: exposed port, open port

**Wake**:
A notice that makes an idle **Device**, or a pane waiting on a worker, look again — from the **Host** when
a worker settles (Herdr's own event is the trigger), or the opt-in push to a phone.
_Avoid_: poll, callback, notify

## Devices and pairing

**Device**:
A browser paired into a **Room** — the **PWA**, or **Herdview v2** opened as a paired client — carrying
one **Scope**.
_Avoid_: client, phone (a phone is one kind of device), browser

**Scope**:
What a **Device** may do in a **Room**: `read` sees, `act` also types and runs. The **Host** grants
`act`; nothing else widens it.
_Avoid_: permission, role, level

**Pairing code**:
The short code a **Host** shows and an **Account** approves before the host holds a **Room** token.
_Avoid_: OTP, token

**Pairing by phone**:
A **Device** that never paired proves a fresh **Sign-in key** and offers itself to a **Room**; a
**Device** with `act` in that room approves it.
_Avoid_: proposal, device pairing

**Sign-in key**:
A key the browser makes and keeps, that signs a **Device** in without the **Account**'s token; the
**Account** sees each key and can forget it.
_Avoid_: device key, API key, session key

**Device secret**:
The secret a **Device** is given when it pairs into a **Room**, that signs it in to that room alone.
_Avoid_: device password, device token

**Admin page**:
The **Gate**'s console for an **Account**: machines, devices, pairing codes and the event tail.
_Avoid_: dashboard, control panel

**PWA**:
The web app the **Gate** serves to a **Device**: the machines, the view a **Publisher** publishes, and
pane text to read. It never types.
_Avoid_: frontend, the web app, Herdview (that is the other client)

## The host side

**Plugin**:
A folder Herdr loads into a session — a manifest and the node commands it names. herdgate's three are
the **Publisher**, **Herdgate Agents** and the **Mirror**.
_Avoid_: extension, addon, mod (a mod belongs to the Herdr app — see below)

**Mirror**:
The plugin that shows a **Room**'s fleet inside another Herdr: a sidebar of agents and a terminal mirror
per pane; typing in it needs an `act` grant.
_Avoid_: follower, replica

**Herdgate Agents**:
The opt-in plugin through which an agent working in one Herdr pane starts **Workers** of its own and
reads their results.
_Avoid_: subagent fleet, delegation plugin

**Worker**:
An agent started through **Herdgate Agents** for one request: an **Advisor** that only reads and
answers, a **Committee** of two that analyse and criticise each other, or a **Handoff** that takes the
work over. A worker lives in its own pane, and may in its own worktree.
_Avoid_: subagent, child, helper

**Advisor**, **Committee**, **Handoff**:
The three kinds of **Worker**. (In the teams feature below, a *handoff* is something else: the
packaging of a Lead's session into a new one.)

**Receipt**:
A **Host**'s durable record of one request to a **Worker** — its status, usage and delivery. It is
evidence of what happened; it triggers nothing.
_Avoid_: result, report (a report is what a worker writes)

## Herdview

**Herdview v2**:
The web client with a terminal: one Herdr tab per workbench tab, splits, the composer, files and Git,
the machines and the agents, in Vietnamese and in English.
_Avoid_: the UI, the frontend, Herdview (that was v1, removed on 2026-12-20)

**Machine**:
What **Herdview v2** shows a person and a **Bridge** can drive: the machine the bridge runs on, or a
**Host** reached through the **Gate**.
_Avoid_: host (in Herdview), room

**Fleet**:
Every **Machine** a person's **Herdview v2** can reach.
_Avoid_: herd, hosts, subagents

**Bridge**:
The server on a **Machine** that serves **Herdview v2** to devices and drives that machine's Herdr for
them; reached on loopback, through the **Gate**, or through an **Operator window**.
_Avoid_: backend (a backend is what the bridge drives), relay, server

**Backend**:
What a **Bridge** drives on its **Machine**: a `herd-core` runtime (`hc`), or an existing Herdr TUI
session (`tui`).
_Avoid_: adapter (the shape of the code, not the thing), source, mode

**Operator window**:
A share of one **Machine**'s **Herdview v2** behind a password, open until a stated time or for as
long as its service runs, for a person who is not a paired **Device**; it acts with the full `act`
**Scope** of the machine.
_Avoid_: public link, share link, guest access

## Releases

**Release set**:
The artifacts of one version, built together: the npm tarball and its SHA256SUMS file.
_Avoid_: the build, dist, artifacts

**Pinned release** (historical):
The extracted release of one version that a machine's services run from by path, so that installing
another version does not move them.
_Avoid_: installed version, current release

**Record**:
What `herdgate release` writes on one host for one version: the expected and observed values for bump, tag,
package and registry. The package suite includes Agents, Teams and Desktop Mods. Older records may
also contain deploy and probe evidence. Recording does not publish or deploy.
_Avoid_: report, proof (a proof is one suite's run, attached to a record)

## The teams feature

Terms for the herdgate teams feature (`plugin/agents/`, `herdgate agents`). Definitions follow the design in `docs/specs/2026-12-15-herdgate-teams/`.

**Supervisor** — The optional LLM agent that coordinates several Leads for one team: it sets boundaries, order, and arbitration, and only wakes when code wakes it. It is read-only (no edit tool, no shell, no external MCP) and never writes to a repository.

**Lead** — A long-lived "ordinary" agent that the owner chats with directly and that builds its own team of Peers. It owns one workstream, runs its work on `team/<lead>/work`, and is the only role that merges into `main`.

**Peer** — A short-lived worker that a Lead (or Supervisor's Lead) starts for one task, usually in its own worktree on `team/<lead>/t/<task>`. It may commit only on its own branch, cannot push, and cannot start agents; its results pass the gate before the Lead accepts them.

**charter** — The written brief for one workstream, submitted through `herdgate_charter`. It holds the goal, `scope` (globs the workstream may change), out-of-scope items, `done_when` criteria, the test name, and `after` ordering; the registry stores it as-is.

**int branch** — The integration branch `team/<lead>/int`, where accepted Peer work is merged. No worktree ever checks it out, so moving its ref cannot desynchronise anyone's files; `merge-main` takes its code from here.

**turn label** — The first-line label an agent ends a turn with: `FINDINGS`, `CANDIDATE`, `BLOCKED`, `DEPENDENCY_REQUEST`, `REOPEN_REQUEST`, or `QUESTION`. Code reads it and routes the turn automatically; a turn with no label is treated as `FINDINGS` and flagged.

**approval** — A pending request for a privileged or confirmed action (accepting work, creating a Supervisor or Lead, raising a quota, approving a lesson). It is created as a row in `approvals`, pins a hash of the action, and runs only after the owner confirms it through a channel an agent cannot reach; it moves `pending → approved → executed`, or to `rejected` or `expired` (after 24 hours by default).

**lesson (P1)** — A project lesson approved by the owner and stored in `lessons` with its kind, evidence, and approver; every role loads the current P1 set (at most 40 entries) when it starts. Agents may only propose lessons, through `herdgate_lesson`, and only code can promote them to P1.

**handoff** — The packaging of a Lead's session state (`handoff/<lead>/<generation>.md`) into a new session before its context fills up, so a long-lived Lead continues without compaction. The old session is retired only after the new one confirms it received the package.

**watcher** — The per-machine background process that wakes periodically, holds the `watcher` lock with a timed expiry, and checks for expired approvals, overdue questions, pending merges, and budgets. If it dies, the lock expires and the next hook restarts it.

## Herdr and its mods

**Herdr home** — The folder Herdr reads its mods, layouts, keys and shared state from (`~/.config/herdr-app` on every OS). herdgate installs its panel and the **Herdgate Mods** into it, and nothing else.

**mod** — One Herdr app extension: a folder holding `mod.json` and `main.js` that Herdr loads, shown as a block in a **layout**, a palette entry, an overlay or a link handler. The herdgate panel is a mod (`herdgate`); `tabs-herdgate` is a clone of Herdr's `tabs` mod. Not a plugin: the Herdr TUI plugin under `plugin/` is a different thing.

**Herdr's own mod** — A **mod** Herdr installed itself (`files`, `tabs`, `spaces`…), recorded in the **Herdr home**. herdgate never changes or removes one.

**mod package** — The unit `herdgate mods` installs: one feature's folder under `herdapp/packages/`, holding one or more **mods**, their keys and a feature page. `file-editor` is one package of two mods; `herdgate-settings` holds `herdgate-settings` and `herdgate-tabs`.

**Herdgate Mods** — The 18 **mod packages** bundled under `herdapp/`, maintained by herdgate (Apache-2.0; see `herdapp/LICENSE` and `herdapp/NOTICE`), with Pi in Agent Usage and Oracle in Database Explorer, and without `spotify-mini`.

**layout** — A saved arrangement of **mods** as blocks, with its link handlers and its toast and pane-menu slots, that Herdr shows as one window. `herdgate-mods` is the layout the **Herdgate Mods** are built around; `herdgate-main` is the shipped `main` layout with the herdgate panel added. The copy of `herdgate-mods` in the **Herdr home** follows what is installed: a block whose package the home does not hold shows Herdr's own panel again (or stays hidden), so one **Herdgate Mod** can be installed or removed on its own while Herdr keeps showing the layout.
