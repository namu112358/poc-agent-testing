// 動作確認用の最小限のテスト。
// 網羅的なテストは意図的に書いていない（デモで AI Agent が設計・生成する対象のため）。
import { describe, expect, it } from 'vitest';
import { BATTERY } from '../src/domain/config';
import { HomeEnergySystem } from '../src/domain/home';
import { createApp } from '../src/server/app';

describe('smoke: 制御', () => {
  it('3 日目の 13:00 まで進めると、実績が記録され、ずれ検知による再計画が起きている', () => {
    const home = new HomeEnergySystem();
    home.advance(2 * 48 + 26);

    expect(home.getStatus().now).toEqual({ date: '2026-06-03', slot: 26, time: '13:00' });
    const day = home.getDay('2026-06-03');
    expect(day.summary.actualSlots).toBe(26);
    expect(day.replans.map((r) => r.reason)).toEqual(['DAILY', 'DEVIATION']);
  });

  it('どのコマでも電力の収支が合い、残量は容量の範囲に収まる', () => {
    const home = new HomeEnergySystem();
    home.advance(7 * 48);
    for (const { date } of home.listDays()) {
      for (const { actual } of home.getDay(date).slots) {
        if (!actual) throw new Error('実績がありません');
        expect(actual.loadWh + actual.chargeWh + actual.exportWh).toBe(
          actual.pvWh + actual.dischargeWh + actual.importWh,
        );
        expect(actual.socEndWh).toBeGreaterThanOrEqual(0);
        expect(actual.socEndWh).toBeLessThanOrEqual(BATTERY.capacityWh);
      }
    }
  });
});

describe('smoke: API', () => {
  it('設定を変更でき、エラーは規定の形式で返す', async () => {
    const app = createApp();
    const put = (payload: unknown) =>
      app.request('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

    const ok = await put({ mode: 'SELF_CONSUMPTION', reservePercent: 30 });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ mode: 'SELF_CONSUMPTION', reservePercent: 30 });

    const ng = await put({ reservePercent: 51 });
    expect(ng.status).toBe(400);
    expect((await ng.json()).error.code).toBe('INVALID_RESERVE');
  });
});
