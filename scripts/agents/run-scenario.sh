#!/usr/bin/env bash
# 保守シナリオ（demo/scenarios/README.md）を 1 つ適用し、トリアージのエージェントを実行する。
#   scripts/agents/run-scenario.sh <A|B|C>
# 本体とは別の作業コピーで実行すること。終了後、変更は残ったままになる。
# エージェントによるテスト側の変更は reports/findings/triage/<実行名>.diff に保存する。
set -euo pipefail
cd "$(dirname "$0")/../.."
case "$1" in
  A) name=a-bug;  scripts/measure/bug.sh apply B05 ;;
  B) name=b-ui;   git apply demo/scenarios/B-ui-change.patch ;;
  C) name=c-spec; git apply demo/scenarios/C-tariff-change.patch ;;
  *) echo "usage: scripts/agents/run-scenario.sh <A|B|C>" >&2; exit 2 ;;
esac
git add -A src public docs/spec.md   # シナリオの変更を基準にして、以後の差分をエージェントの変更だけにする
AGENT_ARGS="--mcp-config demo/agents/mcp-headless.json" \
  scripts/agents/run-agent.sh "triage-$name" test-triage 250 "/test-triage 実行名は $name です。"
mkdir -p reports/findings/triage
git diff -- tests docs/test-design > "reports/findings/triage/$name.diff"
echo "テスト側の変更: $(grep -c '^diff --git' "reports/findings/triage/$name.diff" || true) ファイル"
