#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$(pwd)
compiler="$root/.tooling/bloodshot/.toolchain/blood-0.0.23-f3fc22cb0/bin/blood"
if [ ! -x "$compiler" ] && [ -z "${BLOOD_BIN:-}" ]; then bash tools/bootstrap.sh; fi
compiler=${BLOOD_BIN:-$compiler}
version=$("$compiler" -V)
[[ "$version" == "blood 0.0.23" || "$version" == "blood 0.0.23 "* ]] || { echo 'Expected Blood 0.0.23' >&2; exit 1; }
export BLOOD_TOOLCHAIN=local
if [ -z "${BLOOD_WASM_LD:-}" ]; then
  for ld in wasm-ld wasm-ld-22 /opt/homebrew/opt/lld@22/bin/wasm-ld /opt/homebrew/opt/lld/bin/wasm-ld /usr/local/opt/lld/bin/wasm-ld; do
    if path=$(command -v "$ld"); then
      export BLOOD_WASM_LD="$path"
      break
    fi
  done
fi
cd engine/core
case "$1" in
  build) "$compiler" build relay --release --target wasm32-unknown-unknown --emit cdylib -o "$root/public/relay.wasm";;
  test) "$compiler" test;;
  *) "$compiler" "$@";;
esac
