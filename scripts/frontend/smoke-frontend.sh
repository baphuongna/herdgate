#!/usr/bin/env bash
# Read-only HTTP smoke against a built vendor image and the explicitly chosen Herdr socket.
#
# Two lanes (scripts/frontend/README.md). The fork's server refuses to start without its marker (F3, fail closed), so
# the smoke first proves that — the same server with no marker exits nonzero before it listens — then boots it with the
# marker the supervisor names, HERDGATE_FORK=ovis-local-only, and asks /api/health and / alone.
set -euo pipefail
source "$(dirname -- "$0")/ovis-common.sh"
[[ $# == 1 && -S "$1" ]] || fail 'usage: smoke-frontend.sh /path/to/herdr.sock'
[[ -f "$image/dist/index.html" ]] || fail 'Build frontend/ovis/dist before running the smoke'
socket=$(realpath -e -- "$1")
stage=$(mktemp -d /tmp/herdgate-ovis-smoke.XXXXXX)
trap 'rm -rf -- "$stage"' EXIT
mkdir -m 700 "$stage"/{home,state,tmp}
bwrap --die-with-parent --new-session --unshare-net --unshare-pid --ro-bind / / --dev /dev --proc /proc \
  --bind "$stage" "$stage" --clearenv --chdir "$image" \
  --setenv PATH /usr/bin:/bin --setenv HOME "$stage/home" --setenv TMPDIR "$stage/tmp" \
  --setenv OVIS_STATE_DIR "$stage/state" --setenv HOST 127.0.0.1 --setenv PORT 0 \
  --setenv OVIS_TELEMETRY off --setenv DO_NOT_TRACK 1 --setenv HERDR_SOCKET "$socket" \
  --setenv HERDGATE_FORK ovis-local-only -- /usr/bin/python3 - "$cache/bun-bin/bun" "$stage" <<'PY'
from contextlib import closing
import errno
import http.client
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import time

bun, stage = sys.argv[1:]
marker = os.environ['HERDGATE_FORK']

# fail closed: with no marker, and with an empty one, the fork's server exits nonzero before it listens (the same
# binary, the same state, the same socket). Each spelling is its own short-lived process.
refusals = []
for spelling, env in (('absent', {k: v for k, v in os.environ.items() if k != 'HERDGATE_FORK'}), ('empty', {**os.environ, 'HERDGATE_FORK': ''})):
    refused_log = Path(stage) / f'refused-{spelling}.log'
    with refused_log.open('wb') as refused_out:
        refused = subprocess.Popen([bun, '--no-env-file', 'server/index.ts'], stdout=refused_out, stderr=refused_out, env=env)
    try:
        refused.wait(timeout=15)
    except subprocess.TimeoutExpired:
        refused.kill()
        refused.wait(timeout=2)
        raise SystemExit(f'Ovis smoke failed: the server with a marker that is {spelling} kept running (it must refuse, exit nonzero, before listening)')
    if refused.returncode == 0:
        raise SystemExit(f'Ovis smoke failed: the server with a marker that is {spelling} exited 0')
    if re.search(rb'^Ovis listening on ', refused_log.read_bytes(), re.M):
        raise SystemExit(f'Ovis smoke failed: the server with a marker that is {spelling} listened on a port')
    refusals.append({'marker': spelling, 'exitCode': refused.returncode})

server_log = Path(stage) / 'server.log'
port = None
with server_log.open('wb') as log:
    server = subprocess.Popen([bun, '--no-env-file', 'server/index.ts'], stdout=log, stderr=log, env={**os.environ, 'HERDGATE_FORK': marker})
    try:
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline and server.poll() is None:
            ready = re.search(rb'^Ovis listening on http://127\.0\.0\.1:(\d+)\s*$', server_log.read_bytes(), re.M)
            if ready:
                port = int(ready[1])
                break
            time.sleep(0.05)
        if not port:
            raise SystemExit('Ovis smoke failed before listening on an ephemeral port')

        def get(path):
            with closing(http.client.HTTPConnection('127.0.0.1', port, timeout=5)) as connection:
                connection.request('GET', path)
                response = connection.getresponse()
                return response.status, response.getheader('Content-Type', ''), response.read()

        health_status, _, body = get('/api/health')
        health = json.loads(body)
        protocol = (health.get('herdr') or {}).get('protocol')
        html_status, content_type, _ = get('/')
        if health_status != 200 or health.get('ok') is not True or not isinstance(protocol, int):
            raise SystemExit('Ovis smoke failed: /api/health did not confirm a live Herdr connection')
        if html_status != 200 or not content_type.lower().startswith('text/html'):
            raise SystemExit('Ovis smoke failed: / did not serve HTML')
    finally:
        if server.poll() is None:
            server.terminate()
        try:
            server.wait(timeout=6)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait(timeout=2)

with socket.socket() as probe:
    probe.settimeout(1)
    if probe.connect_ex(('127.0.0.1', port)) != errno.ECONNREFUSED:
        raise SystemExit('Ovis smoke failed: the loopback port was not closed after stopping Bun')
print('frontend-smoke ' + json.dumps({
    'healthStatus': health_status, 'ok': True, 'herdrProtocol': protocol, 'htmlStatus': html_status,
    'htmlContentType': content_type, 'port': port, 'portClosed': True, 'serverExitCode': server.returncode,
    'refusedWithoutMarker': refusals,
}))
PY
