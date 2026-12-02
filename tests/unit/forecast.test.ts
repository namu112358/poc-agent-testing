// FCT: 予測（発電量予測、晴天時発電量、消費量予測、予測の補正）
import { describe, expect, it } from 'vitest';
import { clearSkyWh, correctPvForecast, forecastLoad, forecastPv } from '../../src/domain/forecast';
import { at, specPv, sum } from '../helpers/spec';

const sunny = forecastPv({ am: 'SUNNY', pm: 'SUNNY' });
const cloudy = forecastPv({ am: 'CLOUDY', pm: 'CLOUDY' });
const rainy = forecastPv({ am: 'RAINY', pm: 'RAINY' });

describe('FCT-02・03 発電量予測', () => {
  it('TC-FCT-004 [FCT-02][FCT-03] 晴のコマ 16 は 1000 Wh', () => {
    expect(at(sunny, 16)).toBe(1000);
  });

  it('TC-FCT-005 [FCT-02][FCT-03] 曇のコマ 16 は 450 Wh', () => {
    expect(at(cloudy, 16)).toBe(450);
  });

  it('TC-FCT-006 [FCT-02][FCT-03] 雨のコマ 16 は 150 Wh ちょうど（140 ではない）', () => {
    expect(at(rainy, 16)).toBe(150);
  });

  it('TC-FCT-007 [FCT-03][NUM-04] 曇のコマ 11 は 112.5 → 110 Wh', () => {
    expect(at(cloudy, 11)).toBe(110);
  });

  it('TC-FCT-008 [FCT-03][NUM-04] 雨のコマ 10 は 11.25 → 10 Wh', () => {
    expect(at(rainy, 10)).toBe(10);
  });

  it('TC-FCT-009 [FCT-03][NUM-04] 曇のコマ 13 は 258.75 → 250 Wh（260 ではない）', () => {
    expect(at(cloudy, 13)).toBe(250);
  });

  it('TC-FCT-010 [FCT-03][NUM-04] 雨のコマ 11 は 37.5 → 30 Wh', () => {
    expect(at(rainy, 11)).toBe(30);
  });

  it('TC-FCT-011 [FCT-03] 晴のコマ 9（晴天係数 0）は 0 Wh', () => {
    expect(at(sunny, 9)).toBe(0);
    expect(sunny.slice(0, 10)).toEqual(Array(10).fill(0));
  });

  it('TC-FCT-012 [FCT-03] 晴のコマ 37（晴天係数 3）は 70 Wh', () => {
    expect(at(sunny, 37)).toBe(70);
  });

  it('TC-FCT-013 [FCT-03] 晴のコマ 38（晴天係数 0）は 0 Wh', () => {
    expect(at(sunny, 38)).toBe(0);
    expect(sunny.slice(38)).toEqual(Array(10).fill(0));
  });

  it('TC-FCT-014 [FCT-03] 晴の午前 14 コマ（コマ 10〜23）が表どおり', () => {
    const am = sunny.slice(10, 24);
    expect(am).toEqual([70, 250, 420, 570, 720, 870, 1000, 1120, 1220, 1320, 1370, 1450, 1470, 1500]);
    expect(sum(am)).toBe(13350);
  });

  it('TC-FCT-015 [FCT-03] 曇の午前 14 コマ（コマ 10〜23）が表どおり', () => {
    const am = cloudy.slice(10, 24);
    expect(am).toEqual([30, 110, 190, 250, 320, 390, 450, 500, 550, 590, 610, 650, 660, 670]);
    expect(sum(am)).toBe(5970);
  });

  it('TC-FCT-016 [FCT-03] 雨の午前 14 コマ（コマ 10〜23）が表どおり', () => {
    const am = rainy.slice(10, 24);
    expect(am).toEqual([10, 30, 60, 80, 100, 130, 150, 160, 180, 190, 200, 210, 220, 220]);
    expect(sum(am)).toBe(1940);
  });

  it('TC-FCT-017 [FCT-03] 晴の午後 14 コマ（コマ 24〜37）は午前の逆順', () => {
    const pm = sunny.slice(24, 38);
    expect(pm).toEqual([1500, 1470, 1450, 1370, 1320, 1220, 1120, 1000, 870, 720, 570, 420, 250, 70]);
    expect(sum(pm)).toBe(13350);
    expect(sunny).toHaveLength(48);
  });
});

describe('FCT-04 晴天時発電量', () => {
  it('TC-EQP-002 [EQP-01][FCT-04] コマ 23（晴天係数 60）は 1500 Wh', () => {
    expect(clearSkyWh(23)).toBe(1500);
  });

  it('TC-FCT-019 [FCT-04][NUM-04] コマ 22（晴天係数 59）は 1475 → 1470 Wh', () => {
    expect(clearSkyWh(22)).toBe(1470);
  });

  it('TC-FCT-020 [FCT-04] コマ 16 は天気によらず 1000 Wh（雨の予測 150 ではない）', () => {
    expect(at(rainy, 16)).toBe(150);
    expect(clearSkyWh(16)).toBe(1000);
  });
});

