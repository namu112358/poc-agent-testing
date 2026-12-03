import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  BATTERY,
  CLEAR_SKY_PERCENT,
  DEFAULT_SETTINGS,
  LOAD_PATTERN,
  MAX_RESERVE_PERCENT,
  PV_CAPACITY_W,
  PV_SLOT_RATED_WH,
  SLOTS_PER_DAY,
  TARIFF,
  ACTION_STEP_WH,
} from '../src/domain/config';
import {
  clearSkyWh,
  correctPvForecast,
  floor10,
  forecastLoad,
  forecastPv,
  isHoliday,
  isValidDate,
  priceAt,
  prices,
  slotTime,
  weekdayOf,
} from '../src/domain/forecast';
import type { Weather } from '../src/domain/types';
import { at, knownBug, sum } from './helpers';

const weatherArb = fc.constantFrom<Weather>('SUNNY', 'CLOUDY', 'RAINY');
const slotArb = fc.integer({ min: 0, max: SLOTS_PER_DAY - 1 });

describe('config の整合性', () => {
  it('1 日は 48 コマ', () => {
    expect(SLOTS_PER_DAY).toBe(48);
    expect(CLEAR_SKY_PERCENT).toHaveLength(SLOTS_PER_DAY);
  });

  it.each<[string, readonly { from: number; to: number }[]]>([
    ['TARIFF', TARIFF],
    ['LOAD_PATTERN.weekday', LOAD_PATTERN.weekday],
    ['LOAD_PATTERN.holiday', LOAD_PATTERN.holiday],
  ])('%s は 0〜48 コマを隙間・重複なく覆う', (_name, bands) => {
    expect(at(bands, 0).from).toBe(0);
    expect(at(bands, bands.length - 1).to).toBe(SLOTS_PER_DAY);
    for (let i = 0; i < bands.length; i++) {
      expect(at(bands, i).from).toBeLessThan(at(bands, i).to);
      if (i > 0) expect(at(bands, i).from).toBe(at(bands, i - 1).to);
    }
  });

  it('晴天時の出力係数は 0〜100% で、正午を挟んで左右対称', () => {
    CLEAR_SKY_PERCENT.forEach((percent, slot) => {
      expect(percent).toBeGreaterThanOrEqual(0);
      expect(percent).toBeLessThanOrEqual(100);
      expect(percent).toBe(at(CLEAR_SKY_PERCENT, SLOTS_PER_DAY - 1 - slot));
    });
  });

  it('蓄電池の仕様は計画の刻み（100Wh）・残量の刻み（10Wh）と整合する', () => {
    expect(BATTERY.capacityWh % 10).toBe(0);
    expect(BATTERY.maxChargeWh % ACTION_STEP_WH).toBe(0);
    expect(BATTERY.maxDischargeWh % ACTION_STEP_WH).toBe(0);
    // 1 刻みの充電で増える残量が 10Wh の倍数であること（最適化の前提）
    expect(((ACTION_STEP_WH * BATTERY.chargeEfficiencyPercent) / 100) % 10).toBe(0);
  });

  it('既定値', () => {
    expect(DEFAULT_SETTINGS).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
    expect(MAX_RESERVE_PERCENT).toBe(50);
    expect(PV_SLOT_RATED_WH).toBe(PV_CAPACITY_W / 2);
  });
});

describe('floor10', () => {
  it.each([
    [0, 0],
    [9, 0],
    [9.99, 0],
    [10, 10],
    [19, 10],
    [105, 100],
    [1475, 1470],
  ])('floor10(%d) = %d', (value, expected) => {
    expect(floor10(value)).toBe(expected);
  });

  it('10 の倍数で、元の値以下かつ差は 10 未満', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 100_000, noNaN: true }), (value) => {
        const result = floor10(value);
        expect(result % 10).toBe(0);
        expect(result).toBeLessThanOrEqual(value);
        expect(value - result).toBeLessThan(10);
      }),
    );
  });
});

describe('slotTime', () => {
  it.each([
    [0, '00:00'],
    [1, '00:30'],
    [2, '01:00'],
    [19, '09:30'],
    [20, '10:00'],
    [26, '13:00'],
    [47, '23:30'],
  ])('コマ %d は %s', (slot, expected) => {
    expect(slotTime(slot)).toBe(expected);
  });

  it('全コマが HH:MM 形式で、昇順かつ重複しない', () => {
    const times = Array.from({ length: SLOTS_PER_DAY }, (_, slot) => slotTime(slot));
    for (const time of times) expect(time).toMatch(/^([01]\d|2[0-3]):(00|30)$/);
    expect([...times].sort()).toEqual(times);
    expect(new Set(times).size).toBe(SLOTS_PER_DAY);
  });
});

