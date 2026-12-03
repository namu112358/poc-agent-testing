#!/usr/bin/env bash
# 対照実験の評価。
# 対照実験では、仕込みバグをすべて適用した実装だけをエージェントに渡してテストを書かせる。
# このスクリプトは、そのテストについて次を調べ、reports/latest/control-experiment.json に保存する。
#   1. バグ入りの実装での成功・失敗の件数
#   2. バグを 1 件だけ直したときに失敗するテストの数（= バグの挙動を「正しい」として固定したテスト）
#   3. すべて直した実装（本来の実装）で失敗するテストの数
#
#   scripts/measure/control-eval.sh <対照実験のディレクトリ> [エージェントが報告で指摘したバグ ID（カンマ区切り）]
set -uo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
dir=$1
flagged=${2:-}
tmp=$(mktemp -d)

cd "$dir"
npx vitest run --reporter=json --outputFile="$tmp/buggy.json" > /dev/null 2>&1

for patch in "$repo"/demo/seeded-bugs/*.patch; do
  id=$(basename "$patch" .patch)
  patch -R -p1 -s < "$patch"
  npx vitest run --reporter=json --outputFile="$tmp/$id.json" > /dev/null 2>&1
  patch -p1 -s < "$patch"
  echo "checked $id"
done

for patch in "$repo"/demo/seeded-bugs/*.patch; do patch -R -p1 -s < "$patch"; done
npx vitest run --reporter=json --outputFile="$tmp/clean.json" > /dev/null 2>&1
for patch in "$repo"/demo/seeded-bugs/*.patch; do patch -p1 -s < "$patch"; done

cd "$repo"
node scripts/measure/control-eval-summary.cjs "$tmp" "$flagged"
