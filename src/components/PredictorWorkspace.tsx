import React, { useMemo } from 'react';
import {
  ArrowLeftRight,
  SlidersHorizontal,
  Plus,
  RotateCcw,
  ArrowUpRight,
} from 'lucide-react';
import {
  LEAGUE_BASELINES,
  getHeadToHeadHistory,
} from '../data/footballData';
import {
  DEFAULT_MODEL_CONFIG,
  evaluateBetValue,
  predictMatch,
} from '../engine/poissonModel';
import { generateSameMatchCombos } from '../engine/comboEngine';
import {
  MarketOdds,
  ModelConfig,
  ScoreCell,
  TeamProfile,
  UpcomingFixture,
} from '../types/football';
import { TeamCrest } from './TeamCrest';
import { ScoreMatrixHeatmap } from './ScoreMatrixHeatmap';
import { GoalDistributionChart } from './GoalDistributionChart';
import { HistoricalComparisonCharts } from './HistoricalComparisonCharts';

interface PredictorWorkspaceProps {
  teams: TeamProfile[];
  upcomingFixtures: UpcomingFixture[];
  selectedFixtureId: string;
  homeTeamId: string;
  awayTeamId: string;
  marketOdds: MarketOdds;
  modelConfig: ModelConfig;
  onSelectHomeTeam: (id: string) => void;
  onSelectAwayTeam: (id: string) => void;
  onSwapTeams: () => void;
  onLoadFixture: (fixtureId: string) => void;
  onUpdateOdd: (key: keyof MarketOdds, value: number) => void;
  onResetOdds: () => void;
  onUpdateModelConfig: (next: ModelConfig) => void;
  onAddPickToSlip: (params: {
    fixtureLabel: string;
    competition: string;
    market: string;
    selection: string;
    modelProb: number;
    bookOdds: number;
  }) => void;
  onInspectTeamHistory: (teamId: string) => void;
  showCalibration: boolean;
  onToggleCalibration: () => void;
}

