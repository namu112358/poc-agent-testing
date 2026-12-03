// 前提: 状態の準備。画面を使わず API で行う（docs/spec.md 11 章）。
import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import { modeValue, slotsFromStart } from './screen';

const { Given } = createBdd();

Given('現在の時刻が {string} である', async ({ request }, dateTime: string) => {
  const response = await request.post('/api/admin/reset', {
    data: { advanceSlots: slotsFromStart(dateTime) },
  });
  expect(response.status(), await response.text()).toBe(200);
});

Given('運転モードが {string} である', async ({ request }, mode: string) => {
  const response = await request.put('/api/settings', { data: { mode: modeValue(mode) } });
  expect(response.status(), await response.text()).toBe(200);
});

Given('停電時用の残量が {int} % である', async ({ request }, percent: number) => {
  const response = await request.put('/api/settings', { data: { reservePercent: percent } });
  expect(response.status(), await response.text()).toBe(200);
});
