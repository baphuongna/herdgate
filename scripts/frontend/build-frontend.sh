#!/usr/bin/env bash
# Build the pinned frontend without network access. See scripts/frontend/README.md.
set -euo pipefail
source "$(dirname -- "$0")/ovis-common.sh"
usage='usage: build-frontend.sh [--check] [--out DIR] [--reference]'
check=false reference=false out=
while (( $# )); do
  case $1 in
    --check) check=true ;;
    --reference) reference=true ;;
    --out) [[ $# -ge 2 && -n $2 && $2 != --* && -z $out ]] || fail "$usage"; out=$2; shift ;;
    -h|--help) printf '%s\n' "$usage"; exit 0 ;;
    *) fail "$usage" ;;
  esac
  shift
done

require_pin
bun=$cache/bun-bin/bun
[[ -x "$bun" && -r "$cache/registry-stub.py" && -d "$cache/local-registry" ]] || fail "Incomplete offline Ovis toolchain: $cache"
[[ $("$bun" --version) == 1.4.4 ]] || fail "Expected Bun 1.4.4 at $bun"
if [[ -n "$out" ]]; then
  out=$(realpath -m -- "$out")
  [[ "$out" != "$image" && "$out" != "$image/"* ]] || fail 'Use the default build to write frontend/ovis/dist; --out must be outside the image'
  if [[ -e "$out" ]]; then
    [[ -d "$out" && -z $(find "$out" -mindepth 1 -maxdepth 1 -print -quit) ]] || fail "Output directory must be empty: $out"
  fi
fi

