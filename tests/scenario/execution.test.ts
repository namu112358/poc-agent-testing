// EXE・FLW・SET・NUM・API-04: 時刻を進めたときの実行結果（実績データを自作して与える）
import { describe, expect, it } from 'vitest';
import { actualOf, D1, D2, makeHome, slotOf } from '../helpers/scenario';

describe('EXE-04 コマの実行', () => {
  it('TC-EXE-012 [EXE-04][FLW-01][FLW-03] 待機モードで 1 コマ実行した実績が記録される', () => {
    const home = makeHome(1);
    home.updateSettings({ mode: 'STANDBY' });
    const status = home.advance(1);
    const day = home.getDay(D1);
    expect(slotOf(day, 0).status).toBe('ACTUAL');
    expect(actualOf(day, 0)).toEqual({
      loadWh: 150,
      pvWh: 0,
      chargeWh: 0,
      dischargeWh: 0,
      importWh: 150,
      exportWh: 0,
      socEndWh: 5000,
    });
    expect(slotOf(day, 1).status).toBe('PLANNED');
    expect(slotOf(day, 1).actual).toBeNull();
    expect(status.socWh).toBe(5000);
    expect(home.getStatus().socWh).toBe(5000);
  });

  it('TC-EXE-013 [EXE-04][CTL-04][API-04] 自家消費モードで 1 コマ実行すると放電 150 が記録され、残量が 4850 になる', () => {
    const home = makeHome(1);
    home.updateSettings({ mode: 'SELF_CONSUMPTION' });
    home.advance(1);
    expect(actualOf(home.getDay(D1), 0)).toMatchObject({
      loadWh: 150,
      pvWh: 0,
      chargeWh: 0,
      dischargeWh: 150,
      importWh: 0,
      exportWh: 0,
      socEndWh: 4850,
    });
    const status = home.getStatus();
    expect(status.socWh).toBe(4850);
    expect(status.socPercent).toBe(48.5);
  });

  it('TC-FLW-009 [FLW-03][EXE-04] 充放電が続いたあとの残量が式どおり積み上がる', () => {
    const home = makeHome(1);
    home.updateSettings({ mode: 'SELF_CONSUMPTION' });
    home.advance(12);
    const day = home.getDay(D1);
    // コマ 0〜9: 不足 150 を放電 → 5000 − 150 × (コマ + 1)
    for (let slot = 0; slot <= 9; slot++) {
      expect(actualOf(day, slot)).toMatchObject({ dischargeWh: 150, chargeWh: 0, socEndWh: 5000 - 150 * (slot + 1) });
    }
    expect(actualOf(day, 9).socEndWh).toBe(3500);
    expect(actualOf(day, 10)).toMatchObject({ dischargeWh: 80, chargeWh: 0, importWh: 0, socEndWh: 3420 });
    expect(actualOf(day, 11)).toMatchObject({ dischargeWh: 0, chargeWh: 100, exportWh: 0, socEndWh: 3510 });
    expect(home.getStatus().socWh).toBe(3510);
  });

  it('TC-API-011 [API-04][NUM-03][FLW-03] 残量 3510 Wh の割合が 35.1% で返る', () => {
    const home = makeHome(1);
    home.updateSettings({ mode: 'SELF_CONSUMPTION' });
    const status = home.advance(12);
    expect(status.socWh).toBe(3510);
    expect(status.socPercent).toBe(35.1);
    expect(home.getStatus()).toMatchObject({ socWh: 3510, socPercent: 35.1 });
  });

  it('TC-NUM-008 [NUM-03][SUM-06] 自家消費率 68.75 は 68.8 に切り上がる', () => {
    const home = makeHome(1);
    home.updateSettings({ mode: 'STANDBY' });
    home.advance(12);
    const { summary } = home.getDay(D1);
    expect(summary.pvWh).toBe(320);
    expect(summary.exportWh).toBe(100);
    expect(summary.selfConsumptionPercent).toBe(68.8);
  });
});

describe('SET-04 確保量を下回っているとき', () => {
  it('TC-SET-014 [SET-04][SET-03][PLN-03] 停電時用の残量を引き上げた直後は放電せず、余剰の充電は通常どおり行う', () => {
    const home = makeHome(1);
    home.updateSettings({ mode: 'SELF_CONSUMPTION' });
    home.advance(10);
    expect(home.getStatus().socWh).toBe(3500);
    home.updateSettings({ reservePercent: 40 });
    expect(home.getStatus().reserveWh).toBe(4000);
    home.advance(2);
    const day = home.getDay(D1);
    expect(actualOf(day, 10)).toMatchObject({ dischargeWh: 0, chargeWh: 0, importWh: 80, exportWh: 0, socEndWh: 3500 });
    expect(actualOf(day, 11)).toMatchObject({ dischargeWh: 0, chargeWh: 100, importWh: 0, exportWh: 0, socEndWh: 3590 });
    expect(home.getStatus().socWh).toBe(3590);
  });
});