describe('isValidDate', () => {
  it.each(['2026-06-01', '2026-12-31', '2024-02-29', '2000-02-29', '0001-01-01', '9999-12-31'])(
    '%s は有効',
    (date) => {
      expect(isValidDate(date)).toBe(true);
    },
  );

  it.each([
    ['形式違い（桁不足）', '2026-6-1'],
    ['形式違い（区切りなし）', '20260601'],
    ['形式違い（スラッシュ）', '2026/06/01'],
    ['空文字', ''],
    ['文字列', 'today'],
    ['時刻つき', '2026-06-01T00:00'],
    ['前に空白', ' 2026-06-01'],
    ['後ろに改行', '2026-06-01\n'],
    ['全角数字', '２０２６-06-01'],
    ['13 月', '2026-13-01'],
    ['0 月', '2026-00-10'],
    ['0 日', '2026-06-00'],
    ['6 月 31 日', '2026-06-31'],
    ['2 月 30 日', '2026-02-30'],
    ['平年の 2 月 29 日', '2026-02-29'],
    ['100 で割り切れる平年', '1900-02-29'],
  ])('%s は無効', (_label, date) => {
    expect(isValidDate(date)).toBe(false);
  });

  it('実在する日付を YYYY-MM-DD にしたものは常に有効', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('0001-01-01T00:00:00Z'), max: new Date('9999-12-31T00:00:00Z'), noInvalidDate: true }),
        (date) => {
          expect(isValidDate(date.toISOString().slice(0, 10))).toBe(true);
        },
      ),
    );
  });

  it('任意の文字列で例外を投げない', () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        expect(typeof isValidDate(text)).toBe('boolean');
      }),
    );
  });
});

describe('weekdayOf / isHoliday', () => {
  it.each([
    ['2026-06-01', '月', false],
    ['2026-06-02', '火', false],
    ['2026-06-03', '水', false],
    ['2026-06-04', '木', false],
    ['2026-06-05', '金', false],
    ['2026-06-06', '土', true],
    ['2026-06-07', '日', true],
    ['2024-02-29', '木', false],
    ['2027-01-01', '金', false],
  ])('%s は %s曜日（休日: %s）', (date, weekday, holiday) => {
    expect(weekdayOf(date)).toBe(weekday);
    expect(isHoliday(date)).toBe(holiday);
  });
});

describe('priceAt / prices', () => {
  it.each([
    [0, 16],
    [13, 16],
    [14, 32],
    [19, 32],
    [20, 26],
    [33, 26],
    [34, 32],
    [44, 32],
    [45, 16],
    [47, 16],
  ])('コマ %d の買電単価は %d 円/kWh', (slot, price) => {
    expect(priceAt(slot)).toBe(price);
  });

  it('prices は 48 コマ分の priceAt と一致する', () => {
    const list = prices();
    expect(list).toHaveLength(SLOTS_PER_DAY);
    list.forEach((price, slot) => expect(price).toBe(priceAt(slot)));
  });

  it('時間帯ごとのコマ数', () => {
    const list = prices();
    expect(list.filter((p) => p === 16)).toHaveLength(17);
    expect(list.filter((p) => p === 32)).toHaveLength(17);
    expect(list.filter((p) => p === 26)).toHaveLength(14);
  });

  it('prices は呼び出しごとに新しい配列を返す', () => {
    const first = prices();
    first[0] = 999;
    expect(at(prices(), 0)).toBe(16);
  });
});

describe('clearSkyWh', () => {
  it.each([
    [0, 0],
    [9, 0],
    [10, 70], // 2500 × 3% = 75 → 10Wh 単位に切り捨て
    [11, 250],
    [12, 420], // 425 → 420
    [13, 570], // 575 → 570
    [23, 1500],
    [24, 1500],
    [37, 70],
    [38, 0],
    [47, 0],
  ])('コマ %d は %d Wh', (slot, expected) => {
    expect(clearSkyWh(slot)).toBe(expected);
  });

  it('定格（30 分あたり 2500Wh）を超えず、10Wh 単位', () => {
    for (let slot = 0; slot < SLOTS_PER_DAY; slot++) {
      expect(clearSkyWh(slot) % 10).toBe(0);
      expect(clearSkyWh(slot)).toBeLessThanOrEqual(PV_SLOT_RATED_WH);
    }
  });
});

