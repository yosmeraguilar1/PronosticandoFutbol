export type LeagueId =
  | 'laliga'
  | 'premier'
  | 'seriea'
  | 'bundesliga'
  | 'ligue1';

export interface SplitStats {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  xgFor: number;
  xgAgainst: number;
  cleanSheets: number;
  bttsCount: number;
  over25Count: number;
  shotsPerGame: number;
  shotsOnTargetPerGame: number;
  possessionAvg: number;
  cornersAvg: number;
}

export interface SeasonHistory {
  season: string;
  position: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  xgFor: number;
  xgAgainst: number;
  over25Pct: number;
  bttsPct: number;
  cleanSheetPct: number;
  avgGoalsMatch: number;
}

export interface GoalTimingBucket {
  interval: string;
  scoredPct: number;
  concededPct: number;
}

export interface HistoricalMatch {
  id: string;
  date: string;
  competition: string;
  isHome: boolean;
  opponentName: string;
  goalsFor: number;
  goalsAgainst: number;
  xgFor: number;
  xgAgainst: number;
  possession: number;
  shotsOnTarget: number;
  corners: number;
  result: 'V' | 'E' | 'D';
}

export interface TeamProfile {
  id: string;
  espnId?: string;
  espnLeague?: string;
  logoUrl?: string;
  name: string;
  shortName: string;
  leagueId: LeagueId;
  leagueName: string;
  country: string;
  primaryColor: string;
  secondaryColor: string;
  elo: number;
  eloHistory: number[];
  homeStats: SplitStats;
  awayStats: SplitStats;
  seasons: SeasonHistory[];
  goalTiming: GoalTimingBucket[];
  recentMatches: HistoricalMatch[];
  hasLoadedSchedule?: boolean;
}

export interface LeagueBaseline {
  id: LeagueId;
  name: string;
  country: string;
  avgHomeGoals: number;
  avgAwayGoals: number;
  avgTotalGoals: number;
  over25Rate: number;
  bttsRate: number;
  homeWinRate: number;
  drawRate: number;
  awayWinRate: number;
}

export interface MarketOdds {
  home: number;
  draw: number;
  away: number;
  over15: number;
  under15: number;
  over25: number;
  under25: number;
  over35: number;
  under35: number;
  bttsYes: number;
  bttsNo: number;
}

export interface UpcomingFixture {
  id: string;
  homeTeamId: string;
  awayTeamId: string;
  competition: string;
  leagueId: LeagueId | 'ucl';
  isoDate?: string;
  date: string;
  time: string;
  matchday: string;
  status?: string;
  scoreDisplay?: string;
  oddsSource?: string;
  marketOdds: MarketOdds | null;
}

export interface H2HMatchRecord {
  date: string;
  competition: string;
  homeTeamName: string;
  awayTeamName: string;
  homeGoals: number;
  awayGoals: number;
}

export interface ModelConfig {
  homeAdvantageWeight: number; // 0.85 to 1.25 (default 1.0)
  recentFormWeight: number; // 0.0 to 0.65 (default 0.30)
  xgBlendWeight: number; // 0.0 to 0.60 (default 0.25)
  eloImpactWeight: number; // 0.0 to 0.50 (default 0.20)
  dixonColesRho: number; // -0.18 to 0.0 (default -0.09)
  kellyFraction: number; // 0.125 to 1.0 (default 0.25)
}

export interface ScoreCell {
  homeGoals: number;
  awayGoals: number;
  probability: number;
  fairOdds: number;
}

export interface GoalLineMarket {
  line: number;
  overProb: number;
  underProb: number;
  overFairOdds: number;
  underFairOdds: number;
}

export interface AsianHandicapLine {
  label: string;
  homeProb: number;
  pushProb: number;
  awayProb: number;
  homeFairOdds: number;
  awayFairOdds: number;
}

export interface PredictionOutput {
  homeLambda: number;
  awayLambda: number;
  totalExpectedGoals: number;
  homeWinProb: number;
  drawProb: number;
  awayWinProb: number;
  doubleChance: {
    oneX: number;
    oneTwo: number;
    xTwo: number;
  };
  bttsYesProb: number;
  bttsNoProb: number;
  homeCleanSheetProb: number;
  awayCleanSheetProb: number;
  goalLines: GoalLineMarket[];
  homeGoalDistribution: number[]; // index 0..6
  awayGoalDistribution: number[]; // index 0..6
  totalGoalDistribution: { label: string; probability: number }[];
  scoreMatrix: ScoreCell[][]; // [home][away] 0..6
  topScorelines: ScoreCell[];
  asianHandicaps: AsianHandicapLine[];
  mostLikelyOutcome: '1' | 'X' | '2';
  recommendedGoalMarket: string;
  eloDiff: number;
}

export interface BetSlipPick {
  id: string;
  fixtureLabel: string;
  competition: string;
  market: string;
  selection: string;
  modelProb: number;
  fairOdds: number;
  bookOdds: number;
  evPercent: number;
  recommendedStake: number;
  customStake: number;
  createdAt: string;
}
