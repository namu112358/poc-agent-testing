# 家庭向けエネルギーダッシュボード E2E テスト計画

## Application Overview

## 対象と前提

家庭向けエネルギーダッシュボード（baseURL は playwright.config.ts のとおり http://localhost:3210、環境変数 E2E_PORT で変更可）の画面 E2E 計画。`docs/test-design/cases.csv` の level=e2e 29 件（TC-UI-001〜TC-UI-029。TC-UI-024〜029 と TC-UI-002 の改訂は仕様書 版 1.2 への追従で追加）を 1 ケース 1 シナリオで網羅する。期待値は仕様書（docs/spec.md の 3・9〜13 章）とケースの expected から導いたもので、画面に表示された値の写しではない。

### 全シナリオ共通の約束
- すべてのテストは `tests/e2e/seed.spec.ts` と同じ `beforeEach`（`POST /api/admin/reset {advanceSlots:122}` → `page.goto('/')` → `now` が `2026-06-03 13:00`）から始まる。
- ケースの前提が「初期状態」または「API で N コマ進めた状態」の場合、各シナリオの最初の手順で `request.post('/api/admin/reset', {data:{advanceSlots:N}})`（初期状態は N=0）を呼び、応答が ok であることを確認してから `page.reload()` する。画面は操作したときだけ更新されるので、API で状態を変えたら必ず再読み込みする。再読み込み後は `now` の表示（例: `2026-06-01 00:00`）を expect で待ってから先へ進む。
- サーバの状態（仮想時刻・残量・設定）は 1 つなので直列実行（workers:1）。各シナリオは冒頭で reset するため、どの順でも実行できる。
- 固定時間の待ち（waitForTimeout）は使わない。ボタン操作後は `expect(getByTestId('now')).toHaveText(...)` や `expect(...).toHaveAttribute(...)` など表示内容に対する expect（自動リトライ）で待つ。

### 共通ロケータ（実画面で確認済み）
| 対象 | ロケータ | 表示の書式 |
|---|---|---|
| 現在の日時 | `getByTestId('now')` | `2026-06-01 00:00`（`YYYY-MM-DD HH:MM`）。終了後は `データの終わり` |
| 30 分進める | `getByTestId('advance-1')` / `getByRole('button',{name:'30 分進める'})` | |
| 3 時間進める | `getByTestId('advance-6')` / `getByRole('button',{name:'3 時間進める'})` | |
| 最初に戻す | `getByTestId('reset')` / `getByRole('button',{name:'最初に戻す'})` | |
| 残量 % | `getByTestId('soc-percent')` | 数字のみ `50.0`（`%` は含まれない）。`getByTestId('kpi-soc')` の表示は `50.0%` |
| 残量 Wh・確保量 | `getByTestId('soc-detail')` | `5,000 / 10,000 Wh（停電時用 2,000 Wh を確保）`（桁区切りあり。照合は `/5,?000/` のように桁区切り任意の正規表現にする） |
| 今日の見込み電気代 | `getByTestId('projected-cost')` | 数字のみ（例 `37`、負は `-121`）。`getByTestId('kpi-cost')` の表示は `37円` |
| 実績の電気代（今日） | `getByTestId('cost-detail')` | `ここまでの実績 0 円` |
| 今日の節約額 | `getByTestId('saving')` / `getByTestId('kpi-saving')` | `16`（kpi は `16円`） |
| 今日の自給率 | `getByTestId('self-sufficiency')` | `84.9`（小数第 1 位、`%` なし）。値なしは `-`。kpi は `84.9%` |
| 自家消費率 | `getByTestId('self-detail')` | `発電の自家消費率 25.3%`。発電の実績がなければ `発電の実績はまだありません` |
| 日付タブ | `getByTestId('day-2026-06-04')` など | ボタン。選択中は `aria-pressed="true"`。ラベルは `06/04（木） 曇→雨 予報`、今日は `今日`、済は `済` |
| 表示中の日付 | `getByTestId('selected-date')` | `2026-06-01（月）` の形（曜日付き） |
| 通知欄 | `getByTestId('notice')`（`role=status`） | 初期は空。成功は `設定を保存し、計画を更新しました`（`data-kind="info"`）、エラーは `[INVALID_RESERVE] 停電時用の残量は 0〜50 の整数（%）で指定してください`（`data-kind="error"`） |
| 運転モード | `getByTestId('mode-select')` | option の value は `OPTIMIZED` / `SELF_CONSUMPTION` / `STANDBY`。`selectOption` で指定 |
| 停電時用の残量 | `getByTestId('reserve-input')` | `type=number min=0 max=50`。フォームは novalidate なので 51 も入力・送信できる（確認済み） |
| 保存 | `getByTestId('settings-save')` / `getByRole('button',{name:'設定を保存'})` | |
| まとめ | `sum-load` `sum-pv` `sum-import` `sum-export` `sum-battery` `sum-cost` `sum-baseline` `sum-error` | 例 `0 Wh`、`-74 円`（電気代は `<整数> 円`）、誤差は `5.4%`、値なしは `-` |
| 更新履歴 | `getByTestId('replans')`、各行 `replan-<開始コマ>` | 例 `00:00　1 日の計画を作成`。履歴 0 件の日は `li` が 1 つ出て `この日の計画はまだありません`（`replan-*` は 0 個） |
| 明細 | `getByTestId('slots')`、行 `getByTestId('slot-<コマ 0〜47>')` | 列順（`getByRole('cell')` の nth）: 0 時刻 / 1 区分 / 2 単価 / 3 消費 / 4 発電 / 5 当初予測 / 6 充電 / 7 放電 / 8 買電 / 9 売電 / 10 残量。区分は `実績`・`計画`・`予測`。桁区切りあり（`1,500`）。値なしは `-`（予測行の充電〜残量） |
| 消費と発電グラフ | `getByTestId('chart-supply')`（svg） | |
| 買電と売電グラフ | `getByTestId('chart-grid')`（svg） | |
| 残量グラフ | `getByTestId('chart-soc')`（svg） | |
| ツールチップ | `page.locator('#tooltip')` | ポインタ外では `hidden`（display:none） |

### グラフ SVG の構造（実際に DOM を調べて確認済み）
3 つの svg とも x 軸は viewBox 座標で 44〜712（幅 668）を 48 コマに等分する。`slotWidth = 668/48 ≈ 13.9167`。コマ i の左端 = `44 + i*slotWidth`、中心 = `44 + (i+0.5)*slotWidth`（コマ 0 の中心 51.0、コマ 23 の中心 371.0、コマ 47 の中心 705.0）。

