import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { HomeEnergySystem } from '../domain/home';
import { createApp } from './app';

/** 起動時に進めておくコマ数。既定は 3 日目（6/3）の 13:00 */
const startSlots = Number(process.env.START_SLOTS ?? 2 * 48 + 26);

const home = new HomeEnergySystem();
if (startSlots > 0) home.advance(startSlots);

const app = createApp(home);
app.use('/*', serveStatic({ root: './public' }));

const port = Number(process.env.PORT ?? 3000);
serve({ fetch: app.fetch, port }, () => {
  console.log(`家庭エネルギーダッシュボード: http://localhost:${port}`);
});
