import { Hono } from 'hono';
import type { Context } from 'hono';
import { ExchangeError, HTTP_STATUS } from '../domain/errors';
import { Exchange } from '../domain/exchange';

export function createApp(exchange: Exchange = new Exchange()): Hono {
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof ExchangeError) {
      return c.json({ error: { code: err.code, message: err.message } }, HTTP_STATUS[err.code]);
    }
    console.error(err);
    return c.json({ error: { code: 'INTERNAL_ERROR', message: '内部エラーが発生しました' } }, 500);
  });

  app.get('/api/symbols', (c) => c.json(exchange.listSymbols()));

  app.get('/api/symbols/:code/book', (c) =>
    c.json(exchange.getBook(c.req.param('code'), intQuery(c, 'depth'))),
  );

  app.get('/api/symbols/:code/trades', (c) =>
    c.json(exchange.getTrades(c.req.param('code'), intQuery(c, 'limit'))),
  );

  app.get('/api/accounts', (c) => c.json(exchange.listAccounts()));

  app.get('/api/account', (c) => c.json(exchange.getAccount(accountId(c))));

  app.get('/api/orders', (c) =>
    c.json(exchange.getOrders(accountId(c), { activeOnly: c.req.query('status') === 'active' })),
  );

  app.post('/api/orders', async (c) => {
    const id = accountId(c);
    return c.json(exchange.placeOrder(id, await body(c)), 201);
  });

  app.patch('/api/orders/:id', async (c) => {
    const id = accountId(c);
    return c.json(exchange.amendOrder(id, c.req.param('id'), await body(c)));
  });

  app.delete('/api/orders/:id', (c) =>
    c.json({ order: exchange.cancelOrder(accountId(c), c.req.param('id')) }),
  );

  app.post('/api/admin/reset', async (c) => {
    const payload = await body(c, true);
    exchange.reset(payload?.seed === true);
    return c.json({ ok: true });
  });

  return app;
}

function accountId(c: Context): string {
  const id = c.req.header('X-Account-Id');
  if (!id) throw new ExchangeError('INVALID_REQUEST', 'X-Account-Id ヘッダが必要です');
  return id;
}

function intQuery(c: Context, name: string): number | undefined {
  const raw = c.req.query(name);
  if (raw === undefined) return undefined;
  return /^-?\d+$/.test(raw) ? Number(raw) : Number.NaN;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function body(c: Context, allowEmpty = false): Promise<any> {
  const text = await c.req.text();
  if (text === '' && allowEmpty) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    return parsed;
  } catch {
    throw new ExchangeError('INVALID_REQUEST', 'リクエスト本文が JSON オブジェクトではありません');
  }
}
