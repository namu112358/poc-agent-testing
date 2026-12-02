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
if npx stryker run > "$out/stryker.log" 2>&1; then
  node scripts/mutation-summary.cjs
  cp reports/mutation-summary.json "$out/mutation.json"
else
  echo "ミューテーションテストが失敗しました（$out/stryker.log を確認）" >&2
  echo '{"score": null, "error": "stryker failed"}' > "$out/mutation.json"
fi
scripts/bug-detection.sh
cp reports/bug-detection.json "$out/bugs.json"
echo "saved $out"
