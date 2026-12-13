#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
blender=${BLENDER:-blender}
if ! command -v "$blender" >/dev/null && [ -z "${BLENDER:-}" ]; then
  blender=/Applications/Blender.app/Contents/MacOS/Blender
fi
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
"${CXX:-c++}" -std=c++17 -Wall -Wextra -Wpedantic -O2 art/nature.cpp -o "$temp/nature"
"$temp/nature" > "$temp/nature.txt"
"$blender" -b --factory-startup --python-exit-code 1 --python art/export.py -- "$temp" "$@"
cp "$temp/island.glb" src/island.glb
cp "$temp/Headlands.blend" art/Headlands.blend
