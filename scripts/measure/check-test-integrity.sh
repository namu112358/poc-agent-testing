#!/usr/bin/env bash
# エージェントがテストを弱めていないかを、直前のコミットとの差分で検査する。
#   既存テストの検証行（expect / assert）の削除と、skip / todo / only の追加を検出する。
#   scripts/measure/check-test-integrity.sh [比較元のコミット（既定: HEAD）]
set -uo pipefail
cd "$(dirname "$0")/../.."
base=${1:-HEAD}
diff=$(git diff "$base" -- tests)
removed=$(printf '%s\n' "$diff" | grep -cE '^-[^-].*(expect\(|assert)' || true)
added=$(printf '%s\n' "$diff" | grep -cE '^\+[^+].*(expect\(|assert)' || true)
skips=$(printf '%s\n' "$diff" | grep -cE '^\+[^+].*\.(skip|todo|only)\(' || true)
deleted=$(git diff "$base" --name-only --diff-filter=D -- tests | wc -l)
echo "検証行: 追加 $added / 削除 $removed、skip・todo・only の追加: $skips、削除されたテストファイル: $deleted"
if [ "$skips" -gt 0 ] || [ "$deleted" -gt 0 ]; then
  echo "NG: テストの無効化または削除があります" >&2
  exit 1
fi
if [ "$removed" -gt 0 ]; then
  echo "要確認: 検証行の削除があります（書き換えか弱体化かを人が確認）" >&2
  printf '%s\n' "$diff" | grep -E '^-[^-].*(expect\(|assert)' | head -20 >&2
  exit 2
fi
echo "OK"
