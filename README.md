# poc-agent-testing

AI Agent によるテスト工程の効率化を示すためのデモ用リポジトリ。
題材は仮想の板取引システム（銘柄・口座はすべて架空）。

- [機能仕様書](docs/spec.md): テスト設計の入力となる要件 71 件
- [デモ計画](docs/demo-plan.md): 工程ごとのエージェントの使い方、計測、統制、台本

## 起動

```bash
npm install
```

```bash
npm start
```

http://localhost:3000 を開く。起動時にマーケットメイカーの注文でデモ用の板が作られる
（`SEED=false` で空の板、`PORT` でポート変更）。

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
| `src/domain/exchange.ts` | 注文受付・対当・拘束・訂正・取消（メモリ上で完結） |
| `src/server/app.ts` | HTTP API（Hono） |
| `public/` | 画面（ビルド不要の HTML / JS） |
| `tests/` | smoke テスト |
| `docs/` | 仕様書とデモ計画 |
