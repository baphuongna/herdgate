#!/bin/bash
# One herdview_v2 operator window (bounded or resident): the origin server, and the Cloudflare tunnel when the
# share holds one. The systemd unit (~/.config/systemd/user/herdview-v2-operator.service) starts it;
# `node scripts/deploy.mjs` installs this file and writes the facts it reads in the share directory:
#   window    how long this window stays open ("resident", or "2 hours")
#   checkout  the herdview_v2/ whose node_modules and server/ run (next is resolved from there)
#   app-dir   the staged .next/ + public/ the server serves (HERDVIEW_OPERATOR_DIR)
#   port      the loopback port (HERDVIEW_OPERATOR_PORT); never 7474, 7475 or 7847
#   node      the Node the checkout was built with (the unit's PATH has no nvm)
#   pinned    the sha the window may serve; a checkout on any other commit does not start
#   tunnel    OPTIONAL: path of a cloudflared config. No file, no tunnel: the listener stays on loopback.
# The unit sets HERDVIEW_OPERATOR_ORIGIN (the exact HTTPS origin) and HERDVIEW_OPERATOR_PASSWORD_FILE, as v1's does.
set -euo pipefail
share="${HERDVIEW_OPERATOR_SHARE:-$HOME/.local/share/herdview-v2-operator}"
window="$(cat "$share/window" 2>/dev/null || echo "2 hours")"
checkout="$(cat "$share/checkout" 2>/dev/null || echo "$HOME/source/herdgate/herdview_v2")"
pinned="$(cat "$share/pinned" 2>/dev/null || true)"
if [ -n "$pinned" ]; then
  head="$(git -C "$checkout" rev-parse HEAD 2>/dev/null || true)"
  case "$head" in
    "$pinned"*) ;;
    *) echo "checkout $checkout is ${head:-unknown}, pinned is $pinned: refusing to start" >&2; exit 1 ;;
  esac
fi
if [ "$window" = resident ]; then
  export HERDVIEW_OPERATOR_RESIDENT=1
else
  export HERDVIEW_OPERATOR_EXPIRES_AT="$(date -u -d "+$window" +%Y-%m-%dT%H:%M:%SZ)"
fi
export HERDVIEW_OPERATOR_DIR="$(cat "$share/app-dir")"
export HERDVIEW_OPERATOR_PORT="$(cat "$share/port")"
# Next resolves its build from the working directory (measured: from any other one every route answers 500), so the
# server runs inside the staged app while its code is the checkout's.
cd "$HERDVIEW_OPERATOR_DIR"
# The Catalog's Source route reads the vendored images in place (D2). The staged app sits elsewhere, so its default
# (../herdview/vendor from the working directory) would miss them: point it at the checkout's sibling. Absent there,
# the route answers 410 "not packaged" and the Catalog says so.
if [ -z "${HERDVIEW_V2_VENDOR:-}" ] && [ -d "$checkout/../herdview/vendor" ]; then
  export HERDVIEW_V2_VENDOR="$(cd "$checkout/../herdview/vendor" && pwd)"
fi
mkdir -p "$share"
if [ -f "$share/tunnel" ]; then
  /usr/local/bin/cloudflared --no-autoupdate --config "$(cat "$share/tunnel")" tunnel run herdview-v2-operator >>"$share/tunnel.log" 2>&1 &
  tunnel=$!
  trap 'kill "$tunnel" 2>/dev/null || true' EXIT
fi
node_major() { "$1" --version 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/'; }
node_bin="${HERDVIEW_NODE:-$(cat "$share/node" 2>/dev/null || true)}"
if [ ! -x "$node_bin" ]; then
  node_bin=""
  for candidate in "$(command -v node 2>/dev/null || true)" $(ls -d "$HOME"/.nvm/versions/node/*/bin/node 2>/dev/null | sort -rV) /usr/bin/node; do
    [ -x "$candidate" ] || continue
    if [ "$(node_major "$candidate")" -ge 22 ] 2>/dev/null; then node_bin="$candidate"; break; fi
  done
fi
[ -n "$node_bin" ] || { echo "no Node >= 22 to run server/operator-main.ts (set HERDVIEW_NODE)" >&2; exit 1; }
export PATH="$(dirname "$node_bin"):$PATH"
"$node_bin" "$checkout/server/operator-main.ts"
