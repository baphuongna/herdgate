#!/usr/bin/env bash
# Build a fresh, deployable release set; never use local config, installed dependencies or live state.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"
[[ $# -le 1 ]] || { echo 'usage: build-release.sh [output-directory]' >&2; exit 2; }
VERSION=$(node -p 'require("./package.json").version')
DEST=${1:-"$ROOT/dist/$VERSION"}
[[ "$DEST" = /* ]] || DEST="$ROOT/$DEST"
if [[ -e "$DEST" || -L "$DEST" ]]; then
  echo "release output already exists: $DEST" >&2
  exit 1
fi
mkdir -p "$(dirname "$DEST")"
STAGE=$(mktemp -d "$(dirname "$DEST")/.herdgate-release.XXXXXX")
trap 'rm -rf "$STAGE"' EXIT
mkdir "$STAGE/release"
OUT="$STAGE/release"
# FROZEN: no Cloud archive, publisher ZIP or Herdview build. Use the same prepack as npm publish.
npm pack --pack-destination "$OUT" --silent
( cd "$OUT" && sha256sum -- *.tgz > SHA256SUMS )
# Move the complete set into place; don't nest or replace an existing release.
mkdir -- "$DEST"
mv -- "$OUT/"* "$DEST/"
printf 'Herdgate %s: %s\n' "$VERSION" "$DEST"
