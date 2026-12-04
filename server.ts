import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { generateCuotaBasePng } from './serverIcon.ts';
import {
  buildLiveBootstrap,
  fetchRealTeamHistory,
} from './src/services/liveFootballService.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json());

  const icon192 = generateCuotaBasePng(192, false);
  const icon512 = generateCuotaBasePng(512, false);
  const iconMaskable512 = generateCuotaBasePng(512, true);
  const iconApple = generateCuotaBasePng(180, false);

  app.get('/pwa-192x192.png', (_req, res) => {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(icon192);
  });
  app.get('/pwa-512x512.png', (_req, res) => {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(icon512);
  });
  app.get('/pwa-maskable-512x512.png', (_req, res) => {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(iconMaskable512);
  });
  app.get('/apple-touch-icon.png', (_req, res) => {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(iconApple);
  });

  app.get('/api/bootstrap', async (_req, res) => {
    try {
      const data = await buildLiveBootstrap();
      res.json(data);
    } catch (err) {
      console.error('Bootstrap error:', err);
      res
        .status(502)
        .json({ error: 'No se pudieron obtener los datos en vivo de los partidos.' });
    }
  });

  app.get('/api/team-history', async (req, res) => {
    const espnLeague = String(req.query.espnLeague || '');
    const espnId = String(req.query.espnId || '');
    if (!espnLeague || !espnId) {
      res.status(400).json({ error: 'Parámetros espnLeague y espnId requeridos.' });
      return;
    }
    try {
      const data = await fetchRealTeamHistory(espnLeague, espnId);
      res.json(data);
    } catch (err) {
      console.error('Team history error:', err);
      res.status(502).json({ error: 'No se pudo cargar el historial del equipo.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CuotaBase server listening on http://localhost:${PORT}`);
  });
}

startServer();
