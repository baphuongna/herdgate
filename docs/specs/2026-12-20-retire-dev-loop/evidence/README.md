# Evidence — the dev-loop as it was left, 2026-11-24

Copied on 2026-12-20 before the plugin was disabled and the older driver's files were removed from the
machine (../README.md). Nothing here runs; it is the record behind the measured facts.

| File | From | What it is |
| --- | --- | --- |
| `plugin-loop.log.txt` | `~/.local/state/herdr/plugins/dev.herdgate.loop/loop.log` (the `.txt` is for `.gitignore`'s `*.log`) | 94 lines, all of 2026-11-23 and 2026-11-24: 8 nudges, 3 auto-pauses; the last line is the auto-pause at 03:02Z on the 24th |
| `plugin-state.json` | the same directory | `paused: true, pausedBy: "auto", cycles: 8, noopStreak: 2, paneId "wQ:p2"` (mtime 2026-11-24 10:02) |
| `plugin-config-loop.json` | `~/.config/herdr/plugins/config/dev.herdgate.loop/loop.json` | the plugin's config: label, prompt file and cwd in the live checkout, a 60 s cooldown |
| `herdgate-dev-loop.service` | `~/.config/systemd/user/` | the first driver (2026-11-23): one headless `pi -p` cycle per start, from the live checkout |
| `herdgate-devloopd.service` | `~/.config/systemd/user/` | the second driver (2026-11-23): the shell loop below, `Restart=on-failure` |
| `herdgate-dev-loop.sh` | `~/.local/bin/` | that shell loop: a cycle, 90 s, the next; a fast exit or a failure cools down 30 min; `docs/DEV-LOOP/PAUSE` holds it |
| `herdgate-dev-loop.service.d-30-disk-guard.conf` | `~/.config/systemd/user/herdgate-dev-loop.service.d/` | the drop-in of 2026-11-25: `ExecCondition` runs `scripts/disk-guard.sh /home 90` — the file the retirement removed from the tree |

Both units were inactive when removed (`static` and `disabled`); no timer started either.
