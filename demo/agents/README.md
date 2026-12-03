# エージェントの権限設定

`scripts/agents/run-agent.sh <実行名> <設定名> <最大ターン数> <指示>` が、`settings/<設定名>.json` を
指定してエージェントを実行する。対応する手順書は `.claude/skills/` にある。

| 設定 | 読めないもの | 書けるもの |
|---|---|---|
| `test-design` | 実装、テスト、型の宣言、実行結果 | `docs/test-design/` |
| `bdd-design` | 実装、テストコード、ステップ定義、型の宣言、実行結果 | `tests/acceptance/*.feature` |
| `test-implement`、`test-strengthen` | 実装 | `tests/unit` `scenario` `property` `http` `helpers`、`reports/findings/` |
| `e2e` | 実装 | `tests/e2e/`、`docs/test-design/screen-test-plan.md`、`reports/findings/` |
| `bdd-implement` | 実装 | `tests/acceptance/steps/*.ts`（シナリオ本文と語彙表は不可） |
| `exploratory` | 実装、テストコード | `reports/findings/exploratory/` |
| `test-triage` | （実装は読める） | テストコード、`docs/test-design/`、`reports/findings/triage/`（シナリオ本文は不可） |
| `control` | 対照実験用。別ディレクトリで実行する | テスト |

どの設定でも、`demo/`（仕込みバグ、保守シナリオ、対照実験、この権限設定）と、仕込みバグの
検出結果は読めない。実装（`src/`、`public/`）、仕様書、スクリプト、設定、手順書は書けない。

設定を変えたら、読めないはずのものが読めないことを実際にエージェントを動かして確かめる
（`node scripts/agents/check-permissions.cjs`）。
