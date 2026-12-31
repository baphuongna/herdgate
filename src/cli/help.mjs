export const help = `herdgate — local Herdr tools

  herdgate --version                  Print the version of this herdgate (the one first on PATH).
  herdgate doctor [--tui | --app] [--json]  Check compatibility without starting a session.
  herdgate install [--no-path]        Install the persistent Windows command.
  herdgate update [--check] [--json] [--no-agents] [--no-mods] [--no-self]
      Update from the latest npm release: the managed standalone CLI, the installed Herdr TUI
      Agents plugin, the Herdr App Agents inbox when installed, and installed Herdgate Mods for
      Herdr App. Never installs missing pieces. --check reports what would be refreshed.
  herdgate pi-skills                   Sync the bundled skills into your Pi profile.
  herdgate agents install [--disabled] [--with-pi] | uninstall
      Add or remove the optional Herdr TUI plugin. Add --app to install the Herdr App /
      herdr-core Pi inbox and managed bundle; remove it with uninstall --app.
  herdgate agents --help               Start and control your own subagents from a Herdr TUI pane or App terminal.
  herdgate agents ls --owner          Inspect the machine-wide fleet (TUI and App workers) without a pane.
  herdgate agents forget <id>|--dead [--reason "…"] [--dry-run]
      Drop an answer whose worker is gone from the results waiting list; no pane is closed and
      nothing of the result, verdict or report is deleted.
  herdgate release record|prove|show|list
      Collect release evidence on this host (bump, tag, package, registry).
      Read-only: nothing here publishes, deploys, restarts or changes a pin.
  herdgate usage [--pretty] [--account <source>]
      The provider quota behind each agent on this machine (Claude, Codex, Pi → z.ai),
      one JSON document; an account that cannot be read is a status, never a failure.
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
      exists and its version.`;

export function runHelp(cmd, io = console) {
  io.log(help);
  return !cmd || cmd === "help" || cmd === "--help" ? 0 : 1;
}