- 消費と発電（`chart-supply`、viewBox 0 0 720 200、y=170 が 0、y=14 が 1,500Wh）: `path` が最大 5 本。色クラスは `s1`=消費（青）、`s2`=発電（橙）。
  - 実績 = クラス `line s1` / `line s2`（`stroke-dasharray` は none、線幅 2px）。点は実行済みコマ分のみ。12:00（コマ 0〜23 実行済み）では 24 点（最初の x=51、最後の x≈371）。
  - 予測 = クラス `line dashed s1` / `line dashed s2`（`stroke-dasharray: 5px 4px`）。先頭の 1 点は最後の実績点と同じ座標（線をつなぐため）で、残りが未実行コマ分。12:00 では 25 点（先頭 x≈371、最後 x≈705。先頭を除く 24 点がコマ 24〜47）。
  - 発電の当初予測 = クラス `line dashed thin s2`（`stroke-dasharray: 2px 3px`、線幅 1.2px）。実行済みコマ分のみ（12:00 で 24 点、x は 51〜371）。
  - `path` の点数は `d` 属性の `M`/`L` コマンドの数、x 座標は各コマンドの座標から読める（`d.match(/[ML][\d.\-]+,[\d.\-]+/g)`）。`data-*` 属性は無い。
  - 現在位置 = `line.now`（x1=x2=現在コマの左端 `44 + 現在コマ*slotWidth`）と、その横の `text` `現在`。今日以外の日には `line.now` も `現在` の `text` も存在しない。
  - ポインタ追従の縦線 = `line.cursor`（通常 `visibility="hidden"`、ポインタ中は `visible` で x1=x2=ポインタ下のコマの中心）。
- 買電と売電（`chart-grid`、viewBox 0 0 720 170）: コマごとに `rect` が 1 つ、計 48 個（DOM 順 = コマ番号、`x = 45 + i*slotWidth` でも判別可）。クラス `bar s3` = 買電（緑）、`bar s4` = 売電（黄）。未実行（計画）のコマは `planned` が付く（`bar s3 planned` / `bar s4 planned`）。ゼロ線は `line.axis`（y1 が 0 の位置）。買電は `rect` の下端（y+height）が axis の y に一致し上へ伸びる（y < axisY）。売電は `rect` の上端（y）が axis の y に一致し下へ伸びる（y+height > axisY）。淡さは CSS の `opacity`: 実績 1、計画（`planned`）0.4（`toHaveCSS('opacity', ...)` で読める）。縦軸の目盛り（最大 ±N）はデータにより変わるので、バーの高さの絶対値ではなく上下方向とクラス・opacity で判定する。
- 残量（`chart-soc`、viewBox 0 0 720 150、axis（0%）y=120、100% の grid が y=10）: 実績 = `line s5`（`stroke-dasharray: none`、12:00 で 24 点）、計画 = `line dashed s5`（`5px 4px`、25 点で先頭は最後の実績点）。停電時用の残量の基準線 = `line.reference`（y1=y2）、位置は `y = 120 - 割合(%) / 100 * 110`（20% → 98、40% → 76）。ラベルは svg 内の `text` `停電時用 20%`。

### ポインタ位置の求め方（TC-UI-017 共通）
`const box = await svg.boundingBox()`（svg の描画サイズ。viewBox 720×200 を縮尺 `box.width/720` で表示）。コマ i の中心にポインタを置く座標は svg 左上からの相対で `x = (44 + (i+0.5)*668/48) * box.width/720`、`y = 92 * box.height/200`（プロット領域の中ほど）。`svg.hover({position:{x, y}})` を使う。コマ 16 では viewBox 上 x=273.625（`44 + 16.5*13.9167`）。


## Test Scenarios

### 1. 時刻操作（tests/e2e/time-control.spec.ts）

**Seed:** `tests/e2e/seed.spec.ts`

#### 1.1. TC-UI-001 [UI-01, EXE-01] 初期表示で現在の日付と時刻が表示されること

**File:** `tests/e2e/time-control.spec.ts`

**Steps:**
  1. 最初に `request.post('/api/admin/reset', {data:{advanceSlots:0}})` を呼び、応答が ok であることを確認して `page.reload()` する（初期状態: 2026-06-01 00:00、残量 5000 Wh、設定初期値）
    - expect: `getByTestId('now')` が再読み込み後に表示される
  2. `getByTestId('now')` の表示を確認する
    - expect: `getByTestId('now')` が `toHaveText('2026-06-01 00:00')`（日付 2026-06-01、時刻 00:00）
    - expect: `getByTestId('selected-date')` が `2026-06-01（月）` を含む

#### 1.2. TC-UI-002 [UI-01, EXE-06] 終了後に「データの終わり」と表示され、時刻を進めるボタンが押せないこと

**File:** `tests/e2e/time-control.spec.ts`

**改訂（版 1.2）:** 終了状態では現在の日付（`YYYY-MM-DD`）も時刻（`HH:MM`）もどちらも表示されず、その代わりに「データの終わり」と表示される（UI-01「現在の日付と時刻の代わりに」）。ここでの日付は現在の日付の欄を指し、表示する日の選択（`selected-date`、日付タブの選択）はこのケースの対象外（TC-UI-027 = 3.5 で確かめる）。

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:336}` で呼び（応答 ok を確認）、`page.reload()` する（終了状態）
    - expect: 画面が再読み込みされる
  2. `getByTestId('now')` を確認する
    - expect: `getByTestId('now')` が `toHaveText('データの終わり')`
    - expect: `getByTestId('now')` が `not.toHaveText(/\d{4}-\d{2}-\d{2}/)`（現在の日付が出ていない）かつ `not.toHaveText(/\d{1,2}:\d{2}/)`（現在の時刻が出ていない）
    - expect: ヘッダ（`getByRole('banner')`）にも `YYYY-MM-DD`・`HH:MM` の形の表示がない（`now` の欄の外に現在の日付・時刻を出していないこと。実画面ではヘッダの日時表示は `now` のみ: 確認済み）
  3. `getByRole('button',{name:'30 分進める'})` と `getByRole('button',{name:'3 時間進める'})` の状態を確認する
    - expect: どちらも `toBeDisabled()`
  4. `getByRole('button',{name:'最初に戻す'})` の状態を確認する
    - expect: `toBeEnabled()`（押せる）
  5. 補足確認: `GET /api/status` を取得する
    - expect: `finished` が true、`now` が null（仕様 EXE-06・API-04）。日付タブはすべて `済`（API-05: 終了後はすべて PAST）

#### 1.3. TC-UI-003 [UI-02, UI-01] 「30 分進める」で 1 コマ進むこと

**File:** `tests/e2e/time-control.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `getByTestId('now')` が `2026-06-01 00:00` であることを expect で待つ
    - expect: 初期状態になる
  2. `getByTestId('advance-1')`（`getByRole('button',{name:'30 分進める'})`）をクリックする
    - expect: `getByTestId('now')` が `toHaveText('2026-06-01 00:30')`（時刻 00:30、1 コマ = 30 分）

