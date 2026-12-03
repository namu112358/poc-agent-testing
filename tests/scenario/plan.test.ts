// PLN: 計画と再計画（日次、設定変更、ずれ検知、予測の補正）
import { describe, expect, it } from 'vitest';
import { D1, D2, D3, D4, makeHome, planOf, replansOf, singleDayHome, slotOf, UNDER } from '../helpers/scenario';
import { at, specClearSky, specCost, specPrice, specPv, sum } from '../helpers/spec';

const DAILY: [number, string] = [0, 'DAILY'];
const sunny = specPv('SUNNY', 'SUNNY');

describe('PLN-02 日次計画', () => {
  it('TC-PLN-002 [PLN-02][EXE-05][PLN-09] 日の最終コマの実行後に翌日の日次計画が立つ', () => {
    const home = makeHome(3);
    home.advance(48);
    const day2 = home.getDay(D2);
    expect(day2.slots).toHaveLength(48);
    for (const slot of day2.slots) {
      expect(slot.status).toBe('PLANNED');
      expect(slot.plan).not.toBeNull();
    }
    expect(replansOf(day2)).toEqual([DAILY]);
    const day3 = home.getDay(D3);
    for (const slot of day3.slots) {
      expect(slot.status).toBe('FORECAST');
      expect(slot.plan).toBeNull();
    }
    expect(day3.replans).toEqual([]);
  });

  it('TC-PLN-003 [PLN-02][PLN-08] 日次計画が 6/1 終了時の残量 3630 から始まる', () => {
    const home = makeHome(2);
    home.updateSettings({ mode: 'SELF_CONSUMPTION' });
    home.advance(48);
    expect(home.getStatus().socWh).toBe(3630);
    const first = slotOf(home.getDay(D2), 0);
    expect(first.forecast).toMatchObject({ loadWh: 150, pvWh: 0 });
    expect(planOf(home.getDay(D2), 0)).toMatchObject({
      chargeWh: 0,
      dischargeWh: 150,
      importWh: 0,
      exportWh: 0,
      socEndWh: 3480,
    });
  });
});

describe('PLN-03 設定変更による再計画', () => {
  it('TC-PLN-004 [PLN-03][PLN-09] 運転モードを変えると現在コマ 10 から再計画される', () => {
    const home = makeHome(1);
    home.advance(10);
    home.updateSettings({ mode: 'STANDBY' });
    const day = home.getDay(D1);
    expect(replansOf(day)).toEqual([DAILY, [10, 'SETTINGS']]);
    const socAt10 = home.getStatus().socWh;
    for (let slot = 10; slot <= 47; slot++) {
      expect(planOf(day, slot)).toMatchObject({ chargeWh: 0, dischargeWh: 0, socEndWh: socAt10 });
    }
    expect(planOf(day, 10)).toMatchObject({ importWh: 80, exportWh: 0 });
    expect(planOf(day, 11)).toMatchObject({ importWh: 0, exportWh: 100 });
  });

  it('TC-PLN-005 [PLN-03][PLN-09] 停電時用の残量だけを変えても再計画される', () => {
    const home = makeHome(1);
    home.advance(10);
    home.updateSettings({ reservePercent: 30 });
    expect(replansOf(home.getDay(D1))).toEqual([DAILY, [10, 'SETTINGS']]);
  });
});

