import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { LEAGUE_BASELINES } from '../data/footballData';
import { HistoricalMatch, LeagueId, TeamProfile } from '../types/football';
import { TeamCrest } from './TeamCrest';

interface TeamHistoryViewProps {
  teams: TeamProfile[];
  selectedTeamId: string;
  onSelectTeam: (teamId: string) => void;
  onLogMatchResult: (
    teamId: string,
    match: Omit<HistoricalMatch, 'id' | 'result'>
  ) => void;
}

export const TeamHistoryView: React.FC<TeamHistoryViewProps> = ({
  teams,
  selectedTeamId,
  onSelectTeam,
  onLogMatchResult,
}) => {
  const [leagueFilter, setLeagueFilter] = useState<'all' | LeagueId>('all');
  const [venueFilter, setVenueFilter] = useState<'all' | 'home' | 'away'>('all');
  const [opponentQuery, setOpponentQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add Match Form State
  const [newOpponent, setNewOpponent] = useState('');
  const [newIsHome, setNewIsHome] = useState(true);
  const [newGF, setNewGF] = useState(2);
  const [newGA, setNewGA] = useState(1);
  const [newXgF, setNewXgF] = useState(1.85);
  const [newXgA, setNewXgA] = useState(0.95);
  const [newDate, setNewDate] = useState('2026-12-02');

  const team = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) || teams[0],
    [teams, selectedTeamId]
  );

  const filteredTeams = useMemo(() => {
    return teams.filter((t) =>
      leagueFilter === 'all' ? true : t.leagueId === leagueFilter
    );
  }, [teams, leagueFilter]);

  const filteredMatches = useMemo(() => {
    const q = opponentQuery.trim().toLowerCase();
    return team.recentMatches.filter((m) => {
      if (venueFilter === 'home' && !m.isHome) return false;
      if (venueFilter === 'away' && m.isHome) return false;
      if (q && !m.opponentName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [team.recentMatches, venueFilter, opponentQuery]);

  const totals = useMemo(() => {
    const played = team.homeStats.played + team.awayStats.played;
    const wins = team.homeStats.wins + team.awayStats.wins;
    const draws = team.homeStats.draws + team.awayStats.draws;
    const losses = team.homeStats.losses + team.awayStats.losses;
    const gf = team.homeStats.goalsFor + team.awayStats.goalsFor;
    const ga = team.homeStats.goalsAgainst + team.awayStats.goalsAgainst;
    const xgf = team.homeStats.xgFor + team.awayStats.xgFor;
    const xga = team.homeStats.xgAgainst + team.awayStats.xgAgainst;
    const cs = team.homeStats.cleanSheets + team.awayStats.cleanSheets;
    const over25 = team.homeStats.over25Count + team.awayStats.over25Count;
    const btts = team.homeStats.bttsCount + team.awayStats.bttsCount;

    return {
      played,
      wins,
      draws,
      losses,
      points: wins * 3 + draws,
      gf,
      ga,
      xgf,
      xga,
      csPct: Math.round((cs / played) * 100),
      over25Pct: Math.round((over25 / played) * 100),
      bttsPct: Math.round((btts / played) * 100),
      xgDiff: gf - xgf,
    };
  }, [team]);

  const handleSubmitMatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOpponent.trim()) return;
    onLogMatchResult(team.id, {
      date: newDate,
      competition: team.leagueName,
      isHome: newIsHome,
      opponentName: newOpponent.trim(),
      goalsFor: Math.max(0, Math.min(12, newGF)),
      goalsAgainst: Math.max(0, Math.min(12, newGA)),
      xgFor: Math.max(0, Number(newXgF.toFixed(2))),
      xgAgainst: Math.max(0, Number(newXgA.toFixed(2))),
      possession: newIsHome ? team.homeStats.possessionAvg : team.awayStats.possessionAvg,
      shotsOnTarget: Math.max(1, Math.round(newGF * 2 + 2)),
      corners: 6,
    });
    setNewOpponent('');
    setShowAddForm(false);
  };

  // Single-team xG vs Actual Goals SVG
  const chronoMatches = [...team.recentMatches].reverse();
  const svgW = 540;
  const svgH = 165;
  const padX = 32;
  const padY = 18;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padY * 2;
  const maxVal = Math.max(
    ...chronoMatches.map((m) => Math.max(m.goalsFor, m.xgFor, m.goalsAgainst)),
    4
  );

  const toX = (i: number) =>
    padX + (i / Math.max(1, chronoMatches.length - 1)) * plotW;
  const toY = (v: number) => padY + plotH - (v / maxVal) * plotH;

  const actualPath =
    chronoMatches.length > 0
      ? chronoMatches
          .map((m, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(m.goalsFor).toFixed(1)}`)
          .join(' ')
      : '';
  const xgPath =
    chronoMatches.length > 0
      ? chronoMatches
          .map((m, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(m.xgFor).toFixed(1)}`)
          .join(' ')
      : '';

  return (
    <div className="space-y-6">
      {/* Team Selector & League Filter */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B111A] border border-slate-800 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'Todas' },
              { id: 'laliga', label: 'LaLiga' },
              { id: 'premier', label: 'Premier League' },
              { id: 'seriea', label: 'Serie A' },
              { id: 'bundesliga', label: 'Bundesliga' },
              { id: 'ligue1', label: 'Ligue 1' },
            ].map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLeagueFilter(l.id as typeof leagueFilter)}
                className={`px-3 min-h-[36px] text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  leagueFilter === l.id
                    ? 'bg-slate-800 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
            <label htmlFor="team-history-select" className="text-xs text-slate-400 shrink-0">
              Club seleccionado:
            </label>
            <select
              id="team-history-select"
              value={team.id}
              onChange={(e) => onSelectTeam(e.target.value)}
              className="w-full sm:w-auto min-h-[40px] rounded-md border border-slate-700 bg-[#0B111A] px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-sky-500 focus:outline-none"
            >
              {filteredTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({LEAGUE_BASELINES[t.leagueId].name})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Team Dossier Header + 4 KPI Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <TeamCrest team={team} size="lg" />
            <div>
              <h2 className="text-lg font-semibold text-slate-100">{team.name}</h2>
              <p className="text-xs text-slate-400">
                {team.leagueName} · {team.country} · Rating Elo actual:{' '}
                <span className="font-mono text-slate-200">{team.elo}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-md border border-sky-500/50 bg-sky-500/15 px-3 min-h-[40px] text-xs font-medium text-sky-300 hover:bg-sky-500/25 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Registrar resultado reciente</span>
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleSubmitMatch}
            className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end text-xs"
          >
            <div className="lg:col-span-2">
              <label className="block text-slate-400 mb-1">Rival</label>
              <input
                type="text"
                required
                value={newOpponent}
                onChange={(e) => setNewOpponent(e.target.value)}
                placeholder="Ej. Valencia CF"
                className="w-full rounded border border-slate-700 bg-[#0B111A] px-2.5 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Condición</label>
              <select
                value={newIsHome ? 'home' : 'away'}
                onChange={(e) => setNewIsHome(e.target.value === 'home')}
                className="w-full rounded border border-slate-700 bg-[#0B111A] px-2 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                <option value="home">Local</option>
                <option value="away">Visitante</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Goles Favor / Contra</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  max="12"
                  value={newGF}
                  onChange={(e) => setNewGF(parseInt(e.target.value, 10) || 0)}
                  aria-label="Goles a favor"
                  className="w-full rounded border border-slate-700 bg-[#0B111A] px-2 py-1.5 font-mono text-slate-100"
                />
                <span className="text-slate-500">-</span>
                <input
                  type="number"
                  min="0"
                  max="12"
                  value={newGA}
                  onChange={(e) => setNewGA(parseInt(e.target.value, 10) || 0)}
                  aria-label="Goles en contra"
                  className="w-full rounded border border-slate-700 bg-[#0B111A] px-2 py-1.5 font-mono text-slate-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">xGF / xGA</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  value={newXgF}
                  onChange={(e) => setNewXgF(parseFloat(e.target.value) || 0)}
                  aria-label="xG a favor"
                  className="w-full rounded border border-slate-700 bg-[#0B111A] px-2 py-1.5 font-mono text-slate-100"
                />
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  value={newXgA}
                  onChange={(e) => setNewXgA(parseFloat(e.target.value) || 0)}
                  aria-label="xG en contra"
                  className="w-full rounded border border-slate-700 bg-[#0B111A] px-2 py-1.5 font-mono text-slate-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Fecha</label>
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full rounded border border-slate-700 bg-[#0B111A] px-2 py-1.5 font-mono text-slate-100"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded bg-sky-600 hover:bg-sky-500 px-3 py-1.5 font-medium text-white transition-colors"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded border border-slate-700 px-2.5 py-1.5 text-slate-400 hover:text-slate-200"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-slate-800 font-mono tabular-nums">
          <div className="rounded border border-slate-800 bg-[#0D1420] p-3">
            <div className="text-[11px] font-sans text-slate-400">
              Temporada Actual ({totals.played} PJ)
            </div>
            <div className="mt-1 text-xl font-semibold text-slate-100">
              {totals.points} pts · {totals.wins}V-{totals.draws}E-{totals.losses}D
            </div>
            <div className="text-[11px] font-sans text-slate-400">
              Diferencia de goles: {totals.gf - totals.ga >= 0 ? '+' : ''}
              {totals.gf - totals.ga} ({totals.gf}:{totals.ga})
            </div>
          </div>

          <div className="rounded border border-slate-800 bg-[#0D1420] p-3">
            <div className="text-[11px] font-sans text-slate-400">
              Eficiencia Ofensiva (Goles vs xG)
            </div>
            <div className="mt-1 text-xl font-semibold text-slate-100">
              {totals.gf} vs {totals.xgf.toFixed(1)} xG
            </div>
            <div
              className={`text-[11px] font-sans ${
                totals.xgDiff >= 0 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {totals.xgDiff >= 0 ? '+' : ''}
              {totals.xgDiff.toFixed(1)} goles sobre expectativa
            </div>
          </div>

          <div className="rounded border border-slate-800 bg-[#0D1420] p-3">
            <div className="text-[11px] font-sans text-slate-400">
              Frecuencia Over 2.5 y Ambos Marcan
            </div>
            <div className="mt-1 text-xl font-semibold text-slate-100">
              {totals.over25Pct}% / {totals.bttsPct}%
            </div>
            <div className="text-[11px] font-sans text-slate-400">
              Media total: {((totals.gf + totals.ga) / totals.played).toFixed(2)} goles/partido
            </div>
          </div>

          <div className="rounded border border-slate-800 bg-[#0D1420] p-3">
            <div className="text-[11px] font-sans text-slate-400">
              Solidez Defensiva (Portería a Cero)
            </div>
            <div className="mt-1 text-xl font-semibold text-slate-100">
              {totals.csPct}% partidos
            </div>
            <div className="text-[11px] font-sans text-slate-400">
              {(totals.ga / totals.played).toFixed(2)} goles recibidos · {(totals.xga / totals.played).toFixed(2)} xGA
            </div>
          </div>
        </div>
      </section>

      {/* Multi-Season Evolution + Home vs Away Splits */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-800 bg-[#111827] p-5">
          <h3 className="text-base font-semibold text-slate-100 pb-3 border-b border-slate-800">
            Evolución Histórica por Temporada (2023–2026)
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-sans">
                  <th className="py-2">Temp.</th>
                  <th className="py-2 text-right">Pos</th>
                  <th className="py-2 text-right">PJ</th>
                  <th className="py-2 text-right">V-E-D</th>
                  <th className="py-2 text-right">GF:GC</th>
                  <th className="py-2 text-right">xGF</th>
                  <th className="py-2 text-right">Pts</th>
                  <th className="py-2 text-right">+2.5%</th>
                  <th className="py-2 text-right">BTTS%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {team.seasons.map((s) => (
                  <tr key={s.season} className="hover:bg-slate-800/30">
                    <td className="py-2.5 font-semibold text-slate-100">{s.season}</td>
                    <td className="py-2.5 text-right text-sky-400">{s.position}º</td>
                    <td className="py-2.5 text-right text-slate-300">{s.played}</td>
                    <td className="py-2.5 text-right text-slate-300">
                      {s.wins}-{s.draws}-{s.losses}
                    </td>
                    <td className="py-2.5 text-right text-slate-200">
                      {s.goalsFor}:{s.goalsAgainst}
                    </td>
                    <td className="py-2.5 text-right text-slate-400">{s.xgFor}</td>
                    <td className="py-2.5 text-right font-semibold text-slate-100">{s.points}</td>
                    <td className="py-2.5 text-right text-emerald-400">{s.over25Pct}%</td>
                    <td className="py-2.5 text-right text-amber-400">{s.bttsPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Goal Timing Distribution */}
          <div className="mt-5 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between text-xs mb-3">
              <span className="font-medium text-slate-200">
                Patrón Temporal de Goles Anotados vs Recibidos (0–90&apos;)
              </span>
              <span className="text-slate-400 font-mono">A favor / En contra</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {team.goalTiming.map((b) => (
                <div
                  key={b.interval}
                  className="rounded border border-slate-800 bg-[#0D1420] p-2 text-center font-mono tabular-nums"
                >
                  <div className="text-[10px] text-slate-400 mb-1.5">{b.interval}</div>
                  <div className="h-12 flex items-end justify-center gap-1">
                    <div
                      className="w-2.5 bg-emerald-500/80 rounded-t-sm"
                      style={{ height: `${Math.min(100, b.scoredPct * 4)}%` }}
                    />
                    <div
                      className="w-2.5 bg-rose-500/80 rounded-t-sm"
                      style={{ height: `${Math.min(100, b.concededPct * 4)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 text-[10px] text-slate-200">
                    {b.scoredPct}% / {b.concededPct}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Home vs Away Detailed Splits + xG Chart */}
        <section className="rounded-lg border border-slate-800 bg-[#111827] p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-100 pb-3 border-b border-slate-800">
              Desglose Estadístico: Local vs Visitante
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2">Indicador</th>
                    <th className="py-2 text-right text-sky-400">Como Local</th>
                    <th className="py-2 text-right text-amber-400">Como Visitante</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  <tr>
                    <td className="py-2 font-sans text-slate-300">Partidos (V-E-D)</td>
                    <td className="py-2 text-right text-slate-100">
                      {team.homeStats.played} ({team.homeStats.wins}-{team.homeStats.draws}-{team.homeStats.losses})
                    </td>
                    <td className="py-2 text-right text-slate-100">
                      {team.awayStats.played} ({team.awayStats.wins}-{team.awayStats.draws}-{team.awayStats.losses})
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 font-sans text-slate-300">Goles por partido (GF / GC)</td>
                    <td className="py-2 text-right text-slate-100">
                      {(team.homeStats.goalsFor / team.homeStats.played).toFixed(2)} /{' '}
                      {(team.homeStats.goalsAgainst / team.homeStats.played).toFixed(2)}
                    </td>
                    <td className="py-2 text-right text-slate-100">
                      {(team.awayStats.goalsFor / team.awayStats.played).toFixed(2)} /{' '}
                      {(team.awayStats.goalsAgainst / team.awayStats.played).toFixed(2)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 font-sans text-slate-300">xG por partido (xGF / xGA)</td>
                    <td className="py-2 text-right text-slate-100">
                      {(team.homeStats.xgFor / team.homeStats.played).toFixed(2)} /{' '}
                      {(team.homeStats.xgAgainst / team.homeStats.played).toFixed(2)}
                    </td>
                    <td className="py-2 text-right text-slate-100">
                      {(team.awayStats.xgFor / team.awayStats.played).toFixed(2)} /{' '}
                      {(team.awayStats.xgAgainst / team.awayStats.played).toFixed(2)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 font-sans text-slate-300">Remates totales / a puerta</td>
                    <td className="py-2 text-right text-slate-100">
                      {team.homeStats.shotsPerGame} / {team.homeStats.shotsOnTargetPerGame}
                    </td>
                    <td className="py-2 text-right text-slate-100">
                      {team.awayStats.shotsPerGame} / {team.awayStats.shotsOnTargetPerGame}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 font-sans text-slate-300">Posesión y Córners / partido</td>
                    <td className="py-2 text-right text-slate-100">
                      {team.homeStats.possessionAvg}% · {team.homeStats.cornersAvg}
                    </td>
                    <td className="py-2 font-sans text-right text-slate-100">
                      <span className="font-mono">
                        {team.awayStats.possessionAvg}% · {team.awayStats.cornersAvg}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-medium text-slate-200">
                Goles Reales vs xG Esperados (Últimos {chronoMatches.length} partidos)
              </span>
              <span className="font-mono text-slate-400">
                <span className="text-sky-400">Goles</span> ·{' '}
                <span className="text-emerald-400">xG</span>
              </span>
            </div>
            {chronoMatches.length === 0 ? (
              <div className="h-36 flex items-center justify-center rounded border border-slate-800/80 bg-[#0D1420] text-xs text-slate-400">
                Cargando resultados recientes del club...
              </div>
            ) : (
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-36 overflow-visible"
                role="img"
                aria-label="Goles reales frente a xG esperados"
              >
                {[0, 0.5, 1].map((t) => {
                  const y = padY + t * plotH;
                  return (
                    <g key={t}>
                      <line
                        x1={padX}
                        y1={y}
                        x2={svgW - padX}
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
                        {(maxVal * (1 - t)).toFixed(1)}
                      </text>
                    </g>
                  );
                })}
                <path d={xgPath} fill="none" stroke="#10B981" strokeWidth="2" strokeDasharray="4 3" />
                <path d={actualPath} fill="none" stroke="#38BDF8" strokeWidth="2.2" />
                {chronoMatches.map((m, i) => (
                  <circle key={m.id} cx={toX(i)} cy={toY(m.goalsFor)} r="3" fill="#38BDF8" />
                ))}
              </svg>
            )}
          </div>
        </section>
      </div>

      {/* Match-by-Match Historical Log Table */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Registro Histórico de Partidos Recientes
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Detalle por encuentro con xG, posesión, tiros a puerta y resultado
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B111A] border border-slate-800">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'home', label: 'Local' },
                { id: 'away', label: 'Visitante' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVenueFilter(v.id as typeof venueFilter)}
                  className={`px-2.5 min-h-[36px] text-xs font-medium rounded transition-colors ${
                    venueFilter === v.id
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            <div className="relative flex-1 sm:w-48">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={opponentQuery}
                onChange={(e) => setOpponentQuery(e.target.value)}
                placeholder="Filtrar rival..."
                aria-label="Filtrar rival"
                className="w-full min-h-[40px] rounded-md border border-slate-700 bg-[#0B111A] pl-8 pr-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="mt-3">
          {filteredMatches.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              {team.hasLoadedSchedule === false
                ? 'Cargando historial de partidos desde el calendario oficial...'
                : 'No hay partidos que coincidan con los filtros seleccionados.'}
            </div>
          ) : (
            <>
              {/* Mobile Historical Match List */}
              <div className="md:hidden divide-y divide-slate-800/80">
                {filteredMatches.map((m) => (
                  <div key={`mob-${m.id}`} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-slate-400">
                        {m.date} · {m.isHome ? 'Local' : 'Visitante'} · {m.competition}
                      </div>
                      <div className="mt-0.5 font-medium text-slate-100 truncate">
                        vs {m.opponentName}
                      </div>
                      <div className="mt-0.5 text-[11px] font-mono text-slate-400 tabular-nums">
                        xG {m.xgFor.toFixed(2)} / {m.xgAgainst.toFixed(2)} · Pos {m.possession}%
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-sm font-semibold text-slate-100">
                        {m.goalsFor} - {m.goalsAgainst}
                      </div>
                      <div
                        className={`text-[11px] font-sans font-semibold ${
                          m.result === 'V'
                            ? 'text-emerald-400'
                            : m.result === 'E'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {m.result === 'V' ? 'Victoria' : m.result === 'E' ? 'Empate' : 'Derrota'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Historical Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2.5 pr-3">Fecha</th>
                      <th className="py-2.5 px-3">Competición</th>
                      <th className="py-2.5 px-3">Condición</th>
                      <th className="py-2.5 px-3">Rival</th>
                      <th className="py-2.5 px-3 text-center">Marcador</th>
                      <th className="py-2.5 px-3 text-center">Res.</th>
                      <th className="py-2.5 px-3 text-right">xGF / xGA</th>
                      <th className="py-2.5 px-3 text-right">Posesión</th>
                      <th className="py-2.5 pl-3 text-right">Tiros Puerta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredMatches.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-800/30">
                        <td className="py-2.5 pr-3 font-mono text-slate-400">{m.date}</td>
                        <td className="py-2.5 px-3 text-slate-400">{m.competition}</td>
                        <td className="py-2.5 px-3 text-slate-300">
                          {m.isHome ? 'Local' : 'Visitante'}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-100">{m.opponentName}</td>
                        <td className="py-2.5 px-3 text-center font-mono font-semibold text-slate-100">
                          {m.goalsFor} - {m.goalsAgainst}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-semibold">
                          <span
                            className={
                              m.result === 'V'
                                ? 'text-emerald-400'
                                : m.result === 'E'
                                ? 'text-amber-400'
                                : 'text-rose-400'
                            }
                          >
                            {m.result === 'V' ? 'Victoria' : m.result === 'E' ? 'Empate' : 'Derrota'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-200">
                          {m.xgFor.toFixed(2)} / {m.xgAgainst.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-300">
                          {m.possession}%
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono text-slate-300">
                          {m.shotsOnTarget}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
};
