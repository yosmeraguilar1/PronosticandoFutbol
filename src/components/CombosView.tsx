import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  ComboLeg,
  MultiMatchCombo,
  evaluateComboMetrics,
  generateMultiMatchCombos,
} from '../engine/comboEngine';
import { LeagueId, ModelConfig, TeamProfile, UpcomingFixture } from '../types/football';

interface CombosViewProps {
  teams: TeamProfile[];
  fixtures: UpcomingFixture[];
  isLoading?: boolean;
  liveError?: string | null;
  modelConfig: ModelConfig;
  bankroll: number;
  onRefresh?: () => void;
  onOpenInPredictor: (fixtureId: string) => void;
  onAddComboToSlip: (params: {
    fixtureLabel: string;
    competition: string;
    market: string;
    selection: string;
    modelProb: number;
    bookOdds: number;
  }) => void;
}

export const CombosView: React.FC<CombosViewProps> = ({
  teams,
  fixtures,
  isLoading,
  liveError,
  modelConfig,
  bankroll,
  onRefresh,
  onOpenInPredictor,
  onAddComboToSlip,
}) => {
  const [leagueFilter, setLeagueFilter] = useState<'all' | LeagueId | 'ucl'>('all');
  const [daysAhead, setDaysAhead] = useState<number>(7);
  const [legCount, setLegCount] = useState<number>(3);
  const [customLegs, setCustomLegs] = useState<ComboLeg[]>([]);

  const { combos, topPool } = useMemo(
    () =>
      generateMultiMatchCombos(
        teams,
        fixtures,
        modelConfig,
        legCount,
        leagueFilter,
        daysAhead
      ),
    [teams, fixtures, modelConfig, legCount, leagueFilter, daysAhead]
  );

  const customMetrics = useMemo(
    () => evaluateComboMetrics(customLegs, modelConfig.kellyFraction),
    [customLegs, modelConfig.kellyFraction]
  );

  const toggleCustomLeg = (leg: ComboLeg) => {
    setCustomLegs((prev) => {
      const existsExact = prev.some(
        (l) => l.fixtureId === leg.fixtureId && l.selection === leg.selection
      );
      if (existsExact) {
        return prev.filter(
          (l) => !(l.fixtureId === leg.fixtureId && l.selection === leg.selection)
        );
      }
      // Enforce 1 selection per match (replace if another pick from same match was selected)
      const withoutSameMatch = prev.filter((l) => l.fixtureId !== leg.fixtureId);
      return [...withoutSameMatch, leg];
    });
  };

  const handleAddStrategyCombo = (combo: MultiMatchCombo) => {
    const legsSummary = combo.legs
      .map((l) => `${l.fixtureLabel.split(' vs ')[0]} (${l.selection})`)
      .join(' + ');
    onAddComboToSlip({
      fixtureLabel: `${combo.title} (${combo.legs.length} partidos)`,
      competition:
        leagueFilter === 'all' ? 'Combinada Multi-Liga' : combo.legs[0]?.competition || 'Combinada',
      market: 'Apuesta Combinada',
      selection: legsSummary,
      modelProb: combo.combinedProb,
      bookOdds: combo.combinedBookOdds,
    });
  };

  const handleAddCustomCombo = () => {
    if (customLegs.length < 2) return;
    const legsSummary = customLegs
      .map((l) => `${l.fixtureLabel.split(' vs ')[0]} (${l.selection})`)
      .join(' + ');
    onAddComboToSlip({
      fixtureLabel: `Combo Personalizado (${customLegs.length} partidos)`,
      competition: 'Constructor de Combos',
      market: 'Apuesta Combinada',
      selection: legsSummary,
      modelProb: customMetrics.combinedProb,
      bookOdds: customMetrics.combinedBookOdds,
    });
  };

  const formatShortDate = (leg: ComboLeg) => {
    if (!leg.isoDate) return leg.date;
    const d = new Date(leg.isoDate);
    if (Number.isNaN(d.getTime())) return leg.date;
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Mejores Combos Recomendados según Análisis Estadístico
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Combinadas optimizadas a partir de probabilidades Dixon-Coles, Elo, xG y ventaja frente a cuotas reales (máximo 1 selección por partido)
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-300">
            <span>Banca base: {bankroll.toFixed(0)} €</span>
            <span className="text-slate-600">·</span>
            <span>Kelly: {modelConfig.kellyFraction.toFixed(2)}x</span>
          </div>
        </div>

        <div className="mt-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B111A] border border-slate-800 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'Todas las ligas' },
              { id: 'laliga', label: 'LaLiga' },
              { id: 'premier', label: 'Premier' },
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

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B111A] border border-slate-800">
              {[
                { days: 3, label: '3 días' },
                { days: 7, label: '7 días' },
                { days: 14, label: '14 días' },
              ].map((w) => (
                <button
                  key={w.days}
                  type="button"
                  onClick={() => setDaysAhead(w.days)}
                  className={`px-2.5 min-h-[36px] text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    daysAhead === w.days
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B111A] border border-slate-800">
              {[2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setLegCount(n)}
                  className={`px-2.5 min-h-[36px] text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    legCount === n
                      ? 'bg-slate-800 text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {n} sel.
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4 Strategy Combo Cards */}
      {isLoading && fixtures.length === 0 ? (
        <section className="rounded-lg border border-slate-800 bg-[#111827] p-6 space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 rounded bg-slate-800/50 animate-pulse" />
          ))}
        </section>
      ) : fixtures.length === 0 && liveError ? (
        <section className="rounded-lg border border-slate-800 bg-[#111827] p-8 text-center">
          <p className="text-sm font-medium text-slate-200">{liveError}</p>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-sky-500"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reintentar carga en vivo</span>
            </button>
          )}
        </section>
      ) : combos.length === 0 ? (
        <section className="rounded-lg border border-slate-800 bg-[#111827] p-8 text-center">
          <p className="text-sm font-medium text-slate-200">
            No hay suficientes partidos disponibles en esta ventana y liga para armar combos de {legCount} selecciones.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Amplía el rango de días o selecciona &quot;Todas las ligas&quot;.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {combos.map((combo) => {
            const suggestedEur = Math.max(
              2,
              Number(((combo.kellyStakePct / 100) * bankroll).toFixed(2))
            );
            const evPositive = combo.combinedEvPercent > 0;
            const strategyAccent =
              combo.strategy === 'conservador'
                ? 'text-sky-400'
                : combo.strategy === 'valor'
                ? 'text-emerald-400'
                : combo.strategy === 'goles'
                ? 'text-amber-400'
                : 'text-slate-200';

            return (
              <section
                key={combo.id}
                className="rounded-lg border border-slate-800 bg-[#111827] p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-800">
                    <div>
                      <h3 className={`text-sm font-semibold ${strategyAccent}`}>
                        {combo.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-400">{combo.subtitle}</p>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <div className="text-lg font-semibold text-slate-100">
                        @{combo.combinedBookOdds.toFixed(2)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Justa @{combo.combinedFairOdds.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  {/* Combo Metrics Row */}
                  <div className="py-3 border-b border-slate-800 grid grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                    <div>
                      <div className="font-sans text-[11px] text-slate-400">
                        Probabilidad combinada
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-slate-100">
                        {(combo.combinedProb * 100).toFixed(1)}%
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[11px] text-slate-400">
                        Valor Esperado (EV%)
                      </div>
                      <div
                        className={`mt-0.5 text-sm font-semibold ${
                          evPositive ? 'text-emerald-400' : 'text-slate-300'
                        }`}
                      >
                        {combo.combinedEvPercent >= 0 ? '+' : ''}
                        {combo.combinedEvPercent.toFixed(1)}%
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-sans text-[11px] text-slate-400">
                        Stake Kelly sugerido
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-sky-400">
                        {combo.kellyStakePct > 0 ? `${suggestedEur.toFixed(2)} €` : 'Moderado (5 €)'}
                      </div>
                    </div>
                  </div>

                  {/* Legs List */}
                  <div className="mt-3 divide-y divide-slate-800/70">
                    {combo.legs.map((leg) => (
                      <div
                        key={`${combo.id}-${leg.fixtureId}`}
                        className="py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                              {formatShortDate(leg)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenInPredictor(leg.fixtureId)}
                              className="inline-flex items-center gap-1 font-medium text-slate-200 hover:text-sky-300 truncate transition-colors"
                              title="Abrir análisis detallado del partido"
                            >
                              <span className="truncate">{leg.fixtureLabel}</span>
                              <ArrowUpRight className="w-3 h-3 shrink-0 text-slate-500" />
                            </button>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {leg.market} · <span className="text-sky-300 font-medium">{leg.selection}</span>
                          </div>
                        </div>

                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className="text-slate-100 font-medium">
                            @{leg.bookOdds.toFixed(2)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {(leg.modelProb * 100).toFixed(1)}% ·{' '}
                            <span className={leg.evPercent > 0 ? 'text-emerald-400' : 'text-slate-500'}>
                              {leg.evPercent >= 0 ? '+' : ''}
                              {leg.evPercent.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    Retorno est. con 10 €:{' '}
                    <span className="text-slate-200 font-semibold">
                      {(10 * combo.combinedBookOdds).toFixed(2)} €
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAddStrategyCombo(combo)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-sky-600 hover:bg-sky-500 px-3.5 min-h-[40px] text-xs font-medium text-white transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Añadir a Hoja</span>
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Interactive Custom Combo Builder */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Constructor Interactivo de Combinadas
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Selecciona tus patas favoritas de la cartelera (1 por partido) para calcular cuota combinada, probabilidad real y EV en tiempo real
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
            <div>
              <span className="text-slate-400">Selecciones: </span>
              <span className="font-semibold text-slate-100">{customLegs.length}</span>
            </div>
            <div>
              <span className="text-slate-400">Prob: </span>
              <span className="font-semibold text-sky-400">
                {(customMetrics.combinedProb * 100).toFixed(1)}%
              </span>
            </div>
            <div>
              <span className="text-slate-400">Cuota: </span>
              <span className="font-semibold text-slate-100">
                @{customMetrics.combinedBookOdds.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-slate-400">EV: </span>
              <span
                className={`font-semibold ${
                  customMetrics.combinedEvPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {customMetrics.combinedEvPercent >= 0 ? '+' : ''}
                {customMetrics.combinedEvPercent.toFixed(1)}%
              </span>
            </div>

            {customLegs.length > 0 && (
              <button
                type="button"
                onClick={() => setCustomLegs([])}
                className="inline-flex items-center gap-1 rounded border border-slate-700 px-3 min-h-[38px] text-xs font-sans text-slate-300 hover:border-rose-500/60 hover:text-rose-300 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpiar</span>
              </button>
            )}

            <button
              type="button"
              disabled={customLegs.length < 2}
              onClick={handleAddCustomCombo}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 hover:bg-sky-500 disabled:opacity-40 px-3.5 min-h-[40px] text-xs font-sans font-medium text-white transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Guardar Combo ({customLegs.length})</span>
            </button>
          </div>
        </div>

        {/* Mobile Touch List for Custom Combo Builder */}
        <div className="md:hidden mt-3 divide-y divide-slate-800/80 max-h-[420px] overflow-y-auto">
          {topPool.map((leg, idx) => {
            const isSelected = customLegs.some(
              (c) => c.fixtureId === leg.fixtureId && c.selection === leg.selection
            );
            return (
              <div
                key={`mob-${leg.fixtureId}-${leg.selection}-${idx}`}
                className={`py-3 px-2 flex items-center justify-between gap-3 ${
                  isSelected ? 'bg-sky-500/10' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-mono text-slate-400">
                    {formatShortDate(leg)} · {leg.competition}
                  </div>
                  <div className="text-xs font-medium text-slate-100 truncate">
                    {leg.fixtureLabel}
                  </div>
                  <div className="text-[11px] text-sky-300 font-medium truncate">
                    {leg.market} · {leg.selection}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                    Prob {(leg.modelProb * 100).toFixed(1)}% · @{leg.bookOdds.toFixed(2)} ·{' '}
                    <span className={leg.evPercent > 1.5 ? 'text-emerald-400 font-semibold' : ''}>
                      {leg.evPercent >= 0 ? '+' : ''}
                      {leg.evPercent.toFixed(1)}% EV
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleCustomLeg(leg)}
                  className={`inline-flex items-center justify-center gap-1 rounded border px-3 min-h-[40px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-500'
                  }`}
                >
                  {isSelected ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Incluida</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Elegir</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block mt-4 overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead className="sticky top-0 bg-[#0D1420] z-10">
              <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400">
                <th className="py-2.5 px-3">Fecha</th>
                <th className="py-2.5 px-3">Partido</th>
                <th className="py-2.5 px-3">Mercado y Selección</th>
                <th className="py-2.5 px-3 text-right">Prob. Modelo</th>
                <th className="py-2.5 px-3 text-right">Cuota</th>
                <th className="py-2.5 px-3 text-right">EV%</th>
                <th className="py-2.5 px-3 text-right">Combo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {topPool.map((leg, idx) => {
                const isSelected = customLegs.some(
                  (c) => c.fixtureId === leg.fixtureId && c.selection === leg.selection
                );
                return (
                  <tr
                    key={`${leg.fixtureId}-${leg.selection}-${idx}`}
                    className={
                      isSelected ? 'bg-sky-500/10' : 'hover:bg-slate-800/30 transition-colors'
                    }
                  >
                    <td className="py-2 px-3 font-mono text-slate-400 whitespace-nowrap">
                      {formatShortDate(leg)}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-200 whitespace-nowrap">
                      {leg.fixtureLabel}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className="text-slate-400">{leg.market} · </span>
                      <span className="text-sky-300 font-medium">{leg.selection}</span>
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-200">
                      {(leg.modelProb * 100).toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-100">
                      @{leg.bookOdds.toFixed(2)}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono ${
                        leg.evPercent > 1.5
                          ? 'text-emerald-400 font-semibold'
                          : leg.evPercent < 0
                          ? 'text-slate-500'
                          : 'text-slate-300'
                      }`}
                    >
                      {leg.evPercent >= 0 ? '+' : ''}
                      {leg.evPercent.toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleCustomLeg(leg)}
                        className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-500'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Incluida</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>Elegir</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