#### 1.4. TC-UI-004 [UI-02] 「3 時間進める」で 6 コマ進むこと

**File:** `tests/e2e/time-control.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: 初期状態になる
  2. `getByTestId('advance-6')`（`getByRole('button',{name:'3 時間進める'})`）をクリックする
    - expect: `getByTestId('now')` が `toHaveText('2026-06-01 03:00')`（3 時間 = 6 コマ）

#### 1.5. TC-UI-005 [UI-02, EXE-07] 「最初に戻す」で初期状態に戻ること

**File:** `tests/e2e/time-control.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: 初期状態になる
  2. `getByTestId('advance-6')` を 1 回クリックし `now` が `2026-06-01 03:00` になるのを待ってから、もう 1 回クリックする
    - expect: `getByTestId('now')` が `toHaveText('2026-06-01 06:00')`
    - expect: （前提の確認。仕様から導いた期待値ではなく、戻す前に残量が初期値から動いていることを確かめるためのもの。探索時は 40.0）`getByTestId('soc-percent')` が `50.0` ではない
  3. `getByTestId('reset')`（`getByRole('button',{name:'最初に戻す'})`）をクリックする
    - expect: `getByTestId('now')` が `toHaveText('2026-06-01 00:00')`（日付 2026-06-01、時刻 00:00）
    - expect: `getByTestId('soc-percent')` が `toHaveText('50.0')`（kpi-soc は `50.0%`）
    - expect: `getByTestId('soc-detail')` が `/5,?000 \/ 10,?000 Wh/` に一致（残量 5000 Wh）
    - expect: `getByTestId('selected-date')` が `2026-06-01（月）` を含む

#### 1.6. TC-UI-024 [UI-01, EXE-06] 画面を開いたまま最後のコマを実行すると、表示が「データの終わり」に変わりボタンが押せなくなること

**File:** `tests/e2e/time-control.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:335}` で呼び（応答 ok を確認）、`page.reload()` する（6/7 のコマ 47）
    - expect: `getByTestId('now')` が `toHaveText('2026-06-07 23:30')`
    - expect: `getByRole('button',{name:'30 分進める'})` が `toBeEnabled()`
  2. `getByTestId('advance-1')`（`getByRole('button',{name:'30 分進める'})`）をクリックする。`page.reload()` はしない
    - expect: `getByTestId('now')` が `toHaveText('データの終わり')`（自動リトライで待つ）
    - expect: `getByTestId('now')` が `not.toHaveText(/\d{4}-\d{2}-\d{2}/)` かつ `not.toHaveText(/\d{1,2}:\d{2}/)`（日付 2026-06-07 と時刻 23:30 の表示が消えている）
    - expect: `getByRole('button',{name:'30 分進める'})` と `getByRole('button',{name:'3 時間進める'})` がどちらも `toBeDisabled()`
  - 検証に入れないもの: 押す前の「3 時間進める」の状態（質問票 Q13）、終了状態に入った後に表示する日（`selected-date`・日付タブ）と「今日の〜」の各欄（質問票 Q26）。

#### 1.7. TC-UI-025 [UI-01, UI-02, EXE-07] 終了状態で「最初に戻す」を押すと、時刻の表示とボタンが元に戻ること

**File:** `tests/e2e/time-control.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:336}` で呼び（応答 ok を確認）、`page.reload()` する（終了状態）
    - expect: `getByTestId('now')` が `toHaveText('データの終わり')`
    - expect: 「30 分進める」「3 時間進める」が `toBeDisabled()`
  2. `getByTestId('reset')`（`getByRole('button',{name:'最初に戻す'})`）をクリックする。`page.reload()` はしない
    - expect: `getByTestId('now')` が `toHaveText('2026-06-01 00:00')`（「データの終わり」が消え、日付 2026-06-01 と時刻 00:00 が表示される）
    - expect: `getByRole('button',{name:'30 分進める'})` と `getByRole('button',{name:'3 時間進める'})` がどちらも `toBeEnabled()`

### 2. サマリ表示（tests/e2e/summary.spec.ts）

**Seed:** `tests/e2e/seed.spec.ts`

#### 2.1. TC-UI-006 [UI-03, API-04] 蓄電池の残量が %・Wh・確保量で表示されること

**File:** `tests/e2e/summary.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: 初期状態（残量 5000 Wh、確保量 = 10000×20% = 2000 Wh）
  2. 蓄電池の残量カード（`getByTestId('kpi-soc')`）を確認する
    - expect: `getByTestId('soc-percent')` が `toHaveText('50.0')`、`getByTestId('kpi-soc')` が `50.0%` を含む
    - expect: `getByTestId('soc-detail')` が `/5,?000 \/ 10,?000 Wh/`（残量 5000 Wh）に一致
    - expect: `getByTestId('soc-detail')` が `/停電時用 2,?000 Wh を確保/`（確保量 2000 Wh）に一致

#### 2.2. TC-UI-007 [UI-03, SUM-08, PLN-08] 待機モードにすると今日の見込み電気代が 37 円になること

**File:** `tests/e2e/summary.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: 初期状態（運転モードは最適化）
  2. `getByTestId('mode-select').selectOption('STANDBY')`（待機（充放電しない））を選び、`getByTestId('settings-save')` をクリックする
    - expect: `getByTestId('notice')` が `設定を保存し、計画を更新しました` を含む（保存完了の待ち合わせ）
  3. 今日の電気代（見込み）カードを確認する
    - expect: `getByTestId('projected-cost')` が `toHaveText('37')`、`getByTestId('kpi-cost')` が `37円` を含む（37240 ミリ円を円に四捨五入。内訳は TC-OPT-024）
    - expect: `getByTestId('cost-detail')` が `ここまでの実績 0 円` を含む（実行済みコマなし）

