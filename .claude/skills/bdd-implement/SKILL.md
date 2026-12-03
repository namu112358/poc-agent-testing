---
name: bdd-implement
description: 受け入れシナリオ（tests/acceptance/*.feature）を実行できるように、ステップ定義を playwright-bdd で実装する。シナリオが書かれた後、または語彙表にステップが追加された後に使う。
---

# ステップ定義の実装

`tests/acceptance/*.feature` のシナリオを、`tests/acceptance/steps/*.ts` のステップ定義で実行できるようにする。

## 守ること

- **シナリオと語彙表は変更できない。** `.feature` の文と期待値、`vocabulary.md` は
  人がレビューして決めたものである。テストを通すために書き換えない（書き込めない設定になっている）。
- **語彙表の 1 つの型に、ステップ定義を 1 つ。** 似た定義を重複させない。語彙表にない
  ステップがシナリオにあれば、実装せず報告する。
- `src/` と `public/` は読めない。画面の構造は、ブラウザで実際に見て確かめる
  （`playwright-test-planner` サブエージェントか、ブラウザ操作のツールを使う）。
- 「前提」は API（`request` フィクスチャ）で準備し、「もし」「ならば」は画面で行う。
- 固定時間の待ち（`waitForTimeout`）は使わない。表示内容に対する `expect` で待つ。
- ロケータは `getByTestId` と `getByRole` を優先する。

## 作り方

- `import { createBdd } from 'playwright-bdd'` の `Given` `When` `Then` を使う。
  語彙表の `{文字列}` は `{string}`、`{整数}` は `{int}` にする。
- 語彙表の言葉と画面の表示の対応（運転モードの名前、更新履歴の理由、明細の列の位置など）は、
  ステップ定義の中の対応表にまとめる。画面の文言が変わったときに直す場所を 1 か所にするため。
- ファイルは役割ごとに分ける: `setup.steps.ts`（前提）、`actions.steps.ts`（もし）、`assertions.steps.ts`（ならば）。
- API の使い方は `docs/spec.md` の 11 章を見る。時刻の文字列からコマ数への変換が必要になる
  （データの先頭は 2026-06-01 00:00、1 コマは 30 分）。

## 手順

1. `tests/acceptance/*.feature` と `tests/acceptance/steps/vocabulary.md` を読み、必要なステップを洗い出す。
2. 画面を見て、各ステップに必要な要素を確かめる。
3. ステップ定義を書く。
4. `npx bddgen` と `npx playwright test --project=bdd --trace off` を実行する。
   失敗したら、まずステップ定義の誤りを疑う。期待値は仕様書（`docs/spec.md`）で検算する。
   - ステップ定義の誤り → 直す。
   - 仕様どおりの期待値なのに画面の挙動が違う → 何も変えず、`reports/findings/discrepancies.md` の
     「受け入れシナリオでの指摘」に記録する。そのシナリオは失敗のままでよい。
   - シナリオの期待値が仕様と合っていない → 同じ節に記録する。シナリオは人が直す。
5. `npm run typecheck` を通す。
6. 最後に、実装したステップ定義の数、成功・失敗したシナリオ数、記録した指摘を 10 行以内で報告する。
