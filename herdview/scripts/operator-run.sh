#!/bin/bash
# One Herdview operator window: the origin server (refuses a lifetime over 2 h, by design) plus the
# dedicated Cloudflare tunnel that exposes it. Both die with this script. The systemd unit
# (~/.config/systemd/user/herdview-operator.service) starts it; `node scripts/deploy.mjs` installs
# this file and writes the two facts it reads: `window` (how long this window stays open) and
# `checkout` (the herdview/ whose build the window serves).
set -euo pipefail
share="${HERDVIEW_OPERATOR_SHARE:-$HOME/.local/share/herdview-operator}"
window="$(cat "$share/window" 2>/dev/null || echo "2 hours")"
checkout="$(cat "$share/checkout" 2>/dev/null || echo "$HOME/source/herdgate/herdview")"
export HERDVIEW_OPERATOR_EXPIRES_AT="$(date -u -d "+$window" +%Y-%m-%dT%H:%M:%SZ)"
cd "$checkout"
mkdir -p "$share"
/usr/local/bin/cloudflared --no-autoupdate --config "$HOME/.cloudflared/herdview-operator.yml" tunnel run herdview-operator >>"$share/tunnel.log" 2>&1 &
tunnel=$!
trap 'kill "$tunnel" 2>/dev/null || true' EXIT
# The unit's PATH has no nvm; the server runs on the same Node the checkout was built with.
node_bin="${HERDVIEW_NODE:-$(command -v node || true)}"
[ -x "$node_bin" ] || node_bin="$HOME/.nvm/versions/node/v22.23.1/bin/node"
"$node_bin" server/operator-main.ts
