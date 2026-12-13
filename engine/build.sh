#!/bin/sh
set -eu
"${ZIG:-zig}" c++ -target wasm32-freestanding -O3 -nostdlib -fno-exceptions -fno-rtti -ffast-math -Wl,--no-entry -Wl,--export-dynamic -Wl,--strip-all engine/terrain.cpp -o src/terrain.wasm
