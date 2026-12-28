#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash tools/models.sh
film=.tooling/bloodshot/target/skyrelay
mkdir -p build/launch public/media
"$film" --set asset=10 --set rays=24 --size 1600x900 --fps 30 --shutter-samples 2 --no-audio --crf 14 -o "$PWD/build/launch.mp4"
