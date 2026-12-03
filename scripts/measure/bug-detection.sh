#!/usr/bin/env bash
# 仕込みバグを 1 件ずつ適用して全テストを実行し、検出できたかを記録する。
# 結果は reports/latest/bug-detection.json に保存する。tests/e2e/ があれば画面のテストも実行する。
set -uo pipefail
cd "$(dirname "$0")/../.."
scripts/measure/bug.sh revert > /dev/null
tmp=$(mktemp -d)
for patch in demo/seeded-bugs/*.patch; do
  id=$(basename "$patch" .patch)
  scripts/measure/bug.sh apply "$id" > /dev/null
  npx vitest run --reporter=json --outputFile="$tmp/$id.unit.json" > /dev/null 2>&1
  if [ -f playwright.config.ts ]; then
    npx bddgen > /dev/null 2>&1
    PLAYWRIGHT_JSON_OUTPUT_NAME="$tmp/$id.e2e.json" npx playwright test --project=e2e --project=bdd --reporter=json --trace off > /dev/null 2>&1
  fi
  scripts/measure/bug.sh revert > /dev/null
  echo "checked $id"
done
node scripts/measure/bug-detection-summary.cjs "$tmp"
