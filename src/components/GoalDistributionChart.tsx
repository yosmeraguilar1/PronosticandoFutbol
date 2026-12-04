import React from 'react';
import { Plus } from 'lucide-react';
import { evaluateBetValue } from '../engine/poissonModel';
import { MarketOdds, ModelConfig, PredictionOutput, TeamProfile } from '../types/football';

interface GoalDistributionChartProps {
  homeTeam: TeamProfile;
  awayTeam: TeamProfile;
  prediction: PredictionOutput;
  marketOdds: MarketOdds;
  modelConfig: ModelConfig;
  onUpdateOdd: (key: keyof MarketOdds, value: number) => void;
  onAddMarketPick: (market: string, selection: string, modelProb: number, bookOdds: number) => void;
}

export const GoalDistributionChart: React.FC<GoalDistributionChartProps> = ({
  homeTeam,
  awayTeam,
  prediction,
  marketOdds,
  modelConfig,
  onUpdateOdd,
  onAddMarketPick,
}) => {
  const maxTeamProb = Math.max(
    ...prediction.homeGoalDistribution,
    ...prediction.awayGoalDistribution,
    0.35
  );

  const maxTotalProb = Math.max(
    ...prediction.totalGoalDistribution.map((d) => d.probability),
    0.3
  );

  const renderGoalLineRow = (
    label: string,
    overProb: number,
    underProb: number,
    overKey?: keyof MarketOdds,
    underKey?: keyof MarketOdds
  ) => {
    const overFair = 1 / Math.max(0.001, overProb);
    const underFair = 1 / Math.max(0.001, underProb);
    const overBook = overKey ? marketOdds[overKey] : Number((overFair * 0.95).toFixed(2));
    const underBook = underKey ? marketOdds[underKey] : Number((underFair * 0.95).toFixed(2));
    const overEval = evaluateBetValue(overProb, overBook, modelConfig.kellyFraction);
    const underEval = evaluateBetValue(underProb, underBook, modelConfig.kellyFraction);

    return (
      <tr key={label} className="border-t border-slate-800/80 hover:bg-slate-800/30">
        <td className="py-2.5 pr-3 text-xs font-medium text-slate-200 whitespace-nowrap">
          {label}
        </td>
        <td className="py-2.5 px-2 text-right font-mono text-xs text-slate-200 tabular-nums">
          {(overProb * 100).toFixed(1)}%
        </td>
        <td className="py-2.5 px-2 text-right font-mono text-xs text-slate-400 tabular-nums">
          {overFair.toFixed(2)}
        </td>
        <td className="py-2.5 px-2 text-right">
          {overKey ? (
            <input
              type="number"
              step="0.01"
              min="1.01"
              value={overBook}
              onChange={(e) => onUpdateOdd(overKey, parseFloat(e.target.value) || 1.01)}
              aria-label={`Cuota Más de ${label}`}
              className="w-16 rounded border border-slate-700 bg-[#0B111A] px-1.5 py-1 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
            />
          ) : (
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {overBook.toFixed(2)}
            </span>
          )}
        </td>
        <td
          className={`py-2.5 px-2 text-right font-mono text-xs tabular-nums ${
            overEval.evPercent > 1.5
              ? 'text-emerald-400 font-semibold'
              : overEval.evPercent < -3
              ? 'text-rose-400'
              : 'text-slate-400'
          }`}
        >
          {overEval.evPercent >= 0 ? '+' : ''}
          {overEval.evPercent.toFixed(1)}%
        </td>
        <td className="py-2.5 pl-2 pr-4 text-right">
          <button
            type="button"
            onClick={() =>
              onAddMarketPick('Total Goles', `Más de ${label}`, overProb, overBook)
            }
            title={`Añadir Más de ${label}`}
            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-500 hover:text-sky-300 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            <span>Más</span>
          </button>
        </td>

        <td className="py-2.5 px-2 text-right font-mono text-xs text-slate-200 tabular-nums border-l border-slate-800">
          {(underProb * 100).toFixed(1)}%
        </td>
        <td className="py-2.5 px-2 text-right font-mono text-xs text-slate-400 tabular-nums">
          {underFair.toFixed(2)}
        </td>
        <td className="py-2.5 px-2 text-right">
          {underKey ? (
            <input
              type="number"
              step="0.01"
              min="1.01"
              value={underBook}
              onChange={(e) => onUpdateOdd(underKey, parseFloat(e.target.value) || 1.01)}
              aria-label={`Cuota Menos de ${label}`}
              className="w-16 rounded border border-slate-700 bg-[#0B111A] px-1.5 py-1 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
            />
          ) : (
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {underBook.toFixed(2)}
            </span>
          )}
        </td>
        <td
          className={`py-2.5 px-2 text-right font-mono text-xs tabular-nums ${
            underEval.evPercent > 1.5
              ? 'text-emerald-400 font-semibold'
              : underEval.evPercent < -3
              ? 'text-rose-400'
              : 'text-slate-400'
          }`}
        >
          {underEval.evPercent >= 0 ? '+' : ''}
          {underEval.evPercent.toFixed(1)}%
        </td>
        <td className="py-2.5 pl-2 text-right">
          <button
            type="button"
            onClick={() =>
              onAddMarketPick('Total Goles', `Menos de ${label}`, underProb, underBook)
            }
            title={`Añadir Menos de ${label}`}
            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-500 hover:text-sky-300 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            <span>Menos</span>
          </button>
        </td>
      </tr>
    );
  };

  const bttsYesEval = evaluateBetValue(
    prediction.bttsYesProb,
    marketOdds.bttsYes,
    modelConfig.kellyFraction
  );
  const bttsNoEval = evaluateBetValue(
    prediction.bttsNoProb,
    marketOdds.bttsNo,
    modelConfig.kellyFraction
  );

  return (
    <section className="rounded-lg border border-slate-800 bg-[#111827] p-5 flex flex-col justify-between">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Predicción de Goles y Mercados Over/Under
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Distribución Poisson por equipo, goles totales esperados ({prediction.totalExpectedGoals.toFixed(2)} xG) y valor esperado
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
            <span className="text-sky-400">
              {homeTeam.shortName}: {prediction.homeLambda.toFixed(2)} xG
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-amber-400">
              {awayTeam.shortName}: {prediction.awayLambda.toFixed(2)} xG
            </span>
          </div>
        </div>

        {/* Team Goal Distributions + Total Match Goals */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 border-b border-slate-800">
          <div>
            <div className="flex items-center justify-between text-xs mb-3">
              <span className="font-medium text-slate-300">
                Goles esperados por equipo (0 a 5+)
              </span>
              <span className="text-slate-400 font-mono">
                {homeTeam.shortName} vs {awayTeam.shortName}
              </span>
            </div>
            <div className="space-y-2">
              {[0, 1, 2, 3, 4, 5].map((g) => {
                const hp = prediction.homeGoalDistribution[g] || 0;
                const ap = prediction.awayGoalDistribution[g] || 0;
                return (
                  <div key={g} className="grid grid-cols-[44px_1fr_92px] items-center gap-2 text-xs font-mono tabular-nums">
                    <span className="text-slate-400">{g === 5 ? '5+' : `${g} gol${g === 1 ? '' : 'es'}`}</span>
                    <div className="space-y-1">
                      <div className="h-2 w-full rounded-sm bg-slate-900 overflow-hidden">
                        <div
                          className="h-full bg-sky-500 rounded-sm"
                          style={{ width: `${Math.min(100, (hp / maxTeamProb) * 100)}%` }}
                        />
                      </div>
                      <div className="h-2 w-full rounded-sm bg-slate-900 overflow-hidden">
                        <div
                          className="h-full bg-amber-500 rounded-sm"
                          style={{ width: `${Math.min(100, (ap / maxTeamProb) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <div className="text-right text-[11px] leading-tight">
                      <div className="text-sky-400">{(hp * 100).toFixed(1)}%</div>
                      <div className="text-amber-400">{(ap * 100).toFixed(1)}%</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-3">
              <span className="font-medium text-slate-300">
                Distribución total de goles del partido
              </span>
              <span className="text-slate-400 font-mono">
                Media {prediction.totalExpectedGoals.toFixed(2)}
              </span>
            </div>
            <div className="space-y-2.5">
              {prediction.totalGoalDistribution.map((bucket) => (
                <div
                  key={bucket.label}
                  className="grid grid-cols-[54px_1fr_52px] items-center gap-2 text-xs font-mono tabular-nums"
                >
                  <span className="text-slate-300">{bucket.label} goles</span>
                  <div className="h-4 w-full rounded-sm bg-slate-900 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500/80 rounded-sm"
                      style={{
                        width: `${Math.min(100, (bucket.probability / maxTotalProb) * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="text-right text-slate-200">
                    {(bucket.probability * 100).toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Over / Under Lines List */}
        <div className="md:hidden mt-4 divide-y divide-slate-800/80">
          {prediction.goalLines.map((gl) => {
            const label = `${gl.line} Goles`;
            const overKey =
              gl.line === 1.5
                ? 'over15'
                : gl.line === 2.5
                ? 'over25'
                : gl.line === 3.5
                ? 'over35'
                : undefined;
            const underKey =
              gl.line === 1.5
                ? 'under15'
                : gl.line === 2.5
                ? 'under25'
                : gl.line === 3.5
                ? 'under35'
                : undefined;
            const overFair = 1 / Math.max(0.001, gl.overProb);
            const underFair = 1 / Math.max(0.001, gl.underProb);
            const overBook = overKey
              ? marketOdds[overKey]
              : Number((overFair * 0.95).toFixed(2));
            const underBook = underKey
              ? marketOdds[underKey]
              : Number((underFair * 0.95).toFixed(2));
            const overEval = evaluateBetValue(
              gl.overProb,
              overBook,
              modelConfig.kellyFraction
            );
            const underEval = evaluateBetValue(
              gl.underProb,
              underBook,
              modelConfig.kellyFraction
            );

            return (
              <div key={`mob-${gl.line}`} className="py-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between font-medium text-slate-200">
                  <span>Línea {label}</span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    Justas @{overFair.toFixed(2)} / @{underFair.toFixed(2)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded border border-slate-800 bg-[#0D1420] p-2.5 space-y-2">
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span className="text-slate-300">Más {(gl.overProb * 100).toFixed(1)}%</span>
                      <span
                        className={
                          overEval.evPercent > 1.5
                            ? 'text-emerald-400 font-semibold'
                            : 'text-slate-400'
                        }
                      >
                        {overEval.evPercent >= 0 ? '+' : ''}
                        {overEval.evPercent.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1.5">
                      {overKey ? (
                        <input
                          type="number"
                          step="0.01"
                          min="1.01"
                          value={overBook}
                          onChange={(e) =>
                            onUpdateOdd(overKey, parseFloat(e.target.value) || 1.01)
                          }
                          aria-label={`Cuota Más de ${label}`}
                          className="w-16 min-h-[36px] rounded border border-slate-700 bg-[#0B111A] px-1.5 py-1 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
                        />
                      ) : (
                        <span className="font-mono text-slate-400 tabular-nums">
                          @{overBook.toFixed(2)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onAddMarketPick('Total Goles', `Más de ${label}`, gl.overProb, overBook)
                        }
                        className="inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 px-2.5 min-h-[36px] text-[11px] font-medium text-slate-200 hover:border-sky-500 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Más</span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded border border-slate-800 bg-[#0D1420] p-2.5 space-y-2">
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span className="text-slate-300">Menos {(gl.underProb * 100).toFixed(1)}%</span>
                      <span
                        className={
                          underEval.evPercent > 1.5
                            ? 'text-emerald-400 font-semibold'
                            : 'text-slate-400'
                        }
                      >
                        {underEval.evPercent >= 0 ? '+' : ''}
                        {underEval.evPercent.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1.5">
                      {underKey ? (
                        <input
                          type="number"
                          step="0.01"
                          min="1.01"
                          value={underBook}
                          onChange={(e) =>
                            onUpdateOdd(underKey, parseFloat(e.target.value) || 1.01)
                          }
                          aria-label={`Cuota Menos de ${label}`}
                          className="w-16 min-h-[36px] rounded border border-slate-700 bg-[#0B111A] px-1.5 py-1 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
                        />
                      ) : (
                        <span className="font-mono text-slate-400 tabular-nums">
                          @{underBook.toFixed(2)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onAddMarketPick('Total Goles', `Menos de ${label}`, gl.underProb, underBook)
                        }
                        className="inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 px-2.5 min-h-[36px] text-[11px] font-medium text-slate-200 hover:border-sky-500 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Menos</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Over / Under Lines Table */}
        <div className="hidden md:block mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[11px] font-medium text-slate-400">
                <th className="pb-2 pr-3">Línea</th>
                <th className="pb-2 px-2 text-right">Prob. Más</th>
                <th className="pb-2 px-2 text-right">Justa</th>
                <th className="pb-2 px-2 text-right">Casa</th>
                <th className="pb-2 px-2 text-right">EV%</th>
                <th className="pb-2 pl-2 pr-4 text-right">Acción</th>
                <th className="pb-2 px-2 text-right border-l border-slate-800">Prob. Menos</th>
                <th className="pb-2 px-2 text-right">Justa</th>
                <th className="pb-2 px-2 text-right">Casa</th>
                <th className="pb-2 px-2 text-right">EV%</th>
                <th className="pb-2 pl-2 text-right">Acción</th>
              </tr>
            </thead>
            <tbody>
              {prediction.goalLines.map((gl) => {
                const overKey =
                  gl.line === 1.5
                    ? 'over15'
                    : gl.line === 2.5
                    ? 'over25'
                    : gl.line === 3.5
                    ? 'over35'
                    : undefined;
                const underKey =
                  gl.line === 1.5
                    ? 'under15'
                    : gl.line === 2.5
                    ? 'under25'
                    : gl.line === 3.5
                    ? 'under35'
                    : undefined;
                return renderGoalLineRow(
                  `${gl.line} Goles`,
                  gl.overProb,
                  gl.underProb,
                  overKey,
                  underKey
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ambos Equipos Marcan (BTTS) + Portería a Cero */}
      <div className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded border border-slate-800 bg-[#0D1420] p-3">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-medium text-slate-200">Ambos Equipos Marcan: Sí</span>
            <span
              className={`font-mono tabular-nums ${
                bttsYesEval.evPercent > 1.5 ? 'text-emerald-400 font-semibold' : 'text-slate-400'
              }`}
            >
              EV {bttsYesEval.evPercent >= 0 ? '+' : ''}
              {bttsYesEval.evPercent.toFixed(1)}%
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <div>
              <span className="text-slate-100 font-semibold">
                {(prediction.bttsYesProb * 100).toFixed(1)}%
              </span>
              <span className="mx-1.5 text-slate-600">·</span>
              <span className="text-slate-400">
                Justa {(1 / prediction.bttsYesProb).toFixed(2)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step="0.01"
                min="1.01"
                value={marketOdds.bttsYes}
                onChange={(e) => onUpdateOdd('bttsYes', parseFloat(e.target.value) || 1.01)}
                aria-label="Cuota Ambos Marcan Sí"
                className="w-16 rounded border border-slate-700 bg-[#0B111A] px-1.5 py-1 text-right text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  onAddMarketPick(
                    'Ambos Marcan',
                    'Sí (Ambos anotan)',
                    prediction.bttsYesProb,
                    marketOdds.bttsYes
                  )
                }
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:border-sky-500 hover:text-sky-300 transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>Añadir</span>
              </button>
            </div>
          </div>
        </div>

        <div className="rounded border border-slate-800 bg-[#0D1420] p-3">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-medium text-slate-200">Ambos Equipos Marcan: No</span>
            <span
              className={`font-mono tabular-nums ${
                bttsNoEval.evPercent > 1.5 ? 'text-emerald-400 font-semibold' : 'text-slate-400'
              }`}
            >
              EV {bttsNoEval.evPercent >= 0 ? '+' : ''}
              {bttsNoEval.evPercent.toFixed(1)}%
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <div>
              <span className="text-slate-100 font-semibold">
                {(prediction.bttsNoProb * 100).toFixed(1)}%
              </span>
              <span className="mx-1.5 text-slate-600">·</span>
              <span className="text-slate-400">
                Justa {(1 / prediction.bttsNoProb).toFixed(2)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step="0.01"
                min="1.01"
                value={marketOdds.bttsNo}
                onChange={(e) => onUpdateOdd('bttsNo', parseFloat(e.target.value) || 1.01)}
                aria-label="Cuota Ambos Marcan No"
                className="w-16 rounded border border-slate-700 bg-[#0B111A] px-1.5 py-1 text-right text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  onAddMarketPick(
                    'Ambos Marcan',
                    'No (Al menos uno en cero)',
                    prediction.bttsNoProb,
                    marketOdds.bttsNo
                  )
                }
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:border-sky-500 hover:text-sky-300 transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>Añadir</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
