# 追加したテストケース（ミューテーションゲート）

`reports/survivors.md`（スコア 90.3%、生存 57・未実行 1）を手がかりに追加したケース。24 ケース（`it` は 37 件）。
期待値はすべて `docs/spec.md` から手計算で導いた。実装の行は「どの仕様の検証が足りないか」を知るためだけに使った。

- `npx vitest run`: 22 ファイル・322 件すべて成功（追加前は 285 件）。`npm run typecheck` も成功。`it.fails` は 0 件。
- **未確認**: 追加後のミューテーションテストは実行していない（この環境では `stryker run` の実行が許可されなかった）。
  「きっかけになったミュータント」が実際に検出されるかは、次の `npm run mutation` で確かめる必要がある。
  特に ※ を付けたものは、検出できるかどうかが実装の作りに左右される。

| ケース ID | 要件 ID | 内容（期待値の根拠） | きっかけになったミュータント | テスト |
|---|---|---|---|---|
| TC-CTL-901 | CTL-02 | 待機モードでは、計画が充電 1000 でも充電しない（消費 200 はすべて買電） | control.ts:60 `mode === 'STANDBY'` → `false`／`""` | tests/unit/control.test.ts |
| TC-CTL-902 | CTL-02 | 待機モードでは、計画が放電 500 で不足 700 があっても放電しない | 同上 | 同上 |
| TC-API-903 | API-06 | `YYYY-MM-DD` の前後に余分な文字がある文字列 10 種（`x2026-06-01`、`12026-06-01`、`+002026-06-01`、`2026-06-01x`、`2026-06-011`、時刻付き、前後の空白、`/` 区切り、空文字）を日付と認めない | forecast.ts:16 正規表現の `^`／`$` の削除、条件 → `false` ※ | tests/unit/date.test.ts |
| TC-API-904 | API-06 | 実在する日付（`2026-06-01`、うるう日 `2024-02-29`）は認め、実在しない日付（`2026-02-29`、0 月、0 日）は認めない | 同上 | 同上 |
| TC-API-901 | API-03、API-02 | 設定の変更で本文が JSON の `null`（オブジェクトでない）なら 400・`INVALID_REQUEST`、設定は変わらない | home.ts:139 `input?.mode`／`input?.reservePercent` → `input.…` ※ | tests/http/errors.test.ts |
| TC-API-902 | API-03、API-02 | 時刻を進める操作で本文が `null` なら 400・`INVALID_REQUEST`、現在コマは 0 のまま | 同上（同じ観点を時刻の操作にも） | 同上 |
| TC-EXE-901 | EXE-07、EXE-01 | `reset(3)` で設定が初期値に戻り、現在コマが 6/1 のコマ 3（01:30）、実行済み 3 コマ、更新履歴は日次の 1 件 | home.ts:75 `if (advanceSlots > 0) this.advance(…)` → `false`（生存）、呼び出しの削除（未実行） | tests/scenario/execution.test.ts |
| TC-EXE-902 | EXE-07、EXE-01 | コマ数なしの `reset()` で現在コマ 0・残量 5000・設定初期値・実行済み 0 コマ | 同上（対になる側） | 同上 |
| TC-PLN-901 | PLN-03、OPT-01、TRF-01 | 雨の平日を待機でコマ 33 まで進め、最適化・停電時用 50% に変更。コマ 33（26 円）で 1000 充電、コマ 34〜45（32 円）で計 900 放電、コマ 46・47 は放電なし。計画のコストは 228,840 − 2,800 = 226,040 ミリ円 | home.ts:234 `this.prices.slice(fromSlot)` → `this.prices`、optimizer.ts:99 `mode === 'OPTIMIZED'` → `false`／`""` | tests/scenario/plan.test.ts |
| TC-OPT-901 | OPT-03、FLW-04 | 消費 500・発電 300 のコマの放電は不足の 200 まで（売電にならない） | optimizer.ts:41 `load - pv` → `load + pv` | tests/unit/optimizer.test.ts |
| TC-OPT-902 | OPT-03、EQP-03 | 不足 1500 に備える充電は上限ちょうどの 1500（1350 蓄電 → 1300 放電）。コスト 30,400 | optimizer.ts:50 `k <= maxChargeSteps` → `<` | 同上 |
| TC-OPT-903 | OPT-03、EQP-02 | 残量 9920（受入可能量 0）からは充電を計画しない。コスト 48,000 | optimizer.ts:52 `target > states - 1` → `states + 1`、条件 → `false` | 同上 |
| TC-OPT-904 | OPT-03、EQP-02 | 残量 10000（満充電）からは充電を計画しない | optimizer.ts:52 条件 → `false` | 同上 |
| TC-OPT-905 | OPT-01、OPT-03 | 単価 32・16・32 で、500 放電（残量 0）→ 1000 充電 → 900 放電。コスト 16,000 | optimizer.ts:44 `s < states` → `<=` ※ | 同上 |
| TC-OPT-906 | OPT-01、TRF-02、TRF-03 | 余剰 1000 を売らずに充電し、16 円のコマの不足 900 に放電する（売電 9,000 < 買電 14,400）。コスト 0 | optimizer.ts:121 `net > 0 ? …` → `true`、optimizer.ts:120 `load - pv` → `load + pv` | 同上 |
| TC-OPT-907 | OPT-01、TRF-02、TRF-03 | 不足 100 のための 200 充電は売電 1,800 を失うので、充電せず売電する。コスト −7,400 | optimizer.ts:121 `net * sellPrice` → `net / sellPrice` | 同上 |
| TC-OPT-908 | OPT-01、PLN-08 | `planSlots('OPTIMIZED')` が TC-OPT-001 と同じ最小コストの計画（1000 充電・900 放電）を返す | optimizer.ts:99 `mode === 'OPTIMIZED'` → `false`／`""` | 同上 |
| TC-OPT-909 | PLN-08、CTL-03、CTL-04、OPT-05 | 自家消費の見込みが 3 コマ分で、900 充電・90 売電 → 500 放電 → 何もしない（残量 5810 → 5310 → 5310） | optimizer.ts:102 `t < input.loadWh.length` → `<=` | 同上 |
| TC-OPT-910 | PLN-08、CTL-02、OPT-05 | 待機の見込みが 3 コマ分で、充放電なし（売電 990、買電 500、過不足なし） | 同上 | 同上 |
| TC-OPT-911 | OPT-01 | 小さな蓄電池（容量 500、上限 300）・4 コマの 300 組（seed 固定）で、計画のコストが総当たりの最小値と一致 | optimizer.ts:120・121（コストの式）、52（容量）、50（上限）ほか | 同上 |
| TC-OPT-912 | OPT-04 | 同じ 300 組で、充放電の総量が「最小コストの計画のうちの最小」と一致 | optimizer.ts:33・55・56・68・69・77（同コスト時の選択）※ | 同上 |
| TC-OPT-913 | OPT-02、OPT-03、OPT-05、FLW-01、FLW-03、FLW-04 | 同じ 300 組で、100 Wh 単位・上限・同時充放電なし・不足以内の放電・確保量・容量・買電/売電/残量の式 | optimizer.ts:41・44・52 ほか | 同上 |
| TC-SUM-901 | SUM-03、SUM-04 | コマ 34 で消費 1000・発電 300・放電 500・買電 200: 蓄電池なし 22 円（22,400）、実際 6 円、節約額 16 円 | summary.ts:57 `baseline - cost` → `baseline + cost` | tests/unit/summary.test.ts |
| TC-SUM-902 | SUM-03、SUM-04 | コマ 20 で消費 200・発電 1000・充電 800: 蓄電池なし −7 円（余剰 800 を売電）、実際 0 円、節約額 −7 円 | summary.ts:47 `loadWh - pvWh` → `loadWh + pvWh` | 同上 |