describe('forecastPv', () => {
  it('終日晴れの予測は晴天時の発電量と一致する', () => {
    const forecast = forecastPv({ am: 'SUNNY', pm: 'SUNNY' });
    expect(forecast).toHaveLength(SLOTS_PER_DAY);
    forecast.forEach((wh, slot) => expect(wh).toBe(clearSkyWh(slot)));
  });

  it.each<[Weather, number, number]>([
    ['SUNNY', 1500, 70],
    ['CLOUDY', 670, 30], // 675 → 670, 33.75 → 30
    ['RAINY', 220, 10], // 225 → 220, 11.25 → 10
  ])('終日 %s のとき、コマ 23 は %d Wh、コマ 10 は %d Wh', (weather, peak, morning) => {
    const forecast = forecastPv({ am: weather, pm: weather });
    expect(at(forecast, 23)).toBe(peak);
    expect(at(forecast, 10)).toBe(morning);
    expect(at(forecast, 37)).toBe(morning);
  });

  it('天気係数は 晴れ > くもり > 雨 の順', () => {
    const total = (w: Weather) => sum(forecastPv({ am: w, pm: w }));
    expect(total('SUNNY')).toBeGreaterThan(total('CLOUDY'));
    expect(total('CLOUDY')).toBeGreaterThan(total('RAINY'));
    expect(total('RAINY')).toBeGreaterThan(0);
  });

  it('午前（コマ 0〜23）は am の天気を使う', () => {
    const forecast = forecastPv({ am: 'RAINY', pm: 'SUNNY' });
    const rainy = forecastPv({ am: 'RAINY', pm: 'RAINY' });
    expect(forecast.slice(0, 24)).toEqual(rainy.slice(0, 24));
  });

  it('午後（コマ 25〜47）は pm の天気を使う', () => {
    const forecast = forecastPv({ am: 'RAINY', pm: 'SUNNY' });
    const sunny = forecastPv({ am: 'SUNNY', pm: 'SUNNY' });
    expect(forecast.slice(25)).toEqual(sunny.slice(25));
  });

  // 不具合: 午前/午後の判定が `slot <= 24` になっており、コマ 24（12:00〜12:30）が午前扱いになる。
  // コメント上の仕様（午後はコマ 24〜47）とも、scenario.ts の実績生成（slot < 24 が午前）とも食い違う。
  knownBug('午後の最初のコマ（コマ 24 = 12:00〜12:30）は pm の天気を使う', () => {
    expect(at(forecastPv({ am: 'RAINY', pm: 'SUNNY' }), 24)).toBe(1500);
    expect(at(forecastPv({ am: 'SUNNY', pm: 'RAINY' }), 24)).toBe(220);
  });

  it('どの天気の組み合わせでも、10Wh 単位・0 以上・晴天時の発電量以下で、夜間は 0', () => {
    fc.assert(
      fc.property(weatherArb, weatherArb, (am, pm) => {
        const forecast = forecastPv({ am, pm });
        expect(forecast).toHaveLength(SLOTS_PER_DAY);
        forecast.forEach((wh, slot) => {
          expect(wh % 10).toBe(0);
          expect(wh).toBeGreaterThanOrEqual(0);
          expect(wh).toBeLessThanOrEqual(clearSkyWh(slot));
          if (slot < 10 || slot > 37) expect(wh).toBe(0);
        });
      }),
    );
  });
});

describe('forecastLoad', () => {
  it.each([
    [0, 150],
    [11, 150],
    [12, 400],
    [15, 400],
    [16, 200],
    [33, 200],
    [34, 500],
    [37, 500],
    [38, 700],
    [43, 700],
    [44, 350],
    [47, 350],
  ])('平日のコマ %d は %d Wh', (slot, wh) => {
    expect(at(forecastLoad('2026-06-01'), slot)).toBe(wh);
  });

  it.each([
    [0, 150],
    [13, 150],
    [14, 400],
    [17, 400],
    [18, 450],
    [33, 450],
    [34, 550],
    [37, 550],
    [38, 700],
    [43, 700],
    [44, 350],
    [47, 350],
  ])('休日のコマ %d は %d Wh', (slot, wh) => {
    expect(at(forecastLoad('2026-06-06'), slot)).toBe(wh);
  });

  it('1 日の合計は平日 14.6kWh、休日 18.7kWh', () => {
    expect(sum(forecastLoad('2026-06-03'))).toBe(14_600);
    expect(sum(forecastLoad('2026-06-07'))).toBe(18_700);
  });

  it('平日同士・休日同士は同じパターン', () => {
    expect(forecastLoad('2026-06-02')).toEqual(forecastLoad('2026-06-05'));
    expect(forecastLoad('2026-06-06')).toEqual(forecastLoad('2026-06-07'));
    expect(forecastLoad('2026-06-05')).not.toEqual(forecastLoad('2026-06-06'));
  });
});

