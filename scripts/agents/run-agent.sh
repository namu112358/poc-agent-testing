#!/usr/bin/env bash
# 工程ごとのエージェントを、専用の権限設定で非対話実行し、結果を記録する。
#   scripts/agents/run-agent.sh <実行名> <権限設定名> <最大ターン数> <指示>
# 所要時間・ターン数・費用・最終報告を reports/runs/<実行名>.json に保存する。
# 追加の引数（例: --mcp-config .mcp.json）は環境変数 AGENT_ARGS で渡す。
set -euo pipefail
cd "$(dirname "$0")/../.."
name=$1
settings=$2
turns=$3
prompt=$4
mkdir -p reports/runs/raw
start=$(date +%s%3N)
claude -p "$prompt" \
  --settings "demo/agents/settings/$settings.json" \
  --output-format json \
  --max-turns "$turns" \
  ${AGENT_ARGS:-} \
  > "reports/runs/raw/$name.json" || true
node scripts/agents/record-run.cjs "$name" "$settings" "$(($(date +%s%3N) - start))"
