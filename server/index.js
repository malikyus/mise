// Mise API server. Routes follow the CONTRACT in CLAUDE.md exactly.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { createEngine, HttpError } from './engine.js';

try {
  process.loadEnvFile(new URL('../.env', import.meta.url));
} catch {
  // No .env yet: live checks fall back to cached data.
}

/** live.js is written separately and may not exist yet. Missing means every live check failed. */
export async function loadLive() {
  try {
    return await import('./live.js');
  } catch (err) {
    if (err?.code !== 'ERR_MODULE_NOT_FOUND') console.warn('live.js could not be loaded, using last check');
    return null;
  }
}

export function createApp({ engine = createEngine(), loadLive: load = loadLive } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const body = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});

  app.get('/', (req, res) => {
    res.type('text/plain').send('Mise server is running. Try GET /api/today?shop=ali');
  });

  app.get('/api/today', (req, res) => {
    res.json(engine.today(req.query.shop));
  });

  app.post('/api/stock', (req, res) => {
    const b = body(req);
    res.json(engine.setStock(b.shop, b));
  });

  app.post('/api/edit', (req, res) => {
    const b = body(req);
    res.json(engine.edit(b.shop, b));
  });

  app.post('/api/refresh', async (req, res) => {
    const b = body(req);
    const live = await load();
    res.json(await engine.refresh(b.shop, { runLiveChecks: live?.runLiveChecks }));
  });

  app.get('/api/pool/:id', (req, res) => {
    res.json(engine.pool(req.params.id, req.query.shop));
  });

  app.post('/api/pool/join', (req, res) => {
    const b = body(req);
    res.json(engine.joinPool(b.shop, b));
  });

  app.post('/api/send', (req, res) => {
    const b = body(req);
    res.json(engine.sendDraft(b.shop));
  });

  app.post('/api/demo/reset', (req, res) => {
    engine.reset();
    res.json({ ok: true });
  });

  app.post('/api/demo/next-day', async (req, res) => {
    const b = body(req);
    const live = await load();
    res.json(await engine.nextDay(b.shop, { weatherForDate: live?.weatherForDate }));
  });

  app.post('/api/demo/pool-step', (req, res) => {
    const b = body(req);
    res.json(engine.poolStep(b.shop));
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'No such route' });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err?.type === 'entity.parse.failed' || err?.status === 400) {
      return res.status(400).json({ error: 'Body must be valid JSON' });
    }
    console.error('Server error:', err?.message ?? err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}

function isMain() {
  if (!process.argv[1]) return false;
  const a = path.resolve(process.argv[1]);
  const b = fileURLToPath(import.meta.url);
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

if (isMain()) {
  const port = Number(process.env.PORT) || 3001;
  createApp().listen(port, () => {
    console.log(`Mise server on http://localhost:${port}`);
  });
}
