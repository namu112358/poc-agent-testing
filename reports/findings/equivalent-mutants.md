# 同値・仕様の範囲外と判断したミュータント

`reports/survivors.md` の 58 件のうち、テストを足さなかった 21 件（同値 8、仕様の範囲外 13）。人の確認をお願いします。
`src/` は読んでいないため、理由は「一覧に載っている行」「公開されている型（`api/`）」「既存テストの結果」からの推定である。推定の根拠を各行に書いた。

## 同値（外から見える挙動が変わらない）: 8 件

| 場所 | 変異 | 理由 |
|---|---|---|
| src/domain/control.ts:24 | `surplus > 0` → `surplus >= 0` | 違いが出るのは余剰がちょうど 0 のときだけ。充電側に入っても充電量は「余剰 0 を 100 Wh 単位に切り捨てた 0」、放電側でも放電量は「不足 0」で、どちらも充放電 0（CTL-03・04）。違いは放電量が `-0` か `0` かだけで、数値としても JSON としても同じ（`reports/discrepancies.md` の備考）。 |
| src/domain/home.ts:46 | `private days = []` → `["Stryker was here"]` | フィールドの初期値。コンストラクタ（初期化）でデータの日数分に作り直されると見られ、既存のテスト（TC-API-012 の日の一覧 7 件など）が変異後も成功している。初期値のまま外に出る経路がない。 |
| src/domain/home.ts:50 | `private settings = { ...DEFAULT_SETTINGS }` → `{}` | 同上。生成直後の設定が初期値であることは TC-SET-019（生成直後に `OPTIMIZED`・20 を確認）などで検証済みで、それでも生存している。初期化の処理が上書きしており、このフィールド初期値は結果に影響しない。 |
| src/domain/home.ts:65 | `plan: Array(48).fill(null)` → `Array()` | 計画のないコマの `plan` が `null` で返ることは TC-PLN-002（翌々日の 48 コマすべて `toBeNull()`）で検証済みで、それでも生存している。明細を作るときに「なければ `null`」に直していると見られ、配列の長さは外から見えない。 |
| src/domain/home.ts:222 | `forecast < 1000` → `forecast <= 1000` | 違いが出るのは当初予測の累積がちょうど 1,000 Wh のときだけ。予測は天気予報と晴天係数の表から決まり（FCT-03）、累積は晴 70・320・740・1310…、曇 30・140・330・580・900・1290…、雨 …900・1090… で、1000 ちょうどにならない（午後の区分に入る前にどの天気でも 1000 を超える）。到達しない境界。`reports/discrepancies.md` の D2 と同じ事情で、判定を関数として公開すれば境界のテストを書ける。 |
| src/domain/optimizer.ts:87 | `k > 0 ? k * 100 : 0` → `k >= 0 ? …` | 違いが出るのは `k = 0` のときだけで、`0 * 100 = 0`。結果は同じ。 |
| src/domain/optimizer.ts:105 | `idle = { chargeWh: 0, dischargeWh: 0 }` → `{}` | 最適化以外のモードの見込みを作るときに「計画の指示」として渡す値。待機は常に充放電 0（CTL-02）、自家消費は実績（ここでは予測）と残量だけで決まり（CTL-03・04）、計画の指示を使わない。TC-OPT-909・910、TC-PLN-023・024 で見込みの値は検証している。 |
| src/domain/optimizer.ts:121 | `net > 0 ? net * price : net * sellPrice` → `net >= 0 ? …` | 違いが出るのは差引がちょうど 0 のときだけで、どちらの式でもコストは 0（FLW-01、TRF-03）。 |

## 仕様の範囲外（仕様が定めていない挙動）: 13 件

| 場所 | 変異 | 理由 |
|---|---|---|
| src/domain/errors.ts:24 | `this.name = 'EnergyError'` → `""` | 例外オブジェクトの `name`。仕様が定めるのはエラーコードと応答の形（API-01・02）だけ。 |
| src/domain/home.ts:101 | `INVALID_DATE` のメッセージ → `""` | エラーメッセージの文言。API-01 は `message` の項目があることまでしか定めていない（文字列であることは TC-API-001 で検証済み）。 |
| src/domain/home.ts:103 | `UNKNOWN_DATE` のメッセージ → 空 | 同上。 |
| src/domain/home.ts:140 | `INVALID_REQUEST`（設定）のメッセージ → `""` | 同上。 |
| src/domain/home.ts:148 | `INVALID_RESERVE` のメッセージ → 空 | 同上。 |
| src/domain/home.ts:161 | `INVALID_REQUEST`（コマ数）のメッセージ → 空 | 同上。 |
| src/domain/home.ts:164 | `END_OF_DATA` のメッセージ → `""` | 同上。 |
| src/domain/home.ts:139 | `input?.mode` → `input.mode` | 違いが出るのは `updateSettings` に `null`／`undefined` を渡したときだけ。引数の型は `Partial<Settings>` で、型に反する呼び出しの挙動は仕様にない。HTTP では本文が `null` の要求がこれに近いので、API-03 のケースとして TC-API-901・902 を足した（400・`INVALID_REQUEST`）。サーバ側が先に弾いていれば、このミュータントは生存したままになる。 |
| src/domain/home.ts:139 | `input?.reservePercent` → `input.reservePercent` | 同上。 |
| src/domain/home.ts:152 | `changed && this.cursor < this.totalSlots` の後半 → `true` | 違いが出るのは終了状態（現在コマなし）で設定を変えたときだけ。この扱いは質問票 Q6 で回答待ち（設定だけ変えるのか、エラーにするのか）。回答後にケースを足す。 |
| src/domain/home.ts:152 | `this.cursor < this.totalSlots` → `<=` | 同上。 |
| src/domain/optimizer.ts:56 | `th < bestThroughput` → `th <= bestThroughput`（充電側） | 違いが出るのは、コストの合計も充放電の総量も同じ計画が複数あるときだけ。どれを選ぶかは質問票 Q3 で回答待ち（OPT-04 は総量が最小であることまでしか定めていない）。 |
| src/domain/optimizer.ts:69 | `th < bestThroughput` → `th <= bestThroughput`（放電側） | 同上。 |

## 分類に迷ったもの（検証不足としてテストを足したが、生存が残るかもしれない）

追加後のミューテーションテストを実行できていないため、次のものは次回の結果で確かめてほしい。生存が残った場合は、ここに書いた理由で同値に近い。

- **optimizer.ts:44 `s < states` → `s <= states`。** 状態の表の範囲を 1 つ超えて計算する変異。範囲外の計算結果が実際の計画に混ざるかどうかは表の持ち方による。
  混ざるとすれば残量 0 を経由する計画なので TC-OPT-905 を足したが、混ざらない作りなら同値。
- **optimizer.ts:33・55・56・68・69・77 の同コスト時の選択（計 16 件）。** OPT-04 の「総量が最小」を TC-OPT-912（総当たりとの一致、300 組）で検証する。
  ただし「何もしない」を先に評価する作りだと、総量の比較が結果を左右する入力はもともと少ない。300 組で 1 つも当たらない変異が残る可能性がある。
- **forecast.ts:16 の条件 → `false`（形式の検査を飛ばす）。** 後段の「実在する日付か」の検査が、形式の違う文字列も結果的に弾く作りなら同値。
  TC-API-903 の 10 種（拡張年、時刻付き、前後の空白など）のどれかで差が出ることを期待している。
