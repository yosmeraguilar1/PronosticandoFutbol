import { LEAGUE_BASELINES } from '../data/footballData';
import {
  AsianHandicapLine,
  GoalLineMarket,
  MarketOdds,
  ModelConfig,
  PredictionOutput,
  ScoreCell,
  TeamProfile,
} from '../types/football';

export const DEFAULT_MODEL_CONFIG: ModelConfig = {
  homeAdvantageWeight: 1.0,
  recentFormWeight: 0.30,
  xgBlendWeight: 0.25,
  eloImpactWeight: 0.20,
  dixonColesRho: -0.09,
  kellyFraction: 0.25,
};

const MAX_GOALS = 6;

function factorial(n: number): number {
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function poissonPMF(k: number, lambda: number): number {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  return (Math.exp(-lambda) * Math.pow(lambda, k)) / factorial(k);
}

/**
 * Dixon-Coles low-score correlation adjustment factor tau(x, y, lambda, mu, rho)
 */
function dixonColesTau(
  x: number,
  y: number,
  lambda: number,
  mu: number,
  rho: number
): number {
  if (x === 0 && y === 0) return 1 - lambda * mu * rho;
  if (x === 0 && y === 1) return 1 + lambda * rho;
  if (x === 1 && y === 0) return 1 + mu * rho;
  if (x === 1 && y === 1) return 1 - rho;
  return 1;
}

function computeWeightedRecentRates(team: TeamProfile, xgWeight: number) {
  const matches = team.recentMatches.slice(0, 8);
  if (matches.length === 0) {
    return {
      gfPerMatch: (team.homeStats.goalsFor + team.awayStats.goalsFor) / (team.homeStats.played + team.awayStats.played),
      gaPerMatch: (team.homeStats.goalsAgainst + team.awayStats.goalsAgainst) / (team.homeStats.played + team.awayStats.played),
    };
  }

  let totalWeight = 0;
  let weightedGF = 0;
  let weightedGA = 0;

  matches.forEach((m, idx) => {
    const w = Math.exp(-0.16 * idx);
    const blendedGF = m.goalsFor * (1 - xgWeight) + m.xgFor * xgWeight;
    const blendedGA = m.goalsAgainst * (1 - xgWeight) + m.xgAgainst * xgWeight;
    weightedGF += blendedGF * w;
    weightedGA += blendedGA * w;
    totalWeight += w;
  });

  return {
    gfPerMatch: weightedGF / totalWeight,
    gaPerMatch: weightedGA / totalWeight,
  };
}

export function predictMatch(
  home: TeamProfile,
  away: TeamProfile,
  config: ModelConfig = DEFAULT_MODEL_CONFIG
): PredictionOutput {
  const homeLeague = LEAGUE_BASELINES[home.leagueId];
  const awayLeague = LEAGUE_BASELINES[away.leagueId];

  // Cross-league neutral baseline when comparing teams across different leagues
  const avgHomeLeagueGoals = (homeLeague.avgHomeGoals + awayLeague.avgHomeGoals) / 2;
  const avgAwayLeagueGoals = (homeLeague.avgAwayGoals + awayLeague.avgAwayGoals) / 2;

  // Season Home & Away attack/defense rates blended with xG
  const homeSeasonGF =
    (home.homeStats.goalsFor * (1 - config.xgBlendWeight) +
      home.homeStats.xgFor * config.xgBlendWeight) /
    home.homeStats.played;
  const homeSeasonGA =
    (home.homeStats.goalsAgainst * (1 - config.xgBlendWeight) +
      home.homeStats.xgAgainst * config.xgBlendWeight) /
    home.homeStats.played;

  const awaySeasonGF =
    (away.awayStats.goalsFor * (1 - config.xgBlendWeight) +
      away.awayStats.xgFor * config.xgBlendWeight) /
    away.awayStats.played;
  const awaySeasonGA =
    (away.awayStats.goalsAgainst * (1 - config.xgBlendWeight) +
      away.awayStats.xgAgainst * config.xgBlendWeight) /
    away.awayStats.played;

  // Recent form weighted rates
  const homeRecent = computeWeightedRecentRates(home, config.xgBlendWeight);
  const awayRecent = computeWeightedRecentRates(away, config.xgBlendWeight);

  // Blend season split with recent form (scaled slightly for venue)
  const fW = config.recentFormWeight;
  const homeAttackRate = homeSeasonGF * (1 - fW) + homeRecent.gfPerMatch * 1.07 * fW;
  const homeDefenseRate = homeSeasonGA * (1 - fW) + homeRecent.gaPerMatch * 0.93 * fW;

  const awayAttackRate = awaySeasonGF * (1 - fW) + awayRecent.gfPerMatch * 0.93 * fW;
  const awayDefenseRate = awaySeasonGA * (1 - fW) + awayRecent.gaPerMatch * 1.07 * fW;

  // Attack & Defense strength indices relative to league average
  const homeAttackStrength = homeAttackRate / homeLeague.avgHomeGoals;
  const homeDefenseStrength = homeDefenseRate / homeLeague.avgAwayGoals;

  const awayAttackStrength = awayAttackRate / awayLeague.avgAwayGoals;
  const awayDefenseStrength = awayDefenseRate / awayLeague.avgHomeGoals;

  // Elo adjustment multiplier (smoothly bounded)
  const eloDiff = home.elo - away.elo;
  const eloMultiplierHome = Math.exp((eloDiff / 1000) * config.eloImpactWeight);
  const eloMultiplierAway = Math.exp((-eloDiff / 1000) * config.eloImpactWeight);

  // Raw Expected Goals (Lambdas)
  const rawHomeLambda =
    avgHomeLeagueGoals *
    homeAttackStrength *
    awayDefenseStrength *
    config.homeAdvantageWeight *
    eloMultiplierHome;

  const rawAwayLambda =
    avgAwayLeagueGoals *
    awayAttackStrength *
    homeDefenseStrength *
    (2 - config.homeAdvantageWeight) *
    eloMultiplierAway;

  const homeLambda = Math.max(0.28, Math.min(4.2, Number(rawHomeLambda.toFixed(3))));
  const awayLambda = Math.max(0.22, Math.min(3.8, Number(rawAwayLambda.toFixed(3))));

  // Build 7x7 Dixon-Coles Adjusted Poisson Matrix
  const rawMatrix: number[][] = [];
  let sumProb = 0;

  for (let h = 0; h <= MAX_GOALS; h++) {
    rawMatrix[h] = [];
    for (let a = 0; a <= MAX_GOALS; a++) {
      const baseP = poissonPMF(h, homeLambda) * poissonPMF(a, awayLambda);
      const tau = Math.max(0.01, dixonColesTau(h, a, homeLambda, awayLambda, config.dixonColesRho));
      const p = baseP * tau;
      rawMatrix[h][a] = p;
      sumProb += p;
    }
  }

  const scoreMatrix: ScoreCell[][] = [];
  const allCells: ScoreCell[] = [];
  const homeGoalDistribution = new Array(MAX_GOALS + 1).fill(0);
  const awayGoalDistribution = new Array(MAX_GOALS + 1).fill(0);
  const totalGoalProbs = new Array(MAX_GOALS * 2 + 1).fill(0);

  let homeWinProb = 0;
  let drawProb = 0;
  let awayWinProb = 0;
  let bttsYesProb = 0;
  let homeCleanSheetProb = 0;
  let awayCleanSheetProb = 0;

  for (let h = 0; h <= MAX_GOALS; h++) {
    scoreMatrix[h] = [];
    for (let a = 0; a <= MAX_GOALS; a++) {
      const prob = rawMatrix[h][a] / sumProb;
      const cell: ScoreCell = {
        homeGoals: h,
        awayGoals: a,
        probability: prob,
        fairOdds: prob > 0.0005 ? Number((1 / prob).toFixed(2)) : 999,
      };
      scoreMatrix[h][a] = cell;
      allCells.push(cell);

      homeGoalDistribution[h] += prob;
      awayGoalDistribution[a] += prob;
      totalGoalProbs[h + a] += prob;

      if (h > a) homeWinProb += prob;
      else if (h === a) drawProb += prob;
      else awayWinProb += prob;

      if (h > 0 && a > 0) bttsYesProb += prob;
      if (a === 0) homeCleanSheetProb += prob;
      if (h === 0) awayCleanSheetProb += prob;
    }
  }

  const topScorelines = [...allCells]
    .sort((a, b) => b.probability - a.probability)
    .slice(0, 8);

  const lines = [0.5, 1.5, 2.5, 3.5, 4.5];
  const goalLines: GoalLineMarket[] = lines.map((line) => {
    let overProb = 0;
    for (let h = 0; h <= MAX_GOALS; h++) {
      for (let a = 0; a <= MAX_GOALS; a++) {
        if (h + a > line) overProb += scoreMatrix[h][a].probability;
      }
    }
    const underProb = Math.max(0.001, 1 - overProb);
    return {
      line,
      overProb,
      underProb,
      overFairOdds: Number((1 / Math.max(0.001, overProb)).toFixed(2)),
      underFairOdds: Number((1 / underProb).toFixed(2)),
    };
  });

  const totalGoalDistribution = [
    { label: '0', probability: totalGoalProbs[0] },
    { label: '1', probability: totalGoalProbs[1] },
    { label: '2', probability: totalGoalProbs[2] },
    { label: '3', probability: totalGoalProbs[3] },
    { label: '4', probability: totalGoalProbs[4] },
    { label: '5+', probability: totalGoalProbs.slice(5).reduce((s, v) => s + v, 0) },
  ];

  // Asian Handicap calculations
  const ahSpecs = [
    { label: '-1.5', handicap: -1.5 },
    { label: '-0.5', handicap: -0.5 },
    { label: '0.0 (DNB)', handicap: 0.0 },
    { label: '+0.5', handicap: 0.5 },
    { label: '+1.5', handicap: 1.5 },
  ];

  const asianHandicaps: AsianHandicapLine[] = ahSpecs.map((spec) => {
    let hWin = 0;
    let push = 0;
    let aWin = 0;
    for (let h = 0; h <= MAX_GOALS; h++) {
      for (let a = 0; a <= MAX_GOALS; a++) {
        const diff = h + spec.handicap - a;
        const p = scoreMatrix[h][a].probability;
        if (diff > 0) hWin += p;
        else if (diff === 0) push += p;
        else aWin += p;
      }
    }
    const effectiveHome = hWin / Math.max(0.001, 1 - push);
    const effectiveAway = aWin / Math.max(0.001, 1 - push);
    return {
      label: spec.label,
      homeProb: hWin,
      pushProb: push,
      awayProb: aWin,
      homeFairOdds: Number((1 / Math.max(0.001, effectiveHome)).toFixed(2)),
      awayFairOdds: Number((1 / Math.max(0.001, effectiveAway)).toFixed(2)),
    };
  });

  const mostLikelyOutcome: '1' | 'X' | '2' =
    homeWinProb >= drawProb && homeWinProb >= awayWinProb
      ? '1'
      : awayWinProb >= homeWinProb && awayWinProb >= drawProb
      ? '2'
      : 'X';

  const over25 = goalLines.find((g) => g.line === 2.5)!;
  const recommendedGoalMarket =
    over25.overProb >= 0.54
      ? `Más de 2.5 Goles (${(over25.overProb * 100).toFixed(1)}%)`
      : over25.underProb >= 0.54
      ? `Menos de 2.5 Goles (${(over25.underProb * 100).toFixed(1)}%)`
      : bttsYesProb >= 0.55
      ? `Ambos Marcan: Sí (${(bttsYesProb * 100).toFixed(1)}%)`
      : `Más de 1.5 Goles (${(goalLines[1].overProb * 100).toFixed(1)}%)`;

  return {
    homeLambda,
    awayLambda,
    totalExpectedGoals: Number((homeLambda + awayLambda).toFixed(2)),
    homeWinProb,
    drawProb,
    awayWinProb,
    doubleChance: {
      oneX: homeWinProb + drawProb,
      oneTwo: homeWinProb + awayWinProb,
      xTwo: drawProb + awayWinProb,
    },
    bttsYesProb,
    bttsNoProb: 1 - bttsYesProb,
    homeCleanSheetProb,
    awayCleanSheetProb,
    goalLines,
    homeGoalDistribution,
    awayGoalDistribution,
    totalGoalDistribution,
    scoreMatrix,
    topScorelines,
    asianHandicaps,
    mostLikelyOutcome,
    recommendedGoalMarket,
    eloDiff,
  };
}

/**
 * Synthesizes realistic market odds (with ~5.5% bookmaker margin) for any custom matchup
 */
export function synthesizeMarketOdds(pred: PredictionOutput): MarketOdds {
  const margin = 0.948;
  const toBook = (prob: number) =>
    Number(Math.max(1.04, Math.min(28.0, margin / Math.max(0.03, prob))).toFixed(2));

  const g15 = pred.goalLines.find((g) => g.line === 1.5)!;
  const g25 = pred.goalLines.find((g) => g.line === 2.5)!;
  const g35 = pred.goalLines.find((g) => g.line === 3.5)!;

  return {
    home: toBook(pred.homeWinProb),
    draw: toBook(pred.drawProb),
    away: toBook(pred.awayWinProb),
    over15: toBook(g15.overProb),
    under15: toBook(g15.underProb),
    over25: toBook(g25.overProb),
    under25: toBook(g25.underProb),
    over35: toBook(g35.overProb),
    under35: toBook(g35.underProb),
    bttsYes: toBook(pred.bttsYesProb),
    bttsNo: toBook(pred.bttsNoProb),
  };
}

export interface ValueEvaluation {
  impliedBookProb: number;
  edgePercent: number;
  evPercent: number;
  kellyStakePct: number;
  hasValue: boolean;
}

export function evaluateBetValue(
  modelProb: number,
  bookOdds: number,
  kellyFraction: number = 0.25
): ValueEvaluation {
  const safeOdds = Math.max(1.01, bookOdds);
  const impliedBookProb = 1 / safeOdds;
  const evPercent = (modelProb * safeOdds - 1) * 100;
  const edgePercent = (modelProb - impliedBookProb) * 100;

  // Kelly Criterion: f* = (bp - q) / b, where b = odds - 1, p = modelProb, q = 1 - p
  const b = safeOdds - 1;
  const fullKelly = (b * modelProb - (1 - modelProb)) / b;
  const kellyStakePct = Math.max(0, Math.min(12, fullKelly * kellyFraction * 100));

  return {
    impliedBookProb,
    edgePercent,
    evPercent,
    kellyStakePct,
    hasValue: evPercent > 1.5,
  };
}