describe('追加: 設定を途中で切り替えたときの次のコマ（SET-04、CTL-02・04）', () => {
  it('TC-SET-029 [SET-04][SET-03] 停電時用の残量を引き下げて残量が確保量以上に戻ると、次のコマから放電を再開する', () => {
    const home = makeHome(1);
    home.updateSettings({ mode: 'SELF_CONSUMPTION' });
    home.advance(8);
    expect(home.getStatus().socWh).toBe(3800);
    home.updateSettings({ reservePercent: 40 });
    expect(home.getStatus().reserveWh).toBe(4000);
    home.advance(1);
    home.updateSettings({ reservePercent: 20 });
    expect(home.getStatus().reserveWh).toBe(2000);
    home.advance(1);
    const day = home.getDay(D1);
    expect(actualOf(day, 8)).toMatchObject({ loadWh: 150, pvWh: 0, chargeWh: 0, dischargeWh: 0, importWh: 150, exportWh: 0, socEndWh: 3800 });
    expect(actualOf(day, 9)).toMatchObject({ loadWh: 150, pvWh: 0, chargeWh: 0, dischargeWh: 150, importWh: 0, exportWh: 0, socEndWh: 3650 });
    expect(home.getStatus().socWh).toBe(3650);
  });

  it('TC-CTL-028 [CTL-02][CTL-04] 待機から自家消費に切り替えると、次のコマから放電する', () => {
    const home = makeHome(1);
    home.updateSettings({ mode: 'STANDBY' });
    home.advance(2);
    home.updateSettings({ mode: 'SELF_CONSUMPTION' });
    home.advance(1);
    const day = home.getDay(D1);
    expect(actualOf(day, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 150, exportWh: 0, socEndWh: 5000 });
    expect(actualOf(day, 2)).toMatchObject({ chargeWh: 0, dischargeWh: 150, importWh: 0, exportWh: 0, socEndWh: 4850 });
  });

  it('TC-CTL-029 [CTL-02] 自家消費から待機に切り替えると、次のコマから充放電しない', () => {
    const home = makeHome(1);
    home.updateSettings({ mode: 'SELF_CONSUMPTION' });
    home.advance(2);
    expect(home.getStatus().socWh).toBe(4700);
    home.updateSettings({ mode: 'STANDBY' });
    home.advance(1);
    const day = home.getDay(D1);
    expect(actualOf(day, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 150, importWh: 0, exportWh: 0, socEndWh: 4700 });
    expect(actualOf(day, 2)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 150, exportWh: 0, socEndWh: 4700 });
  });
});

describe('EXE-05 日の切り替わり', () => {
  it('TC-EXE-014 [EXE-05][PLN-01] 日の最終コマの実行前は翌日の計画がない', () => {
    const home = makeHome(2);
    const status = home.advance(47);
    expect(status.now).toEqual({ date: D1, slot: 47, time: '23:30' });
    const next = home.getDay(D2);
    expect(next.slots).toHaveLength(48);
    for (const slot of next.slots) {
      expect(slot.status).toBe('FORECAST');
      expect(slot.plan).toBeNull();
      expect(slot.actual).toBeNull();
    }
    expect(next.replans).toEqual([]);
  });

  it('TC-EXE-015 [EXE-05][API-04] 日の最終コマを実行すると現在コマが翌日のコマ 0 になる', () => {
    const home = makeHome(2);
    const status = home.advance(48);
    expect(status.now).toEqual({ date: D2, slot: 0, time: '00:00' });
    expect(status.finished).toBe(false);
    const next = home.getDay(D2);
    expect(next.slots).toHaveLength(48);
    for (const slot of next.slots) {
      expect(slot.status).toBe('PLANNED');
      expect(slot.plan).not.toBeNull();
    }
  });

  it('TC-EXE-016 [EXE-05] 日をまたいで 50 コマ進めると両日のコマが順に実行される', () => {
    const home = makeHome(2);
    const status = home.advance(50);
    expect(status.now).toEqual({ date: D2, slot: 2, time: '01:00' });
    expect(home.getDay(D1).slots.map((s) => s.status)).toEqual(Array(48).fill('ACTUAL'));
    expect(home.getDay(D2).slots.map((s) => s.status)).toEqual([
      'ACTUAL',
      'ACTUAL',
      ...Array<string>(46).fill('PLANNED'),
    ]);
    expect(home.getDay(D1).summary.actualSlots).toBe(48);
    expect(home.getDay(D2).summary.actualSlots).toBe(2);
    // 6/2 のコマ 0 は 6/1 の終了時残量から始まる
    const lastOfDay1 = actualOf(home.getDay(D1), 47);
    const firstOfDay2 = actualOf(home.getDay(D2), 0);
    expect(firstOfDay2.socEndWh).toBe(lastOfDay1.socEndWh + (firstOfDay2.chargeWh * 90) / 100 - firstOfDay2.dischargeWh);
  });
});

// ---- ミューテーションゲートで追加したケース（reports/findings/added-cases.md） ----
describe('追加: EXE-07 コマ数を指定した初期化（HomeEnergySystem を直接呼ぶ）', () => {
  it('TC-EXE-901 [EXE-07][EXE-01] reset(3) は初期状態に戻したうえで 3 コマ進める', () => {
    const home = makeHome(1);
    home.updateSettings({ mode: 'STANDBY', reservePercent: 30 });
    home.advance(10);
    home.reset(3);
    const status = home.getStatus();
    expect(status.now).toEqual({ date: D1, slot: 3, time: '01:30' });
    expect(status.finished).toBe(false);
    expect(status.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
    const day = home.getDay(D1);
    expect(day.summary.actualSlots).toBe(3);
    expect(day.slots.map((s) => s.status).slice(0, 5)).toEqual(['ACTUAL', 'ACTUAL', 'ACTUAL', 'PLANNED', 'PLANNED']);
    expect(day.replans.map((r) => [r.slot, r.reason])).toEqual([[0, 'DAILY']]);
  });

  it('TC-EXE-902 [EXE-07][EXE-01] コマ数を指定しない reset() は現在コマ 0・残量 5000 に戻す', () => {
    const home = makeHome(1);
    home.updateSettings({ mode: 'SELF_CONSUMPTION' });
    home.advance(10);
    home.reset();
    const status = home.getStatus();
    expect(status.now).toEqual({ date: D1, slot: 0, time: '00:00' });
    expect(status.socWh).toBe(5000);
    expect(status.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
    expect(home.getDay(D1).summary.actualSlots).toBe(0);
  });
});
