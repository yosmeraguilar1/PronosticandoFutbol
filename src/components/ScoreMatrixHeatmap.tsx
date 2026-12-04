import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { PredictionOutput, ScoreCell, TeamProfile } from '../types/football';

interface ScoreMatrixHeatmapProps {
  homeTeam: TeamProfile;
  awayTeam: TeamProfile;
  prediction: PredictionOutput;
  onAddScorelinePick: (cell: ScoreCell) => void;
}

export const ScoreMatrixHeatmap: React.FC<ScoreMatrixHeatmapProps> = ({
  homeTeam,
  awayTeam,
  prediction,
  onAddScorelinePick,
}) => {
  const [hoveredCell, setHoveredCell] = useState<ScoreCell | null>(null);
  const maxGoalsShown = 5;

  const topCell = prediction.topScorelines[0];
  const activeCell = hoveredCell ?? topCell;

  const maxProb = topCell?.probability || 0.15;

  const getCellStyle = (prob: number, isTop: boolean) => {
    const intensity = Math.min(1, prob / Math.max(0.08, maxProb));
    if (isTop) {
      return 'bg-sky-500/25 border-sky-400 text-sky-100';
    }
    if (intensity > 0.65) {
      return 'bg-emerald-500/20 border-emerald-500/40 text-emerald-100';
    }
    if (intensity > 0.35) {
      return 'bg-slate-800/90 border-slate-700 text-slate-200';
    }
    if (intensity > 0.15) {
      return 'bg-slate-900/90 border-slate-800 text-slate-300';
    }
    return 'bg-[#0D1420] border-slate-800/70 text-slate-500';
  };

  return (
    <section className="rounded-lg border border-slate-800 bg-[#111827] p-5">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Matriz de Marcadores Exactos (Poisson Dixon-Coles)
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Filas: goles de {homeTeam.name} · Columnas: goles de {awayTeam.name}
          </p>
        </div>
        {activeCell && (
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
            <div className="text-right">
              <span className="text-slate-400">Marcador </span>
              <span className="font-semibold text-slate-100">
                {activeCell.homeGoals}-{activeCell.awayGoals}
              </span>
              <span className="mx-2 text-slate-600">·</span>
              <span className="text-sky-400">
                {(activeCell.probability * 100).toFixed(2)}%
              </span>
              <span className="mx-2 text-slate-600">·</span>
              <span className="text-slate-300">
                Cuota justa {activeCell.fairOdds.toFixed(2)}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[320px]">
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-1.5 text-center text-[10px] sm:text-[11px] font-mono text-slate-400">
            <div className="flex items-center justify-center text-slate-500 truncate">
              {homeTeam.shortName}/{awayTeam.shortName}
            </div>
            {[0, 1, 2, 3, 4, 5].map((a) => (
              <div key={a} className="py-1 font-medium text-slate-300">
                {a}g
              </div>
            ))}
          </div>

          {[0, 1, 2, 3, 4, 5].map((h) => (
            <div key={h} className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-1 sm:mb-1.5">
              <div className="flex items-center justify-center text-[10px] sm:text-[11px] font-mono font-medium text-slate-300">
                {h}g
              </div>
              {Array.from({ length: maxGoalsShown + 1 }, (_, a) => {
                const cell = prediction.scoreMatrix[h][a];
                const isTop =
                  topCell &&
                  topCell.homeGoals === h &&
                  topCell.awayGoals === a;
                return (
                  <button
                    key={`${h}-${a}`}
                    type="button"
                    onMouseEnter={() => setHoveredCell(cell)}
                    onMouseLeave={() => setHoveredCell(null)}
                    onClick={() => onAddScorelinePick(cell)}
                    title={`Añadir marcador ${h}-${a} (Probabilidad ${(cell.probability * 100).toFixed(1)}%)`}
                    className={`group relative flex flex-col items-center justify-center rounded border min-h-[42px] py-1.5 px-0.5 sm:px-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${getCellStyle(
                      cell.probability,
                      Boolean(isTop)
                    )} hover:border-sky-400`}
                  >
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tabular-nums">
                      {(cell.probability * 100).toFixed(1)}%
                    </span>
                    <span className="text-[9px] sm:text-[10px] font-mono text-slate-400 tabular-nums">
                      @{cell.fairOdds.toFixed(1)}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 pt-4 border-t border-slate-800">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-medium text-slate-300">
            Marcadores más probables (toca para añadir a la hoja)
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {prediction.topScorelines.slice(0, 8).map((cell, idx) => (
            <button
              key={`${cell.homeGoals}-${cell.awayGoals}`}
              type="button"
              onClick={() => onAddScorelinePick(cell)}
              className="flex items-center justify-between rounded border border-slate-800 bg-[#0D1420] px-3 min-h-[44px] py-2 text-left transition-colors hover:border-sky-500/60 hover:bg-slate-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-mono font-semibold text-slate-100 tabular-nums">
                    {cell.homeGoals} - {cell.awayGoals}
                  </span>
                  {idx === 0 && (
                    <span className="text-[10px] text-sky-400 font-medium">
                      Top
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {(cell.probability * 100).toFixed(1)}% · @{cell.fairOdds.toFixed(2)}
                </div>
              </div>
              <Plus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
