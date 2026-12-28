#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$(pwd)
studio=.tooling/bloodshot
[ -x "$studio/.toolchain/blood-0.0.23-f3fc22cb0/bin/blood" ] || bash tools/bootstrap.sh
mkdir -p build public/models public/art
src="$studio/src/examples/flagship/skyrelay.blood"
cat bloodshot/{kit,pilot,couriers,foundry,launch,studio}.blood >build/skyrelay.blood
if ! cmp -s "$src" build/skyrelay.blood; then
  cp build/skyrelay.blood "$src"
fi
if [ ! -x "$studio/target/skyrelay" ] || [ "$src" -nt "$studio/target/skyrelay" ]; then
  (cd "$studio" && ./scripts/bloodshot build skyrelay)
fi
film="$studio/target/skyrelay"
if [ ! -f build/raw.glb ] || [ "$film" -nt build/raw.glb ]; then
  "$film" --export-glb "$root/build/raw.glb"
fi
if [ -f tools/pack.ts ]; then npx tsx tools/pack.ts; fi
if [ "${1:-}" = "stills" ]; then
  for i in {1..9}; do
    if [ ! -e "public/art/unit-$i.webp" ] || [ "$film" -nt "public/art/unit-$i.webp" ]; then
      "$film" --set "asset=$i" --size 768x768 --still "$root/build/unit-$i.png"
      cwebp -quiet -q 90 "build/unit-$i.png" -o "public/art/unit-$i.webp"
    fi
  done
fi
