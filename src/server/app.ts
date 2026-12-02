import { Hono } from 'hono';
import type { Context } from 'hono';
import { EnergyError, HTTP_STATUS } from '../domain/errors';
import { HomeEnergySystem } from '../domain/home';

export function createApp(home: HomeEnergySystem = new HomeEnergySystem()): Hono {
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof EnergyError) {
      return c.json({ error: { code: err.code, message: err.message } }, HTTP_STATUS[err.code]);
    }
    console.error(err);
    return c.json({ error: { code: 'INTERNAL_ERROR', message: '内部エラーが発生しました' } }, 500);
  });

  app.get('/api/status', (c) => c.json(home.getStatus()));
  app.get('/api/days', (c) => c.json(home.listDays()));
  app.get('/api/days/:date', (c) => c.json(home.getDay(c.req.param('date'))));

  app.put('/api/settings', async (c) => c.json(home.updateSettings(await body(c))));

  app.post('/api/admin/advance', async (c) => c.json(home.advance((await body(c)).slots)));

  app.post('/api/admin/reset', async (c) => {
    const slots = (await body(c, true)).advanceSlots ?? 0;
    if (!Number.isInteger(slots) || slots < 0) {
      throw new EnergyError('INVALID_REQUEST', 'advanceSlots は 0 以上の整数で指定してください');
    }
    home.reset();
    if (slots > 0) home.advance(slots);
    return c.json(home.getStatus());
  });

  return app;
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
    throw new EnergyError('INVALID_REQUEST', 'リクエスト本文が JSON オブジェクトではありません');
  }
}