describe('PLN-04・05 ずれ検知と予測の補正', () => {
  it('TC-PLN-015 [PLN-04][PLN-09] 下振れの差がちょうど 30%（870 ÷ 2900）なら再計画されない', () => {
    const home = makeHome(1, { 0: { pv: { 15: 0 } } });
    home.advance(16);
    const day = home.getDay(D1);
    expect(replansOf(day)).toEqual([DAILY]);
    expect(slotOf(day, 16).forecast.pvWh).toBe(1000);
  });

  it('TC-PLN-016 [PLN-04][PLN-05][PLN-09] 差が 30% を超えたコマ 15 の次のコマ 16 から再計画される', () => {
    const home = makeHome(1, { 0: { pv: UNDER } });
    home.advance(15);
    expect(replansOf(home.getDay(D1))).toEqual([DAILY]);
    home.advance(1);
    expect(replansOf(home.getDay(D1))).toEqual([DAILY, [16, 'DEVIATION']]);
  });

  it('TC-PLN-017 [PLN-04] 上振れの差がちょうど 30% なら再計画されない', () => {
    const home = makeHome(1, { 0: { pv: { 15: 1740 } } });
    home.advance(16);
    expect(replansOf(home.getDay(D1))).toEqual([DAILY]);
  });

  it('TC-PLN-018 [PLN-04][PLN-05][FCT-06] 上振れが 30% を超えると再計画され、予測は晴天時発電量で頭打ちになる', () => {
    const home = makeHome(1, { 0: { pv: { 15: 1750 } } });
    home.advance(16);
    const day = home.getDay(D1);
    // 内容が変わらない再計画も記録する前提（質問票 Q15）
    expect(replansOf(day)).toEqual([DAILY, [16, 'DEVIATION']]);
    expect(slotOf(day, 16).forecast.pvWh).toBe(1000);
    // 晴の日は当初予測 = 晴天時発電量なので、コマ 16 以降はどれも当初と同じ
    for (let slot = 16; slot <= 47; slot++) {
      expect(slotOf(day, slot).forecast.pvWh).toBe(at(sunny, slot));
    }
  });

  it('TC-PLN-019 [PLN-04][PLN-05] 累積予測が 1000 Wh に達するまでは成立しない（740 → 1310）', () => {
    const home = makeHome(1, { 0: { pv: Array<number>(48).fill(0) } });
    home.advance(13);
    expect(replansOf(home.getDay(D1))).toEqual([DAILY]);
    home.advance(1);
    const day = home.getDay(D1);
    expect(replansOf(day)).toEqual([DAILY, [14, 'DEVIATION']]);
    // 累積実績 0 なので、コマ 14 以降の補正後の予測は 0
    for (let slot = 14; slot <= 47; slot++) expect(slotOf(day, slot).forecast.pvWh).toBe(0);
  });

  it('TC-PLN-020 [PLN-05][FCT-06][PLN-04] 次のコマ以降の予測だけが補正され、当初予測は変わらない', () => {
    const home = makeHome(1, { 0: { pv: UNDER } });
    home.advance(16);
    const day = home.getDay(D1);
    const pv = day.slots.map((s) => s.forecast.pvWh);
    expect(at(pv, 16)).toBe(690);
    expect(at(pv, 17)).toBe(780);
    expect(at(pv, 20)).toBe(950);
    expect(at(pv, 21)).toBe(1010);
    expect(at(pv, 23)).toBe(1040);
    expect(at(pv, 32)).toBe(600);
    expect(at(pv, 37)).toBe(40);
    expect(pv.slice(38)).toEqual(Array(10).fill(0));
    // コマ 16 以降の全コマ: 当初予測 × 2020 ÷ 2900 を 10 Wh 単位に切り捨て
    for (let slot = 16; slot <= 47; slot++) {
      expect(at(pv, slot)).toBe(Math.floor((at(sunny, slot) * 2020) / 29000) * 10);
    }
    // コマ 0〜15 は変わらない
    expect(pv.slice(0, 16)).toEqual(sunny.slice(0, 16));
    expect(at(pv, 15)).toBe(870);
    // 当初の発電予測は全コマ不変
    expect(day.slots.map((s) => s.forecast.pvOriginalWh)).toEqual(sunny);
    expect(slotOf(day, 16).forecast.pvOriginalWh).toBe(1000);
  });

  it('TC-PLN-021 [PLN-05][FCT-06][FCT-04] 曇の予報が晴に外れた日（6/4）の補正が晴天時発電量を上限にする', () => {
    const home = makeHome(4, { 3: { pv: { 10: 70, 11: 250, 12: 420, 13: 570, 14: 720, 15: 870 } } });
    home.advance(144 + 15);
    // コマ 14 実行後: 累積予測 900 < 1000 で不成立
    expect(replansOf(home.getDay(D4))).toEqual([DAILY]);
    home.advance(1);
    const day = home.getDay(D4);
    expect(replansOf(day)).toEqual([DAILY, [16, 'DEVIATION']]);
    expect(slotOf(day, 16).forecast).toMatchObject({ pvWh: 1000, pvOriginalWh: 450 });
    expect(slotOf(day, 17).forecast).toMatchObject({ pvWh: 1120, pvOriginalWh: 500 });
    expect(slotOf(day, 18).forecast).toMatchObject({ pvWh: 1220, pvOriginalWh: 550 });
    expect(slotOf(day, 24).forecast).toMatchObject({ pvWh: 490, pvOriginalWh: 220 });
    // コマ 16 以降の全コマ: min(当初予測 × 2900 ÷ 1290 の切り捨て、晴天時発電量)
    const original = specPv('CLOUDY', 'RAINY');
    for (let slot = 16; slot <= 47; slot++) {
      const scaled = Math.floor((at(original, slot) * 2900) / 12900) * 10;
      expect(slotOf(day, slot).forecast.pvWh).toBe(Math.min(scaled, specClearSky(slot)));
    }
    // 6/1〜6/3 は実績=予測なので、ずれ検知はない
    for (const date of [D1, D2, D3]) expect(replansOf(home.getDay(date))).toEqual([DAILY]);
  });

  it('TC-PLN-025 [PLN-08][PLN-04][PLN-05] 待機モードでもずれ検知で再計画され、計画が補正後の予測になる', () => {
    const home = makeHome(1, { 0: { pv: UNDER } });
    home.updateSettings({ mode: 'STANDBY' });
    home.advance(16);
    const day = home.getDay(D1);
    expect(replansOf(day)).toEqual([DAILY, [0, 'SETTINGS'], [16, 'DEVIATION']]);
    expect(planOf(day, 16)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, exportWh: 490 });
    expect(planOf(day, 21)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, exportWh: 810 });
  });
});

