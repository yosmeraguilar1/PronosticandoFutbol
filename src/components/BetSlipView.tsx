import React, { useMemo } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { BetSlipPick } from '../types/football';

export type PickStatus = 'Pendiente' | 'Ganada' | 'Perdida';

export interface TrackedPick extends BetSlipPick {
  status: PickStatus;
}

interface BetSlipViewProps {
  picks: TrackedPick[];
  bankroll: number;
  onUpdateBankroll: (val: number) => void;
  onUpdatePickStake: (id: string, stake: number) => void;
  onUpdatePickOdds: (id: string, odds: number) => void;
  onUpdatePickStatus: (id: string, status: PickStatus) => void;
  onRemovePick: (id: string) => void;
  onClearAll: () => void;
  onExportCsv: () => void;
}

export const BetSlipView: React.FC<BetSlipViewProps> = ({
  picks,
  bankroll,
  onUpdateBankroll,
  onUpdatePickStake,
  onUpdatePickOdds,
  onUpdatePickStatus,
  onRemovePick,
  onClearAll,
  onExportCsv,
}) => {
  const stats = useMemo(() => {
    const settled = picks.filter((p) => p.status !== 'Pendiente');
    const won = picks.filter((p) => p.status === 'Ganada');
    const totalStaked = settled.reduce((s, p) => s + p.customStake, 0);
    const totalReturn = settled.reduce(
      (s, p) => s + (p.status === 'Ganada' ? p.customStake * p.bookOdds : 0),
      0
    );
    const netProfit = totalReturn - totalStaked;
    const yieldPct = totalStaked > 0 ? (netProfit / totalStaked) * 100 : 0;
    const pendingExposure = picks
      .filter((p) => p.status === 'Pendiente')
      .reduce((s, p) => s + p.customStake, 0);
    const avgEv =
      picks.length > 0
        ? picks.reduce((s, p) => s + p.evPercent, 0) / picks.length
        : 0;

    return {
      settledCount: settled.length,
      wonCount: won.length,
      hitRate: settled.length > 0 ? (won.length / settled.length) * 100 : 0,
      totalStaked,
      netProfit,
      yieldPct,
      pendingExposure,
      avgEv,
    };
  }, [picks]);

  return (
    <div className="space-y-6">
      {/* Bankroll & Summary Strip */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Hoja de Apuestas y Simulador de Banca (Criterio de Kelly)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Gestiona tus selecciones guardadas, ajusta cuotas reales y evalúa el rendimiento simulado de tu estrategia
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="bankroll-input" className="text-slate-400">
                Banca total (€):
              </label>
              <input
                id="bankroll-input"
                type="number"
                min="10"
                step="50"
                value={bankroll}
                onChange={(e) => onUpdateBankroll(Math.max(10, parseFloat(e.target.value) || 100))}
                className="w-24 min-h-[40px] rounded border border-slate-700 bg-[#0B111A] px-2.5 py-1.5 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={onExportCsv}
              disabled={picks.length === 0}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 min-h-[40px] text-xs font-medium text-slate-200 hover:border-sky-500 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV</span>
            </button>

            {picks.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 min-h-[40px] text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Vaciar hoja</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4 font-mono tabular-nums">
          <div className="rounded border border-slate-800 bg-[#0D1420] p-3">
            <div className="text-[11px] font-sans text-slate-400">Beneficio Neto Simulado</div>
            <div
              className={`mt-1 text-xl font-semibold ${
                stats.netProfit > 0
                  ? 'text-emerald-400'
                  : stats.netProfit < 0
                  ? 'text-rose-400'
                  : 'text-slate-100'
              }`}
            >
              {stats.netProfit >= 0 ? '+' : ''}
              {stats.netProfit.toFixed(2)} €
            </div>
            <div className="text-[11px] font-sans text-slate-400">
              Yield: {stats.yieldPct >= 0 ? '+' : ''}
              {stats.yieldPct.toFixed(1)}%
            </div>
          </div>

          <div className="rounded border border-slate-800 bg-[#0D1420] p-3">
            <div className="text-[11px] font-sans text-slate-400">Acierto (Resueltas)</div>
            <div className="mt-1 text-xl font-semibold text-slate-100">
              {stats.wonCount} / {stats.settledCount} ({stats.hitRate.toFixed(0)}%)
            </div>
            <div className="text-[11px] font-sans text-slate-400">
              Apostado: {stats.totalStaked.toFixed(2)} €
            </div>
          </div>

          <div className="rounded border border-slate-800 bg-[#0D1420] p-3">
            <div className="text-[11px] font-sans text-slate-400">Exposición Pendiente</div>
            <div className="mt-1 text-xl font-semibold text-amber-400">
              {stats.pendingExposure.toFixed(2)} €
            </div>
            <div className="text-[11px] font-sans text-slate-400">
              {((stats.pendingExposure / bankroll) * 100).toFixed(1)}% de la banca
            </div>
          </div>

          <div className="rounded border border-slate-800 bg-[#0D1420] p-3">
            <div className="text-[11px] font-sans text-slate-400">EV Medio de la Hoja</div>
            <div
              className={`mt-1 text-xl font-semibold ${
                stats.avgEv >= 0 ? 'text-emerald-400' : 'text-slate-200'
              }`}
            >
              {stats.avgEv >= 0 ? '+' : ''}
              {stats.avgEv.toFixed(1)}%
            </div>
            <div className="text-[11px] font-sans text-slate-400">
              {picks.length} selecciones activas
            </div>
          </div>
        </div>
      </section>

      {/* Picks Table */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] overflow-hidden">
        {picks.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-200">
              Tu hoja de apuestas está vacía.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Añade selecciones de 1X2, Goles Over/Under, Ambos Marcan o Marcadores Exactos desde el Predictor o la Cartelera EV+.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Pick List */}
            <div className="md:hidden divide-y divide-slate-800">
              {picks.map((pick) => {
                const potentialReturn = pick.customStake * pick.bookOdds;
                return (
                  <div key={`mob-${pick.id}`} className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-400 truncate">
                          {pick.competition} · {pick.market}
                        </div>
                        <div className="font-medium text-slate-100 truncate">
                          {pick.fixtureLabel}
                        </div>
                        <div className="mt-0.5 text-sky-300 font-semibold">
                          {pick.selection}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemovePick(pick.id)}
                        title="Eliminar selección"
                        aria-label={`Eliminar ${pick.selection}`}
                        className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-rose-400 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-[11px]">
                      <div>
                        <div className="text-slate-400 font-sans">Prob / EV</div>
                        <div className="text-slate-200 mt-0.5">
                          {(pick.modelProb * 100).toFixed(1)}% ·{' '}
                          <span
                            className={
                              pick.evPercent > 1.5
                                ? 'text-emerald-400 font-semibold'
                                : pick.evPercent < 0
                                ? 'text-rose-400'
                                : 'text-slate-300'
                            }
                          >
                            {pick.evPercent >= 0 ? '+' : ''}
                            {pick.evPercent.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 font-sans">Kelly sug.</div>
                        <div className="text-slate-200 mt-0.5">
                          {pick.recommendedStake.toFixed(2)} €
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-slate-400 font-sans">Retorno est.</div>
                        <div className="text-slate-100 font-semibold mt-0.5">
                          {potentialReturn.toFixed(2)} €
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800/70 grid grid-cols-3 gap-2 items-end">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">
                          Cuota
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="1.01"
                          value={pick.bookOdds}
                          onChange={(e) =>
                            onUpdatePickOdds(pick.id, Math.max(1.01, parseFloat(e.target.value) || 1.01))
                          }
                          aria-label={`Cuota para ${pick.selection}`}
                          className="w-full min-h-[38px] rounded border border-slate-700 bg-[#0B111A] px-2 py-1 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">
                          Importe (€)
                        </label>
                        <input
                          type="number"
                          step="5"
                          min="1"
                          value={pick.customStake}
                          onChange={(e) =>
                            onUpdatePickStake(pick.id, Math.max(1, parseFloat(e.target.value) || 1))
                          }
                          aria-label={`Importe para ${pick.selection}`}
                          className="w-full min-h-[38px] rounded border border-slate-700 bg-[#0B111A] px-2 py-1 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">
                          Estado
                        </label>
                        <select
                          aria-label={`Estado de ${pick.selection}`}
                          value={pick.status}
                          onChange={(e) =>
                            onUpdatePickStatus(pick.id, e.target.value as PickStatus)
                          }
                          className={`w-full min-h-[38px] rounded border px-2 py-1 text-xs font-medium bg-[#0B111A] focus:outline-none ${
                            pick.status === 'Ganada'
                              ? 'border-emerald-500/50 text-emerald-400'
                              : pick.status === 'Perdida'
                              ? 'border-rose-500/50 text-rose-400'
                              : 'border-slate-700 text-slate-200'
                          }`}
                        >
                          <option value="Pendiente">Pendiente</option>
                          <option value="Ganada">Ganada</option>
                          <option value="Perdida">Perdida</option>
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Picks Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0D1420] text-[11px] font-medium text-slate-400">
                    <th className="py-3 px-4">Partido / Mercado</th>
                    <th className="py-3 px-3">Selección</th>
                    <th className="py-3 px-3 text-right">Prob. Modelo</th>
                    <th className="py-3 px-3 text-right">Cuota Casa</th>
                    <th className="py-3 px-3 text-right">EV%</th>
                    <th className="py-3 px-3 text-right">Kelly Sugerido</th>
                    <th className="py-3 px-3 text-right">Importe (€)</th>
                    <th className="py-3 px-3 text-right">Retorno Est.</th>
                    <th className="py-3 px-3">Estado</th>
                    <th className="py-3 px-4 text-right">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {picks.map((pick) => {
                    const potentialReturn = pick.customStake * pick.bookOdds;
                    return (
                      <tr key={pick.id} className="hover:bg-slate-800/30">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-100">{pick.fixtureLabel}</div>
                          <div className="text-[11px] text-slate-400">
                            {pick.competition} · {pick.market}
                          </div>
                        </td>

                        <td className="py-3 px-3 font-medium text-sky-300">
                          {pick.selection}
                        </td>

                        <td className="py-3 px-3 text-right font-mono text-slate-200">
                          {(pick.modelProb * 100).toFixed(1)}%
                        </td>

                        <td className="py-3 px-3 text-right">
                          <input
                            type="number"
                            step="0.01"
                            min="1.01"
                            value={pick.bookOdds}
                            onChange={(e) =>
                              onUpdatePickOdds(pick.id, Math.max(1.01, parseFloat(e.target.value) || 1.01))
                            }
                            aria-label={`Cuota para ${pick.selection}`}
                            className="w-16 rounded border border-slate-700 bg-[#0B111A] px-1.5 py-1 text-right font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                          />
                        </td>

                        <td
                          className={`py-3 px-3 text-right font-mono ${
                            pick.evPercent > 1.5
                              ? 'text-emerald-400 font-semibold'
                              : pick.evPercent < 0
                              ? 'text-rose-400'
                              : 'text-slate-300'
                          }`}
                        >
                          {pick.evPercent >= 0 ? '+' : ''}
                          {pick.evPercent.toFixed(1)}%
                        </td>

                        <td className="py-3 px-3 text-right font-mono text-slate-400">
                          {pick.recommendedStake.toFixed(2)} €
                        </td>

                        <td className="py-3 px-3 text-right">
                          <input
                            type="number"
                            step="5"
                            min="1"
                            value={pick.customStake}
                            onChange={(e) =>
                              onUpdatePickStake(pick.id, Math.max(1, parseFloat(e.target.value) || 1))
                            }
                            aria-label={`Importe para ${pick.selection}`}
                            className="w-20 rounded border border-slate-700 bg-[#0B111A] px-2 py-1 text-right font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                          />
                        </td>

                        <td className="py-3 px-3 text-right font-mono text-slate-100">
                          {potentialReturn.toFixed(2)} €
                        </td>

                        <td className="py-3 px-3">
                          <select
                            aria-label={`Estado de ${pick.selection}`}
                            value={pick.status}
                            onChange={(e) =>
                              onUpdatePickStatus(pick.id, e.target.value as PickStatus)
                            }
                            className={`rounded border px-2 py-1 text-xs font-medium bg-[#0B111A] focus:outline-none ${
                              pick.status === 'Ganada'
                                ? 'border-emerald-500/50 text-emerald-400'
                                : pick.status === 'Perdida'
                                ? 'border-rose-500/50 text-rose-400'
                                : 'border-slate-700 text-slate-200'
                            }`}
                          >
                            <option value="Pendiente">Pendiente</option>
                            <option value="Ganada">Ganada</option>
                            <option value="Perdida">Perdida</option>
                          </select>
                        </td>

                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onRemovePick(pick.id)}
                            title="Eliminar selección"
                            className="inline-flex items-center justify-center rounded p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
