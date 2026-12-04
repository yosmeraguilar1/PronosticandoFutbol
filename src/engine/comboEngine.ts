import { evaluateBetValue, predictMatch, synthesizeMarketOdds } from './poissonModel';
import {
  LeagueId,
  MarketOdds,
  ModelConfig,
  PredictionOutput,
  ScoreCell,
  TeamProfile,
  UpcomingFixture,
} from '../types/football';

export interface ComboLeg {
  fixtureId: string;
  fixtureLabel: string;
  competition: string;
  date: string;
  isoDate?: string;
  market: string;
  selection: string;
  category: '1X2' | 'double' | 'goals' | 'btts';
  modelProb: number;
  fairOdds: number;
  bookOdds: number;
  evPercent: number;
  totalXg: number;
}

export interface MultiMatchCombo {
  id: string;
  strategy: 'conservador' | 'equilibrado' | 'valor' | 'goles';
  title: string;
  subtitle: string;
  legs: ComboLeg[];
  combinedProb: number;
  combinedFairOdds: number;
  combinedBookOdds: number;
  combinedEvPercent: number;
  kellyStakePct: number;
}

export interface SameMatchCombo {
  id: string;
  label: string;
  description: string;
  jointProb: number;
  independentProb: number;
  correlationFactor: number;
  fairOdds: number;
  estimatedBookOdds: number;
  evPercent: number;
}

function sumMatrixWhere(
  matrix: ScoreCell[][],
  predicate: (h: number, a: number) => boolean
): number {
  let total = 0;
  for (let h = 0; h < matrix.length; h++) {
    for (let a = 0; a < matrix[h].length; a++) {
      if (predicate(h, a)) {
        total += matrix[h][a].probability;
      }
    }
  }
  return Math.max(0.0001, Math.min(0.999, total));
}

/**
 * Exact Same-Game Parlay (Crear Apuesta) probabilities derived directly
 * from the 7x7 Dixon-Coles scoreline matrix (accounts for goal/result correlation).
 */
export function generateSameMatchCombos(
  home: TeamProfile,
  away: TeamProfile,
  pred: PredictionOutput,
  marketOdds: MarketOdds
): SameMatchCombo[] {
  const m = pred.scoreMatrix;
  const g15 = pred.goalLines.find((g) => g.line === 1.5)!;
  const g25 = pred.goalLines.find((g) => g.line === 2.5)!;
  const g35 = pred.goalLines.find((g) => g.line === 3.5)!;

  // Estimate market-adjusted SGP multiplier based on bookmaker vs fair odds ratio
  const avgOverround =
    (1 / marketOdds.home + 1 / marketOdds.draw + 1 / marketOdds.away) / 1;
  const marginFactor = Math.max(0.88, Math.min(0.95, 1 / Math.max(1.04, avgOverround)));

  const specs: Array<{
    id: string;
    label: string;
    description: string;
    jointProb: number;
    indepProb: number;
  }> = [
    {
      id: 'sgp-1-o15',
      label: `${home.shortName} gana y Más de 1.5 Goles`,
      description: 'Victoria local con al menos 2 goles totales en el partido',
      jointProb: sumMatrixWhere(m, (h, a) => h > a && h + a > 1.5),
      indepProb: pred.homeWinProb * g15.overProb,
    },
    {
      id: 'sgp-1-o25',
      label: `${home.shortName} gana y Más de 2.5 Goles`,
      description: 'Victoria local en partido abierto (3+ goles totales)',
      jointProb: sumMatrixWhere(m, (h, a) => h > a && h + a > 2.5),
      indepProb: pred.homeWinProb * g25.overProb,
    },
    {
      id: 'sgp-1-btts',
      label: `${home.shortName} gana y Ambos Marcan`,
      description: 'Triunfo local concediendo al menos 1 gol (ej. 2-1, 3-1)',
      jointProb: sumMatrixWhere(m, (h, a) => h > a && h > 0 && a > 0),
      indepProb: pred.homeWinProb * pred.bttsYesProb,
    },
    {
      id: 'sgp-1-cs',
      label: `${home.shortName} gana a cero`,
      description: 'Victoria local manteniendo la portería imbatida',
      jointProb: sumMatrixWhere(m, (h, a) => h > a && a === 0),
      indepProb: pred.homeWinProb * pred.homeCleanSheetProb,
    },
    {
      id: 'sgp-1x-u35',
      label: `1X (${home.shortName}/Emp) y Menos de 3.5 Goles`,
      description: 'Local no pierde en encuentro controlado de máximo 3 goles',
      jointProb: sumMatrixWhere(m, (h, a) => h >= a && h + a < 3.5),
      indepProb: pred.doubleChance.oneX * g35.underProb,
    },
    {
      id: 'sgp-2-o15',
      label: `${away.shortName} gana y Más de 1.5 Goles`,
      description: 'Victoria visitante con al menos 2 goles totales',
      jointProb: sumMatrixWhere(m, (h, a) => a > h && h + a > 1.5),
      indepProb: pred.awayWinProb * g15.overProb,
    },
    {
      id: 'sgp-x2-btts',
      label: `X2 (Emp/${away.shortName}) y Ambos Marcan`,
      description: 'Visitante puntúa en un partido con goles de ambos lados',
      jointProb: sumMatrixWhere(m, (h, a) => a >= h && h > 0 && a > 0),
      indepProb: pred.doubleChance.xTwo * pred.bttsYesProb,
    },
    {
      id: 'sgp-x-btts',
      label: 'Empate y Ambos Marcan',
      description: 'Igualada con goles (1-1, 2-2, 3-3...)',
      jointProb: sumMatrixWhere(m, (h, a) => h === a && h > 0),
      indepProb: pred.drawProb * pred.bttsYesProb,
    },
  ];

  return specs
    .map((s) => {
      const fairOdds = Number((1 / s.jointProb).toFixed(2));
      const correlationFactor = s.jointProb / Math.max(0.0001, s.indepProb);
      // Bookmaker SGP typically prices near naive independent odds * margin when positive corr exists
      const estimatedBookOdds = Number(
        Math.max(1.12, fairOdds * marginFactor).toFixed(2)
      );
      const evPercent = (s.jointProb * estimatedBookOdds - 1) * 100;
      return {
        id: s.id,
        label: s.label,
        description: s.description,
        jointProb: s.jointProb,
        independentProb: s.indepProb,
        correlationFactor,
        fairOdds,
        estimatedBookOdds,
        evPercent,
      };
    })
    .sort((a, b) => b.jointProb - a.jointProb);
}

