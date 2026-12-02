import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Exchange } from '../domain/exchange';
import { createApp } from './app';

const exchange = new Exchange();
exchange.reset(process.env.SEED !== 'false');

const app = createApp(exchange);
app.use('/*', serveStatic({ root: './public' }));

const port = Number(process.env.PORT ?? 3000);
serve({ fetch: app.fetch, port }, () => {
  console.log(`仮想板取引: http://localhost:${port}`);
});
