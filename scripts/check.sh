#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export ANTT="${ANTT:-$PWD/../antt/target/debug/antt}"
(cd formal && "$ANTT" check --no-cache src)
