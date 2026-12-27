#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export ANTT="${ANTT:-$PWD/../antt/target/debug/antt}"
(cd formal && "$ANTT" check --no-cache src)

mkdir -p build
if [[ -z "${STACKLIGHTC:-}" ]]; then
  # This is a portability test of the same frontend, independent of Bazel.
  # Strip exactly the Rattle dialect directive and keep the rest unchanged.
  [[ "$(head -n 1 rattle/src/main.rt)" == '#![dialect(Rust)]' ]]
  tail -n +2 rattle/src/main.rt | rustc --edition=2024 -D warnings -o build/stacklightc -
  export STACKLIGHTC="$PWD/build/stacklightc"
fi

node --test test/*.test.mjs
"$STACKLIGHTC" < examples/polynomial.sl > build/polynomial.slb
diff -u examples/polynomial.slb build/polynomial.slb
node stacklight.mjs verify "$(cat examples/polynomial.sl)" build/polynomial.slb > build/Polynomial.antt
cat build/Polynomial.antt
test "$(node stacklight.mjs exec build/polynomial.slb 7)" = 36
