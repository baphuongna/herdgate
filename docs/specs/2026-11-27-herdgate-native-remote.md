# F6b: saved Herdr machines in Herdgate Web — withdrawn

Status: **withdrawn** on 2026-11-27 at the operator's instruction. The read-only "Remote workspace preview" tree and the
"Open Herdr TUI" entry were reverted from `main` and from the public frontend. The Herdgate Web requirement stands:
a saved Herdr machine must be shown **the way the local machine is shown**, by the app's own interface. A partial
view (a tree, a status badge, or a terminal rendering of the Herdr client) does not meet it and is not wanted as a stopgap.

## Why the two prototypes were withdrawn

- **Tree preview (F6b.1)** projected one `herdr --machine <id> api snapshot` into labels. It is a report, not the app.
- **TUI entry (F6b.2)** ran Herdr's own `herdr --remote <target> --session <session>` in a PTY and drew it with xterm.
  It reaches the right session with no change on the remote machine, and the fixture E2E and a real attach proved it,
  but it is a terminal inside a dialog, not the app's workspace, tab, pane and agent interface.

Two independent fixes stay: `plugin/server/herdr-ssh.mjs` accepts Herdr 0.9.5's framed API discovery and API bridge
probes on Linux publishers, so `herdr --machine` works there.

## What "identical to local" requires (findings, 2026-11-27)

- The local machine is shown through Herdr's **API socket**: one JSON-lines connection per request
  (`server/herdr/client.ts`: "the herdr server closes the connection after a single response"), long-lived
  `events.subscribe` connections, and pane mirrors that poll every 80 ms when active and 400 ms when idle
  (`server/mirror.ts`).
- Upstream Ovis shows another PC by running **Ovis's own server on that PC** (`server/remote-entry.ts`, installed and
  started over SSH) and proxying `/api/machines/<id>/…` to it, or, for a machine of the Herdr core, by starting that
  machine's server on loopback (`server/herdr-core/machine-bridge.ts`, `machine-entry.ts`). Both need a channel the
  remote machine's publisher does not offer today.
- Herdr's `remote-api-bridge` is a byte pipe from one SSH session to one API connection. Through the relay it cannot
  carry the app's traffic: every request would be a new SSH exec, the Gate allows **3 concurrent channels per device**
  (`src/cloud/sshd.ts`), each one starts a PowerShell and a Herdr process on a Windows machine
  (`plugin/server/herdr-ssh-win.mjs`), and each pays a relay round trip. The measured bootstrap of three such
  sessions is 9–30 s.
- Features that read the machine's own disk (file viewer and editor, transcript and conversation readers, repository
  views) are served on that machine by upstream's remote server. No Herdr API method carries them across.

**Conclusion:** the display cannot be made identical to local from the web server alone. It needs a component on the
remote machine. The two real options, both of which change the laptop:

1. **A persistent multiplexed API bridge in the laptop's publisher** (one long-lived exec that opens one local API
   connection per request). The web server then runs upstream's `machine-entry` pattern locally against it. This yields
   the native workspace, tab, pane, terminal and agent interface, at relay latency; file, transcript and repository
   features stay unavailable.
2. **Ovis's remote server on the laptop**, as upstream runs it, carried over the relay. Full parity, including the
   features that read the machine's disk, at the cost of installing and updating it there.

Neither is started. The decision, and any write to the laptop, belong to the operator.

## Rollback of the withdrawal

The withdrawn code is `d720686`, `37d9498` and `ebc4b0b` on `feat/frontend-native-herdr-client`; `git revert` of the
withdrawal commit restores it.