describe('FCT-05 消費量予測', () => {
  const weekday = forecastLoad('2026-06-01');
  const holiday = forecastLoad('2026-06-06');

  it.each([
    ['TC-FCT-021', 11, 150, 12, 400],
    ['TC-FCT-022', 15, 400, 16, 200],
    ['TC-FCT-023', 33, 200, 34, 500],
    ['TC-FCT-024', 37, 500, 38, 700],
    ['TC-FCT-025', 43, 700, 44, 350],
    ['TC-FCT-026', 0, 150, 47, 350],
  ])('%s [FCT-05] 平日のコマ %i は %i、コマ %i は %i', (_id, slotA, whA, slotB, whB) => {
    expect(at(weekday, slotA)).toBe(whA);
    expect(at(weekday, slotB)).toBe(whB);
    expect(weekday).toHaveLength(48);
  });

  it.each([
    ['TC-FCT-027', 13, 150, 14, 400],
    ['TC-FCT-028', 17, 400, 18, 450],
    ['TC-FCT-029', 33, 450, 34, 550],
    ['TC-FCT-030', 37, 550, 38, 700],
    ['TC-FCT-031', 43, 700, 44, 350],
  ])('%s [FCT-05] 休日のコマ %i は %i、コマ %i は %i', (_id, slotA, whA, slotB, whB) => {
    expect(at(holiday, slotA)).toBe(whA);
    expect(at(holiday, slotB)).toBe(whB);
    expect(holiday).toHaveLength(48);
  });
});

describe('FCT-06 予測の補正', () => {
  // 当初予測は仕様書の表から求めた値（実装の forecastPv は使わない）
  const origSunny = specPv('SUNNY', 'SUNNY');
  const origCloudy = specPv('CLOUDY', 'CLOUDY');
  const origRainy = specPv('RAINY', 'RAINY');

  it('TC-FCT-036 [FCT-06][NUM-04] 1000 × 2020 ÷ 2900 = 696.5… → 690。対象より前のコマは変わらない', () => {
    const corrected = correctPvForecast(origSunny, 16, 2020, 2900);
    expect(at(origSunny, 16)).toBe(1000);
    expect(at(corrected, 16)).toBe(690);
    expect(corrected.slice(0, 16)).toEqual(origSunny.slice(0, 16));
    expect(corrected).toHaveLength(48);
  });

  it('TC-FCT-037 [FCT-06] 1450 × 2020 ÷ 2900 = 1010 ちょうど（1000 にならない）', () => {
    expect(at(origSunny, 21)).toBe(1450);
    expect(at(correctPvForecast(origSunny, 16, 2020, 2900), 21)).toBe(1010);
  });

  it('TC-FCT-038 [FCT-06][NUM-04] 870 × 2020 ÷ 2900 = 606 → 600', () => {
    expect(at(origSunny, 15)).toBe(870);
    expect(at(correctPvForecast(origSunny, 15, 2020, 2900), 15)).toBe(600);
  });

  it('TC-FCT-039 [FCT-06][FCT-04] 450 × 2900 ÷ 1290 = 1011.6… → 1010 は上限 1000 で頭打ち', () => {
    expect(at(origCloudy, 16)).toBe(450);
    expect(at(correctPvForecast(origCloudy, 16, 2900, 1290), 16)).toBe(1000);
  });

  it('TC-FCT-040 [FCT-06][FCT-04] 500 × 2900 ÷ 1290 = 1124.0… → 1120 は上限 1120 と同じでそのまま', () => {
    expect(at(origCloudy, 17)).toBe(500);
    expect(at(correctPvForecast(origCloudy, 16, 2900, 1290), 17)).toBe(1120);
  });

  it('TC-FCT-041 [FCT-06] 220 × 2900 ÷ 1290 = 494.5… → 490（上限 1500 に届かない）', () => {
    expect(at(origRainy, 24)).toBe(220);
    expect(at(correctPvForecast(origRainy, 16, 2900, 1290), 24)).toBe(490);
  });

  it('TC-FCT-042 [FCT-06] 累積実績が 0 なら補正後は 0', () => {
    expect(at(origSunny, 14)).toBe(720);
    const corrected = correctPvForecast(origSunny, 14, 0, 1310);
    expect(at(corrected, 14)).toBe(0);
    expect(corrected.slice(14)).toEqual(Array(34).fill(0));
    expect(corrected.slice(0, 14)).toEqual(origSunny.slice(0, 14));
  });

  it('TC-FCT-043 [FCT-06] 当初予測が 0 のコマ 38 は補正後も 0', () => {
    expect(at(origSunny, 38)).toBe(0);
    expect(at(correctPvForecast(origSunny, 16, 3780, 2900), 38)).toBe(0);
  });
});
