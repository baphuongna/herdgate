#!/bin/bash
# herdgate DEV-LOOP driver — back-to-back SDD cycles via headless pi.
# Finishes one cycle, breathes 90s, starts the next — no timer gaps.
# Safety valves:
#   - a fast exit (<10 min: BLOCKED / nothing to do / early error) cools
#     down 30 min instead of hot-looping tokens;
#   - docs/DEV-LOOP/PAUSE holds the loop while a human works in the repo;
#   - timeout 4h caps a stuck session.
set -u
cd /home/bom/source/herdgate
export PATH="/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH"
LOG="$HOME/.local/state/herdgate-dev-loop.log"
mkdir -p "$(dirname "$LOG")"

# Handoff: don't double-drive while the old timer-fired cycle is still running.
while [ "$(systemctl --user show -p ActiveState --value herdgate-dev-loop.service 2>/dev/null)" = "activating" ] \
   || [ "$(systemctl --user show -p ActiveState --value herdgate-dev-loop.service 2>/dev/null)" = "active" ]; do
  echo "$(date -Is) waiting: the already-running cycle is still going" >>"$LOG"
  sleep 60
done

while :; do
  if [ -e docs/DEV-LOOP/PAUSE ]; then
    echo "$(date -Is) paused (PAUSE flag present)" >>"$LOG"
    sleep 120
    continue
  fi
  start=$(date +%s)
  timeout 4h pi -p --mode text "$(<docs/DEV-LOOP/AUTO.md)" >>"$LOG" 2>&1
  rc=$?
  took=$(( $(date +%s) - start ))
  echo "$(date -Is) cycle rc=$rc took=${took}s" >>"$LOG"
  if [ "$took" -lt 600 ] || [ "$rc" -ne 0 ]; then
    echo "$(date -Is) fast-exit or failure — 30 min cooldown" >>"$LOG"
    sleep 1800
  else
    sleep 90
  fi
done