export function evaluateComboMetrics(
  legs: ComboLeg[],
  kellyFraction: number
): {
  combinedProb: number;
  combinedFairOdds: number;
  combinedBookOdds: number;
  combinedEvPercent: number;
  kellyStakePct: number;
} {
  if (legs.length === 0) {
    return {
      combinedProb: 0,
      combinedFairOdds: 0,
      combinedBookOdds: 0,
      combinedEvPercent: 0,
      kellyStakePct: 0,
    };
  }
  const combinedProb = legs.reduce((acc, l) => acc * l.modelProb, 1);
  const combinedBookOdds = Number(
    legs.reduce((acc, l) => acc * l.bookOdds, 1).toFixed(2)
  );
  const combinedFairOdds = Number(
    (1 / Math.max(0.0001, combinedProb)).toFixed(2)
  );
  const evalRes = evaluateBetValue(combinedProb, combinedBookOdds, kellyFraction);
  return {
    combinedProb,
    combinedFairOdds,
    combinedBookOdds,
    combinedEvPercent: evalRes.evPercent,
    kellyStakePct: evalRes.kellyStakePct,
  };
}

export function collectFixtureCandidates(
  teams: TeamProfile[],
  fixtures: UpcomingFixture[],
  modelConfig: ModelConfig,
  leagueFilter: 'all' | LeagueId | 'ucl' = 'all',
  maxDaysAhead: number = 14
): ComboLeg[] {
  const now = Date.now();
  const maxTime = now + maxDaysAhead * 24 * 60 * 60 * 1000;
  const candidates: ComboLeg[] = [];

  for (const fixture of fixtures) {
    if (fixture.status?.includes('FULL_TIME')) continue;
    if (leagueFilter !== 'all' && fixture.leagueId !== leagueFilter) continue;

    if (fixture.isoDate) {
      const ts = new Date(fixture.isoDate).getTime();
      if (!Number.isNaN(ts) && ts > maxTime) continue;
    }

    const home = teams.find((t) => t.id === fixture.homeTeamId);
    const away = teams.find((t) => t.id === fixture.awayTeamId);
    if (!home || !away) continue;

    const pred = predictMatch(home, away, modelConfig);
    const odds = fixture.marketOdds ?? synthesizeMarketOdds(pred);
    const g15 = pred.goalLines.find((g) => g.line === 1.5)!;
    const g25 = pred.goalLines.find((g) => g.line === 2.5)!;

    const fixtureLabel = `${home.name} vs ${away.name}`;
    const dc1XBook = Number(((1 / pred.doubleChance.oneX) * 0.95).toFixed(2));
    const dcX2Book = Number(((1 / pred.doubleChance.xTwo) * 0.95).toFixed(2));

    const rawLegs: Array<Omit<ComboLeg, 'evPercent' | 'fairOdds'>> = [
      {
        fixtureId: fixture.id,
        fixtureLabel,
        competition: fixture.competition,
        date: fixture.date,
        isoDate: fixture.isoDate,
        market: 'Resultado Final (1X2)',
        selection: `1 - ${home.name}`,
        category: '1X2',
        modelProb: pred.homeWinProb,
        bookOdds: odds.home,
        totalXg: pred.totalExpectedGoals,
      },
      {
        fixtureId: fixture.id,
        fixtureLabel,
        competition: fixture.competition,
        date: fixture.date,
        isoDate: fixture.isoDate,
        market: 'Resultado Final (1X2)',
        selection: `2 - ${away.name}`,
        category: '1X2',
        modelProb: pred.awayWinProb,
        bookOdds: odds.away,
        totalXg: pred.totalExpectedGoals,
      },
      {
        fixtureId: fixture.id,
        fixtureLabel,
        competition: fixture.competition,
        date: fixture.date,
        isoDate: fixture.isoDate,
        market: 'Doble Oportunidad',
        selection: `1X (${home.shortName} o Empate)`,
        category: 'double',
        modelProb: pred.doubleChance.oneX,
        bookOdds: Math.max(1.06, dc1XBook),
        totalXg: pred.totalExpectedGoals,
      },
      {
        fixtureId: fixture.id,
        fixtureLabel,
        competition: fixture.competition,
        date: fixture.date,
        isoDate: fixture.isoDate,
        market: 'Doble Oportunidad',
        selection: `X2 (Empate o ${away.shortName})`,
        category: 'double',
        modelProb: pred.doubleChance.xTwo,
        bookOdds: Math.max(1.06, dcX2Book),
        totalXg: pred.totalExpectedGoals,
      },
      {
        fixtureId: fixture.id,
        fixtureLabel,
        competition: fixture.competition,
        date: fixture.date,
        isoDate: fixture.isoDate,
        market: 'Total Goles',
        selection: 'Más de 1.5 Goles',
        category: 'goals',
        modelProb: g15.overProb,
        bookOdds: odds.over15,
        totalXg: pred.totalExpectedGoals,
      },
      {
        fixtureId: fixture.id,
        fixtureLabel,
        competition: fixture.competition,
        date: fixture.date,
        isoDate: fixture.isoDate,
        market: 'Total Goles',
        selection: 'Más de 2.5 Goles',
        category: 'goals',
        modelProb: g25.overProb,
        bookOdds: odds.over25,
        totalXg: pred.totalExpectedGoals,
      },
      {
        fixtureId: fixture.id,
        fixtureLabel,
        competition: fixture.competition,
        date: fixture.date,
        isoDate: fixture.isoDate,
        market: 'Total Goles',
        selection: 'Menos de 2.5 Goles',
        category: 'goals',
        modelProb: g25.underProb,
        bookOdds: odds.under25,
        totalXg: pred.totalExpectedGoals,
      },
      {
        fixtureId: fixture.id,
        fixtureLabel,
        competition: fixture.competition,
        date: fixture.date,
        isoDate: fixture.isoDate,
        market: 'Ambos Marcan',
        selection: 'Sí (Ambos anotan)',
        category: 'btts',
        modelProb: pred.bttsYesProb,
        bookOdds: odds.bttsYes,
        totalXg: pred.totalExpectedGoals,
      },
    ];

    for (const leg of rawLegs) {
      const ev = evaluateBetValue(leg.modelProb, leg.bookOdds, modelConfig.kellyFraction);
      candidates.push({
        ...leg,
        fairOdds: Number((1 / Math.max(0.001, leg.modelProb)).toFixed(2)),
        evPercent: ev.evPercent,
      });
    }
  }

  return candidates;
}

