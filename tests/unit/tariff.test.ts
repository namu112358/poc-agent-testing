// TRF: 料金（時間帯別の買電単価、売電単価、コマのコスト）
import { describe, expect, it } from 'vitest';
import { costMilliYen } from '../../src/domain/control';
import { priceAt, prices } from '../../src/domain/forecast';
import { SELL_PRICE } from '../../src/domain/config';

describe('TRF-01 時間帯別の買電単価', () => {
  it.each([
    ['TC-TRF-001', 0, 16],
    ['TC-TRF-002', 13, 16],
    ['TC-TRF-003', 14, 32],
    ['TC-TRF-004', 19, 32],
    ['TC-TRF-005', 20, 26],
    ['TC-TRF-006', 33, 26],
    ['TC-TRF-007', 34, 32],
    ['TC-TRF-008', 45, 32],
    ['TC-TRF-009', 46, 16],
    ['TC-TRF-010', 47, 16],
  ])('%s [TRF-01] コマ %i の買電単価は %i', (_id, slot, price) => {
    expect(priceAt(slot)).toBe(price);
    expect(prices()[slot]).toBe(price);
  });
});

describe('TRF-02・03 売電単価とコマのコスト', () => {
  it('TC-TRF-012 [TRF-02][TRF-03] コマ 20 で売電 1000 Wh のコストは −9000 ミリ円', () => {
    expect(SELL_PRICE).toBe(9);
    expect(costMilliYen(0, 1000, priceAt(20), SELL_PRICE)).toBe(-9000);
  });

  it('TC-TRF-013 [TRF-02][TRF-03] コマ 34（買電単価 32）でも売電 1000 Wh は −9000 ミリ円', () => {
    expect(costMilliYen(0, 1000, priceAt(34), SELL_PRICE)).toBe(-9000);
  });

  it('TC-TRF-014 [TRF-03] コマ 0 で買電 150 Wh のコストは 2400 ミリ円', () => {
    expect(costMilliYen(150, 0, priceAt(0), SELL_PRICE)).toBe(2400);
  });

  it('TC-TRF-015 [TRF-03] コマ 45 で買電 350 Wh のコストは 11200 ミリ円', () => {
    expect(costMilliYen(350, 0, priceAt(45), SELL_PRICE)).toBe(11200);
  });

  it('TC-TRF-016 [TRF-03] 買電も売電もないコマのコストは 0', () => {
    expect(costMilliYen(0, 0, priceAt(20), SELL_PRICE)).toBe(0);
  });
});
