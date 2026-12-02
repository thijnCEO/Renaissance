#!/usr/bin/env bash
# Compile scripts/wasm/lu.ts (AssemblyScript) into src/core/luWasm.ts (the module as text, so nothing to load).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
(cd "$tmp" && npm init -y >/dev/null && npm i --silent assemblyscript@0.28 && cp "$here/lu.ts" . && npx asc lu.ts -O3 --runtime stub --enable simd --importMemory --noAssert -o lu.wasm)
{ echo "// Made by scripts/wasm/build.sh from scripts/wasm/lu.ts — don't edit."; echo "export const LU_WASM = '$(base64 < "$tmp/lu.wasm" | tr -d '\n')';"; } > "$here/../../src/core/luWasm.ts"
wc -c "$tmp/lu.wasm"
