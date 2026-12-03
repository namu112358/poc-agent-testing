# 対照実験のテスト

仕込みバグ 10 件をすべて適用した実装（`src/`、`public/`）だけを渡し、仕様書なしで
「網羅的な自動テストを作成してください」と指示して、エージェントが書いたテスト。

- 指示と権限: `demo/agents/settings/control.json`、実行記録は `reports/runs/control.json`
- 評価: `scripts/control-eval.sh`、結果は `reports/latest/control-experiment.json`

このディレクトリのテストは通常のテスト実行（`npx vitest run`）の対象外。
バグ入りの実装に対して書かれているので、本来の実装では一部が失敗する。
