import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Plus, RefreshCw, Search } from 'lucide-react';
import { LEAGUE_BASELINES } from '../data/footballData';
import {
  evaluateBetValue,
  predictMatch,
  synthesizeMarketOdds,
} from '../engine/poissonModel';
import { LeagueId, ModelConfig, TeamProfile, UpcomingFixture } from '../types/football';
import { TeamCrest } from './TeamCrest';

interface ValueFixturesViewProps {
  teams: TeamProfile[];
  fixtures: UpcomingFixture[];
  isLoading: boolean;
  liveError?: string | null;
  lastUpdated: string | null;
  modelConfig: ModelConfig;
  onRefresh: () => void;
  onOpenInPredictor: (fixtureId: string) => void;
  onAddPickToSlip: (params: {
    fixtureLabel: string;
    competition: string;
    market: string;
    selection: string;
    modelProb: number;
    bookOdds: number;
  }) => void;
}

type MarketFilter = 'all' | '1X2' | 'goals' | 'btts';
type SortMode = 'date' | 'ev' | 'xg';

function formatLocalFixtureTime(isoDate: string | undefined, fallbackDate: string, fallbackTime: string) {
  if (!isoDate) return { dateLabel: fallbackDate, timeLabel: fallbackTime };
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return { dateLabel: fallbackDate, timeLabel: fallbackTime };
  const dateLabel = dt.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeLabel = dt.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return { dateLabel, timeLabel };
}