#### 2.3. TC-UI-008 [UI-03, SUM-02, SUM-04, SUM-05, SUM-06] 今日の実績・節約額・自給率・自家消費率が API の集計と同じ値で表示されること

**File:** `tests/e2e/summary.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: 初期状態になる
  2. `getByTestId('advance-6')` をクリックし、`now` が `03:00`、`06:00`、`09:00`、`12:00` になるのを毎回 expect で待ちながら計 4 回押す
    - expect: 最終的に `getByTestId('now')` が `toHaveText('2026-06-01 12:00')`
  3. `request.get('/api/days/2026-06-01')` を取得し、`summary` の `costYen`、`savingYen`、`selfSufficiencyPercent`、`selfConsumptionPercent` を読む（`summary.actualSlots` が 24 であることも確認）
    - expect: 応答が 200 で、4 つの値が得られる
  4. 電気代の実績を比べる: API `summary.costYen`（整数円）と画面 `getByTestId('cost-detail')`（`ここまでの実績 <costYen> 円`）、およびまとめの `getByTestId('sum-cost')`（`<costYen> 円`）
    - expect: どちらも API の `costYen` と一致（負の場合は `-74 円` のように `-` 付き）
  5. 節約額を比べる: API `summary.savingYen` と画面 `getByTestId('saving')`（数字のみ）/ `getByTestId('kpi-saving')`（`<savingYen>円`）
    - expect: API の `savingYen`（円は整数）と一致
  6. 自給率を比べる: API `summary.selfSufficiencyPercent` と `getByTestId('self-sufficiency')`（`%` なし）
    - expect: `selfSufficiencyPercent.toFixed(1)`（小数第 1 位）と一致。API が null なら `-`
  7. 自家消費率を比べる: API `summary.selfConsumptionPercent` と `getByTestId('self-detail')`
    - expect: `発電の自家消費率 <selfConsumptionPercent.toFixed(1)>%` と一致。API が null なら発電の実績はまだありません

### 3. 日付切替（tests/e2e/day-switch.spec.ts）

**Seed:** `tests/e2e/seed.spec.ts`

#### 3.1. TC-UI-009 [UI-04] 初期表示が今日であること（今日が 6/2 のとき）

**File:** `tests/e2e/day-switch.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:48}` で呼び（今日は 6/2）、`page.reload()` して `now` が `2026-06-02 00:00` であることを待つ
    - expect: 現在は 2026-06-02 00:00
  2. 表示中の日付を確認する
    - expect: `getByTestId('selected-date')` が `2026-06-02（火）` を含む
    - expect: `getByTestId('day-2026-06-02')` が `aria-pressed="true"` で `今日` を含む
    - expect: `getByRole('heading',{name:/2026-06-02（火）/})`（グラフ見出し `2026-06-02（火） の電力`）が表示される
  3. 明細のコマ 23 と 24 の行を確認する（`getByTestId('slot-23').getByRole('cell')` の nth(4) が発電）
    - expect: コマ 23（11:30）の発電が `1,500`（6/2 午前は晴: 2,500×60%×100% = 1,500）
    - expect: コマ 24（12:00）の発電が `670`（午後は曇: 2,500×60%×45% = 675 を 10Wh 単位に切り捨て）

#### 3.2. TC-UI-010 [UI-04, UI-10] 日付を切り替えるとその日のグラフ・まとめ・更新履歴・明細が表示されること（6/4 曇→雨）

**File:** `tests/e2e/day-switch.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: 初期状態（今日は 6/1）
  2. `getByTestId('day-2026-06-04')`（`06/04（木） 曇→雨 予報`）をクリックする
    - expect: `getByTestId('selected-date')` が `toHaveText('2026-06-04（木）')`
    - expect: `getByTestId('day-2026-06-04')` が `aria-pressed="true"`
    - expect: `getByTestId('now')` は `2026-06-01 00:00` のまま（現在時刻は変わらない）
  3. グラフを確認する
    - expect: グラフ見出し `2026-06-04（木） の電力` が表示される
    - expect: `chart-supply` の `line.now` が 0 個（今日以外）
    - expect: `chart-supply` に実績の実線（`path.line.s1` / `path.line.s2` で `dashed` なし）が無く、破線（`path.dashed.s1` / `path.dashed.s2`）のみ（各 48 点）
  4. まとめ（`getByTestId('summary')`）を確認する
    - expect: `sum-load`・`sum-pv`・`sum-import`・`sum-export` が `0 Wh`、`sum-battery` が `0 / 0 Wh`、`sum-cost` が `0 円`、`sum-error` が `-`（実行済みコマなし）
  5. 更新履歴を確認する
    - expect: `page.locator('[data-testid^="replan-"]')` が 0 件（更新履歴は 0 件。計画は当日のみ: PLN-01）
    - expect: `getByTestId('replans')` が `この日の計画はまだありません` を表示
  6. 明細を確認する
    - expect: `page.locator('[data-testid^="slot-"]')` が 48 行
    - expect: `getByTestId('slot-16').getByRole('cell').nth(4)` が `450`（曇 2,500×40%×45% = 450）
    - expect: `getByTestId('slot-24').getByRole('cell').nth(4)` が `220`（雨 2,500×60%×15% = 225 を 10Wh 単位に切り捨て）
    - expect: 全行の区分（nth(1)）が `予測`（計画なし。UI-10）
  7. 見込み電気代を確認する。`request.get('/api/days/2026-06-04')` と `request.get('/api/days/2026-06-01')` の `summary.projectedCostYen` を読む
    - expect: 6/4 の `projectedCostYen` が null（SUM-08: 翌日以降は null）
    - expect: `getByTestId('projected-cost')` は「今日の」見込み電気代（UI-03）なので、日付を切り替えても 6/1 の `projectedCostYen` と一致したまま
    - **未確定（人の判定待ち、`reports/findings/discrepancies.md` の E1）:** ケースの期待「見込み電気代は値なしの表示」に当たる、選択した日の見込み電気代を出す要素が画面にない（「この日のまとめ」に見込みの項目がなく、カードは今日の値）。この部分は画面では検証できていない。E1 の判定で、選択日の見込みを表示することになった場合は、その要素が `-` であることを期待値に加える

#### 3.3. TC-UI-022 [UI-11] 今日を表示中に日付が変わると新しい今日に切り替わること