umask 022
export LC_ALL=C
stage=$(mktemp -d /tmp/herdgate-ovis-build.XXXXXX)
installing=false
cleanup() {
  if $installing; then rm -rf -- "$src/node_modules"; fi
  rm -rf -- "$stage"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$stage"/{home,bun-install,tmp,bin,metadata-worktree}
# Vite and the install wrapper need Git, sh and Python, not the host's Node.
for tool in git sh python3; do ln -s "/usr/bin/$tool" "$stage/bin/$tool"; done
src=$image
if $reference; then
  src=$stage/reference
  mkdir "$src"
  mirror_git archive --format=tar "$pin" | tar -xf - -C "$src"
fi
[[ -d "$src" && ! -L "$src" && -f "$src/bun.lock" ]] || fail "No Ovis source at $src (run vendor-import.sh)"
[[ ! -L "$src/node_modules" && ! -L "$src/dist" ]] || fail 'node_modules and dist may not be symlinks'
[[ "$cache" != "$src" && "$cache" != "$src/"* ]] || fail 'Toolchain cache must be outside the source tree'

# Serialize cache metadata changes and builds that share the toolchain. Lock the cache directory
# itself, so cleanup never leaves a lock file or deletes one a waiter has open.
exec {lock}<"$cache"
flock "$lock"
metadata=$cache/ovis-build.git
[[ ! -L "$metadata" ]] || fail "Build cache may not be a symlink: $metadata"
if [[ ! -e "$metadata" ]]; then
  env -i PATH=/usr/bin:/bin LC_ALL=C GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null \
    git -c protocol.file.allow=always clone --quiet --local --bare -- "$mirror" "$stage/ovis-build.git"
  mv -T -- "$stage/ovis-build.git" "$metadata"
fi
# Use a fresh index with this build's sparse projection. Set it up against a scratch work tree
# to ensure sparse-checkout cannot restore or remove files in the actual source tree.
git_env=(GIT_DIR="$metadata" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null)
metadata_git() {
  env -i PATH=/usr/bin:/bin LC_ALL=C "${git_env[@]}" GIT_WORK_TREE="$stage/metadata-worktree" git "$@"
}
metadata_git cat-file -e "$pin^{commit}" || fail "Delete stale build cache and retry: $metadata"
metadata_git config core.bare false
metadata_git config core.sparseCheckout false
metadata_git update-ref --no-deref HEAD "$pin"
rm -f -- "$metadata/index"
metadata_git read-tree HEAD
printf '/dist/\n/node_modules/\n' > "$metadata/info/exclude"
if ! $reference; then
  patterns=('/*')
  for path in "${excluded[@]}"; do patterns+=("!/$path/"); done
  # Only the import-time .gitignore renames are not literally at their upstream paths.
  # Suppress the original deletion iff the renamed file still contains the upstream bytes.
  mirror_git ls-tree -r -z --name-only "$pin" > "$stage/upstream-paths"
  while IFS= read -r -d '' path; do
    [[ ${path##*/} == .gitignore ]] || continue
    for skip in "${excluded[@]}"; do
      if [[ $path == "$skip/"* ]]; then continue 2; fi
    done
    renamed=$src/$path.upstream
    if [[ -f "$renamed" && ! -L "$renamed" ]] &&
      [[ $(metadata_git hash-object --no-filters -- "$renamed") == "$(metadata_git rev-parse "HEAD:$path")" ]]; then
      patterns+=("!/$path")
      printf '/%s.upstream\n' "$path" >> "$metadata/info/exclude"
    fi
  done < "$stage/upstream-paths"
  metadata_git sparse-checkout set --no-cone -- "${patterns[@]}"
  metadata_git sparse-checkout reapply
  printf '/UPSTREAM.md\n/SOURCE-MANIFEST.txt\n' >> "$metadata/info/exclude"
fi

sandbox=(bwrap --die-with-parent --new-session --unshare-net --unshare-pid
  --ro-bind / / --dev /dev --proc /proc
  --bind "$src" "$src" --bind "$cache" "$cache"
  --bind "$stage/home" "$stage/home" --bind "$stage/bun-install" "$stage/bun-install" --bind "$stage/tmp" "$stage/tmp"
  --clearenv --chdir "$src"
  --setenv PATH "$cache/bun-bin:$stage/bin" --setenv HOME "$stage/home"
  --setenv BUN_INSTALL "$stage/bun-install" --setenv TMPDIR "$stage/tmp"
  --setenv LC_ALL C --setenv TZ UTC --setenv CI 1 --setenv GIT_WORK_TREE "$src")
for pair in "${git_env[@]}"; do sandbox+=(--setenv "${pair%%=*}" "${pair#*=}"); done
if [[ ! -d "$src/node_modules" ]]; then
  installing=true
  TIMEFORMAT='install_s=%3R'
  time "${sandbox[@]}" -- /bin/bash -euc '
    python3 "$1/registry-stub.py" "$1/local-registry" 4873 &
    stub=$!
    trap '\''kill "$stub" 2>/dev/null || :; wait "$stub" 2>/dev/null || :'\'' EXIT
    for (( attempt=0; attempt<100; attempt++ )); do
      if ( : </dev/tcp/127.0.0.1/4873 ) 2>/dev/null; then
        bun install --frozen-lockfile --ignore-scripts --registry http://127.0.0.1:4873
        exit
      fi
      kill -0 "$stub" || exit 1
      /usr/bin/sleep 0.05
    done
    echo "Offline registry did not start on loopback" >&2
    exit 1
  ' _ "$cache"
  installing=false
fi
[[ -f "$src/node_modules/vite/bin/vite.js" ]] || fail "Incomplete node_modules in $src; remove it to reinstall offline"

status=$("${sandbox[@]}" -- git status --porcelain --untracked-files=normal)
expected_dirty=false
[[ -z "$status" ]] || expected_dirty=true
if $reference && $expected_dirty; then fail 'The reference archive is unexpectedly dirty'; fi
rm -rf -- "$src/dist"
TIMEFORMAT='build_s=%3R'
time "${sandbox[@]}" --setenv NODE_ENV production -- bun node_modules/vite/bin/vite.js build --configLoader runner
node --input-type=module - "$src" "$pin" "$expected_dirty" <<'NODE'
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const [src, revision, dirty] = process.argv.slice(2);
assert.deepEqual(JSON.parse(readFileSync(`${src}/dist/build.json`, "utf8")), { revision, dirty: dirty === "true" });
NODE

if $check; then
  node "$root/scripts/frontend/vendor-manifest.mjs" manifest "$src/dist" > "$stage/dist.sha256"
  diff -u -- "$root/frontend/DIST-MANIFEST.sha256" "$stage/dist.sha256"
  printf '%s\n' 'Frontend dist matches frontend/DIST-MANIFEST.sha256'
fi
if [[ -n "$out" ]]; then
  mkdir -p -- "$out"
  cp -a -- "$src/dist/." "$out/"
  printf 'Frontend dist: %s\n' "$out"
elif $reference; then
  printf '%s\n' 'Reference build finished; use --out DIR to retain the files'
else
  printf 'Frontend dist: %s/dist\n' "$src"
fi
