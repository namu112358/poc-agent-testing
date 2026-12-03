// もし: 利用者の操作。画面で行う。
import { expect, type Page } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import {
  SLOTS_PER_DAY,
  buttonInfo,
  dayTab,
  modeSelect,
  modeValue,
  notice,
  nowLabel,
  reserveInput,
  selectedDate,
  settingsSave,
  slotRows,
} from './screen';

const { When } = createBdd();

/** ボタンを 1 回押す。時刻を進めるボタンは、現在の時刻の表示が変わるまで待つ */
async function press(page: Page, label: string) {
  const { testId, advances } = buttonInfo(label);
  const before = advances ? await nowLabel(page).innerText() : '';
  await page.getByTestId(testId).click();
  if (advances) await expect(nowLabel(page)).not.toHaveText(before);
}

/** 設定を保存し、結果が通知欄に出るまで待つ */
async function saveSettings(page: Page) {
  await settingsSave(page).click();
  await expect(notice(page)).not.toBeEmpty();
}

When('ダッシュボードを開く', async ({ page }) => {
  await page.goto('/');
  await expect(nowLabel(page)).not.toBeEmpty();
  await expect(selectedDate(page)).not.toBeEmpty();
  await expect(slotRows(page)).toHaveCount(SLOTS_PER_DAY);
});

When('{string} を押す', async ({ page }, label: string) => {
  await press(page, label);
});

When('{string} を {int} 回押す', async ({ page }, label: string, times: number) => {
  for (let i = 0; i < times; i++) await press(page, label);
});

When('運転モードを {string} に変えて保存する', async ({ page }, mode: string) => {
  await modeSelect(page).selectOption(modeValue(mode));
  await saveSettings(page);
});

When('停電時用の残量を {string} % に変えて保存する', async ({ page }, percent: string) => {
  await reserveInput(page).fill(percent);
  await saveSettings(page);
});

When('日付 {string} を選ぶ', async ({ page }, date: string) => {
  await dayTab(page, date).click();
  await expect(dayTab(page, date)).toHaveAttribute('aria-pressed', 'true');
});
