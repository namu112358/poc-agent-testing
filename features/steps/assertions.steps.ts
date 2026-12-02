// ならば: 画面に表示された結果の確認。
import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import {
  buttonInfo,
  notice,
  nowLabel,
  replanItems,
  replanReasonText,
  selectedDate,
  slotCell,
  slotColumnTexts,
  socPercent,
  summaryTestId,
} from './screen';

const { Then } = createBdd();

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

Then('現在の時刻は {string} と表示される', async ({ page }, text: string) => {
  await expect(nowLabel(page)).toHaveText(text);
});

Then('表示中の日付は {string} である', async ({ page }, date: string) => {
  // 画面は「2026-06-03（水）」のように曜日を付けて表示する
  await expect(selectedDate(page)).toHaveText(new RegExp(`^${escapeRegExp(date)}（.）$`));
});

Then('蓄電池の残量は {string} % と表示される', async ({ page }, percent: string) => {
  await expect(socPercent(page)).toHaveText(percent);
});

Then('通知に {string} と表示される', async ({ page }, text: string) => {
  await expect(notice(page)).toContainText(text);
});

Then('{string} のボタンは押せない', async ({ page }, label: string) => {
  await expect(page.getByTestId(buttonInfo(label).testId)).toBeDisabled();
});

Then('計画の更新履歴は {int} 件である', async ({ page }, count: number) => {
  await expect(replanItems(page)).toHaveCount(count);
});

Then(
  '計画の更新履歴の {int} 件目は {string} の {string} である',
  async ({ page }, nth: number, time: string, reason: string) => {
    const pattern = new RegExp(`^${escapeRegExp(time)}\\s+${escapeRegExp(replanReasonText(reason))}$`);
    await expect(replanItems(page).nth(nth - 1)).toHaveText(pattern);
  },
);

Then('この日のまとめの {string} は {string} である', async ({ page }, item: string, value: string) => {
  await expect(page.getByTestId(summaryTestId(item))).toHaveText(value);
});

Then(
  '明細の {string} の {string} は {string} である',
  async ({ page }, time: string, column: string, value: string) => {
    await expect(slotCell(page, time, column)).toHaveText(value);
  },
);

Then(
  '明細の {string} から {string} までの {string} はすべて {string} である',
  async ({ page }, from: string, to: string, column: string, value: string) => {
    // 期待と違うコマだけを集め、空になるまで待つ（失敗時にどのコマが違うかが分かる）
    await expect
      .poll(async () => (await slotColumnTexts(page, from, to, column)).filter((c) => c.text !== value), {
        message: `明細の ${from}〜${to} の「${column}」が "${value}" でないコマ`,
      })
      .toEqual([]);
  },
);

Then(
  '明細の {string} から {string} までの {string} はどれも {int} 以上である',
  async ({ page }, from: string, to: string, column: string, min: number) => {
    // 値がない欄（"-"）は数値にならないので、条件を満たさないコマとして扱う
    const tooSmall = (text: string) => !/^-?[\d,]+$/.test(text) || Number(text.replace(/,/g, '')) < min;
    await expect
      .poll(async () => (await slotColumnTexts(page, from, to, column)).filter((c) => tooSmall(c.text)), {
        message: `明細の ${from}〜${to} の「${column}」が ${min} 未満のコマ`,
      })
      .toEqual([]);
  },
);