export const ValueFixturesView: React.FC<ValueFixturesViewProps> = ({
  teams,
  fixtures,
  isLoading,
  liveError,
  lastUpdated,
  modelConfig,
  onRefresh,
  onOpenInPredictor,
  onAddPickToSlip,
}) => {
  const [leagueFilter, setLeagueFilter] = useState<'all' | LeagueId | 'ucl'>('all');
  const [marketFilter, setMarketFilter] = useState<MarketFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('date');
  const [searchQuery, setSearchQuery] = useState('');

  const evaluatedFixtures = useMemo(() => {
    return fixtures
      .map((fixture) => {
        const home = teams.find((t) => t.id === fixture.homeTeamId);
        const away = teams.find((t) => t.id === fixture.awayTeamId);
        if (!home || !away) return null;

        const pred = predictMatch(home, away, modelConfig);
        const g25 = pred.goalLines.find((g) => g.line === 2.5)!;
        const effectiveOdds = fixture.marketOdds ?? synthesizeMarketOdds(pred);

        const candidates = [
          {
            category: '1X2' as const,
            market: 'Resultado Final (1X2)',
            selection: `1 - ${home.shortName}`,
            prob: pred.homeWinProb,
            odds: effectiveOdds.home,
            ...evaluateBetValue(pred.homeWinProb, effectiveOdds.home, modelConfig.kellyFraction),
          },
          {
            category: '1X2' as const,
            market: 'Resultado Final (1X2)',
            selection: 'X - Empate',
            prob: pred.drawProb,
            odds: effectiveOdds.draw,
            ...evaluateBetValue(pred.drawProb, effectiveOdds.draw, modelConfig.kellyFraction),
          },
          {
            category: '1X2' as const,
            market: 'Resultado Final (1X2)',
            selection: `2 - ${away.shortName}`,
            prob: pred.awayWinProb,
            odds: effectiveOdds.away,
            ...evaluateBetValue(pred.awayWinProb, effectiveOdds.away, modelConfig.kellyFraction),
          },
          {
            category: 'goals' as const,
            market: 'Total Goles',
            selection: 'Más de 2.5 Goles',
            prob: g25.overProb,
            odds: effectiveOdds.over25,
            ...evaluateBetValue(g25.overProb, effectiveOdds.over25, modelConfig.kellyFraction),
          },
          {
            category: 'goals' as const,
            market: 'Total Goles',
            selection: 'Menos de 2.5 Goles',
            prob: g25.underProb,
            odds: effectiveOdds.under25,
            ...evaluateBetValue(g25.underProb, effectiveOdds.under25, modelConfig.kellyFraction),
          },
          {
            category: 'btts' as const,
            market: 'Ambos Marcan',
            selection: 'Sí (Ambos anotan)',
            prob: pred.bttsYesProb,
            odds: effectiveOdds.bttsYes,
            ...evaluateBetValue(pred.bttsYesProb, effectiveOdds.bttsYes, modelConfig.kellyFraction),
          },
          {
            category: 'btts' as const,
            market: 'Ambos Marcan',
            selection: 'No (Al menos uno en cero)',
            prob: pred.bttsNoProb,
            odds: effectiveOdds.bttsNo,
            ...evaluateBetValue(pred.bttsNoProb, effectiveOdds.bttsNo, modelConfig.kellyFraction),
          },
        ];

        const filteredCandidates =
          marketFilter === 'all'
            ? candidates
            : candidates.filter((c) => c.category === marketFilter);

        const bestPick = [...filteredCandidates].sort((a, b) => b.evPercent - a.evPercent)[0];

        return {
          fixture,
          home,
          away,
          pred,
          g25,
          bestPick,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [fixtures, teams, modelConfig, marketFilter]);

  const displayed = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluatedFixtures
      .filter((item) => {
        if (leagueFilter !== 'all' && item.fixture.leagueId !== leagueFilter) return false;
        if (
          q &&
          !item.home.name.toLowerCase().includes(q) &&
          !item.away.name.toLowerCase().includes(q) &&
          !item.fixture.competition.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortMode === 'ev') return b.bestPick.evPercent - a.bestPick.evPercent;
        if (sortMode === 'xg') return b.pred.totalExpectedGoals - a.pred.totalExpectedGoals;
        return (a.fixture.isoDate || a.fixture.date).localeCompare(
          b.fixture.isoDate || b.fixture.date
        );
      });
  }, [evaluatedFixtures, leagueFilter, searchQuery, sortMode]);

  const positiveValueCount = displayed.filter((d) => d.bestPick.evPercent > 1.5).length;

  return (
    <div className="space-y-6">
      {/* Filter & Search Toolbar */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Cartelera Oficial de Próximos Partidos y Valor (EV+)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Próximos 14 días en horario local · {displayed.length} partidos · {positiveValueCount} con EV &gt; +1.5%
              {lastUpdated && (
                <>
                  {' · '}Act.{' '}
                  {new Date(lastUpdated).toLocaleTimeString('es-ES', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </>
              )}
            </p>
          </div>

          <div className="flex w-full sm:w-auto items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar equipo o liga..."
                aria-label="Buscar equipo o liga"
                className="w-full min-h-[40px] rounded-md border border-slate-700 bg-[#0B111A] pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 min-h-[40px] text-xs font-medium text-slate-200 hover:border-sky-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B111A] border border-slate-800 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'Todas' },
              { id: 'laliga', label: 'LaLiga' },
              { id: 'premier', label: 'Premier League' },
              { id: 'seriea', label: 'Serie A' },
              { id: 'bundesliga', label: 'Bundesliga' },
              { id: 'ligue1', label: 'Ligue 1' },
              { id: 'ucl', label: 'Champions' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLeagueFilter(tab.id as typeof leagueFilter)}
                className={`px-3 min-h-[36px] text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  leagueFilter === tab.id
                    ? 'bg-slate-800 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B111A] border border-slate-800 overflow-x-auto no-scrollbar">
              {[
                { id: 'all', label: 'Todos' },
                { id: '1X2', label: '1X2' },
                { id: 'goals', label: 'Goles +2.5/-2.5' },
                { id: 'btts', label: 'Ambos Marcan' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMarketFilter(m.id as MarketFilter)}
                  className={`px-2.5 min-h-[36px] text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    marketFilter === m.id
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Ordenar partidos"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="min-h-[40px] rounded-md border border-slate-700 bg-[#0B111A] px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              <option value="date">Ordenar por fecha (próximos)</option>
              <option value="ev">Ordenar por mayor EV%</option>
              <option value="xg">Ordenar por mayor xG total</option>
            </select>
          </div>
        </div>
      </section>

      {/* High-Density Analytical Data Grid */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] overflow-hidden">
        {isLoading && fixtures.length === 0 ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-11 rounded bg-slate-800/50 animate-pulse" />
            ))}
          </div>
        ) : fixtures.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-200">
              {liveError || 'No hay partidos oficiales programados en los próximos 14 días.'}
            </p>
            <button
              type="button"
              onClick={onRefresh}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-sky-500"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reintentar carga en vivo</span>
            </button>
          </div>
        ) : displayed.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-300">
              No se encontraron partidos con los filtros actuales.
            </p>
            <button
              type="button"
              onClick={() => {
                setLeagueFilter('all');
                setMarketFilter('all');
                setSearchQuery('');
              }}
              className="mt-3 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500"
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Touch Card List */}
            <div className="md:hidden divide-y divide-slate-800">
              {displayed.map(({ fixture, home, away, pred, g25, bestPick }) => {
                const leagueLabel =
                  fixture.leagueId === 'ucl'
                    ? 'Champions League'
                    : LEAGUE_BASELINES[fixture.leagueId].name;
                const { dateLabel, timeLabel } = formatLocalFixtureTime(
                  fixture.isoDate,
                  fixture.date,
                  fixture.time
                );

                return (
                  <div key={`mob-${fixture.id}`} className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="truncate">
                        {leagueLabel} · {dateLabel} · {timeLabel}
                      </span>
                      <span className="font-mono text-slate-300 tabular-nums shrink-0">
                        {pred.totalExpectedGoals.toFixed(2)} xG
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamCrest team={home} size="sm" />
                          <span className="text-sm font-medium text-slate-100 truncate">
                            {home.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamCrest team={away} size="sm" />
                          <span className="text-sm font-medium text-slate-100 truncate">
                            {away.name}
                          </span>
                        </div>
                      </div>

                      <div className="text-right font-mono tabular-nums shrink-0 text-xs space-y-1">
                        <div>
                          <span className="text-sky-400">{(pred.homeWinProb * 100).toFixed(0)}</span>
                          <span className="text-slate-600 mx-1">/</span>
                          <span className="text-amber-400">{(pred.drawProb * 100).toFixed(0)}</span>
                          <span className="text-slate-600 mx-1">/</span>
                          <span className="text-rose-400">{(pred.awayWinProb * 100).toFixed(0)}</span>
                          <span className="text-[10px] text-slate-500 ml-1">%</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          +2.5 {(g25.overProb * 100).toFixed(0)}% · BTTS {(pred.bttsYesProb * 100).toFixed(0)}%
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-sky-300 truncate">
                          {bestPick.selection}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-400">
                          @{bestPick.odds.toFixed(2)} ·{' '}
                          <span
                            className={
                              bestPick.evPercent > 1.5
                                ? 'text-emerald-400 font-semibold'
                                : 'text-slate-300'
                            }
                          >
                            {bestPick.evPercent >= 0 ? '+' : ''}
                            {bestPick.evPercent.toFixed(1)}% EV
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenInPredictor(fixture.id)}
                          className="inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-900 px-3 min-h-[40px] text-xs font-medium text-slate-200 hover:border-sky-500 transition-colors"
                        >
                          <span>Analizar</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onAddPickToSlip({
                              fixtureLabel: `${home.name} vs ${away.name}`,
                              competition: fixture.competition,
                              market: bestPick.market,
                              selection: bestPick.selection,
                              modelProb: bestPick.prob,
                              bookOdds: bestPick.odds,
                            })
                          }
                          className="inline-flex items-center justify-center gap-1 rounded border border-sky-500/50 bg-sky-500/15 px-3 min-h-[40px] text-xs font-medium text-sky-300 hover:bg-sky-500/25 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Hoja</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Analytical Data Grid */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0D1420] text-[11px] font-medium text-slate-400">
                    <th className="py-3 px-4">Fecha / Competición</th>
                    <th className="py-3 px-4">Partido</th>
                    <th className="py-3 px-3 text-right">1X2 Modelo (%)</th>
                    <th className="py-3 px-3 text-right">xG Total</th>
                    <th className="py-3 px-3 text-right">+2.5 Goles</th>
                    <th className="py-3 px-3 text-right">Ambos Marcan</th>
                    <th className="py-3 px-3">Mejor Selección</th>
                    <th className="py-3 px-3 text-right">Cuota / EV%</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {displayed.map(({ fixture, home, away, pred, g25, bestPick }) => {
                    const leagueLabel =
                      fixture.leagueId === 'ucl'
                        ? 'Champions League'
                        : LEAGUE_BASELINES[fixture.leagueId].name;
                    const { dateLabel, timeLabel } = formatLocalFixtureTime(
                      fixture.isoDate,
                      fixture.date,
                      fixture.time
                    );

                    return (
                      <tr key={fixture.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono text-slate-200">
                            {dateLabel} · {timeLabel}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {leagueLabel}
                            {fixture.scoreDisplay ? ` · Final ${fixture.scoreDisplay}` : ''}
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <TeamCrest team={home} size="sm" />
                            <span className="font-medium text-slate-100 whitespace-nowrap">
                              {home.name}
                            </span>
                            <span className="text-slate-500">vs</span>
                            <span className="font-medium text-slate-100 whitespace-nowrap">
                              {away.name}
                            </span>
                            <TeamCrest team={away} size="sm" />
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                          <span className="text-sky-400">{(pred.homeWinProb * 100).toFixed(0)}</span>
                          <span className="text-slate-600 mx-1">/</span>
                          <span className="text-amber-400">{(pred.drawProb * 100).toFixed(0)}</span>
                          <span className="text-slate-600 mx-1">/</span>
                          <span className="text-rose-400">{(pred.awayWinProb * 100).toFixed(0)}</span>
                        </td>

                        <td className="py-3 px-3 text-right font-mono text-slate-100">
                          {pred.totalExpectedGoals.toFixed(2)}
                        </td>

                        <td className="py-3 px-3 text-right font-mono text-slate-200">
                          {(g25.overProb * 100).toFixed(1)}%
                        </td>

                        <td className="py-3 px-3 text-right font-mono text-slate-200">
                          {(pred.bttsYesProb * 100).toFixed(1)}%
                        </td>

                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-100 whitespace-nowrap">
                            {bestPick.selection}
                          </div>
                          <div className="text-[11px] text-slate-400 whitespace-nowrap">
                            {bestPick.market} · Prob {(bestPick.prob * 100).toFixed(1)}%
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                          <div className="text-slate-100">@{bestPick.odds.toFixed(2)}</div>
                          <div
                            className={
                              bestPick.evPercent > 1.5
                                ? 'text-emerald-400 font-semibold'
                                : bestPick.evPercent > 0
                                ? 'text-slate-300'
                                : 'text-slate-500'
                            }
                          >
                            {bestPick.evPercent >= 0 ? '+' : ''}
                            {bestPick.evPercent.toFixed(1)}% EV
                          </div>
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenInPredictor(fixture.id)}
                              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-sky-500 hover:text-sky-300 transition-colors"
                            >
                              <span>Analizar</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onAddPickToSlip({
                                  fixtureLabel: `${home.name} vs ${away.name}`,
                                  competition: fixture.competition,
                                  market: bestPick.market,
                                  selection: bestPick.selection,
                                  modelProb: bestPick.prob,
                                  bookOdds: bestPick.odds,
                                })
                              }
                              title="Añadir mejor selección a la hoja"
                              className="inline-flex items-center gap-1 rounded border border-sky-500/50 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-300 hover:bg-sky-500/25 transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Hoja</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