**File:** `tests/e2e/day-switch.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:47}` で呼び（6/1 の 23:30）、`page.reload()` する
    - expect: `getByTestId('now')` が `toHaveText('2026-06-01 23:30')`
    - expect: `getByTestId('selected-date')` が `2026-06-01（月）` を含む（今日を表示中）
    - expect: `getByTestId('day-2026-06-01')` が `aria-pressed="true"` で `今日` を含む
  2. `getByTestId('advance-1')` をクリックする
    - expect: `getByTestId('now')` が `toHaveText('2026-06-02 00:00')`（日付 2026-06-02、時刻 00:00）
    - expect: `getByTestId('selected-date')` が `toHaveText('2026-06-02（火）')`（表示中の日付も切り替わる）
    - expect: `getByTestId('day-2026-06-02')` が `aria-pressed="true"` で `今日` を含み、`day-2026-06-01` は `済`

#### 3.4. TC-UI-023 [UI-11] 今日以外を表示中に日付が変わっても表示中の日付が変わらないこと

**File:** `tests/e2e/day-switch.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:47}` で呼び、`page.reload()` して `now` が `2026-06-01 23:30` であることを待つ
    - expect: 今日は 6/1
  2. `getByTestId('day-2026-06-03')` をクリックする
    - expect: `getByTestId('selected-date')` が `toHaveText('2026-06-03（水）')`
  3. `getByTestId('advance-1')` をクリックする
    - expect: `getByTestId('now')` が `toHaveText('2026-06-02 00:00')`
    - expect: `getByTestId('day-2026-06-02')` が `今日` を含む（画面が更新済みであることの待ち合わせ）
    - expect: `getByTestId('selected-date')` が `toHaveText('2026-06-03（水）')` のまま（6/2 に切り替わらない）
    - expect: `getByTestId('day-2026-06-03')` が `aria-pressed="true"` のまま

#### 3.5. TC-UI-027 [UI-04, EXE-06] 終了状態で画面を開くと最後の日が表示されること

**File:** `tests/e2e/day-switch.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:336}` で呼び（応答 ok を確認）、`page.reload()` する（終了状態）
    - expect: `getByTestId('now')` が `toHaveText('データの終わり')`（再読み込み完了の待ち合わせ）
  2. `request.get('/api/days/2026-06-07')` を取得する
    - expect: 応答が 200。`slots` が 48 件で、すべて `status` が `ACTUAL`、`slots[0].actual` と `slots[47].actual` が null でない
  3. 表示中の日付を確認する
    - expect: `getByTestId('selected-date')` が `toHaveText('2026-06-07（日）')`（データの最後の日。終了状態には今日がない: UI-04 の 3 文目）
    - expect: `getByTestId('day-2026-06-07')` が `aria-pressed="true"`
    - expect: `getByRole('heading',{name:/2026-06-07（日）/})`（グラフ見出し `2026-06-07（日） の電力`）が表示される
  4. 明細を確認する
    - expect: `page.locator('[data-testid^="slot-"]')` が 48 行
    - expect: 全 48 行の区分（`getByRole('cell').nth(1)`）が `実績`（`計画`・`予測` の行がない）
  5. コマ 0 の行（`getByTestId('slot-0').getByRole('cell')`）を API の `slots[0].actual` と比べる（消費 nth(3)=`loadWh`、発電 nth(4)=`pvWh`、充電 nth(6)=`chargeWh`、放電 nth(7)=`dischargeWh`、買電 nth(8)=`importWh`、売電 nth(9)=`exportWh`、残量 nth(10)=`socEndWh`。桁区切り `,` を除いて数値比較）
    - expect: 7 つのセルがすべて `actual` の値と一致する
  6. コマ 47 の行を `slots[47].actual` と同じ列対応で比べる
    - expect: 7 つのセルがすべて `actual` の値と一致する
  - 検証に入れないもの: 「今日の〜」の各欄の内容（質問票 Q26）。
  - 注意: 日付タブを数えるときは `[data-testid^="day-2026-"]` に限定する（コンテナの testid が `day-tabs` で、`day-` 始まりだと nav を含む）。

### 4. グラフ（tests/e2e/charts.spec.ts）

**Seed:** `tests/e2e/seed.spec.ts`

#### 4.1. TC-UI-011 [UI-05] 消費と発電のグラフで実績が実線、予測が破線で描かれること

