#!/usr/bin/env bash
# Import the pristine Ovis image from the local bare mirror (no network).
set -euo pipefail
source "$(dirname -- "$0")/ovis-common.sh"
[[ $# == 0 ]] || fail 'usage: vendor-import.sh'
require_pin
export LC_ALL=C
umask 022
stage=$(mktemp -d /tmp/herdgate-ovis-import.XXXXXX)
trap 'rm -rf -- "$stage"' EXIT
mkdir "$stage/ovis"
mirror_git archive --format=tar "$pin" -- . "${archive_exclusions[@]}" | tar -xf - -C "$stage/ovis"
date=$(mirror_git show -s --format=%cI "$pin")
node "$root/scripts/frontend/vendor-manifest.mjs" generate "$stage/ovis" "$pin" "$date" "${excluded[@]}"

if [[ -d "$image" && ! -L "$image" ]]; then
  # Keep local build outputs and never clobber a patched or otherwise changed image.
  diff -qr --exclude=node_modules --exclude=dist -- "$stage/ovis" "$image" || fail "Existing image differs: $image (preserve it before re-importing)"
  printf 'Ovis image already matches %s: %s\n' "$pin" "$image"
else
  [[ ! -e "$image" && ! -L "$image" ]] || fail "Not an image directory: $image"
  mkdir -p -- "$root/frontend"
  mv -T -- "$stage/ovis" "$image"
  printf 'Imported Ovis %s: %s\n' "$pin" "$image"
fi