describe('PLN-06 ずれ検知は 1 日 1 回', () => {
  it('TC-PLN-022 [PLN-06] 差が 30% を超え続けても DEVIATION は 1 件だけ', () => {
    const pv: Record<number, number> = { ...UNDER };
    for (let slot = 16; slot <= 47; slot++) pv[slot] = 0;
    const home = makeHome(1, { 0: { pv } });
    home.advance(48);
    const day = home.getDay(D1);
    expect(replansOf(day)).toEqual([DAILY, [16, 'DEVIATION']]);
    // 発電予測は 1 回目の補正（× 2020 ÷ 2900）のまま。コマ 16 の実行後に補正し直すと 580・750 になる（版 1.2 の PLN-06）
    expect(slotOf(day, 17).forecast.pvWh).toBe(780);
    expect(slotOf(day, 21).forecast.pvWh).toBe(1010);
  });

  it('TC-PLN-026 [PLN-06][PLN-02] 翌日はずれ検知による再計画が再びできる', () => {
    const home = makeHome(2, { 0: { pv: UNDER }, 1: { pv: Array<number>(48).fill(0) } });
    home.advance(48 + 13);
    expect(replansOf(home.getDay(D2))).toEqual([DAILY]);
    home.advance(1);
    expect(replansOf(home.getDay(D2))).toEqual([DAILY, [14, 'DEVIATION']]);
    expect(replansOf(home.getDay(D1))).toEqual([DAILY, [16, 'DEVIATION']]);
  });

  it('TC-PLN-027 [PLN-06] その日の最終コマの実行後はずれ検知を判定しない', () => {
    const home = makeHome(2, { 0: { pv: { 47: 8020 } } });
    home.advance(48);
    expect(replansOf(home.getDay(D1))).toEqual([DAILY]);
    const day2 = home.getDay(D2);
    expect(replansOf(day2)).toEqual([DAILY]);
    const original = specPv('SUNNY', 'CLOUDY');
    expect(day2.slots.map((s) => s.forecast.pvWh)).toEqual(original);
    expect(day2.slots.map((s) => s.forecast.pvOriginalWh)).toEqual(original);
  });
});

