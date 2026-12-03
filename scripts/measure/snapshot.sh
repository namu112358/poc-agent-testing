#!/usr/bin/env bash
# 現時点のテストの品質指標を測り、reports/snapshots/<ラベル>/ に保存する。
#   scripts/measure/snapshot.sh <ラベル>
#   REUSE_MUTATION=<前のラベル> を付けると、ミューテーションテストを再実行せず前回の値を使う
set -uo pipefail
cd "$(dirname "$0")/../.."
label=$1
out="reports/snapshots/$label"
mkdir -p "$out"
npx vitest run --coverage --reporter=json --outputFile="$out/tests.json" > /dev/null 2>&1
cp coverage/coverage-summary.json "$out/coverage.json"
if [ -n "${REUSE_MUTATION:-}" ]; then
  # ミューテーションの対象（src/domain と Vitest のテスト）が前回から変わっていないときに使う
  cp "reports/snapshots/$REUSE_MUTATION/mutation.json" "$out/mutation.json"
elif npx stryker run config/stryker.config.json > "$out/stryker.log" 2>&1; then
  node scripts/measure/mutation-summary.cjs
  cp reports/latest/mutation-summary.json "$out/mutation.json"
else
  echo "ミューテーションテストが失敗しました（$out/stryker.log を確認）" >&2
  echo '{"score": null, "error": "stryker failed"}' > "$out/mutation.json"
fi
scripts/measure/bug-detection.sh
cp reports/latest/bug-detection.json "$out/bugs.json"
echo "saved $out"
