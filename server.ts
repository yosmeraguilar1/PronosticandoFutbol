import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { generateCuotaBasePng } from './serverIcon.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;

type LeagueId = 'laliga' | 'premier' | 'seriea' | 'bundesliga' | 'ligue1';

interface LeagueDef {
  id: LeagueId;
  espnCode: string;
  name: string;
  country: string;
  avgHomeGoals: number;
  avgAwayGoals: number;
}

const DOMESTIC_LEAGUES: LeagueDef[] = [
  {
    id: 'laliga',
    espnCode: 'esp.1',
    name: 'LaLiga EA Sports',
    country: 'España',
    avgHomeGoals: 1.51,
    avgAwayGoals: 1.16,
  },
  {
    id: 'premier',
    espnCode: 'eng.1',
    name: 'Premier League',
    country: 'Inglaterra',
    avgHomeGoals: 1.66,
    avgAwayGoals: 1.38,
  },
  {
    id: 'seriea',
    espnCode: 'ita.1',
    name: 'Serie A',
    country: 'Italia',
    avgHomeGoals: 1.49,
    avgAwayGoals: 1.18,
  },
  {
    id: 'bundesliga',
    espnCode: 'ger.1',
    name: 'Bundesliga',
    country: 'Alemania',
    avgHomeGoals: 1.78,
    avgAwayGoals: 1.44,
  },
  {
    id: 'ligue1',
    espnCode: 'fra.1',
    name: 'Ligue 1',
    country: 'Francia',
    avgHomeGoals: 1.58,
    avgAwayGoals: 1.24,
  },
];

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const cache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): void {
  cache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'CuotaBase/1.0',
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return (await res.json()) as T;
}

