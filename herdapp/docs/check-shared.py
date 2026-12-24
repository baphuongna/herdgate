"""Check the helpers shipped in more than one standalone mod."""
from pathlib import Path
import argparse
import sys

PACKAGES = Path(__file__).resolve().parents[1] / "packages"
# Herdr imports only from the current mod. Author the shared panel once
# in agent-usage, then ship the same modules with Herdgate Settings.
USAGE_PANEL = (
    "usage-agents.js", "usage-mode.js", "model-rules.js", "usage-icon.js", "subscriptions.js",
    "settings.js", "settings-ui.js", "settings-collection.js",
    "forecast-schedule.js", "settings-forecast.js", "settings-models.js", "settings-subscriptions.js",
)

COPIES = {
    **{file: {"agent-usage", "herdgate-settings"} for file in USAGE_PANEL},
    "alias.js": {"herdgate-settings", "hide-names", "tabs-names", "pane-names", "toast-names", "spaces-sidebar", "mark-agents-unread", "agent-usage", "back-and-forward", "side-names", "machine-stats", "go-to", "jira"},
    "fieldkeys.js": {"file-editor", "project-search", "go-to-file", "go-to", "database-explorer", "herdgate-status", "jira"},
    "attention.js": {"mark-agents-unread", "go-to"},
    "remote.js": {"file-editor", "project-search"},
    "external-apps.js": {"file-explorer", "project-search", "spaces-sidebar"},
    "app-config.js": {"file-explorer", "project-search", "spaces-sidebar", "herdgate-settings"},
    "git-guard.js": {"git-panel", "git-diff"},
    # herdgate-status ships the same file as `gate.js`: a mod imports only from its own folder.
    "sh.js": {"agent-usage", "file-editor", "file-explorer", "git-diff", "git-panel", "go-to-file", "mark-agents-unread", "project-search", "spaces-sidebar", "machine-stats", "pane-menu", "jira"},
    "gate.js": {"herdgate-status"},
    "stats-row.js": {"machine-stats", "spaces-sidebar"},
    # The icons stats-row.js draws: svg() reads a mod's pictures from its own folder.
    **{f"stat-{name}.svg": {"machine-stats", "spaces-sidebar"} for name in ("cpu", "gpu", "ram", "disk", "power", "temp")},
    "shortcut.js": {"spaces-sidebar", "mark-agents-unread", "file-editor", "file-explorer", "pane-menu"},
    # The agent rows, their menu, unread marks and instant pins: drawn by the agents list, and by the
    # spaces sidebar under each space while the layout's Agents option is "spaces".
    **{name: {"mark-agents-unread", "spaces-sidebar"} for name in ("agent-row.js", "agent-name.js", "glint.js", "agent-menu.js", "agent-pins.js", "unread.js", "agent-colors.js", "agent-color-menu.js", "multi-select.js", "color.svg", "filter.js", "read.svg", "unread.svg", "tasks.js", "task-data.js", "task-processes.mjs", "sidebar-tabs.js")},
}

# Files carried under another name in one mod: {shipped name: the name it is a copy of}.
OTHER_NAMES = {"gate.js": "sh.js"}


def check():
    errors = []
    for name, required in COPIES.items():
        files = sorted(PACKAGES.glob(f"*/mods/*/{name}"))
        present = {path.parent.name for path in files}
        for mod in sorted(required - present):
            errors.append(f"Missing {name} in {mod}")
        for path in files[1:]:
            if path.read_bytes() != files[0].read_bytes():
                errors.append(f"{path.relative_to(PACKAGES)} differs from {files[0].relative_to(PACKAGES)}")
    # A copy shipped under another name: herdgate-status carries sh.js as gate.js (a mod imports
    # only from its own folder), and the bytes must still be the ones sh.js has everywhere.
    for other, source in OTHER_NAMES.items():
        reference = sorted(PACKAGES.glob(f"*/mods/*/{source}"))[:1]
        if not reference:
            errors.append(f"No {source} to compare {other} with")
            continue
        for path in sorted(PACKAGES.glob(f"*/mods/*/{other}")):
            if path.read_bytes() != reference[0].read_bytes():
                errors.append(f"{path.relative_to(PACKAGES)} differs from {reference[0].relative_to(PACKAGES)}")
    return errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sync-usage", action="store_true", help="refresh the packaged Agent Usage panel in Herdgate Settings")
    if parser.parse_args().sync_usage:
        source = PACKAGES / "agent-usage/mods/agent-usage"
        target = PACKAGES / "herdgate-settings/mods/herdgate-settings"
        for name in (*USAGE_PANEL, "alias.js"):
            data = (source / name).read_bytes()
            dest = target / name
            if not dest.exists() or dest.read_bytes() != data:
                dest.write_bytes(data)
    problems = check()
    for problem in problems:
        print(problem, file=sys.stderr)
    sys.exit(bool(problems))
