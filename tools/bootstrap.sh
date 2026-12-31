#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
bash tools/install-blood.sh
if [[ ${1:-} == --engine-only ]]; then exit 0; fi
dir=.tooling/bloodshot
rev=ff7732d4d40683674059ffa9d87e336167136947
if [ ! -e "$dir/.git" ]; then
  mkdir -p .tooling
  git clone --depth 1 --branch v0.1.1 https://github.com/anomalyco/bloodshot.git "$dir"
fi
[ "$(git -C "$dir" rev-parse HEAD)" = "$rev" ] || { echo 'Unexpected Bloodshot revision' >&2; exit 2; }
(cd "$dir" && ./scripts/bloodshot setup)
