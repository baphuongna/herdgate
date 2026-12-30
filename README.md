# Herdgate — local tools for Herdr

Node.js 22.20+ · `npm install -g @bom0792/herdgate` or `npx @bom0792/herdgate --help`.
For a per-user Windows command, use `herdgate install` (optional `--no-path`).

- `herdgate agents --help` — local workers, Advisor, Committee, Handoff and Teams. `herdgate agents install` links the optional Herdr TUI plugin.
- `herdgate mods list` — desktop Mods, including editor, Git, sidebar and Database Explorer. Preview changes with `herdgate mods install --dry-run`. See [Herdgate Mods](herdapp/README.md).
- `herdgate usage --help` — provider quota. `herdgate pi-skills` refreshes bundled Pi skills. `herdgate skills status` checks external skills. A global install also runs skills setup.
- `herdgate release list` — release evidence. `herdgate --version` identifies the command on PATH.

## Upgrade boundary

The Gate, relay protocol, SSH/mobile, host publisher, mirror, web PWA and **all Herdview** (server, bridge, frontend, terminal and web workbench) are frozen. Their commands and installers are not part of this release. The desktop Mods are independent and remain available. The local plugin provides wake hooks only. Updating the command does not uninstall old services or migrate their state. Keep an existing remote installation separate if still needed; the previous release was 0.24.17.

## Development

`npm ci --ignore-scripts`, `npm run check`, `npm test`. To produce the npm tarball and SHA256SUMS, use `npm run build:release` with Go 1.24+ for the Database Explorer helper. No Next.js setup required. The output directory defaults to `dist/<version>` and must not already exist. No publish or deploy takes place.

## Source map

| Area | Entry / responsibility |
|---|---|
| `bin/herdgate.mjs` → `src/cli/main.mjs` | Process boundary, lazy command routing, return codes. `src/cli/process.mjs` forwards signals while a child is running. |
| `src/install/` | `manifest.mjs` selects files from the npm allowlist and filters native targets. `windows.mjs` stages the per-user CLI and switches only its command junction. |
| `src/mods/` → `herdapp/packages/` | `index.mjs` controls discovery, interactive and batch actions. `layout.mjs` reconciles the desktop layout, `quota-setup.mjs` manages opt-in helpers, `files.mjs` defines paths and DB assets. |
| `src/skills/` | Bundled Pi profiles and external skill sync. |
| `src/release/proof.mjs` | Release evidence and compatibility with historical records. |
| `plugin/agents/` | Herdr Agents plugin, Teams, registry, worker lifecycle. |
| `plugin/server/` | Local wake and quota helpers are explicitly included in `package.json`. Remote publisher files here are not part of the local plugin. |
| `test/` | Root tests. The same runner also includes `herdapp/packages/*/mods/*/*.test.mjs`. |

The old transport and UI code remains in place for reference. `src/host/` is **not** the local CLI. `test-frozen/` is historical only. See `docs/frozen/STATUS.md` in the source checkout for details.

## Check your setup

Run `herdgate doctor` in the terminal where you'll work. It checks Node and client versions without starting sessions. Use `--tui` or `--app` to require that client, and `--json` for automation. Without a target, either compatible client suffices. A desktop launcher may have a different PATH from a login shell. If Node is too old, activate Node 22.20+ in that environment and retry. On Unix, `herdgate agents install --shim` can pin the current Node for a persistent CLI install; don't point a permanent shim at a temporary checkout.

- **TUI:** `herdgate agents context` checks the pane environment offline, not plugin availability. See `herdgate agents help basic`, `help advanced`, `help teams` or `help all` for the commands. Use a calling agent's TUI pane to delegate. `herdgate agents install --with-pi` also installs the Pi result inbox.
- **App:** `herdgate mods install --dry-run` previews changes. Installing or updating runs `herdr-app check` even with `--json`; only `--no-check` opts out. Installing Agent Usage also sets up quota helpers and enables unset online checks. The Workers panel reads local TUI workers through `herdgate agents ls --owner`. This combines live pane status with saved requests; reading does not settle a request, recover a lease or create a worker registry; refresh it after installing the command. An App terminal is not a TUI pane. Use Go To to narrow the App's own agents, e.g. `is:waiting` or `is:pinned is:working`.
- **Usage:** `herdgate usage --account codex` limits quota requests to Codex. Without a filter, requests can go to each configured provider using its own credentials.

`npm test` covers the root CLI, Agents, Teams and Desktop Mods. `npm run test:agents` and `npm run test:mods` run focused suites. On Linux with tmux and compatible Herdr and Pi binaries, opt in to isolated offline TTY integration tests with `TEST_HERDR_BIN="$(command -v herdr)" TEST_PI_BIN="$(command -v pi)" node --test test/agents-plugin-e2e.test.ts`. The test uses temporary sessions, real CLIs and a fixture model.

Release evidence uses `bump`, `tag`, `package` and `registry` (reads npm metadata); `--suites` runs the combined `root-unit` checks against the recorded commit. This does not publish anything. Older deployment evidence remains readable.