## 補足

- **補助関数の変更（検証は弱めていない）。** `tests/helpers/brute.ts` の `bruteForce` に、蓄電池の容量と上限を渡せる省略可能な引数を足した（省略時は従来どおり仕様書の値）。
  `tests/unit/optimizer.test.ts` の `plan()` に、単価を直接渡せる省略可能な項目 `prices` を足した。既存の `expect` は 1 行も削除・変更していない。
- **TC-OPT-905 と TC-OPT-911〜913 の単価の並び。** 単価の値は仕様書の 3 種（16・26・32）だが、並びは時間帯の順に限っていない
  （「安い → 高い」「高い → 安い → 高い」を 3〜4 コマで作るため）。OPT-01 は「対象コマの買電単価」に対する最小コストなので、並びによらず成り立つ。
- **既存テストが検出に数えられていない箇所。** summary.ts:47・57 は、既存の TC-SUM-005・006（節約額 152 円・0 円）で検出できるはずの変異だった。
  `tests/scenario/summary.test.ts` は集計結果を `cache` で共有しており、`coverageAnalysis: perTest` では最初に計算したテスト（TC-SUM-003・004）だけが
  その行を実行したと記録されるため、後続のケースがミュータントに対して実行されない。既存テストは変更せず、結果を共有しない単体のケース（TC-SUM-901・902）で補った。
  同じ理由で、TC-OPT-911〜913 は 300 組の計画をケースごとに求め直している。
- **ミューテーションの判定から外れている総当たり。** optimizer.ts の生存 32 件の多くは、`tests/property/` の総当たり比較（TC-OPT-019・020）が
  `vitest.mutation.config.ts` で除外されていることによる。TC-OPT-911〜913 は同じ判定基準を、数百回くり返しても軽い大きさ（3 件合わせて 0.2 秒程度）で行う。
