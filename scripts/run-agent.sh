#!/usr/bin/env bash
# 工程ごとのエージェントを、専用の権限設定で非対話実行し、結果を記録する。
#   scripts/run-agent.sh <実行名> <権限設定名> <最大ターン数> <指示>
# 所要時間・ターン数・費用・最終報告を reports/runs/<実行名>.json に保存する。
set -euo pipefail
cd "$(dirname "$0")/.."
name=$1
settings=$2
turns=$3
prompt=$4
mkdir -p reports/runs/raw
claude -p "$prompt" \
  --settings "agents/settings/$settings.json" \
  --output-format json \
  --max-turns "$turns" \
  > "reports/runs/raw/$name.json" || true
node scripts/record-run.cjs "$name" "$settings"
