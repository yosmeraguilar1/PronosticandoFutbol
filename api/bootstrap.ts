import { buildLiveBootstrap } from '../src/services/liveFootballService';

interface VercelRequest {
  method?: string;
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
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  try {
    const data = await buildLiveBootstrap();
    res.status(200).json(data);
  } catch (err) {
    console.error('Vercel bootstrap error:', err);
    res
      .status(502)
      .json({ error: 'No se pudieron obtener los datos en vivo de los partidos.' });
  }
}
