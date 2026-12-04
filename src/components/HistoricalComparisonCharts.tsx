import React, { useState } from 'react';
import { TeamProfile } from '../types/football';

interface HistoricalComparisonChartsProps {
  homeTeam: TeamProfile;
  awayTeam: TeamProfile;
}

export const HistoricalComparisonCharts: React.FC<HistoricalComparisonChartsProps> = ({
  homeTeam,
  awayTeam,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Elo SVG path calculation
  const width = 520;
  const height = 168;
  const padX = 36;
  const padY = 18;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const allElo = [...homeTeam.eloHistory, ...awayTeam.eloHistory];
  const minElo = Math.floor((Math.min(...allElo) - 20) / 10) * 10;
  const maxElo = Math.ceil((Math.max(...allElo) + 20) / 10) * 10;
  const eloSpan = Math.max(40, maxElo - minElo);

  const toEloX = (idx: number) => padX + (idx / 9) * plotW;
  const toEloY = (val: number) => padY + plotH - ((val - minElo) / eloSpan) * plotH;

  const homeEloPath = homeTeam.eloHistory
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${toEloX(i).toFixed(1)} ${toEloY(v).toFixed(1)}`)
    .join(' ');
  const awayEloPath = awayTeam.eloHistory
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${toEloX(i).toFixed(1)} ${toEloY(v).toFixed(1)}`)
    .join(' ');

  // Recent 10 matches xG vs Goals (ordered chronological oldest -> newest)
  const homeMatchesChrono = [...homeTeam.recentMatches].reverse();
  const awayMatchesChrono = [...awayTeam.recentMatches].reverse();

  const maxXgVal = Math.max(
    ...homeMatchesChrono.map((m) => Math.max(m.xgFor, m.goalsFor)),
    ...awayMatchesChrono.map((m) => Math.max(m.xgFor, m.goalsFor)),
    3.5
  );

  const toXgY = (val: number) => padY + plotH - (val / maxXgVal) * plotH;

  const homeXgPath = homeMatchesChrono
    .map((m, i) => `${i === 0 ? 'M' : 'L'} ${toEloX(i).toFixed(1)} ${toXgY(m.xgFor).toFixed(1)}`)
    .join(' ');
  const awayXgPath = awayMatchesChrono
    .map((m, i) => `${i === 0 ? 'M' : 'L'} ${toEloX(i).toFixed(1)} ${toXgY(m.xgFor).toFixed(1)}`)
    .join(' ');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Chart 1: Elo Trajectory */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div>
            <h4 className="text-sm font-semibold text-slate-100">
              Trayectoria de Fuerza Elo (Últimas 10 Jornadas)
            </h4>
            <p className="text-xs text-slate-400">
              Evolución relativa de rendimiento ajustada por dificultad del rival
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
            <span className="text-sky-400">
              {homeTeam.shortName}: {homeTeam.elo}
            </span>
            <span className="text-amber-400">
              {awayTeam.shortName}: {awayTeam.elo}
            </span>
          </div>
        </div>

        <div className="mt-3">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-44 overflow-visible"
            role="img"
            aria-label="Gráfico de evolución Elo"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padY + t * plotH;
              const val = Math.round(maxElo - t * eloSpan);
              return (
                <g key={t}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    stroke="#1E293B"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-500 text-[10px] font-mono"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            <path
              d={homeEloPath}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={awayEloPath}
              fill="none"
              stroke="#F59E0B"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {homeTeam.eloHistory.map((v, i) => (
              <g key={i}>
                <circle
                  cx={toEloX(i)}
                  cy={toEloY(v)}
                  r={hoveredIdx === i ? 4.5 : 2.8}
                  fill="#38BDF8"
                />
                <circle
                  cx={toEloX(i)}
                  cy={toEloY(awayTeam.eloHistory[i])}
                  r={hoveredIdx === i ? 4.5 : 2.8}
                  fill="#F59E0B"
                />
                <rect
                  x={toEloX(i) - 18}
                  y={padY}
                  width={36}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
                <text
                  x={toEloX(i)}
                  y={height - 2}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] font-mono"
                >
                  J-{10 - i}
                </text>
              </g>
            ))}
          </svg>
          <div className="mt-1 h-4 text-xs font-mono text-slate-400 tabular-nums text-right">
            {hoveredIdx !== null ? (
              <span>
                Jornada -{10 - hoveredIdx}: {homeTeam.shortName} {homeTeam.eloHistory[hoveredIdx]} ·{' '}
                {awayTeam.shortName} {awayTeam.eloHistory[hoveredIdx]}
              </span>
            ) : (
              <span>Pasa el cursor sobre las jornadas para ver el Elo exacto</span>
            )}
          </div>
        </div>
      </section>

      {/* Chart 2: xG Offensive Trend + Goal Timing */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div>
            <h4 className="text-sm font-semibold text-slate-100">
              xG Generado por Partido y Distribución por Minuto
            </h4>
            <p className="text-xs text-slate-400">
              Goles esperados ofensivos (últimos 10 partidos) y franjas de anotación
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
            <span className="text-sky-400">{homeTeam.shortName} xG</span>
            <span className="text-amber-400">{awayTeam.shortName} xG</span>
          </div>
        </div>

        <div className="mt-3">
          {homeMatchesChrono.length === 0 || awayMatchesChrono.length === 0 ? (
            <div className="h-32 flex items-center justify-center rounded border border-slate-800/80 bg-[#0D1420] text-xs text-slate-400">
              Cargando historial de partidos recientes para calcular la curva xG...
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${width} ${height - 22}`}
              className="w-full h-32 overflow-visible"
              role="img"
              aria-label="Gráfico de xG ofensivo últimos 10 partidos"
            >
              {[0, 0.5, 1].map((t) => {
                const hLocal = height - 22 - padY * 2;
                const y = padY + t * hLocal;
                const val = (maxXgVal * (1 - t)).toFixed(1);
                return (
                  <g key={t}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={width - padX}
                      y2={y}
                      stroke="#1E293B"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padX - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px] font-mono"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              <path
                d={homeXgPath}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d={awayXgPath}
                fill="none"
                stroke="#F59E0B"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          )}

          {/* 15-min Goal Timing Breakdown */}
          <div className="mt-3 pt-3 border-t border-slate-800">
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
              <span>Porcentaje de goles anotados por tramo horario</span>
              <span className="font-mono">
                {homeTeam.shortName} / {awayTeam.shortName}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {homeTeam.goalTiming.map((bucket, idx) => {
                const awayBucket = awayTeam.goalTiming[idx];
                return (
                  <div key={bucket.interval} className="text-center">
                    <div className="h-10 flex items-end justify-center gap-1 rounded bg-[#0D1420] px-1 pt-1.5 border border-slate-800/80">
                      <div
                        className="w-2.5 bg-sky-500/85 rounded-t-sm"
                        style={{ height: `${Math.min(100, bucket.scoredPct * 3.5)}%` }}
                        title={`${homeTeam.name}: ${bucket.scoredPct}%`}
                      />
                      <div
                        className="w-2.5 bg-amber-500/85 rounded-t-sm"
                        style={{ height: `${Math.min(100, awayBucket.scoredPct * 3.5)}%` }}
                        title={`${awayTeam.name}: ${awayBucket.scoredPct}%`}
                      />
                    </div>
                    <div className="mt-1 text-[10px] font-mono text-slate-400 tabular-nums">
                      {bucket.interval}
                    </div>
                    <div className="text-[10px] font-mono text-slate-300 tabular-nums">
                      {bucket.scoredPct}%/{awayBucket.scoredPct}%
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
