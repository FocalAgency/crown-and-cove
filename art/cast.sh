#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
blender=${BLENDER:-blender}
if ! command -v "$blender" >/dev/null && [ -z "${BLENDER:-}" ]; then
  blender=/Applications/Blender.app/Contents/MacOS/Blender
fi
"$blender" -b --factory-startup --python-exit-code 1 --python art/cast.py -- "$@"
