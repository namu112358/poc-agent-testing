// 動作確認用の最小限のテスト。
// 網羅的なテストは意図的に書いていない（デモで AI Agent が設計・生成する対象のため）。
import { beforeEach, describe, expect, it } from 'vitest';
import { Exchange } from '../src/domain/exchange';
import { createApp } from '../src/server/app';

describe('smoke: 対当', () => {
  let ex: Exchange;
  beforeEach(() => {
    ex = new Exchange();
  });

  it('指値同士が待機注文の価格で約定し、現金と株式が移動する', () => {
    ex.placeOrder('A001', { symbol: '9001', side: 'SELL', type: 'LIMIT', quantity: 200, price: 1000 });
    const { order, trades } = ex.placeOrder('C003', {
      symbol: '9001',
      side: 'BUY',
      type: 'LIMIT',
      quantity: 100,
      price: 1010,
    });

    expect(order.status).toBe('FILLED');
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({ price: 1000, quantity: 100, takerSide: 'BUY' });
    expect(ex.getAccount('C003')).toMatchObject({ cash: 900_000, reservedCash: 0 });
    expect(ex.getAccount('A001').cash).toBe(10_100_000);
    expect(ex.getBook('9001').asks).toEqual([{ price: 1000, quantity: 100, orders: 1 }]);
  });

  it('デモ用の板を生成しても現金と株式の総量は変わらない', () => {
    const total = () => ex.listAccounts().reduce((sum, a) => sum + ex.getAccount(a.id).cash, 0);
    const before = total();
    ex.reset(true);
    ex.placeOrder('A001', { symbol: '9001', side: 'BUY', type: 'MARKET', quantity: 1000 });
    expect(total()).toBe(before);
    expect(ex.getBook('9001').bestAsk).toBe(1003);
  });
});

describe('smoke: API', () => {
  it('注文を受け付け、エラーは規定の形式で返す', async () => {
    const app = createApp();
    const post = (payload: unknown) =>
      app.request('/api/orders', {
        method: 'POST',
        headers: { 'X-Account-Id': 'A001', 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

    const ok = await post({ symbol: '9001', side: 'BUY', type: 'LIMIT', quantity: 100, price: 990 });
    expect(ok.status).toBe(201);
    expect((await ok.json()).order.status).toBe('NEW');

    const ng = await post({ symbol: '9002', side: 'BUY', type: 'LIMIT', quantity: 100, price: 5001 });
    expect(ng.status).toBe(400);
    expect((await ng.json()).error.code).toBe('INVALID_TICK');
  });
});