describe('correctPvForecast', () => {
  const original = forecastPv({ am: 'CLOUDY', pm: 'CLOUDY' });

  it('対象コマより前は当初予測のまま', () => {
    const corrected = correctPvForecast(original, 20, 500, 1000);
    expect(corrected.slice(0, 20)).toEqual(original.slice(0, 20));
  });

  it('対象コマ以降は 累積実績 ÷ 累積予測 を掛ける', () => {
    const corrected = correctPvForecast(original, 20, 500, 1000);
    // コマ 23: 670 × 0.5 = 335 → 10Wh 単位に四捨五入して 340
    expect(at(corrected, 23)).toBe(340);
    // コマ 20: 2500 × 55% × 45% = 618.75 → 610、× 0.5 = 305 → 310
    expect(at(corrected, 20)).toBe(310);
    // コマ 26: 2500 × 58% × 45% = 652.5 → 650、× 0.5 = 325 → 330
    expect(at(corrected, 26)).toBe(330);
  });

  it('10Wh 単位に四捨五入する（切り捨てではない）', () => {
    const flat = Array<number>(SLOTS_PER_DAY).fill(100);
    expect(at(correctPvForecast(flat, 0, 44, 100), 23)).toBe(40);
    expect(at(correctPvForecast(flat, 0, 45, 100), 23)).toBe(50);
    expect(at(correctPvForecast(flat, 0, 46, 100), 23)).toBe(50);
  });

  it('晴天時の発電量を上限とする', () => {
    const corrected = correctPvForecast(original, 16, 3000, 1000);
    for (let slot = 16; slot < SLOTS_PER_DAY; slot++) {
      expect(at(corrected, slot)).toBe(clearSkyWh(slot));
    }
  });

  it('上限は対象コマより前には適用しない', () => {
    const over = Array<number>(SLOTS_PER_DAY).fill(9_999);
    const corrected = correctPvForecast(over, 24, 100, 100);
    expect(corrected.slice(0, 24)).toEqual(over.slice(0, 24));
    expect(at(corrected, 24)).toBe(1500);
  });

  it('実績が 0 なら対象コマ以降は 0', () => {
    const corrected = correctPvForecast(original, 14, 0, 1310);
    expect(sum(corrected.slice(14))).toBe(0);
  });

  it('実績と予測が同じなら変わらない', () => {
    expect(correctPvForecast(original, 14, 1234, 1234)).toEqual(original);
  });

  it('fromSlot が 48 なら何も変えず、0 なら全コマを補正する', () => {
    expect(correctPvForecast(original, SLOTS_PER_DAY, 1, 2)).toEqual(original);
    expect(sum(correctPvForecast(original, 0, 0, 1))).toBe(0);
  });

  it('引数の配列を書き換えない', () => {
    const copy = [...original];
    correctPvForecast(original, 10, 300, 1000);
    expect(original).toEqual(copy);
  });

  it('補正後も 10Wh 単位・0 以上・晴天時の発電量以下で、比率が大きいほど小さくならない', () => {
    fc.assert(
      fc.property(
        weatherArb,
        weatherArb,
        slotArb,
        fc.integer({ min: 0, max: 30_000 }),
        fc.integer({ min: 0, max: 30_000 }),
        fc.integer({ min: 1_000, max: 30_000 }),
        (am, pm, fromSlot, actualA, actualB, forecast) => {
          const base = forecastPv({ am, pm });
          const low = correctPvForecast(base, fromSlot, Math.min(actualA, actualB), forecast);
          const high = correctPvForecast(base, fromSlot, Math.max(actualA, actualB), forecast);
          expect(low).toHaveLength(SLOTS_PER_DAY);
          low.forEach((wh, slot) => {
            if (slot < fromSlot) {
              expect(wh).toBe(at(base, slot));
              return;
            }
            expect(wh % 10).toBe(0);
            expect(wh).toBeGreaterThanOrEqual(0);
            expect(wh).toBeLessThanOrEqual(clearSkyWh(slot));
            expect(wh).toBeLessThanOrEqual(at(high, slot));
          });
        },
      ),
    );
  });
});