export const PredictorWorkspace: React.FC<PredictorWorkspaceProps> = ({
  teams,
  upcomingFixtures,
  selectedFixtureId,
  homeTeamId,
  awayTeamId,
  marketOdds,
  modelConfig,
  onSelectHomeTeam,
  onSelectAwayTeam,
  onSwapTeams,
  onLoadFixture,
  onUpdateOdd,
  onResetOdds,
  onUpdateModelConfig,
  onAddPickToSlip,
  onInspectTeamHistory,
  showCalibration,
  onToggleCalibration,
}) => {

  const homeTeam = useMemo(
    () => teams.find((t) => t.id === homeTeamId) || teams[0],
    [teams, homeTeamId]
  );
  const awayTeam = useMemo(
    () => teams.find((t) => t.id === awayTeamId) || teams[1],
    [teams, awayTeamId]
  );

  const prediction = useMemo(
    () => predictMatch(homeTeam, awayTeam, modelConfig),
    [homeTeam, awayTeam, modelConfig]
  );

  const sameMatchCombos = useMemo(
    () => generateSameMatchCombos(homeTeam, awayTeam, prediction, marketOdds),
    [homeTeam, awayTeam, prediction, marketOdds]
  );

  const h2hHistory = useMemo(
    () => getHeadToHeadHistory(homeTeam, awayTeam),
    [homeTeam, awayTeam]
  );

  const competitionLabel =
    homeTeam.leagueId === awayTeam.leagueId
      ? homeTeam.leagueName
      : 'Cruce Internacional (UEFA)';
  const fixtureLabel = `${homeTeam.name} vs ${awayTeam.name}`;

  const eval1 = evaluateBetValue(
    prediction.homeWinProb,
    marketOdds.home,
    modelConfig.kellyFraction
  );
  const evalX = evaluateBetValue(
    prediction.drawProb,
    marketOdds.draw,
    modelConfig.kellyFraction
  );
  const eval2 = evaluateBetValue(
    prediction.awayWinProb,
    marketOdds.away,
    modelConfig.kellyFraction
  );

  const teamsByLeague = useMemo(() => {
    const groups: Record<string, TeamProfile[]> = {};
    teams.forEach((t) => {
      if (!groups[t.leagueId]) groups[t.leagueId] = [];
      groups[t.leagueId].push(t);
    });
    return groups;
  }, [teams]);

  const handleScorelinePick = (cell: ScoreCell) => {
    const impliedBook = Number((cell.fairOdds * 0.92).toFixed(2));
    onAddPickToSlip({
      fixtureLabel,
      competition: competitionLabel,
      market: 'Marcador Exacto',
      selection: `${cell.homeGoals}-${cell.awayGoals}`,
      modelProb: cell.probability,
      bookOdds: Math.max(1.05, impliedBook),
    });
  };

  const renderFormStrip = (team: TeamProfile) => {
    return (
      <div className="flex items-center gap-1 font-mono text-[11px]">
        {team.recentMatches.slice(0, 6).map((m) => (
          <span
            key={m.id}
            title={`${m.date} vs ${m.opponentName} (${m.goalsFor}-${m.goalsAgainst})`}
            className={`w-5 h-5 inline-flex items-center justify-center rounded-sm font-semibold ${
              m.result === 'V'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : m.result === 'E'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
            }`}
          >
            {m.result}
          </span>
        ))}
      </div>
    );
  };

  const h2hSummary = useMemo(() => {
    let homeWins = 0;
    let draws = 0;
    let awayWins = 0;
    let totalGoals = 0;
    let over25 = 0;
    let btts = 0;

    h2hHistory.forEach((m) => {
      totalGoals += m.homeGoals + m.awayGoals;
      if (m.homeGoals + m.awayGoals > 2.5) over25++;
      if (m.homeGoals > 0 && m.awayGoals > 0) btts++;

      if (m.homeGoals === m.awayGoals) {
        draws++;
      } else {
        const winner = m.homeGoals > m.awayGoals ? m.homeTeamName : m.awayTeamName;
        if (winner === homeTeam.name) homeWins++;
        else awayWins++;
      }
    });

    return {
      homeWins,
      draws,
      awayWins,
      avgGoals: (totalGoals / Math.max(1, h2hHistory.length)).toFixed(2),
      over25Pct: Math.round((over25 / Math.max(1, h2hHistory.length)) * 100),
      bttsPct: Math.round((btts / Math.max(1, h2hHistory.length)) * 100),
    };
  }, [h2hHistory, homeTeam.name]);

  return (
    <div className="space-y-6">
      {/* Match Selection & Quick Fixture Bar */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <label htmlFor="fixture-preset" className="text-xs font-medium text-slate-400 shrink-0">
              Partido de cartelera:
            </label>
            <select
              id="fixture-preset"
              value={selectedFixtureId}
              onChange={(e) => onLoadFixture(e.target.value)}
              className="w-full sm:max-w-md min-h-[40px] rounded-md border border-slate-700 bg-[#0B111A] px-3 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
            >
              <option value="">-- Partido personalizado --</option>
              {upcomingFixtures.map((f) => {
                const h = teams.find((t) => t.id === f.homeTeamId);
                const a = teams.find((t) => t.id === f.awayTeamId);
                const dateLabel = f.isoDate
                  ? new Date(f.isoDate).toLocaleDateString('es-ES', {
                      day: '2-digit',
                      month: 'short',
                    })
                  : f.date;
                return (
                  <option key={f.id} value={f.id}>
                    {dateLabel} · {f.competition} · {h?.name} vs {a?.name}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetOdds}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 min-h-[40px] text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurar cuotas</span>
            </button>
            <button
              type="button"
              onClick={onToggleCalibration}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-md border px-3 min-h-[40px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showCalibration
                  ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-600'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Calibrar modelo</span>
            </button>
          </div>
        </div>

        {/* Team Pickers */}
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-4">
          <div className="flex items-center justify-between gap-4 rounded-md border border-slate-800 bg-[#0D1420] p-3.5">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <TeamCrest team={homeTeam} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] text-sky-400 font-medium">
                  Equipo Local · {homeTeam.leagueName}
                </div>
                <select
                  aria-label="Seleccionar Equipo Local"
                  value={homeTeam.id}
                  onChange={(e) => onSelectHomeTeam(e.target.value)}
                  className="mt-0.5 w-full bg-transparent text-base font-semibold text-slate-100 focus:outline-none cursor-pointer"
                >
                  {Object.entries(teamsByLeague).map(([lid, list]) => (
                    <optgroup
                      key={lid}
                      label={LEAGUE_BASELINES[lid as keyof typeof LEAGUE_BASELINES].name}
                      className="bg-[#0B111A] text-slate-300"
                    >
                      {list.map((t) => (
                        <option
                          key={t.id}
                          value={t.id}
                          disabled={t.id === awayTeam.id}
                          className="bg-[#0B111A] text-slate-100"
                        >
                          {t.name} (Elo {t.elo})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <div className="mt-1.5 flex items-center gap-3">
                  {renderFormStrip(homeTeam)}
                  <button
                    type="button"
                    onClick={() => onInspectTeamHistory(homeTeam.id)}
                    className="inline-flex items-center gap-0.5 text-[11px] text-slate-400 hover:text-sky-400 transition-colors whitespace-nowrap"
                  >
                    <span>Ver historial</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[11px] text-slate-400">xG Esperado</div>
              <div className="text-2xl font-mono font-semibold text-sky-400 tabular-nums">
                {prediction.homeLambda.toFixed(2)}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onSwapTeams}
            title="Invertir local y visitante"
            className="mx-auto inline-flex items-center justify-center w-11 h-11 rounded-md border border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-500 hover:text-sky-300 transition-colors"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <div className="flex items-center justify-between gap-4 rounded-md border border-slate-800 bg-[#0D1420] p-3.5">
            <div className="text-left shrink-0">
              <div className="text-[11px] text-slate-400">xG Esperado</div>
              <div className="text-2xl font-mono font-semibold text-amber-400 tabular-nums">
                {prediction.awayLambda.toFixed(2)}
              </div>
            </div>
            <div className="flex items-center gap-3 min-w-0 flex-1 justify-end text-right">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] text-amber-400 font-medium">
                  Equipo Visitante · {awayTeam.leagueName}
                </div>
                <select
                  aria-label="Seleccionar Equipo Visitante"
                  value={awayTeam.id}
                  onChange={(e) => onSelectAwayTeam(e.target.value)}
                  className="mt-0.5 w-full bg-transparent text-right text-base font-semibold text-slate-100 focus:outline-none cursor-pointer"
                >
                  {Object.entries(teamsByLeague).map(([lid, list]) => (
                    <optgroup
                      key={lid}
                      label={LEAGUE_BASELINES[lid as keyof typeof LEAGUE_BASELINES].name}
                      className="bg-[#0B111A] text-slate-300"
                    >
                      {list.map((t) => (
                        <option
                          key={t.id}
                          value={t.id}
                          disabled={t.id === homeTeam.id}
                          className="bg-[#0B111A] text-slate-100"
                        >
                          {t.name} (Elo {t.elo})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <div className="mt-1.5 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => onInspectTeamHistory(awayTeam.id)}
                    className="inline-flex items-center gap-0.5 text-[11px] text-slate-400 hover:text-amber-400 transition-colors whitespace-nowrap"
                  >
                    <span>Ver historial</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                  {renderFormStrip(awayTeam)}
                </div>
              </div>
              <TeamCrest team={awayTeam} size="lg" />
            </div>
          </div>
        </div>

        {/* Collapsible Model Calibration Drawer */}
        {showCalibration && (
          <div className="mt-4 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-200">
                Parámetros del Modelo Estadístico (Poisson Dixon-Coles + Elo)
              </span>
              <button
                type="button"
                onClick={() => onUpdateModelConfig(DEFAULT_MODEL_CONFIG)}
                className="text-xs text-sky-400 hover:text-sky-300"
              >
                Restablecer parámetros base
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 text-xs">
              <div>
                <div className="flex justify-between text-slate-400 mb-1 font-mono tabular-nums">
                  <span>Ventaja Local</span>
                  <span className="text-slate-200">{modelConfig.homeAdvantageWeight.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min="0.88"
                  max="1.18"
                  step="0.01"
                  value={modelConfig.homeAdvantageWeight}
                  onChange={(e) =>
                    onUpdateModelConfig({
                      ...modelConfig,
                      homeAdvantageWeight: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-sky-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-400 mb-1 font-mono tabular-nums">
                  <span>Peso Forma Reciente</span>
                  <span className="text-slate-200">{Math.round(modelConfig.recentFormWeight * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="0.65"
                  step="0.05"
                  value={modelConfig.recentFormWeight}
                  onChange={(e) =>
                    onUpdateModelConfig({
                      ...modelConfig,
                      recentFormWeight: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-sky-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-400 mb-1 font-mono tabular-nums">
                  <span>Peso xG Histórico</span>
                  <span className="text-slate-200">{Math.round(modelConfig.xgBlendWeight * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="0.60"
                  step="0.05"
                  value={modelConfig.xgBlendWeight}
                  onChange={(e) =>
                    onUpdateModelConfig({
                      ...modelConfig,
                      xgBlendWeight: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-sky-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-400 mb-1 font-mono tabular-nums">
                  <span>Impacto Elo</span>
                  <span className="text-slate-200">{Math.round(modelConfig.eloImpactWeight * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="0.50"
                  step="0.05"
                  value={modelConfig.eloImpactWeight}
                  onChange={(e) =>
                    onUpdateModelConfig({
                      ...modelConfig,
                      eloImpactWeight: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-sky-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-400 mb-1 font-mono tabular-nums">
                  <span>Rho Dixon-Coles</span>
                  <span className="text-slate-200">{modelConfig.dixonColesRho.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="-0.18"
                  max="0"
                  step="0.01"
                  value={modelConfig.dixonColesRho}
                  onChange={(e) =>
                    onUpdateModelConfig({
                      ...modelConfig,
                      dixonColesRho: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-sky-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-400 mb-1 font-mono tabular-nums">
                  <span>Fracción Kelly</span>
                  <span className="text-slate-200">{modelConfig.kellyFraction.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min="0.125"
                  max="1.0"
                  step="0.125"
                  value={modelConfig.kellyFraction}
                  onChange={(e) =>
                    onUpdateModelConfig({
                      ...modelConfig,
                      kellyFraction: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-sky-500"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Main Outcome 1X2 + Double Chance + Asian Handicap */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Predicción de Resultado Final (1X2) y Hándicap Asiático
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {competitionLabel} · Diferencia Elo:{' '}
              <span className="font-mono text-slate-200">
                {prediction.eloDiff >= 0 ? '+' : ''}
                {prediction.eloDiff}
              </span>{' '}
              · Tendencia de goles: {prediction.recommendedGoalMarket}
            </p>
          </div>
          <div className="text-xs font-mono text-slate-300 tabular-nums">
            Marcador más probable:{' '}
            <span className="font-semibold text-sky-400">
              {prediction.topScorelines[0].homeGoals} - {prediction.topScorelines[0].awayGoals}
            </span>{' '}
            ({(prediction.topScorelines[0].probability * 100).toFixed(1)}%)
          </div>
        </div>

        {/* Visual 1X2 Probability Strip */}
        <div className="mt-4">
          <div className="flex h-3 w-full overflow-hidden rounded bg-slate-900">
            <div
              className="bg-sky-500 transition-all duration-200"
              style={{ width: `${prediction.homeWinProb * 100}%` }}
            />
            <div
              className="bg-amber-500 transition-all duration-200"
              style={{ width: `${prediction.drawProb * 100}%` }}
            />
            <div
              className="bg-rose-500 transition-all duration-200"
              style={{ width: `${prediction.awayWinProb * 100}%` }}
            />
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Local (1) */}
            <div className="rounded-md border border-slate-800 bg-[#0D1420] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-sky-400">
                  1 · Victoria {homeTeam.name}
                </span>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    eval1.evPercent > 1.5
                      ? 'text-emerald-400 font-semibold'
                      : 'text-slate-400'
                  }`}
                >
                  EV {eval1.evPercent >= 0 ? '+' : ''}
                  {eval1.evPercent.toFixed(1)}%
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-mono font-semibold text-slate-100 tabular-nums">
                  {(prediction.homeWinProb * 100).toFixed(1)}%
                </span>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  Cuota justa {(1 / prediction.homeWinProb).toFixed(2)}
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400">Cuota casa:</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1.01"
                    value={marketOdds.home}
                    onChange={(e) => onUpdateOdd('home', parseFloat(e.target.value) || 1.01)}
                    aria-label="Cuota victoria local"
                    className="w-16 min-h-[38px] rounded border border-slate-700 bg-[#0B111A] px-2 py-1 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onAddPickToSlip({
                      fixtureLabel,
                      competition: competitionLabel,
                      market: 'Resultado Final (1X2)',
                      selection: `1 - ${homeTeam.name}`,
                      modelProb: prediction.homeWinProb,
                      bookOdds: marketOdds.home,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 px-3 min-h-[38px] text-xs font-medium text-slate-100 hover:border-sky-500 hover:text-sky-300 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Añadir</span>
                </button>
              </div>
            </div>

            {/* Empate (X) */}
            <div className="rounded-md border border-slate-800 bg-[#0D1420] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-amber-400">
                  X · Empate
                </span>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    evalX.evPercent > 1.5
                      ? 'text-emerald-400 font-semibold'
                      : 'text-slate-400'
                  }`}
                >
                  EV {evalX.evPercent >= 0 ? '+' : ''}
                  {evalX.evPercent.toFixed(1)}%
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-mono font-semibold text-slate-100 tabular-nums">
                  {(prediction.drawProb * 100).toFixed(1)}%
                </span>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  Cuota justa {(1 / prediction.drawProb).toFixed(2)}
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400">Cuota casa:</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1.01"
                    value={marketOdds.draw}
                    onChange={(e) => onUpdateOdd('draw', parseFloat(e.target.value) || 1.01)}
                    aria-label="Cuota empate"
                    className="w-16 min-h-[38px] rounded border border-slate-700 bg-[#0B111A] px-2 py-1 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onAddPickToSlip({
                      fixtureLabel,
                      competition: competitionLabel,
                      market: 'Resultado Final (1X2)',
                      selection: 'X - Empate',
                      modelProb: prediction.drawProb,
                      bookOdds: marketOdds.draw,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 px-3 min-h-[38px] text-xs font-medium text-slate-100 hover:border-sky-500 hover:text-sky-300 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Añadir</span>
                </button>
              </div>
            </div>

            {/* Visitante (2) */}
            <div className="rounded-md border border-slate-800 bg-[#0D1420] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-rose-400">
                  2 · Victoria {awayTeam.name}
                </span>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    eval2.evPercent > 1.5
                      ? 'text-emerald-400 font-semibold'
                      : 'text-slate-400'
                  }`}
                >
                  EV {eval2.evPercent >= 0 ? '+' : ''}
                  {eval2.evPercent.toFixed(1)}%
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-mono font-semibold text-slate-100 tabular-nums">
                  {(prediction.awayWinProb * 100).toFixed(1)}%
                </span>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  Cuota justa {(1 / prediction.awayWinProb).toFixed(2)}
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400">Cuota casa:</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1.01"
                    value={marketOdds.away}
                    onChange={(e) => onUpdateOdd('away', parseFloat(e.target.value) || 1.01)}
                    aria-label="Cuota victoria visitante"
                    className="w-16 min-h-[38px] rounded border border-slate-700 bg-[#0B111A] px-2 py-1 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onAddPickToSlip({
                      fixtureLabel,
                      competition: competitionLabel,
                      market: 'Resultado Final (1X2)',
                      selection: `2 - ${awayTeam.name}`,
                      modelProb: prediction.awayWinProb,
                      bookOdds: marketOdds.away,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 px-3 min-h-[38px] text-xs font-medium text-slate-100 hover:border-sky-500 hover:text-sky-300 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Añadir</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Double Chance, Clean Sheets & Asian Handicap */}
        <div className="mt-5 pt-4 border-t border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <h4 className="text-xs font-semibold text-slate-300 mb-3">
              Doble Oportunidad y Portería a Cero
            </h4>
            <div className="grid grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
              <button
                type="button"
                onClick={() =>
                  onAddPickToSlip({
                    fixtureLabel,
                    competition: competitionLabel,
                    market: 'Doble Oportunidad',
                    selection: `1X (${homeTeam.shortName} o Empate)`,
                    modelProb: prediction.doubleChance.oneX,
                    bookOdds: Number(((1 / prediction.doubleChance.oneX) * 0.96).toFixed(2)),
                  })
                }
                className="rounded border border-slate-800 bg-[#0D1420] p-2.5 text-left hover:border-sky-500/60 transition-colors"
              >
                <div className="text-slate-400">1X ({homeTeam.shortName}/Emp)</div>
                <div className="mt-1 text-sm font-semibold text-slate-100">
                  {(prediction.doubleChance.oneX * 100).toFixed(1)}%
                </div>
                <div className="text-[11px] text-slate-500">
                  Justa {(1 / prediction.doubleChance.oneX).toFixed(2)}
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  onAddPickToSlip({
                    fixtureLabel,
                    competition: competitionLabel,
                    market: 'Doble Oportunidad',
                    selection: `12 (${homeTeam.shortName} o ${awayTeam.shortName})`,
                    modelProb: prediction.doubleChance.oneTwo,
                    bookOdds: Number(((1 / prediction.doubleChance.oneTwo) * 0.96).toFixed(2)),
                  })
                }
                className="rounded border border-slate-800 bg-[#0D1420] p-2.5 text-left hover:border-sky-500/60 transition-colors"
              >
                <div className="text-slate-400">12 (Sin empate)</div>
                <div className="mt-1 text-sm font-semibold text-slate-100">
                  {(prediction.doubleChance.oneTwo * 100).toFixed(1)}%
                </div>
                <div className="text-[11px] text-slate-500">
                  Justa {(1 / prediction.doubleChance.oneTwo).toFixed(2)}
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  onAddPickToSlip({
                    fixtureLabel,
                    competition: competitionLabel,
                    market: 'Doble Oportunidad',
                    selection: `X2 (Empate o ${awayTeam.shortName})`,
                    modelProb: prediction.doubleChance.xTwo,
                    bookOdds: Number(((1 / prediction.doubleChance.xTwo) * 0.96).toFixed(2)),
                  })
                }
                className="rounded border border-slate-800 bg-[#0D1420] p-2.5 text-left hover:border-sky-500/60 transition-colors"
              >
                <div className="text-slate-400">X2 (Emp/{awayTeam.shortName})</div>
                <div className="mt-1 text-sm font-semibold text-slate-100">
                  {(prediction.doubleChance.xTwo * 100).toFixed(1)}%
                </div>
                <div className="text-[11px] text-slate-500">
                  Justa {(1 / prediction.doubleChance.xTwo).toFixed(2)}
                </div>
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
              <div className="rounded border border-slate-800/80 bg-[#0D1420] px-3 py-2 flex items-center justify-between">
                <span className="text-slate-400">Portería a 0 {homeTeam.shortName}</span>
                <span className="text-slate-100 font-semibold">
                  {(prediction.homeCleanSheetProb * 100).toFixed(1)}%
                </span>
              </div>
              <div className="rounded border border-slate-800/80 bg-[#0D1420] px-3 py-2 flex items-center justify-between">
                <span className="text-slate-400">Portería a 0 {awayTeam.shortName}</span>
                <span className="text-slate-100 font-semibold">
                  {(prediction.awayCleanSheetProb * 100).toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-slate-300 mb-3">
              Hándicap Asiático (Referencia del Modelo para {homeTeam.shortName})
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="text-[11px] text-slate-400 border-b border-slate-800">
                    <th className="pb-1.5">Línea</th>
                    <th className="pb-1.5 text-right">{homeTeam.shortName} %</th>
                    <th className="pb-1.5 text-right">Justa</th>
                    <th className="pb-1.5 text-right">Nulo %</th>
                    <th className="pb-1.5 text-right">{awayTeam.shortName} %</th>
                    <th className="pb-1.5 text-right">Justa</th>
                  </tr>
                </thead>
                <tbody>
                  {prediction.asianHandicaps.map((ah) => (
                    <tr key={ah.label} className="border-b border-slate-800/60 last:border-b-0">
                      <td className="py-1.5 font-medium text-slate-200">{ah.label}</td>
                      <td className="py-1.5 text-right text-sky-400">
                        {(ah.homeProb * 100).toFixed(1)}%
                      </td>
                      <td className="py-1.5 text-right text-slate-300">
                        {ah.homeFairOdds.toFixed(2)}
                      </td>
                      <td className="py-1.5 text-right text-slate-500">
                        {(ah.pushProb * 100).toFixed(1)}%
                      </td>
                      <td className="py-1.5 text-right text-amber-400">
                        {(ah.awayProb * 100).toFixed(1)}%
                      </td>
                      <td className="py-1.5 text-right text-slate-300">
                        {ah.awayFairOdds.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Goal Distributions & Exact Score Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        <GoalDistributionChart
          homeTeam={homeTeam}
          awayTeam={awayTeam}
          prediction={prediction}
          marketOdds={marketOdds}
          modelConfig={modelConfig}
          onUpdateOdd={onUpdateOdd}
          onAddMarketPick={(market, selection, modelProb, bookOdds) =>
            onAddPickToSlip({
              fixtureLabel,
              competition: competitionLabel,
              market,
              selection,
              modelProb,
              bookOdds,
            })
          }
        />

        <ScoreMatrixHeatmap
          homeTeam={homeTeam}
          awayTeam={awayTeam}
          prediction={prediction}
          onAddScorelinePick={handleScorelinePick}
        />
      </div>

      {/* Same-Match Combos (Crear Apuesta — Probabilidad Conjunta Dixon-Coles) */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Combos del Mismo Partido (Crear Apuesta)
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Probabilidades conjuntas exactas calculadas sobre la matriz de marcadores (incluye correlación real entre resultado y goles)
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">
            {homeTeam.shortName} vs {awayTeam.shortName}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {sameMatchCombos.map((combo, idx) => (
            <div
              key={combo.id}
              className="rounded-md border border-slate-800 bg-[#0D1420] p-3.5 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100 leading-snug">
                    {combo.label}
                  </span>
                  {idx === 0 && (
                    <span className="text-[10px] font-medium text-sky-400 shrink-0">
                      Top
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-400 leading-snug">
                  {combo.description}
                </p>
              </div>

              <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2 font-mono tabular-nums">
                <div>
                  <div className="text-sm font-semibold text-sky-400">
                    {(combo.jointProb * 100).toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Justa @{combo.fairOdds.toFixed(2)} · Corr{' '}
                    {combo.correlationFactor.toFixed(2)}x
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onAddPickToSlip({
                      fixtureLabel,
                      competition: competitionLabel,
                      market: 'Crear Apuesta (Mismo Partido)',
                      selection: combo.label,
                      modelProb: combo.jointProb,
                      bookOdds: combo.estimatedBookOdds,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-sans font-medium text-slate-100 hover:border-sky-500 hover:text-sky-300 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  <span>@{combo.estimatedBookOdds.toFixed(2)}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Historical H2H + Split Stats Comparison */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Análisis Estadístico Histórico Comparado
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Rendimiento específico por localía ({homeTeam.name} en casa vs {awayTeam.name} fuera) y últimos 5 duelos directos
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-300">
            <span>H2H Media Goles: {h2hSummary.avgGoals}</span>
            <span className="text-slate-600">·</span>
            <span>+2.5 Goles H2H: {h2hSummary.over25Pct}%</span>
            <span className="text-slate-600">·</span>
            <span>Ambos Marcan H2H: {h2hSummary.bttsPct}%</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Home vs Away Split Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="pb-2">Métrica de Rendimiento (Localía real)</th>
                  <th className="pb-2 text-right font-mono text-sky-400">
                    {homeTeam.shortName} (Local)
                  </th>
                  <th className="pb-2 text-right font-mono text-amber-400">
                    {awayTeam.shortName} (Visita)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                <tr>
                  <td className="py-2 text-slate-300">Balance (V - E - D)</td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {homeTeam.homeStats.wins}-{homeTeam.homeStats.draws}-{homeTeam.homeStats.losses}
                  </td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {awayTeam.awayStats.wins}-{awayTeam.awayStats.draws}-{awayTeam.awayStats.losses}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-300">Goles a favor / partido</td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {(homeTeam.homeStats.goalsFor / homeTeam.homeStats.played).toFixed(2)}
                  </td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {(awayTeam.awayStats.goalsFor / awayTeam.awayStats.played).toFixed(2)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-300">Goles en contra / partido</td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {(homeTeam.homeStats.goalsAgainst / homeTeam.homeStats.played).toFixed(2)}
                  </td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {(awayTeam.awayStats.goalsAgainst / awayTeam.awayStats.played).toFixed(2)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-300">xG a favor / xG en contra</td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {(homeTeam.homeStats.xgFor / homeTeam.homeStats.played).toFixed(2)} /{' '}
                    {(homeTeam.homeStats.xgAgainst / homeTeam.homeStats.played).toFixed(2)}
                  </td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {(awayTeam.awayStats.xgFor / awayTeam.awayStats.played).toFixed(2)} /{' '}
                    {(awayTeam.awayStats.xgAgainst / awayTeam.awayStats.played).toFixed(2)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-300">% Partidos Más de 2.5 goles</td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {Math.round((homeTeam.homeStats.over25Count / homeTeam.homeStats.played) * 100)}%
                  </td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {Math.round((awayTeam.awayStats.over25Count / awayTeam.awayStats.played) * 100)}%
                  </td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-300">% Ambos Equipos Marcan</td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {Math.round((homeTeam.homeStats.bttsCount / homeTeam.homeStats.played) * 100)}%
                  </td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {Math.round((awayTeam.awayStats.bttsCount / awayTeam.awayStats.played) * 100)}%
                  </td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-300">Posesión media / Remates a puerta</td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {homeTeam.homeStats.possessionAvg}% · {homeTeam.homeStats.shotsOnTargetPerGame}
                  </td>
                  <td className="py-2 text-right font-mono text-slate-100">
                    {awayTeam.awayStats.possessionAvg}% · {awayTeam.awayStats.shotsOnTargetPerGame}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* H2H Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-300">
                Últimos 5 enfrentamientos directos (H2H)
              </span>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {homeTeam.shortName} {h2hSummary.homeWins}V · {h2hSummary.draws}E ·{' '}
                {h2hSummary.awayWins}V {awayTeam.shortName}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="pb-2">Fecha</th>
                    <th className="pb-2">Competición</th>
                    <th className="pb-2">Local</th>
                    <th className="pb-2 text-center">Marcador</th>
                    <th className="pb-2 text-right">Visitante</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {h2hHistory.map((m, idx) => (
                    <tr key={idx} className="hover:bg-slate-800/30">
                      <td className="py-2 font-mono text-slate-400">{m.date}</td>
                      <td className="py-2 text-slate-400 truncate max-w-[110px]">
                        {m.competition}
                      </td>
                      <td
                        className={`py-2 font-medium ${
                          m.homeGoals > m.awayGoals ? 'text-slate-100' : 'text-slate-400'
                        }`}
                      >
                        {m.homeTeamName}
                      </td>
                      <td className="py-2 text-center font-mono font-semibold text-slate-100">
                        {m.homeGoals} - {m.awayGoals}
                      </td>
                      <td
                        className={`py-2 text-right font-medium ${
                          m.awayGoals > m.homeGoals ? 'text-slate-100' : 'text-slate-400'
                        }`}
                      >
                        {m.awayTeamName}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Historical Trends Charts */}
      <HistoricalComparisonCharts homeTeam={homeTeam} awayTeam={awayTeam} />
    </div>
  );
};
