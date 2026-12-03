// PLN-04: ずれ検知の成立条件（しきい値の境界）
//
// ずれ検知の判定は公開された関数になっていない（HomeEnergySystem の private メソッド）。
// テスト観点 1 章の方針に従い、同じ判定を HomeEnergySystem に実績を与えて再現する。
// 予測は天気予報から決まるため、累積予測を 990・1000 ちょうどにはできない。
// 仕様書の表から作れる最も近い累積値に読み替えた（reports/findings/discrepancies.md「テスト設計への指摘」）。
//
// 雨の日の当初予測（コマ 10〜21）: 10、30、60、80、100、130、150、160、180、190、200、210
// 累積: コマ 18 まで 900、コマ 19 まで 1090、コマ 20 まで 1290、コマ 21 まで 1500
import { describe, expect, it } from 'vitest';
import { DEVIATION_MIN_FORECAST_WH, DEVIATION_THRESHOLD_PERCENT } from '../../src/domain/config';
import { D1, replansOf, singleDayHome } from '../helpers/scenario';
import { specPv, sum } from '../helpers/spec';

const DAILY: [number, string] = [0, 'DAILY'];

/** 雨の日。コマ 19・20・21 の発電の実績を指定し、コマ 21 まで実行する */
function rainyUntil21(pv19: number, pv20: number, pv21: number) {
  const home = singleDayHome('RAINY', { 19: pv19, 20: pv20, 21: pv21 });
  home.advance(21);
  const before = replansOf(home.getDay(D1));
  home.advance(1);
  return { before, after: replansOf(home.getDay(D1)) };
}

describe('PLN-04 ずれ検知の成立条件', () => {
  it('前提: 雨の日の累積予測が手計算どおりで、しきい値の定数が仕様どおり', () => {
    const rainy = specPv('RAINY', 'RAINY');
    expect(sum(rainy.slice(0, 19))).toBe(900);
    expect(sum(rainy.slice(0, 20))).toBe(1090);
    expect(sum(rainy.slice(0, 22))).toBe(1500);
    expect(DEVIATION_MIN_FORECAST_WH).toBe(1000);
    expect(DEVIATION_THRESHOLD_PERCENT).toBe(30);
  });

  it('TC-PLN-008 [PLN-04] 累積予測が 1000 Wh 未満（900）なら、差が 100% でも成立しない', () => {
    // コマ 10〜18 の発電をすべて 0 にする。累積予測 900、累積実績 0
    const pv: Record<number, number> = {};
    for (let slot = 10; slot <= 18; slot++) pv[slot] = 0;
    const home = singleDayHome('RAINY', pv);
    home.advance(19);
    expect(replansOf(home.getDay(D1))).toEqual([DAILY]);
  });

  it('TC-PLN-009 [PLN-04] 累積予測が 1000 Wh 以上（1090）になると成立する', () => {
    // TC-PLN-008 の続き。コマ 19 も 0。累積予測 1090、累積実績 0、差 1090 > 327
    const pv: Record<number, number> = {};
    for (let slot = 10; slot <= 19; slot++) pv[slot] = 0;
    const home = singleDayHome('RAINY', pv);
    home.advance(19);
    expect(replansOf(home.getDay(D1))).toEqual([DAILY]);
    home.advance(1);
    expect(replansOf(home.getDay(D1))).toEqual([DAILY, [20, 'DEVIATION']]);
  });

  it('TC-PLN-010 [PLN-04] 下振れがちょうど 30%（累積予測 1500、実績 1050）なら成立しない', () => {
    // コマ 19 後: 予測 1090、実績 900、差 190 ≤ 327。コマ 20 後: 予測 1290、実績 910、差 380 ≤ 387
    // コマ 21 後: 予測 1500、実績 1050、差 450 = 1500 × 30%
    const { before, after } = rainyUntil21(0, 10, 140);
    expect(before).toEqual([DAILY]);
    expect(after).toEqual([DAILY]);
  });

  it('TC-PLN-011 [PLN-04] 下振れが 30% を 10 Wh 超える（実績 1040、差 460）と成立する', () => {
    const { before, after } = rainyUntil21(0, 10, 130);
    expect(before).toEqual([DAILY]);
    expect(after).toEqual([DAILY, [22, 'DEVIATION']]);
  });

  it('TC-PLN-012 [PLN-04] 上振れがちょうど 30%（累積予測 1500、実績 1950）なら成立しない', () => {
    // コマ 19・20 は予測どおり（190、200）。コマ 21 は 210 + 450 = 660
    const { before, after } = rainyUntil21(190, 200, 660);
    expect(before).toEqual([DAILY]);
    expect(after).toEqual([DAILY]);
  });

  it('TC-PLN-013 [PLN-04] 上振れが 30% を 10 Wh 超える（実績 1960、差 460）と成立する', () => {
    const { before, after } = rainyUntil21(190, 200, 670);
    expect(before).toEqual([DAILY]);
    expect(after).toEqual([DAILY, [22, 'DEVIATION']]);
  });

  it('TC-PLN-014 [PLN-04] 実績が予測どおり（累積 2900 = 2900）なら成立しない', () => {
    const home = singleDayHome('SUNNY', {});
    home.advance(16);
    expect(replansOf(home.getDay(D1))).toEqual([DAILY]);
  });
});