**File:** `tests/e2e/charts.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ。`getByTestId('advance-6')` を 4 回押し、各回 `now` が 03:00 / 06:00 / 09:00 / 12:00 になるのを待つ（`{advanceSlots:24}` の reset でも同じ状態）
    - expect: `getByTestId('now')` が `2026-06-01 12:00`（コマ 0〜23 が実行済み）
  2. `chart-supply` の `path` を `evaluate` で取得する（`class`、`getComputedStyle(p).strokeDasharray`、`d` の `M`/`L` の座標列）
    - expect: 消費の実績 `path.line.s1`: `stroke-dasharray` が `none`、点数 24、x が 51.0（コマ 0 の中心）〜 371.0（コマ 23 の中心）
    - expect: 発電の実績 `path.line.s2`（`dashed` なし）: `none`、点数 24、x が 51.0〜371.0
    - expect: 消費の予測 `path.line.dashed.s1`: `stroke-dasharray` が `5px, 4px`、点数 25（先頭は x=371.0 の最後の実績点、残り 24 点がコマ 24〜47、最後の x が 705.0）
    - expect: 発電の予測 `path.line.dashed.s2`（`thin` なし）: `5px, 4px`、点数 25、x が 371.0〜705.0
    - expect: 実線の x 範囲がコマ 0〜23、破線（先頭を除く）の x 範囲がコマ 24〜47 に対応（x = 44+(i+0.5)×668/48）
    - expect: コマ 24 以降に実線の点がなく、コマ 0〜23 に破線（予測）の点がない（当初予測の細破線を除く）

#### 4.2. TC-UI-012 [UI-05] 実行済みの範囲にだけ発電の当初予測が重ねて描かれること

**File:** `tests/e2e/charts.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:24}` で呼び、`page.reload()` して `now` が `2026-06-01 12:00` であることを待つ（「3 時間進める」を 4 回押した状態と同じ）
    - expect: コマ 0〜23 が実行済み
  2. `chart-supply` の `path.line.dashed.thin.s2`（発電の当初予測、`stroke-dasharray: 2px, 3px`、線幅 1.2px）を取得し、`d` の点を数える
    - expect: 当初予測の `path` がちょうど 1 本存在する
    - expect: 点数が 24、先頭 x=51.0（コマ 0）、最後 x≈371.0（コマ 23）
    - expect: x が 371.0 を超える点がない（コマ 24 以降に当初予測の線はない）
  3. 補足: 同じ svg の他の `path` を確認する
    - expect: `dashed` かつ `thin` を併せ持つ `path` は上の 1 本のみ（予測の太い破線 `5px, 4px` と区別できる）

#### 4.3. TC-UI-013 [UI-06] 買電が上向き、売電が下向きの棒で描かれ、計画は淡く表示されること

**File:** `tests/e2e/charts.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: 初期状態
  2. `getByTestId('mode-select').selectOption('STANDBY')` を選び `getByTestId('settings-save')` をクリックする
    - expect: `getByTestId('notice')` が `設定を保存し、計画を更新しました` を含む
  3. `getByTestId('advance-6')` を 4 回押し、毎回 `now` が 03:00 / 06:00 / 09:00 / 12:00 になるのを待つ
    - expect: `getByTestId('now')` が `2026-06-01 12:00`
  4. `request.get('/api/days/2026-06-01')` を取得する。`slots[i].actual.importWh` / `exportWh`（i=0〜23）、`slots[24].plan.exportWh` を読む
    - expect: コマ 24 の `plan.exportWh` が 1300（待機モード: 予測発電 1,500 − 消費 200）
  5. `chart-grid` の `rect`（全 48 個、DOM 順がコマ番号）と `line.axis` の y1（ゼロ線 y）を `evaluate` で取得する。`getComputedStyle(rect).opacity` も読む
    - expect: `rect` が 48 個ある
  6. コマ 0〜23 について API の実績を使って判定する
    - expect: `importWh > 0` のコマの `rect` はクラスが `bar s3`（`planned` なし）で、`y + height` が axis の y に一致し `y < axisY`（上向き）
    - expect: `exportWh > 0` のコマの `rect` はクラスが `bar s4`（`planned` なし）で、`y` が axis の y に一致し `y + height > axisY`（下向き）
    - expect: 実績の `rect` の opacity が 1
  7. コマ 24 以降（計画）の `rect` を確認する（特にコマ 24: 計画売電 1300）
    - expect: コマ 24 の `rect` のクラスが `bar s4 planned`で、`y` が axis の y に一致し `y + height > axisY`（下向き）
    - expect: コマ 24 の `rect` の opacity（0.4）が、実績の `rect`（コマ 23 など、opacity 1）より小さい（淡い）
    - expect: コマ 24〜47 の `rect` がすべて `planned` クラスで opacity が実績より小さい

#### 4.4. TC-UI-014 [UI-07, SET-03] 残量のグラフで実績が実線、計画が破線で描かれ、停電時用の残量の基準線があること

**File:** `tests/e2e/charts.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:24}` で呼び、`page.reload()` して `now` が `2026-06-01 12:00` であることを待つ
    - expect: コマ 0〜23 が実行済み
  2. `chart-soc` の `path` を取得する
    - expect: 実績 `path.line.s5`（`dashed` なし）: `stroke-dasharray` が `none`、点数 24（x が 51.0〜371.0 = コマ 0〜23）
    - expect: 計画 `path.line.dashed.s5`: `stroke-dasharray` が `5px, 4px`、点数 25（先頭は最後の実績点 x=371.0、残り 24 点がコマ 24〜47、最後 x=705.0）
  3. `chart-soc` の `line.reference`（基準線）と `line.axis`（0%）、100% の grid 線の y を取得する（axis y=120、100% の y=10）
    - expect: 基準線が 1 本あり、y1=y2 が `120 − 20/100 × (120 − 10) = 98`（20% = 2000 Wh の位置）
    - expect: svg 内に `text` `停電時用 20%` が表示される
    - expect: 基準線は x が 44〜712 の全幅

#### 4.5. TC-UI-015 [UI-07, UI-09] 停電時用の残量を変えると基準線が動くこと

**File:** `tests/e2e/charts.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ。`chart-soc` の `line.reference` の y1 を控える
    - expect: 初期は y=98（20%）、確保量は `停電時用 2,000 Wh`
  2. `getByTestId('reserve-input').fill('40')` して `getByTestId('settings-save')` をクリックする
    - expect: `getByTestId('notice')` が `設定を保存し、計画を更新しました` を含む
  3. `line.reference` の位置と確保量表示を確認する
    - expect: `line.reference` の y1=y2 が `120 − 40/100 × 110 = 76`（40% = 4000 Wh の位置。`toHaveAttribute('y1','76')`）で、20% の位置（98）より上
    - expect: svg 内の `text` が `停電時用 40%`
    - expect: `getByTestId('soc-detail')` が `/停電時用 4,?000 Wh を確保/` に一致（確保量 4000 Wh）

#### 4.6. TC-UI-016 [UI-08] 今日のグラフに現在位置が示され、ほかの日には示されないこと

**File:** `tests/e2e/charts.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ。`getByTestId('advance-6')` を 1 回クリックする
    - expect: `getByTestId('now')` が `toHaveText('2026-06-01 03:00')`（コマ 6）
  2. 今日（6/1、表示中）のグラフで 3 つの svg（`chart-supply`・`chart-grid`・`chart-soc`）の `line.now` と `text` `現在` を確認する
    - expect: 各 svg に `line.now` がちょうど 1 本あり、x1=x2 が `44 + 6 × 668/48 = 127.5`（コマ 6 の開始位置。`3時` の目盛りの x と同じ）
    - expect: 各 svg に `現在` の `text` が表示される
  3. `getByTestId('day-2026-06-02')` をクリックする
    - expect: `getByTestId('selected-date')` が `toHaveText('2026-06-02（火）')`
  4. 6/2 のグラフを確認する
    - expect: 3 つの svg のどれにも `line.now` が 0 本（`toHaveCount(0)`）
    - expect: `現在` の `text` も 0 個

#### 4.7. TC-UI-017 [UI-08] グラフにポインタを置くとそのコマの値が表示されること（コマ 16）