function pickUniqueMatchLegs(
  sortedCandidates: ComboLeg[],
  targetLegs: number
): ComboLeg[] {
  const chosen: ComboLeg[] = [];
  const usedFixtures = new Set<string>();
  for (const cand of sortedCandidates) {
    if (usedFixtures.has(cand.fixtureId)) continue;
    chosen.push(cand);
    usedFixtures.add(cand.fixtureId);
    if (chosen.length >= targetLegs) break;
  }
  return chosen;
}

export function generateMultiMatchCombos(
  teams: TeamProfile[],
  fixtures: UpcomingFixture[],
  modelConfig: ModelConfig,
  legCount: number = 3,
  leagueFilter: 'all' | LeagueId | 'ucl' = 'all',
  maxDaysAhead: number = 14
): { combos: MultiMatchCombo[]; topPool: ComboLeg[] } {
  const allCandidates = collectFixtureCandidates(
    teams,
    fixtures,
    modelConfig,
    leagueFilter,
    maxDaysAhead
  );

  // 1. Combo Conservador: highest probability legs (>= 65%) with reasonable EV (> -7%)
  const safePool = [...allCandidates]
    .filter((c) => c.modelProb >= 0.64 && c.evPercent >= -7 && c.bookOdds >= 1.12)
    .sort((a, b) => b.modelProb * 100 + b.evPercent - (a.modelProb * 100 + a.evPercent));
  const safeLegs = pickUniqueMatchLegs(safePool, legCount);

  // 2. Combo Equilibrado: solid probability (>= 52%) + positive/near-positive EV
  const balancedPool = [...allCandidates]
    .filter((c) => c.modelProb >= 0.50 && c.bookOdds >= 1.45)
    .sort(
      (a, b) =>
        b.modelProb * 45 + b.evPercent * 2.5 - (a.modelProb * 45 + a.evPercent * 2.5)
    );
  const balancedLegs = pickUniqueMatchLegs(balancedPool, legCount);

  // 3. Combo Máximo Valor (EV+): highest EV% picks with realistic probability (>= 32%)
  const valuePool = [...allCandidates]
    .filter((c) => c.modelProb >= 0.32 && c.evPercent > 0)
    .sort((a, b) => b.evPercent - a.evPercent);
  const valueLegs = pickUniqueMatchLegs(
    valuePool.length >= legCount
      ? valuePool
      : [...allCandidates].filter((c) => c.modelProb >= 0.35).sort((a, b) => b.evPercent - a.evPercent),
    legCount
  );

  // 4. Combo Especialista en Goles (Over 1.5 / Over 2.5 / BTTS Sí)
  const goalsPool = [...allCandidates]
    .filter(
      (c) =>
        (c.selection === 'Más de 2.5 Goles' || c.selection === 'Sí (Ambos anotan)') &&
        c.modelProb >= 0.50
    )
    .sort((a, b) => b.modelProb * 60 + b.evPercent * 2 - (a.modelProb * 60 + a.evPercent * 2));
  const goalsLegs = pickUniqueMatchLegs(goalsPool, legCount);

  const buildCombo = (
    id: string,
    strategy: MultiMatchCombo['strategy'],
    title: string,
    subtitle: string,
    legs: ComboLeg[]
  ): MultiMatchCombo => {
    const metrics = evaluateComboMetrics(legs, modelConfig.kellyFraction);
    return {
      id,
      strategy,
      title,
      subtitle,
      legs,
      ...metrics,
    };
  };

  const combos: MultiMatchCombo[] = [
    buildCombo(
      'combo-conservador',
      'conservador',
      'Combo Conservador (Alta Probabilidad)',
      'Selecciones de doble oportunidad, favoritos sólidos y líneas de +1.5 goles con mayor probabilidad estadística de acierto.',
      safeLegs
    ),
    buildCombo(
      'combo-equilibrado',
      'equilibrado',
      'Combo Equilibrado (Probabilidad + Cuota)',
      'Balance óptimo entre probabilidad real (>50%) y cuota atractiva para maximizar consistencia a mediano plazo.',
      balancedLegs
    ),
    buildCombo(
      'combo-valor',
      'valor',
      'Combo Valor Esperado (Máximo EV+)',
      'Combinada diseñada con las mayores ventajas matemáticas frente a las cuotas de casa según el modelo Poisson + Elo.',
      valueLegs
    ),
    buildCombo(
      'combo-goles',
      'goles',
      'Combo Especialista en Goles (+2.5 / BTTS)',
      'Enfocado en partidos con mayor xG combinado esperado y alta frecuencia histórica de anotación.',
      goalsLegs
    ),
  ].filter((c) => c.legs.length > 0);

  // Top unique-match pool for manual interactive builder
  const topPool = [...allCandidates]
    .filter((c) => c.modelProb >= 0.36)
    .sort((a, b) => b.evPercent + b.modelProb * 25 - (a.evPercent + a.modelProb * 25))
    .slice(0, 48);

  return { combos, topPool };
}
