# Shared inputs for vendor-import.sh and build-frontend.sh (source with Bash).
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)
image=$root/frontend/ovis
pin=fe3058a39947f73fdcca3ef50aaacb55dc5f326b
# Upstream tests import relay/ and site/ even though the frontend build doesn't.
excluded=(docs .github app)
archive_exclusions=()
for path in "${excluded[@]}"; do archive_exclusions+=(":(exclude)$path"); done
cache=$(realpath -m -- "${HERDGATE_FRONTEND_TOOLCHAIN:-$HOME/.cache/herdgate-console-toolchain}")
mirror=$cache/ovis-pin.git

fail() { printf '%s\n' "$*" >&2; exit 1; }

mirror_git() {
  env -i PATH=/usr/bin:/bin LC_ALL=C GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null \
    git --git-dir="$mirror" "$@"
}

require_pin() {
  [[ $(mirror_git rev-parse --is-bare-repository) == true ]] || fail "Missing bare Ovis mirror: $mirror"
  mirror_git cat-file -e "$pin^{commit}" || fail "Missing Ovis pin $pin in $mirror"
}