**File:** `tests/e2e/charts.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ。`page.locator('#tooltip')` が非表示であることを確認する
    - expect: ポインタを置く前は `#tooltip` が `toBeHidden()`、`chart-supply` の `line.cursor` が `visibility="hidden"`
  2. `const svg = getByTestId('chart-supply'); const box = await svg.boundingBox();` で描画サイズを取得し、コマ 16 の中心の座標を求める: `x = (44 + 16.5 * 668/48) * box.width / 720`（viewBox 上 273.625）、`y = 92 * box.height / 200`。`svg.hover({position:{x, y}})` を実行する
    - expect: `line.cursor` が `visibility="visible"` になり、x1=x2 が 273.625（コマ 16 の中心）
    - expect: `page.locator('#tooltip')` が表示される
  3. ツールチップの内容を確認する（行は `#tooltip div` に `span`=項目名、`b`=値）
    - expect: 見出し `#tooltip strong` が `08:00` を含む（時刻 08:00）
    - expect: 消費の行の `b` が `200 Wh`（平日 8:00 は 200 Wh: 仕様 3 章）
    - expect: 発電の行の `b` が `1,000 Wh`（2,500 × 40% = 1,000: 仕様 3 章の晴天係数）
  4. ポインタをグラフ外（例 `page.mouse.move(5, 5)`）へ動かす
    - expect: `#tooltip` が `toBeHidden()` に戻る

### 5. 設定（tests/e2e/settings.spec.ts）

**Seed:** `tests/e2e/seed.spec.ts`

#### 5.1. TC-UI-018 [UI-09, SET-05] 設定を変更して保存でき、成功が通知されること

**File:** `tests/e2e/settings.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: 初期状態（最適化・20）。`getByTestId('mode-select')` の値が `OPTIMIZED`、`reserve-input` が `20`
  2. `getByTestId('mode-select').selectOption('SELF_CONSUMPTION')`（自家消費（余剰を貯めて使う））を選び、`getByTestId('reserve-input').fill('30')` して `getByTestId('settings-save')` をクリックする
    - expect: `getByTestId('notice')` に成功メッセージ `設定を保存し、計画を更新しました` が表示される（`data-kind="info"`。エラーコードを含まない）
    - expect: `getByTestId('soc-detail')` が `/停電時用 3,?000 Wh を確保/` に一致（確保量 3000 Wh = 10000×30%）
  3. `page.reload()` する
    - expect: `getByTestId('mode-select')` が `toHaveValue('SELF_CONSUMPTION')`
    - expect: `getByTestId('reserve-input')` が `toHaveValue('30')`
    - expect: `getByTestId('soc-detail')` が `/停電時用 3,?000 Wh を確保/` に一致（設定が保持されている）

#### 5.2. TC-UI-019 [UI-09, SET-02, API-01] 保存がエラーのときコードとメッセージが通知されること（停電時用の残量 51）

**File:** `tests/e2e/settings.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: 初期状態。`soc-detail` が `停電時用 2,000 Wh` を含む
  2. `getByTestId('reserve-input').fill('51')` して `getByTestId('settings-save')` をクリックする。入力欄は `min=0 max=50` だがフォームが novalidate のため 51 を指定して保存要求を送れることを実際に確認済み（`PUT /api/settings` の本文は `{"mode":"OPTIMIZED","reservePercent":51}`）。そのため `page.route` による差し替えは不要
    - expect: `getByTestId('notice')` が `INVALID_RESERVE` を含む（`data-kind="error"`、`[INVALID_RESERVE] ` の後にメッセージ文が続く形式）
    - expect: 通知欄のメッセージ部分が空でない（`/INVALID_RESERVE\].+/`。仕様 SET-02 に沿う内容: 0〜50 の整数であること）
    - expect: `getByTestId('soc-detail')` が `/停電時用 2,?000 Wh を確保/` に一致（確保量は 2000 Wh のまま）
    - expect: `getByRole('status')` の通知欄に成功メッセージ `設定を保存し、計画を更新しました` が出ていない
  3. （代替手順。入力欄で 51 を送れない場合のみ使う）保存前に `page.route('**/api/settings', route => route.fulfill({status:400, contentType:'application/json', body: JSON.stringify({error:{code:'INVALID_RESERVE', message:'停電時用の残量は 0〜50 の整数で指定してください'}})}))` を設定し、停電時用の残量に有効な値（例 30）を入れて保存する
    - expect: `getByTestId('notice')` が `INVALID_RESERVE` と差し替えた message の文言を含む
    - expect: 確保量の表示は `2,000 Wh` のまま

#### 5.3. TC-UI-026 [UI-09, SET-05] 設定の入力を変えただけでは、保存を押すまで変更が要求されないこと

**File:** `tests/e2e/settings.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ。その後 `page.on('request', ...)` で、画面からの `PUT /api/settings` を記録し始める
    - expect: `getByTestId('mode-select')` が `toHaveValue('OPTIMIZED')`、`getByTestId('reserve-input')` が `toHaveValue('20')`
  2. `getByTestId('mode-select').selectOption('STANDBY')` を選び、`getByTestId('reserve-input').fill('40')` する。保存は押さない
    - expect: `mode-select` が `toHaveValue('STANDBY')`、`reserve-input` が `toHaveValue('40')`（入力は画面上では変わっている）
  3. `request.get('/api/status')` を取得する
    - expect: `settings.mode` が `OPTIMIZED`、`settings.reservePercent` が 20、`reserveWh` が 2000（設定は変わらない）
  4. 画面の状態を確認する
    - expect: 記録した `PUT /api/settings` が 0 件（画面から変更は要求されていない）
    - expect: `getByTestId('notice')` が `toHaveText('')`（通知欄に結果は表示されない）
    - expect: `getByTestId('soc-detail')` が `/停電時用 2,?000 Wh を確保/` に一致（確保量は 2000 Wh のまま）
  - 注意: 「送られていないこと」は待ちでは証明できないので、PUT の件数と、手順 3 の API の応答（設定が変わっていないこと）の両方で確かめる。固定時間の待ちは入れない。

#### 5.4. TC-UI-028 [UI-09, PLN-03, SET-05] 何も変えずに保存すると、両方の項目が送られ、成功が通知され、再計画されないこと

**File:** `tests/e2e/settings.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: `mode-select` が `OPTIMIZED`、`reserve-input` が `20`
  2. `request.get('/api/days/2026-06-01')` を取得し、`replans` を控える
    - expect: `replans` が 1 件で `reason` が `DAILY`（PLN-01: 1 日の計画）。`SETTINGS` はない
  3. `page.on('request', ...)` で `PUT /api/settings` を記録し、`page.waitForResponse`（URL が `/api/settings`、メソッドが PUT）をクリックより前に用意してから、入力欄を変えずに `getByTestId('settings-save')` をクリックする
    - expect: 応答ステータスが 200（`INVALID_REQUEST` の 400 にならない）
    - expect: 要求本文（JSON）が `{mode:'OPTIMIZED', reservePercent:20}`（両方の項目を持つ。UI-09「両方を指定して」）
  4. 通知欄を確認する
    - expect: `getByTestId('notice')` が `data-kind="info"` で、成功の文言 `設定を保存し、計画を更新しました` を表示（5.1 と同じ文言）
    - expect: `getByTestId('notice')` が `not.toHaveText(/\[[A-Z_]+\]/)`（エラーコードを含まない）
    - expect: 記録した `PUT /api/settings` がちょうど 1 件
  5. `request.get('/api/days/2026-06-01')` を再取得し、画面の更新履歴を確認する
    - expect: `replans` が手順 2 と同じ（`reason` が `SETTINGS` の項目が加わらない。どの値も変わらないので PLN-03 により再計画しない）
    - expect: `page.locator('[data-testid^="replan-"]')` が 1 件のまま
  6. 確保量の表示を確認する
    - expect: `getByTestId('soc-detail')` が `/停電時用 2,?000 Wh を確保/` に一致