describe('PLN-07・09・10 補正後の予測の持ち越し、更新履歴、実行済みコマの計画', () => {
  it('TC-PLN-028 [PLN-07][PLN-03][FCT-06] ずれ検知後の設定変更による再計画が補正後の予測を使う', () => {
    const home = makeHome(1, { 0: { pv: UNDER } });
    home.advance(20);
    home.updateSettings({ mode: 'STANDBY' });
    const day = home.getDay(D1);
    expect(replansOf(day)).toEqual([DAILY, [16, 'DEVIATION'], [20, 'SETTINGS']]);
    expect(slotOf(day, 20).forecast).toMatchObject({ pvWh: 950, pvOriginalWh: 1370, loadWh: 200 });
    expect(planOf(day, 20)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, exportWh: 750 });
  });

  it('TC-PLN-030 [PLN-09] 更新履歴が計画を立てた順に並び、理由が区別される', () => {
    const home = makeHome(1, { 0: { pv: UNDER } });
    home.advance(10);
    home.updateSettings({ reservePercent: 30 });
    home.advance(6);
    const day = home.getDay(D1);
    expect(replansOf(day)).toEqual([DAILY, [10, 'SETTINGS'], [16, 'DEVIATION']]);
    for (const event of day.replans) expect(typeof event.time).toBe('string');
  });

  it('TC-PLN-031 [PLN-10] 再計画後も実行済みのコマに実行時点の計画（待機）が残る', () => {
    const home = makeHome(1);
    home.updateSettings({ mode: 'STANDBY' });
    home.advance(10);
    home.updateSettings({ mode: 'SELF_CONSUMPTION' });
    const day = home.getDay(D1);
    for (let slot = 0; slot <= 9; slot++) {
      expect(slotOf(day, slot).status).toBe('ACTUAL');
      expect(planOf(day, slot)).toMatchObject({
        chargeWh: 0,
        dischargeWh: 0,
        importWh: 150,
        exportWh: 0,
        socEndWh: 5000,
      });
    }
    expect(slotOf(day, 10).status).toBe('PLANNED');
    expect(planOf(day, 10)).toMatchObject({ chargeWh: 0, dischargeWh: 80, importWh: 0, exportWh: 0, socEndWh: 4920 });
  });
});

// ---- ミューテーションゲートで追加したケース（reports/findings/added-cases.md） ----
describe('追加: PLN-03 日の途中からの再計画は、残りのコマの単価で最適化する', () => {
  it('TC-PLN-901 [PLN-03][OPT-01][TRF-01] コマ 33 からの再計画が、コマ 33（26 円）で 1000 充電しコマ 34〜45（32 円）で 900 放電する', () => {
    // 雨の平日。コマ 33〜47 の不足: 100、420、440、470、490、700 × 6、350 × 4（余剰なし）
    // 待機でコマ 33 まで進めると残量は 5000 のまま。ここで最適化・停電時用 50%（確保量 5000）にすると、
    // 放電に使えるのは新たに充電した分だけになる。
    // c 充電（26 円）→ 0.9c を 100 Wh 単位で 32 円のコマに放電: 利得 32 × floor100(0.9c) − 26c は c = 1000 で最大 2800。
    // 16 円のコマ 46・47 での放電は、26 ÷ 0.9 円かけた充電に見合わない。
    // 何もしないコスト: 100 × 26 + 6720 × 32 + 700 × 16 = 228840。最小コストは 226040
    const home = singleDayHome('RAINY', {});
    home.updateSettings({ mode: 'STANDBY' });
    home.advance(33);
    expect(home.getStatus().socWh).toBe(5000);
    home.updateSettings({ mode: 'OPTIMIZED', reservePercent: 50 });
    const day = home.getDay(D1);
    expect(replansOf(day)).toEqual([DAILY, [0, 'SETTINGS'], [33, 'SETTINGS']]);

    expect(slotOf(day, 33).forecast).toMatchObject({ loadWh: 200, pvWh: 100 });
    expect(planOf(day, 33)).toMatchObject({ chargeWh: 1000, dischargeWh: 0, importWh: 1100, exportWh: 0, socEndWh: 5900 });
    const rest = Array.from({ length: 14 }, (_, i) => planOf(day, 34 + i));
    expect(sum(rest.map((f) => f.chargeWh))).toBe(0);
    expect(sum(rest.slice(0, 12).map((f) => f.dischargeWh))).toBe(900);
    expect(at(rest, 12).dischargeWh).toBe(0);
    expect(at(rest, 13).dischargeWh).toBe(0);
    expect(at(rest, 13).socEndWh).toBe(5000);
    const cost = sum(
      Array.from({ length: 15 }, (_, i) => {
        const f = planOf(day, 33 + i);
        return specCost(f.importWh, f.exportWh, specPrice(33 + i));
      }),
    );
    expect(cost).toBe(226040);
  });
});
