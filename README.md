# poc-agent-testing

AI Agent によるテスト工程の効率化を示すためのデモ用リポジトリ。
題材は、太陽光発電と蓄電池を持つ家庭向けのエネルギーダッシュボード
（家庭・設備・料金・気象はすべて架空）。

- [機能仕様書](docs/spec.md): テスト設計の入力となる要件 88 件。EARS 形式で記述し、`npm run ears` で型への適合を検査する
- [API の定義](docs/openapi.json): 応答の項目名と型（OpenAPI 3.1）
- [デモ計画](docs/demo-plan.md): 工程ごとのエージェントの使い方、計測、統制、台本

![ダッシュボード](docs/images/dashboard.png)

## できること

- 天気予報から太陽光の発電量を予測する
- 予測と時間帯別の料金から、電気代が最小になる蓄電池の充放電計画を立てる（動的計画法）
- 30 分ごとに計画に沿って蓄電池を制御し、発電量が予測から外れたら計画を立て直す
- 実績・予測・計画・電気代・自給率をダッシュボードに表示する

時刻は仮想で、画面のボタンか API で進める。実績データは毎回同じ値になる。

## 起動

```bash
npm install
```

```bash
npm start
```

http://localhost:3000 を開く。起動時は 2026-06-03 の 13:00 まで進んだ状態になる
（`START_SLOTS=0` で最初から、`PORT` でポート変更）。

## 静的サイト版（GitHub Pages）

サーバを使わず、ブラウザの中で予測・最適化・制御を動かす版を作れる。

```bash
npm run build:static
```

`dist/` に出力される。状態はページを開いている間だけ保持され、再読み込みすると
2026-06-03 13:00 に戻る。閲覧者ごとに状態が独立するので、同時に操作しても干渉しない。

`.github/workflows/pages.yml` が、プッシュのたびに GitHub Pages へ公開する。
初回だけ、リポジトリの Settings → Pages → Build and deployment の Source を
「GitHub Actions」に設定する。

## 確認

```bash
npm run typecheck
```

```bash
npm test
```

`tests/smoke.test.ts` は動作確認用の 3 件のみ。網羅的なテストは、デモの中で
エージェントが設計・生成する対象なので意図的に書いていない。

## 構成

| パス | 内容 |
|---|---|
| `src/domain/config.ts` | 設備の仕様、料金表、晴天係数、標準負荷パターン |
| `src/domain/forecast.ts` | 発電量・消費量の予測と補正 |
| `src/domain/optimizer.ts` | 充放電計画の最適化 |
| `src/domain/control.ts` | コマごとの制御と電力の流れ |
| `src/domain/home.ts` | 時刻の進行、再計画、設定（状態を持つ本体） |
| `src/domain/summary.ts` | 日ごとの集計 |
| `src/domain/scenario.ts` | デモ用の実績データ（シミュレータ） |
| `src/server/app.ts` | HTTP API（Hono） |
| `src/browser/main.ts` | 静的サイト版の入口（ブラウザ内で API を動かす） |
| `public/` | 画面（ビルド不要の HTML / JS、グラフは SVG） |
