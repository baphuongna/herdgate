// The help text, printed by `herdgate help`, `herdgate --help`, a bare `herdgate`, and any name that
// is not a command (which also exits 1).
export const help = `herdgate — every machine, one herd

  herdgate --version                  Print the version of this herdgate (the one first on PATH).
  herdgate install [--no-path]        Install the persistent Windows command (no publisher restart).
  herdgate pi-skills                   Sync the bundled skills into your Pi profile.
  herdgate agents install [--disabled] [--with-pi] | uninstall
      Add or remove the optional Herdr TUI plugin without changing the publisher.
  herdgate agents --help               Start and control your own subagents from the calling Herdr pane.
  herdgate agents forget <id>|--dead [--reason "…"] [--dry-run]
      Drop an answer whose worker is gone from the results waiting list; no pane is closed and
      nothing of the result, verdict or report is deleted.
  herdgate cloud add <name> <https-url>
  herdgate cloud list
  herdgate cloud serve                Run a self-hosted Gate from the full npm package (uses HERDGATE_* env).
  herdgate release record|prove|approve|show|list
      Collect release evidence on this host (bump, tag, package, registry, deploy, probe).
      Read-only: nothing here publishes, deploys, restarts or changes a pin.
  herdgate usage [--pretty] [--account <source>]
      The provider quota behind each agent on this machine (Claude, Codex, Pi → z.ai),
      one JSON document; an account that cannot be read is a status, never a failure.
  herdgate connect [--cloud <name>] [--room <id|name>]... [--scope read|act]
      Pair THIS machine as a controller of machines already in the herd: one SSH
      key per cloud, one ~/.ssh/config Host per machine. Asks for the owner token
      once on a hidden prompt; the token and device secrets are never stored.
  herdgate pair --cloud <name>       Pair this machine with owner approval.
  herdgate setup [--cloud <name>] [--mobile-act <device-id>]
                                    Install/configure the publisher for this OS.
  herdgate migrate [--mobile-act <device-id> | --plain]
      Adopt an existing publisher without changing its cloud or pairing.
  herdgate start | stop | status | update
      Manage the publisher. Update installs the latest npm release when this CLI is behind it.
  herdgate skills [status | remove]
      Install or refresh the third-party agent skills listed in skills.manifest.json
      for the agents found on this machine: Pi and OpenCode through skills.sh,
      Claude Code through its official plugin. Automatic setup runs the same sync.
  herdgate mods [--json] [--dry-run] [--no-check]
      The Herdr app mods bundled in this package under herdapp/ (Herdgate Mods).
      In a terminal: one live list of what the Herdr home holds — space marks install, update or
      remove, ↵ applies. Outside one: herdgate mods list | install | update | remove. A named
      command touches that package only. Install and update merge keys; the herdgate-mods layout
      follows what is installed and Herdr shows it live. Installing or updating agent-usage also
      sets up its quota helpers (Claude Code statusLine when none, Pi extension, online-check
      switches when unset). Status shows whether each mod is installed, whether a new version
      exists and its version.

  Compatibility commands:
  herdgate setup-host [--cloud <url>] [--name <machine-name>] [--app-home <dir>]
      Install the herdr-app mod + publisher and prefill the panel settings.
      --cloud     your gate, e.g. https://gate.example.com      (required)
      --name      how this machine shows up on the phone        (default: hostname)
      --app-home  herdr-app home (default: the platform's usual one)
      --no-integrate  skip the tab-bar panel integration (pane.split still works)

  herdgate install-tui
  herdgate view [--no-open] [--port <port>] [--foreground|--background] [--dev]
  herdgate view status | stop | log   Herdview v2 on this machine: the herdview_v2/ beside this package, HERDVIEW_V2_DIR, or — from an npm install — the package's own build. Without pairing.
      Install or update the per-user Windows TUI publisher. Does not start it.
  herdgate tui setup [path-to-herdr.exe] [--mobile-tui d_read | --mobile-tui-act d_act | --hc <exe>]
      Install, start and save the selected publisher mode (existing pairing required).
  herdgate tui update
      Install this npm version and restart only the publisher, preserving its mode.
  herdgate tui start [path-to-herdr.exe]
  herdgate tui status | stop | version | versions | use <release-id>
      Manage the installed publisher without adding it to PATH.
  herdgate home-tui setup [--adopt] | status | restart | stop
      Manage the Linux TUI publisher as a systemd user service.`;

export function runHelp(cmd) {
  console.log(help);
  process.exitCode = !cmd || cmd === "help" || cmd === "--help" ? 0 : 1;
}
