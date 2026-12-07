#!/bin/bash
# One Herdview operator window (bounded or resident): the origin server plus the
# dedicated Cloudflare tunnel that exposes it. Both die with this script. The systemd unit
# (~/.config/systemd/user/herdview-operator.service) starts it; `node scripts/deploy.mjs` installs
# this file and writes the three facts it reads: `window` (how long this window stays open),
# `checkout` (the herdview/ whose build the window serves) and `node` (the Node that checkout was
# built with — the unit's PATH has no nvm, and the system node may not run a .ts entry at all).
set -euo pipefail
share="${HERDVIEW_OPERATOR_SHARE:-$HOME/.local/share/herdview-operator}"
window="$(cat "$share/window" 2>/dev/null || echo "2 hours")"
checkout="$(cat "$share/checkout" 2>/dev/null || echo "$HOME/source/herdgate/herdview")"
if [ "$window" = resident ]; then
  export HERDVIEW_OPERATOR_RESIDENT=1
else
  export HERDVIEW_OPERATOR_EXPIRES_AT="$(date -u -d "+$window" +%Y-%m-%dT%H:%M:%SZ)"
fi
cd "$checkout"
mkdir -p "$share"
/usr/local/bin/cloudflared --no-autoupdate --config "$HOME/.cloudflared/herdview-operator.yml" tunnel run herdview-operator >>"$share/tunnel.log" 2>&1 &
tunnel=$!
trap 'kill "$tunnel" 2>/dev/null || true' EXIT
# The server runs on the Node the checkout was built with; HERDVIEW_NODE overrides, and without
# either, the first node on PATH, nvm's newest or the system's that reports a major >= 22 (the
# server is a .ts entry — Node 18 cannot run it).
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
# The same Node for everything the server starts. The Herdr CLI's ssh ProxyCommand (herdgate-via.mjs) is
# one of them and needs Node >= 22: on the system Node 18 it dies with "WebSocket is not defined", ssh
# reports "Connection closed by UNKNOWN port 65535", and every Herdr machine reads "not checked"
# (measured 04/12: the unit's PATH has /usr/bin/node 18 first).
export PATH="$(dirname "$node_bin"):$PATH"
"$node_bin" server/operator-main.ts