#### 5.5. TC-UI-029 [UI-09, SET-05] 停電時用の残量の欄を空にして保存すると、運転モードだけが変更されること

**File:** `tests/e2e/settings.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: `mode-select` が `OPTIMIZED`、`reserve-input` が `20`
  2. `getByTestId('mode-select').selectOption('STANDBY')` を選び、`getByTestId('reserve-input').fill('')` で欄を空にする
    - expect: `reserve-input` が `toHaveValue('')`
  3. `page.waitForResponse`（URL が `/api/settings`、メソッドが PUT）をクリックより前に用意してから、`getByTestId('settings-save')` をクリックする
    - expect: 応答ステータスが 200
    - expect: 要求本文（JSON）の `mode` が `STANDBY`
    - expect: 要求本文が `reservePercent` を指定していない（項目がないか `null`。`body.reservePercent ?? null` が `null`。空文字・0 などの値ではない。SET-05 は省略と null のどちらも指定なしとして扱う）。実画面の本文は `{"mode":"STANDBY","reservePercent":null}`
  4. 通知欄を確認する
    - expect: `getByTestId('notice')` が `data-kind="info"` で `設定を保存し、計画を更新しました` を表示（エラーコードなし）
  5. `request.get('/api/status')` を取得する
    - expect: `settings.mode` が `STANDBY`、`settings.reservePercent` が 20、`reserveWh` が 2000（指定しなかった項目は変わらない）
  6. 確保量の表示を確認する
    - expect: `getByTestId('soc-detail')` が `/停電時用 2,?000 Wh を確保/` に一致
  - 検証に入れないもの: 保存後の `reserve-input` の値（実画面では 20 に戻る。仕様に定めがない。`reports/findings/discrepancies.md` の E8）。

### 6. 明細（tests/e2e/slot-table.spec.ts）

**Seed:** `tests/e2e/seed.spec.ts`

#### 6.1. TC-UI-020 [UI-10, API-08] 明細の表が 48 行で、実行済みは実績、未実行は計画を表示すること

**File:** `tests/e2e/slot-table.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: 初期状態
  2. `getByTestId('mode-select').selectOption('STANDBY')` を選び `getByTestId('settings-save')` をクリックする
    - expect: `getByTestId('notice')` が `設定を保存し、計画を更新しました` を含む
  3. `getByTestId('advance-1')` をクリックする
    - expect: `getByTestId('now')` が `toHaveText('2026-06-01 00:30')`
  4. `request.get('/api/days/2026-06-01')` を取得し、`slots[0].actual`、`slots[1].plan`、`slots[23].plan` を読む
    - expect: `slots[0].status` が `ACTUAL`、`slots[1].status` が `PLANNED`
    - expect: `slots[1].plan.importWh` が 150、`slots[23].plan.exportWh` が 1300（待機モード: 予測どおり）
  5. `page.locator('[data-testid^="slot-"]')` の行数と、`getByTestId('slots')` の時刻列を確認する
    - expect: 行数が 48、時刻が `00:00`、`00:30`、… `23:30` の順
    - expect: `getByTestId('slot-0')` の 区分セル（nth(1)）が `実績`、`getByTestId('slot-1')` 以降（nth(1)）が `計画`
  6. コマ 0 の行（`getByTestId('slot-0').getByRole('cell')`）を API の `slots[0].actual` と比べる（消費 nth(3)=`loadWh`、発電 nth(4)=`pvWh`、充電 nth(6)=`chargeWh`、放電 nth(7)=`dischargeWh`、買電 nth(8)=`importWh`、売電 nth(9)=`exportWh`、残量 nth(10)=`socEndWh`）
    - expect: 各セルが API の実績の値と一致（桁区切り `,` を除いて数値比較。0 は `0`）
  7. コマ 1 の行を API の `slots[1].plan` と、コマ 23 の行を `slots[23].plan` と比べる（同じ列対応。消費は `loadWh`、発電は `pvWh`）
    - expect: コマ 1 の買電（nth(8)）が `150`、コマ 23 の売電（nth(9)）が `1,300`（桁区切り任意）
    - expect: その他の列も API の `plan` の値と一致し、実績ではなく計画の値が表示されている

#### 6.2. TC-UI-021 [UI-10, PLN-01] 計画のない日の明細は予測の値を表示すること（6/6 土、晴→晴）

**File:** `tests/e2e/slot-table.spec.ts`

**Steps:**
  1. `POST /api/admin/reset` を `{advanceSlots:0}` で呼び、`page.reload()` して `now` が `2026-06-01 00:00` であることを待つ
    - expect: 初期状態（今日は 6/1）
  2. `getByTestId('day-2026-06-06')`（`06/06（土） 晴→晴 予報`）をクリックする
    - expect: `getByTestId('selected-date')` が `toHaveText('2026-06-06（土）')`
    - expect: `page.locator('[data-testid^="slot-"]')` が 48 行
  3. `getByTestId('slot-12').getByRole('cell')` を確認する
    - expect: 消費（nth(3)）が `150`（休日の 0:00〜7:00 は 150 Wh。平日の 6:00 は 400 なので休日扱いの確認になる）
    - expect: 区分（nth(1)）が `予測`、充電〜残量の列は値なしの `-`
  4. `getByTestId('slot-20').getByRole('cell')` を確認する
    - expect: 消費（nth(3)）が `450`（休日の 9:00〜17:00）、区分が `予測`
  5. `getByTestId('slot-16').getByRole('cell')` を確認する
    - expect: 発電（nth(4)）が `1,000`（2,500 × 40% × 100% = 1,000）、区分が `予測`