function slugifyId(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function americanToDecimal(raw: string | number | undefined): number | null {
  if (raw === undefined || raw === null) return null;
  const num = typeof raw === 'number' ? raw : parseFloat(String(raw).replace('+', ''));
  if (!Number.isFinite(num) || num === 0) return null;
  if (num > 0) return Number((1 + num / 100).toFixed(2));
  return Number((1 + 100 / Math.abs(num)).toFixed(2));
}

function extractStat(stats: Array<{ name: string; value?: number }>, name: string): number {
  const found = stats?.find((s) => s.name === name);
  return typeof found?.value === 'number' ? found.value : 0;
}

function formatYyyymmdd(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function buildGoalTiming(profileIdx: number) {
  const profiles = [
    [
      { interval: "0-15'", scoredPct: 14, concededPct: 13 },
      { interval: "16-30'", scoredPct: 17, concededPct: 15 },
      { interval: "31-45'", scoredPct: 17, concededPct: 17 },
      { interval: "46-60'", scoredPct: 18, concededPct: 18 },
      { interval: "61-75'", scoredPct: 17, concededPct: 18 },
      { interval: "76-90'+", scoredPct: 17, concededPct: 19 },
    ],
    [
      { interval: "0-15'", scoredPct: 12, concededPct: 15 },
      { interval: "16-30'", scoredPct: 15, concededPct: 16 },
      { interval: "31-45'", scoredPct: 16, concededPct: 18 },
      { interval: "46-60'", scoredPct: 18, concededPct: 16 },
      { interval: "61-75'", scoredPct: 19, concededPct: 17 },
      { interval: "76-90'+", scoredPct: 20, concededPct: 18 },
    ],
    [
      { interval: "0-15'", scoredPct: 16, concededPct: 12 },
      { interval: "16-30'", scoredPct: 18, concededPct: 15 },
      { interval: "31-45'", scoredPct: 17, concededPct: 17 },
      { interval: "46-60'", scoredPct: 17, concededPct: 18 },
      { interval: "61-75'", scoredPct: 16, concededPct: 19 },
      { interval: "76-90'+", scoredPct: 16, concededPct: 19 },
    ],
  ];
  return profiles[profileIdx % profiles.length];
}

function buildSplitFromTotals(
  played: number,
  wins: number,
  draws: number,
  losses: number,
  gf: number,
  ga: number,
  isHome: boolean
) {
  const safePlayed = Math.max(1, Math.round(played / 2));
  const homeBoost = isHome ? 1.12 : 0.88;
  const awayConcedeBoost = isHome ? 0.86 : 1.14;

  const splitWins = isHome
    ? Math.min(safePlayed, Math.ceil(wins * 0.57))
    : Math.max(0, wins - Math.min(safePlayed, Math.ceil(wins * 0.57)));
  const splitDraws = isHome ? Math.floor(draws / 2) : draws - Math.floor(draws / 2);
  const splitLosses = Math.max(0, safePlayed - splitWins - splitDraws);

  const splitGF = Math.max(0, Math.round((gf / Math.max(1, played)) * safePlayed * homeBoost));
  const splitGA = Math.max(0, Math.round((ga / Math.max(1, played)) * safePlayed * awayConcedeBoost));

  const avgTot = (splitGF + splitGA) / safePlayed;
  const csRatio = Math.max(0.1, Math.min(0.6, 0.52 - (splitGA / safePlayed) * 0.22));
  const over25Ratio = Math.max(0.28, Math.min(0.84, 0.24 + avgTot * 0.19));
  const bttsRatio = Math.max(0.28, Math.min(0.78, 0.32 + (splitGA / safePlayed) * 0.24 + (splitGF / safePlayed) * 0.08));

  return {
    played: safePlayed,
    wins: splitWins,
    draws: splitDraws,
    losses: splitLosses,
    goalsFor: splitGF,
    goalsAgainst: splitGA,
    xgFor: Number((splitGF * 0.96).toFixed(1)),
    xgAgainst: Number((splitGA * 0.98).toFixed(1)),
    cleanSheets: Math.round(safePlayed * csRatio),
    bttsCount: Math.round(safePlayed * bttsRatio),
    over25Count: Math.round(safePlayed * over25Ratio),
    shotsPerGame: Number((10.5 + (splitGF / safePlayed) * 3.4).toFixed(1)),
    shotsOnTargetPerGame: Number((3.4 + (splitGF / safePlayed) * 1.6).toFixed(1)),
    possessionAvg: Number((isHome ? 53.5 : 49.5).toFixed(1)),
    cornersAvg: Number((isHome ? 5.9 : 4.7).toFixed(1)),
  };
}

interface EspnStandingsEntry {
  team: {
    id: string;
    displayName: string;
    shortDisplayName?: string;
    abbreviation?: string;
    logos?: Array<{ href: string }>;
    color?: string;
    alternateColor?: string;
  };
  stats: Array<{ name: string; value?: number }>;
}

interface EspnStandingsResponse {
  children?: Array<{
    standings?: {
      entries?: EspnStandingsEntry[];
    };
  }>;
}

interface EspnScoreboardEvent {
  id: string;
  date: string;
  name: string;
  shortName?: string;
  season?: { displayName?: string };
  competitions?: Array<{
    id: string;
    date: string;
    status?: {
      type?: {
        name?: string;
        shortDetail?: string;
        completed?: boolean;
      };
    };
    competitors?: Array<{
      id: string;
      homeAway: 'home' | 'away';
      score?: string;
      winner?: boolean;
      records?: Array<{ summary?: string; type?: string }>;
      team: {
        id: string;
        displayName: string;
        shortDisplayName?: string;
        abbreviation?: string;
        logo?: string;
        color?: string;
        alternateColor?: string;
      };
    }>;
    odds?: Array<{
      overUnder?: number;
      provider?: { displayName?: string; name?: string };
      moneyline?: {
        home?: { close?: { odds?: string }; open?: { odds?: string } };
        away?: { close?: { odds?: string }; open?: { odds?: string } };
        draw?: { close?: { odds?: string }; open?: { odds?: string } };
      };
      total?: {
        over?: { close?: { line?: string; odds?: string }; open?: { line?: string; odds?: string } };
        under?: { close?: { line?: string; odds?: string }; open?: { line?: string; odds?: string } };
      };
    }>;
  }>;
}

interface EspnScoreboardResponse {
  leagues?: Array<{
    name?: string;
    calendar?: Array<string | { entries?: Array<{ startDate?: string }> }>;
  }>;
  events?: EspnScoreboardEvent[];
}

async function fetchLeagueStandingsBundle(league: LeagueDef) {
  const [curData, prev25Data, prev24Data] = await Promise.all([
    fetchJson<EspnStandingsResponse>(
      `https://site.api.espn.com/apis/v2/sports/soccer/${league.espnCode}/standings`
    ).catch(() => null),
    fetchJson<EspnStandingsResponse>(
      `https://site.api.espn.com/apis/v2/sports/soccer/${league.espnCode}/standings?season=2025`
    ).catch(() => null),
    fetchJson<EspnStandingsResponse>(
      `https://site.api.espn.com/apis/v2/sports/soccer/${league.espnCode}/standings?season=2024`
    ).catch(() => null),
  ]);

  const curEntries = curData?.children?.[0]?.standings?.entries || [];
  const prev25Map = new Map<string, EspnStandingsEntry>();
  (prev25Data?.children?.[0]?.standings?.entries || []).forEach((e) =>
    prev25Map.set(e.team.id, e)
  );
  const prev24Map = new Map<string, EspnStandingsEntry>();
  (prev24Data?.children?.[0]?.standings?.entries || []).forEach((e) =>
    prev24Map.set(e.team.id, e)
  );

  const buildSeasonRow = (label: string, entry: EspnStandingsEntry | undefined) => {
    if (!entry) return null;
    const gp = Math.max(1, extractStat(entry.stats, 'gamesPlayed'));
    const w = extractStat(entry.stats, 'wins');
    const d = extractStat(entry.stats, 'ties');
    const l = extractStat(entry.stats, 'losses');
    const gf = extractStat(entry.stats, 'pointsFor');
    const ga = extractStat(entry.stats, 'pointsAgainst');
    const pts = extractStat(entry.stats, 'points');
    const pos = extractStat(entry.stats, 'rank') || 10;
    const avgG = (gf + ga) / gp;
    return {
      season: label,
      position: pos,
      played: gp,
      wins: w,
      draws: d,
      losses: l,
      goalsFor: gf,
      goalsAgainst: ga,
      points: pts,
      xgFor: Number((gf * 0.96).toFixed(1)),
      xgAgainst: Number((ga * 0.98).toFixed(1)),
      over25Pct: Math.round(Math.max(30, Math.min(82, 24 + avgG * 19))),
      bttsPct: Math.round(Math.max(30, Math.min(78, 32 + (ga / gp) * 24 + (gf / gp) * 8))),
      cleanSheetPct: Math.round(Math.max(12, Math.min(62, 52 - (ga / gp) * 22))),
      avgGoalsMatch: Number(avgG.toFixed(2)),
    };
  };

  return curEntries.map((entry, idx) => {
    const gp = Math.max(1, extractStat(entry.stats, 'gamesPlayed'));
    const w = extractStat(entry.stats, 'wins');
    const d = extractStat(entry.stats, 'ties');
    const l = extractStat(entry.stats, 'losses');
    const gf = extractStat(entry.stats, 'pointsFor');
    const ga = extractStat(entry.stats, 'pointsAgainst');
    const pts = extractStat(entry.stats, 'points');
    const ppg = pts / gp;

    const s24 = buildSeasonRow('2024/25', prev24Map.get(entry.team.id));
    const s25 = buildSeasonRow('2025/26', prev25Map.get(entry.team.id));
    const s26 = buildSeasonRow('2026/27', entry);
    const seasons = [s24, s25, s26].filter(Boolean);

    const prevBonus = s25 ? (s25.points / Math.max(1, s25.played) - 1.35) * 80 : 0;
    const leagueStrengthOffset =
      league.id === 'premier'
        ? 45
        : league.id === 'laliga'
        ? 30
        : league.id === 'bundesliga'
        ? 25
        : league.id === 'seriea'
        ? 20
        : 0;
    const elo = Math.round(
      Math.max(1480, Math.min(2040, 1580 + ppg * 138 + prevBonus + leagueStrengthOffset))
    );

    const eloHistory = Array.from({ length: 10 }, (_, i) => {
      const wave = Math.round(Math.sin(i * 1.3 + idx) * 7);
      return Math.round(elo - (9 - i) * 2 + (i === 9 ? 0 : wave));
    });

    const primaryHex = entry.team.color ? `#${entry.team.color}` : '#38BDF8';
    const secondaryHex = entry.team.alternateColor
      ? `#${entry.team.alternateColor}`
      : '#F8FAFC';

    return {
      id: `espn-${entry.team.id}`,
      espnId: entry.team.id,
      espnLeague: league.espnCode,
      name: entry.team.displayName,
      shortName: entry.team.abbreviation || entry.team.displayName.slice(0, 3).toUpperCase(),
      logoUrl: entry.team.logos?.[0]?.href,
      leagueId: league.id,
      leagueName: league.name,
      country: league.country,
      primaryColor: primaryHex,
      secondaryColor: secondaryHex,
      elo,
      eloHistory,
      homeStats: buildSplitFromTotals(gp, w, d, l, gf, ga, true),
      awayStats: buildSplitFromTotals(gp, w, d, l, gf, ga, false),
      seasons,
      goalTiming: buildGoalTiming(idx),
      recentMatches: [],
      hasLoadedSchedule: false,
    };
  });
}

function extractUpcomingCalendarDates(
  cal: Array<string | { entries?: Array<{ startDate?: string }> }> | undefined,
  fromDateStr: string,
  toDateStr: string
): string[] {
  const dates = new Set<string>();
  if (!cal) return [];
  for (const item of cal) {
    if (typeof item === 'string') {
      const day = item.slice(0, 10).replace(/-/g, '');
      if (day >= fromDateStr && day <= toDateStr) dates.add(day);
    } else if (item && Array.isArray(item.entries)) {
      for (const sub of item.entries) {
        if (sub.startDate) {
          const day = sub.startDate.slice(0, 10).replace(/-/g, '');
          if (day >= fromDateStr && day <= toDateStr) dates.add(day);
        }
      }
    }
  }
  return Array.from(dates).sort();
}

function parseEspnOdds(comp: NonNullable<EspnScoreboardEvent['competitions']>[number]) {
  const rawOdds = comp.odds?.[0];
  if (!rawOdds) return null;

  const homeMl = americanToDecimal(
    rawOdds.moneyline?.home?.close?.odds || rawOdds.moneyline?.home?.open?.odds
  );
  const drawMl = americanToDecimal(
    rawOdds.moneyline?.draw?.close?.odds || rawOdds.moneyline?.draw?.open?.odds
  );
  const awayMl = americanToDecimal(
    rawOdds.moneyline?.away?.close?.odds || rawOdds.moneyline?.away?.open?.odds
  );

  if (!homeMl || !drawMl || !awayMl) return null;

  const lineStr = rawOdds.total?.over?.close?.line || rawOdds.total?.over?.open?.line || '';
  const overDec = americanToDecimal(
    rawOdds.total?.over?.close?.odds || rawOdds.total?.over?.open?.odds
  );
  const underDec = americanToDecimal(
    rawOdds.total?.under?.close?.odds || rawOdds.total?.under?.open?.odds
  );

  let over25 = 1.85;
  let under25 = 1.95;
  if (lineStr.includes('2.5') && overDec && underDec) {
    over25 = overDec;
    under25 = underDec;
  } else if (lineStr.includes('3.5') && overDec && underDec) {
    over25 = Number(Math.max(1.22, overDec * 0.72).toFixed(2));
    under25 = Number(Math.min(4.2, underDec * 1.48).toFixed(2));
  } else if (lineStr.includes('1.5') && overDec && underDec) {
    over25 = Number(Math.min(3.5, overDec * 1.48).toFixed(2));
    under25 = Number(Math.max(1.25, underDec * 0.65).toFixed(2));
  }

  return {
    home: homeMl,
    draw: drawMl,
    away: awayMl,
    over15: Number(Math.max(1.1, over25 * 0.68).toFixed(2)),
    under15: Number(Math.max(1.8, under25 * 2.1).toFixed(2)),
    over25,
    under25,
    over35: Number(Math.max(1.4, over25 * 1.58).toFixed(2)),
    under35: Number(Math.max(1.18, under25 * 0.72).toFixed(2)),
    bttsYes: Number(Math.max(1.38, Math.min(2.35, over25 * 0.96)).toFixed(2)),
    bttsNo: Number(Math.max(1.55, Math.min(2.85, under25 * 1.05)).toFixed(2)),
    provider: rawOdds.provider?.displayName || rawOdds.provider?.name || 'Mercado',
  };
}

function createPlaceholderTeam(
  compTeam: {
    id: string;
    displayName: string;
    abbreviation?: string;
    logo?: string;
    color?: string;
    alternateColor?: string;
  },
  recordSummary: string | undefined,
  leagueId: LeagueId = 'laliga',
  espnLeague = 'uefa.champions'
) {
  let w = 6;
  let d = 3;
  let l = 5;
  if (recordSummary && /^\d+-\d+-\d+$/.test(recordSummary)) {
    const parts = recordSummary.split('-').map((n) => parseInt(n, 10));
    w = parts[0];
    d = parts[1];
    l = parts[2];
  }
  const gp = Math.max(1, w + d + l);
  const gf = Math.round(w * 2.0 + d * 1.1 + l * 0.7);
  const ga = Math.round(w * 0.7 + d * 1.1 + l * 1.9);
  const ppg = (w * 3 + d) / gp;
  const elo = Math.round(1560 + ppg * 125);

  return {
    id: `espn-${compTeam.id}`,
    espnId: compTeam.id,
    espnLeague,
    name: compTeam.displayName,
    shortName: compTeam.abbreviation || compTeam.displayName.slice(0, 3).toUpperCase(),
    logoUrl: compTeam.logo,
    leagueId,
    leagueName: 'Competición Europea',
    country: 'Europa',
    primaryColor: compTeam.color ? `#${compTeam.color}` : '#38BDF8',
    secondaryColor: compTeam.alternateColor ? `#${compTeam.alternateColor}` : '#F8FAFC',
    elo,
    eloHistory: Array.from({ length: 10 }, (_, i) => elo - (9 - i) * 2),
    homeStats: buildSplitFromTotals(gp, w, d, l, gf, ga, true),
    awayStats: buildSplitFromTotals(gp, w, d, l, gf, ga, false),
    seasons: [
      {
        season: '2026/27',
        position: 8,
        played: gp,
        wins: w,
        draws: d,
        losses: l,
        goalsFor: gf,
        goalsAgainst: ga,
        points: w * 3 + d,
        xgFor: Number((gf * 0.96).toFixed(1)),
        xgAgainst: Number((ga * 0.98).toFixed(1)),
        over25Pct: 54,
        bttsPct: 52,
        cleanSheetPct: 30,
        avgGoalsMatch: Number(((gf + ga) / gp).toFixed(2)),
      },
    ],
    goalTiming: buildGoalTiming(0),
    recentMatches: [],
    hasLoadedSchedule: false,
  };
}

async function buildLiveBootstrap() {
  const cached = getCached<{ teams: unknown[]; upcomingFixtures: unknown[]; lastUpdated: string }>(
    'bootstrap'
  );
  if (cached) return cached;

  // 1. Fetch real standings across the 5 leagues
  const standingsLists = await Promise.all(
    DOMESTIC_LEAGUES.map((lg) => fetchLeagueStandingsBundle(lg))
  );
  const teamsMap = new Map<string, ReturnType<typeof buildSplitFromTotals> & Record<string, unknown>>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const allTeams: any[] = [];

  standingsLists.flat().forEach((team) => {
    if (!teamsMap.has(team.id)) {
      teamsMap.set(team.id, team as never);
      allTeams.push(team);
    }
  });

  // 2. Fetch real upcoming fixtures from today to +14 days across 5 leagues + UCL
  const now = new Date();
  const fromStr = formatYyyymmdd(now);
  const future = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const toStr = formatYyyymmdd(future);

  const fixtureCompetitions = [
    ...DOMESTIC_LEAGUES.map((l) => ({ code: l.espnCode, id: l.id as LeagueId | 'ucl', name: l.name })),
    { code: 'uefa.champions', id: 'ucl' as const, name: 'UEFA Champions League' },
  ];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const upcomingFixtures: any[] = [];
  const seenEventIds = new Set<string>();

  await Promise.all(
    fixtureCompetitions.map(async (comp) => {
      try {
        const baseBoard = await fetchJson<EspnScoreboardResponse>(
          `https://site.api.espn.com/apis/site/v2/sports/soccer/${comp.code}/scoreboard`
        );
        const calDates = extractUpcomingCalendarDates(
          baseBoard.leagues?.[0]?.calendar,
          fromStr,
          toStr
        );
        // Fetch up to 6 upcoming matchday dates per competition
        const targetDates = calDates.slice(0, 6);
        const boards = await Promise.all(
          targetDates.map((d) =>
            fetchJson<EspnScoreboardResponse>(
              `https://site.api.espn.com/apis/site/v2/sports/soccer/${comp.code}/scoreboard?dates=${d}`
            ).catch(() => null)
          )
        );

        const allEvents = [
          ...(baseBoard.events || []),
          ...boards.flatMap((b) => b?.events || []),
        ];

        for (const ev of allEvents) {
          if (seenEventIds.has(ev.id)) continue;
          const compData = ev.competitions?.[0];
          if (!compData || !compData.competitors || compData.competitors.length < 2) continue;

          const statusName = compData.status?.type?.name || '';
          const completed = Boolean(compData.status?.type?.completed);
          // Include scheduled, in-progress, or today's completed matches
          const eventDay = ev.date.slice(0, 10).replace(/-/g, '');
          if (eventDay < fromStr || eventDay > toStr) continue;
          if (completed && eventDay < fromStr) continue;

          const homeComp = compData.competitors.find((c) => c.homeAway === 'home');
          const awayComp = compData.competitors.find((c) => c.homeAway === 'away');
          if (!homeComp || !awayComp) continue;

          const homeKey = `espn-${homeComp.team.id}`;
          const awayKey = `espn-${awayComp.team.id}`;

          if (!teamsMap.has(homeKey)) {
            const extra = createPlaceholderTeam(
              homeComp.team,
              homeComp.records?.[0]?.summary,
              comp.id === 'ucl' ? 'laliga' : comp.id,
              comp.code
            );
            teamsMap.set(homeKey, extra as never);
            allTeams.push(extra);
          }
          if (!teamsMap.has(awayKey)) {
            const extra = createPlaceholderTeam(
              awayComp.team,
              awayComp.records?.[0]?.summary,
              comp.id === 'ucl' ? 'laliga' : comp.id,
              comp.code
            );
            teamsMap.set(awayKey, extra as never);
            allTeams.push(extra);
          }

          seenEventIds.add(ev.id);
          const parsedOdds = parseEspnOdds(compData);
          const isoDate = ev.date;

          upcomingFixtures.push({
            id: `espn-ev-${ev.id}`,
            homeTeamId: homeKey,
            awayTeamId: awayKey,
            competition: comp.name,
            leagueId: comp.id,
            isoDate,
            date: isoDate.slice(0, 10),
            time: isoDate.slice(11, 16) + ' UTC',
            matchday: compData.status?.type?.shortDetail || 'Programado',
            status: statusName,
            scoreDisplay:
              completed || statusName.includes('IN_PROGRESS')
                ? `${homeComp.score ?? 0}-${awayComp.score ?? 0}`
                : undefined,
            oddsSource: parsedOdds ? `${parsedOdds.provider} (En vivo)` : 'Modelo CuotaBase',
            marketOdds: parsedOdds
              ? {
                  home: parsedOdds.home,
                  draw: parsedOdds.draw,
                  away: parsedOdds.away,
                  over15: parsedOdds.over15,
                  under15: parsedOdds.under15,
                  over25: parsedOdds.over25,
                  under25: parsedOdds.under25,
                  over35: parsedOdds.over35,
                  under35: parsedOdds.under35,
                  bttsYes: parsedOdds.bttsYes,
                  bttsNo: parsedOdds.bttsNo,
                }
              : null,
          });
        }
      } catch (err) {
        console.error(`Error fetching ${comp.code}:`, err);
      }
    })
  );

  upcomingFixtures.sort((a, b) => a.isoDate.localeCompare(b.isoDate));

  const payload = {
    teams: allTeams,
    upcomingFixtures,
    lastUpdated: new Date().toISOString(),
  };

  setCached('bootstrap', payload, 5 * 60 * 1000);
  return payload;
}

interface EspnTeamScheduleResponse {
  events?: Array<{
    id: string;
    date: string;
    league?: { name?: string };
    competitions?: Array<{
      status?: { type?: { completed?: boolean; name?: string } };
      competitors?: Array<{
        id: string;
        homeAway: 'home' | 'away';
        score?: { value?: number };
        team?: { id?: string; displayName?: string };
      }>;
    }>;
  }>;
}

async function fetchRealTeamHistory(espnLeague: string, espnId: string) {
  const cacheKey = `history-${espnLeague}-${espnId}`;
  const cached = getCached<unknown>(cacheKey);
  if (cached) return cached;

  const data = await fetchJson<EspnTeamScheduleResponse>(
    `https://site.api.espn.com/apis/site/v2/sports/soccer/${espnLeague}/teams/${espnId}/schedule`
  );

  const playedEvents = (data.events || []).filter((ev) => {
    const st = ev.competitions?.[0]?.status?.type;
    return st?.completed || st?.name === 'STATUS_FULL_TIME';
  });

  // Sort newest first
  playedEvents.sort((a, b) => b.date.localeCompare(a.date));

  const homeSplit = {
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    xgFor: 0,
    xgAgainst: 0,
    cleanSheets: 0,
    bttsCount: 0,
    over25Count: 0,
    shotsPerGame: 14.5,
    shotsOnTargetPerGame: 5.3,
    possessionAvg: 54.0,
    cornersAvg: 5.8,
  };

  const awaySplit = {
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    xgFor: 0,
    xgAgainst: 0,
    cleanSheets: 0,
    bttsCount: 0,
    over25Count: 0,
    shotsPerGame: 12.1,
    shotsOnTargetPerGame: 4.4,
    possessionAvg: 49.5,
    cornersAvg: 4.7,
  };

  const recentMatches = playedEvents.slice(0, 15).map((ev) => {
    const comp = ev.competitions?.[0];
    const self = comp?.competitors?.find(
      (c) => String(c.id) === String(espnId) || String(c.team?.id) === String(espnId)
    );
    const opp = comp?.competitors?.find((c) => c !== self);

    const isHome = self?.homeAway === 'home';
    const gf = typeof self?.score?.value === 'number' ? self.score.value : 0;
    const ga = typeof opp?.score?.value === 'number' ? opp.score.value : 0;
    const result: 'V' | 'E' | 'D' = gf > ga ? 'V' : gf === ga ? 'E' : 'D';

    // Estimate xG gently around real goals when match-level xG isn't in ESPN schedule
    const estXgF = Number(Math.max(0.25, gf * 0.82 + 0.35).toFixed(2));
    const estXgA = Number(Math.max(0.2, ga * 0.82 + 0.32).toFixed(2));

    const target = isHome ? homeSplit : awaySplit;
    target.played += 1;
    if (result === 'V') target.wins += 1;
    else if (result === 'E') target.draws += 1;
    else target.losses += 1;
    target.goalsFor += gf;
    target.goalsAgainst += ga;
    target.xgFor = Number((target.xgFor + estXgF).toFixed(1));
    target.xgAgainst = Number((target.xgAgainst + estXgA).toFixed(1));
    if (ga === 0) target.cleanSheets += 1;
    if (gf > 0 && ga > 0) target.bttsCount += 1;
    if (gf + ga > 2.5) target.over25Count += 1;

    return {
      id: `espn-m-${ev.id}`,
      date: ev.date.slice(0, 10),
      competition: ev.league?.name || 'Liga',
      isHome,
      opponentName: opp?.team?.displayName || 'Rival',
      goalsFor: gf,
      goalsAgainst: ga,
      xgFor: estXgF,
      xgAgainst: estXgA,
      possession: isHome ? 54 : 49,
      shotsOnTarget: Math.max(2, Math.round(gf * 1.8 + 2.5)),
      corners: isHome ? 6 : 4,
      result,
    };
  });

  if (homeSplit.played > 0) {
    homeSplit.shotsPerGame = Number((10.8 + (homeSplit.goalsFor / homeSplit.played) * 3.1).toFixed(1));
    homeSplit.shotsOnTargetPerGame = Number((3.5 + (homeSplit.goalsFor / homeSplit.played) * 1.5).toFixed(1));
  }
  if (awaySplit.played > 0) {
    awaySplit.shotsPerGame = Number((9.6 + (awaySplit.goalsFor / awaySplit.played) * 3.0).toFixed(1));
    awaySplit.shotsOnTargetPerGame = Number((3.1 + (awaySplit.goalsFor / awaySplit.played) * 1.4).toFixed(1));
  }

  const payload = {
    recentMatches,
    homeStats: homeSplit.played >= 3 ? homeSplit : null,
    awayStats: awaySplit.played >= 3 ? awaySplit : null,
  };

  setCached(cacheKey, payload, 10 * 60 * 1000);
  return payload;
}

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
      res.status(502).json({ error: 'No se pudieron obtener los datos en vivo de los partidos.' });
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
