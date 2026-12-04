import { fetchRealTeamHistory } from '../src/services/liveFootballService';

interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: (body?: string) => void;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=1200');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const rawLeague = req.query.espnLeague;
  const rawId = req.query.espnId;
  const espnLeague = Array.isArray(rawLeague) ? rawLeague[0] || '' : rawLeague || '';
  const espnId = Array.isArray(rawId) ? rawId[0] || '' : rawId || '';

  if (!espnLeague || !espnId) {
    res.status(400).json({ error: 'Parámetros espnLeague y espnId requeridos.' });
    return;
  }

  try {
    const data = await fetchRealTeamHistory(espnLeague, espnId);
    res.status(200).json(data);
  } catch (err) {
    console.error('Vercel team-history error:', err);
    res.status(502).json({ error: 'No se pudo cargar el historial del equipo.' });
  }
}
