---
name: e2e-implement
description: テスト設計の e2e ケースを、Playwright Test Agents（planner / generator）を使って画面のテスト計画とテストコードにする。E2E テストの計画・作成・追加を依頼されたときに使う。
---

# E2E テストの計画と実装

`docs/test-design/cases.csv` の `level` が `e2e` のケース（`TC-UI-xxx`）を、実際の画面を
操作しながら Playwright のテストにする。作業は「計画」と「実装」の 2 段階で、指示で
どちらを行うかが与えられる。指定がなければ両方を順に行う。

## 前提

- アプリは `http://localhost:<ポート>` で動いている（ポートは `playwright.config.ts` の `baseURL`）。
- サーバは仮想時刻と蓄電池の残量を 1 つだけ持つ。テストは直列に実行され、各テストは
  `tests/e2e/seed.spec.ts` と同じ `beforeEach`（`POST /api/admin/reset` で 2026-06-03 13:00 に戻す）から始める。
- 画面は操作したときだけ更新される。固定時間の待ち（`waitForTimeout`）は使わず、
  表示内容に対する `expect(...).toHaveText(...)` などで待つ。
- 要素には `data-testid` が付いている。ロケータは `getByTestId` か `getByRole` を優先する。
- `src/` と `public/` は読めない。画面はブラウザで実際に見て確かめる。期待値は
  `docs/spec.md` とテスト設計から導く。

## 計画

1. `docs/spec.md` の 12 章（UI）と、`cases.csv` の `e2e` ケースを読む。
2. `playwright-test-planner` サブエージェントに、シードファイル `tests/e2e/seed.spec.ts` と
   対象ケースを渡し、画面を探索してテスト計画を `docs/test-design/screen-test-plan.md` に書かせる。
   計画の各シナリオの見出しには、対応するケース ID（`TC-UI-xxx`）を入れさせる。
3. 計画を読み、`e2e` ケースがすべて含まれていること、期待値が仕様に基づく具体的な
   値であることを確かめる。足りなければ補う。
4. 画面を探索して、仕様と違う挙動に気づいたら `reports/findings/discrepancies.md` に追記する
   （「E2E での指摘」の節を作る）。計画は仕様どおりの期待値で書く。

## 実装

1. `docs/test-design/screen-test-plan.md` のシナリオを、`playwright-test-generator` サブエージェントに
   渡してテストコードにさせる。置き場所は `tests/e2e/*.spec.ts`、機能ごとに 1 ファイル。
   1 回の依頼で渡すシナリオは 1 ファイル分にとどめ、順に進める。
2. テスト名の先頭にケース ID と要件 ID を入れる。例: `test('TC-UI-004 [UI-02] 30 分進めると 13:30 になる', ...)`
3. グラフ（UI-05〜08）は、SVG の要素（線の実線・破線の区別、棒の数、現在位置の線、
   ポインタを置いたときの表示）で検証する。あわせてスクリーンショットを 1 度見て、
   見た目が仕様どおりかを確かめ、気づいた点を報告に書く。
4. `npx playwright test --trace off` を実行する。失敗したら、まず期待値を仕様で検算する。
   - テストの書き方やロケータが原因 → 直す。
   - 仕様どおりの期待値なのに画面の挙動が違う → 期待値は変えず、`test.fail()` を付けて
     `reports/findings/discrepancies.md` に記録する。
5. `npx tsx scripts/checks/trace.ts --tests` で、`e2e` ケースがすべてテストコードにあることを確かめる。
6. 最後に、実装したケース数、`test.fail()` にした件数、気づいた点を 10 行以内で報告する。

`test.skip` `test.fixme` `test.only` は使わない。リトライの追加で不安定さを隠さない。
