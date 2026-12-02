#!/usr/bin/env bash
# 現時点のテストの品質指標を測り、reports/snapshots/<ラベル>/ に保存する。
#   scripts/snapshot.sh <ラベル>
set -uo pipefail
cd "$(dirname "$0")/.."
label=$1
out="reports/snapshots/$label"
mkdir -p "$out"
npx vitest run --coverage --reporter=json --outputFile="$out/tests.json" > /dev/null 2>&1
cp coverage/coverage-summary.json "$out/coverage.json"
npx stryker run > "$out/stryker.log" 2>&1
node scripts/mutation-summary.cjs
cp reports/mutation-summary.json "$out/mutation.json"
scripts/bug-detection.sh
cp reports/bug-detection.json "$out/bugs.json"
echo "saved $out"
