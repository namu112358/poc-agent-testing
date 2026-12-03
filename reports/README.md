# 実行結果

| 場所 | 内容 |
|---|---|
| `index.html` | 計測結果のまとめ（`npx tsx scripts/report.ts` で生成） |
| `runs/` | エージェントの実行記録。時間、ターン数、費用、拒否された操作、最終報告 |
| `snapshots/` | 時点ごとの品質指標（テスト結果、カバレッジ、ミューテーション、仕込みバグの検出） |
| `findings/` | エージェントが書いた報告。人が確認して判断する |
| `latest/` | 直近の検査結果。スクリプトを実行するたびに上書きされる |

## 記録の中のパスについて

`runs/` と `findings/` は過去の実行の記録なので、書き換えていない。本文に出てくるパスは
実行時点のもので、その後ディレクトリを整理したため、現在の配置とは次のように対応する。

| 記録の中のパス | 現在の配置 |
|---|---|
| `e2e/` | `tests/e2e/` |
| `features/` | `tests/acceptance/` |
| `visual/` | `tests/visual/` |
| `specs/dashboard.md` | `docs/test-design/screen-test-plan.md` |
| `api/` | `docs/types/` |
| `agents/settings/` | `demo/agents/settings/` |
| `seeded-bugs/` | `demo/seeded-bugs/` |
| `scenarios/` | `demo/scenarios/` |
| `experiments/control/` | `demo/control/` |
| `metrics/baseline.yaml` | `demo/baseline.yaml` |
| `reports/discrepancies.md` `equivalent-mutants.md` `added-cases.md` `a11y-findings.md` | `reports/findings/` の同名ファイル |
| `reports/triage/` `reports/exploratory/` | `reports/findings/triage/` `reports/findings/exploratory/` |
| `reports/survivors.md` `trace.json` `bug-detection.json` `mutation-summary.json` `control-experiment.json` | `reports/latest/` の同名ファイル |
| `scripts/trace.ts` `ears-lint.ts` | `scripts/checks/` |
| `scripts/run-agent.sh` `run-scenario.sh` `record-run.cjs` | `scripts/agents/` |
| `scripts/snapshot.sh` `bug.sh` `bug-detection.sh` `check-test-integrity.sh` ほか | `scripts/measure/` |
| `stryker.config.json` `vitest.mutation.config.ts` `tsconfig.api.json` | `config/` |
