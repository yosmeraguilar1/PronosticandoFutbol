import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  Layers,
  Menu,
  Receipt,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  INITIAL_TEAMS,
  LEAGUE_BASELINES,
  UPCOMING_FIXTURES,
} from './data/footballData';
import {
  DEFAULT_MODEL_CONFIG,
  evaluateBetValue,
  predictMatch,
  synthesizeMarketOdds,
} from './engine/poissonModel';
import {
  HistoricalMatch,
  MarketOdds,
  ModelConfig,
  SplitStats,
  TeamProfile,
  UpcomingFixture,
} from './types/football';
import { PredictorWorkspace } from './components/PredictorWorkspace';
import { ValueFixturesView } from './components/ValueFixturesView';
import { TeamHistoryView } from './components/TeamHistoryView';
import { BetSlipView, PickStatus, TrackedPick } from './components/BetSlipView';
import { CombosView } from './components/CombosView';
import { OfflineIndicator } from './components/PWAInstallButton';
import {
  buildLiveBootstrap,
  fetchRealTeamHistory,
} from './services/liveFootballService';

type ActiveTab = 'predictor' | 'combos' | 'fixtures' | 'history' | 'betslip';

const STORAGE_KEYS = {
  picks: 'cuotabase_betslip_v1',
  bankroll: 'cuotabase_bankroll_v1',
  model: 'cuotabase_model_v1',
};

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface BootstrapResponse {
  teams: TeamProfile[];
  upcomingFixtures: UpcomingFixture[];
  lastUpdated: string;
}

interface TeamHistoryApiResponse {
  recentMatches: HistoricalMatch[];
  homeStats: SplitStats | null;
  awayStats: SplitStats | null;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    if (typeof window === 'undefined') return 'predictor';
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (
      tabParam === 'predictor' ||
      tabParam === 'combos' ||
      tabParam === 'fixtures' ||
      tabParam === 'history' ||
      tabParam === 'betslip'
    ) {
      return tabParam;
    }
    return 'predictor';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showCalibration, setShowCalibration] = useState(false);

  const [teams, setTeams] = useState<TeamProfile[]>(INITIAL_TEAMS);
  const [upcomingFixtures, setUpcomingFixtures] =
    useState<UpcomingFixture[]>(UPCOMING_FIXTURES);
  const [isLoadingLive, setIsLoadingLive] = useState<boolean>(true);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const [modelConfig, setModelConfig] = useState<ModelConfig>(() =>
    loadFromStorage<ModelConfig>(STORAGE_KEYS.model, DEFAULT_MODEL_CONFIG)
  );
  const [bankroll, setBankroll] = useState<number>(() =>
    loadFromStorage<number>(STORAGE_KEYS.bankroll, 1000)
  );
  const [picks, setPicks] = useState<TrackedPick[]>(() =>
    loadFromStorage<TrackedPick[]>(STORAGE_KEYS.picks, [])
  );

  const [selectedFixtureId, setSelectedFixtureId] = useState<string>('');
  const [homeTeamId, setHomeTeamId] = useState<string>('real-madrid');
  const [awayTeamId, setAwayTeamId] = useState<string>('barcelona');
  const [historyTeamId, setHistoryTeamId] = useState<string>('real-madrid');
  const [marketOdds, setMarketOdds] = useState<MarketOdds>(() =>
    synthesizeMarketOdds(
      predictMatch(INITIAL_TEAMS[0], INITIAL_TEAMS[1], DEFAULT_MODEL_CONFIG)
    )
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showNotice = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const fetchLiveBootstrap = useCallback(async (isManualRefresh = false) => {
    setIsLoadingLive(true);
    setLiveError(null);
    try {
      let data: BootstrapResponse | null = null;

      // 1. Primary: server/serverless API (/api/bootstrap on Express & Vercel)
      try {
        const res = await fetch('/api/bootstrap');
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const parsed = (await res.json()) as BootstrapResponse;
          if (parsed && Array.isArray(parsed.teams) && parsed.teams.length > 0) {
            data = parsed;
          }
        }
      } catch {
        // Fallback below
      }

      // 2. Fallback: direct browser fetch to official ESPN CORS API
      if (!data) {
        data = await buildLiveBootstrap();
      }

      if (data && data.teams && data.teams.length > 0 && data.upcomingFixtures) {
        setTeams(data.teams);
        setUpcomingFixtures(data.upcomingFixtures);
        setLastUpdated(data.lastUpdated);

        if (data.upcomingFixtures.length > 0) {
          const preferred =
            data.upcomingFixtures.find(
              (f) =>
                !f.status?.includes('FULL_TIME') &&
                (f.leagueId === 'laliga' || f.leagueId === 'premier' || f.leagueId === 'ucl')
            ) || data.upcomingFixtures[0];

          setSelectedFixtureId(preferred.id);
          setHomeTeamId(preferred.homeTeamId);
          setAwayTeamId(preferred.awayTeamId);
          setHistoryTeamId(preferred.homeTeamId);

          const h = data.teams.find((t) => t.id === preferred.homeTeamId);
          const a = data.teams.find((t) => t.id === preferred.awayTeamId);
          if (preferred.marketOdds) {
            setMarketOdds(preferred.marketOdds);
          } else if (h && a) {
            setMarketOdds(synthesizeMarketOdds(predictMatch(h, a, modelConfig)));
          }
        }
        if (isManualRefresh) {
          showNotice('Calendario oficial y estadísticas actualizadas');
        }
      }
    } catch {
      setLiveError('No se pudo conectar con el calendario oficial en vivo.');
      if (isManualRefresh) {
        showNotice('No se pudo conectar al calendario en vivo; comprueba tu conexión');
      }
    } finally {
      setIsLoadingLive(false);
    }
  }, [modelConfig, showNotice]);

  useEffect(() => {
    fetchLiveBootstrap(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hydrate real match-by-match schedule for any active team
  const hydrateTeamSchedule = useCallback(async (team: TeamProfile | undefined) => {
    if (!team || !team.espnId || !team.espnLeague || team.hasLoadedSchedule) return;
    try {
      let data: TeamHistoryApiResponse | null = null;
      try {
        const res = await fetch(
          `/api/team-history?espnLeague=${encodeURIComponent(
            team.espnLeague
          )}&espnId=${encodeURIComponent(team.espnId)}`
        );
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          data = (await res.json()) as TeamHistoryApiResponse;
        }
      } catch {
        // Fallback below
      }

      if (!data) {
        data = await fetchRealTeamHistory(team.espnLeague, team.espnId);
      }

      setTeams((prev) =>
        prev.map((t) => {
          if (t.id !== team.id) return t;
          return {
            ...t,
            recentMatches:
              data.recentMatches && data.recentMatches.length > 0
                ? data.recentMatches
                : t.recentMatches,
            homeStats: data.homeStats || t.homeStats,
            awayStats: data.awayStats || t.awayStats,
            hasLoadedSchedule: true,
          };
        })
      );
    } catch {
      // keep baseline splits
    }
  }, []);

  useEffect(() => {
    const h = teams.find((t) => t.id === homeTeamId);
    const a = teams.find((t) => t.id === awayTeamId);
    const hist = teams.find((t) => t.id === historyTeamId);
    hydrateTeamSchedule(h);
    hydrateTeamSchedule(a);
    if (hist && hist.id !== h?.id && hist.id !== a?.id) {
      hydrateTeamSchedule(hist);
    }
  }, [homeTeamId, awayTeamId, historyTeamId, teams, hydrateTeamSchedule]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.model, JSON.stringify(modelConfig));
    } catch {
      // ignore
    }
  }, [modelConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bankroll, JSON.stringify(bankroll));
    } catch {
      // ignore
    }
  }, [bankroll]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.picks, JSON.stringify(picks));
    } catch {
      // ignore
    }
  }, [picks]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const homeTeam = useMemo(
    () => teams.find((t) => t.id === homeTeamId) || teams[0],
    [teams, homeTeamId]
  );
  const awayTeam = useMemo(
    () => teams.find((t) => t.id === awayTeamId) || teams[1],
    [teams, awayTeamId]
  );
  const inspectedTeam = useMemo(
    () => teams.find((t) => t.id === historyTeamId) || teams[0],
    [teams, historyTeamId]
  );

  const syncOddsForPair = (nextHomeId: string, nextAwayId: string) => {
    const preset = upcomingFixtures.find(
      (f) => f.homeTeamId === nextHomeId && f.awayTeamId === nextAwayId
    );
    if (preset && preset.marketOdds) {
      setSelectedFixtureId(preset.id);
      setMarketOdds(preset.marketOdds);
      return;
    }
    setSelectedFixtureId(preset ? preset.id : '');
    const h = teams.find((t) => t.id === nextHomeId) || teams[0];
    const a = teams.find((t) => t.id === nextAwayId) || teams[1];
    const pred = predictMatch(h, a, modelConfig);
    setMarketOdds(synthesizeMarketOdds(pred));
  };

  const handleSelectHomeTeam = (id: string) => {
    setHomeTeamId(id);
    syncOddsForPair(id, awayTeamId);
  };

  const handleSelectAwayTeam = (id: string) => {
    setAwayTeamId(id);
    syncOddsForPair(homeTeamId, id);
  };

  const handleSwapTeams = () => {
    const prevH = homeTeamId;
    const prevA = awayTeamId;
    setHomeTeamId(prevA);
    setAwayTeamId(prevH);
    syncOddsForPair(prevA, prevH);
  };

  const handleLoadFixture = (fixtureId: string) => {
    if (!fixtureId) {
      setSelectedFixtureId('');
      return;
    }
    const f = upcomingFixtures.find((item) => item.id === fixtureId);
    if (!f) return;
    setSelectedFixtureId(f.id);
    setHomeTeamId(f.homeTeamId);
    setAwayTeamId(f.awayTeamId);
    if (f.marketOdds) {
      setMarketOdds(f.marketOdds);
    } else {
      const h = teams.find((t) => t.id === f.homeTeamId) || teams[0];
      const a = teams.find((t) => t.id === f.awayTeamId) || teams[1];
      setMarketOdds(synthesizeMarketOdds(predictMatch(h, a, modelConfig)));
    }
    setActiveTab('predictor');
  };

  const handleUpdateOdd = (key: keyof MarketOdds, value: number) => {
    setMarketOdds((prev) => ({
      ...prev,
      [key]: Math.max(1.01, value),
    }));
  };

  const handleResetOdds = () => {
    syncOddsForPair(homeTeamId, awayTeamId);
    showNotice('Cuotas de referencia restauradas');
  };

  const handleAddPickToSlip = (params: {
    fixtureLabel: string;
    competition: string;
    market: string;
    selection: string;
    modelProb: number;
    bookOdds: number;
  }) => {
    const evaluation = evaluateBetValue(
      params.modelProb,
      params.bookOdds,
      modelConfig.kellyFraction
    );
    const recommendedStake = Number(
      Math.max(5, (evaluation.kellyStakePct / 100) * bankroll).toFixed(2)
    );
    const newPick: TrackedPick = {
      id: `pick-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fixtureLabel: params.fixtureLabel,
      competition: params.competition,
      market: params.market,
      selection: params.selection,
      modelProb: params.modelProb,
      fairOdds: Number((1 / Math.max(0.001, params.modelProb)).toFixed(2)),
      bookOdds: params.bookOdds,
      evPercent: evaluation.evPercent,
      recommendedStake,
      customStake: recommendedStake,
      status: 'Pendiente',
      createdAt: new Date().toISOString(),
    };
    setPicks((prev) => [newPick, ...prev]);
    showNotice(`Añadida a la hoja: ${params.selection} (@${params.bookOdds.toFixed(2)})`);
  };

  const handleUpdatePickStake = (id: string, stake: number) => {
    setPicks((prev) =>
      prev.map((p) => (p.id === id ? { ...p, customStake: stake } : p))
    );
  };

  const handleUpdatePickOdds = (id: string, odds: number) => {
    setPicks((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const evalRes = evaluateBetValue(
          p.modelProb,
          odds,
          modelConfig.kellyFraction
        );
        return {
          ...p,
          bookOdds: odds,
          evPercent: evalRes.evPercent,
          recommendedStake: Number(
            Math.max(5, (evalRes.kellyStakePct / 100) * bankroll).toFixed(2)
          ),
        };
      })
    );
  };

  const handleUpdatePickStatus = (id: string, status: PickStatus) => {
    setPicks((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status } : p))
    );
  };

  const handleRemovePick = (id: string) => {
    setPicks((prev) => prev.filter((p) => p.id !== id));
  };

  const handleClearPicks = () => {
    setPicks([]);
    showNotice('Hoja de apuestas vaciada');
  };

  const handleLogMatchResult = (
    teamId: string,
    matchInput: Omit<HistoricalMatch, 'id' | 'result'>
  ) => {
    const result: 'V' | 'E' | 'D' =
      matchInput.goalsFor > matchInput.goalsAgainst
        ? 'V'
        : matchInput.goalsFor === matchInput.goalsAgainst
        ? 'E'
        : 'D';

    const eloChange = result === 'V' ? 8 : result === 'E' ? 0 : -8;

    setTeams((prev) =>
      prev.map((t) => {
        if (t.id !== teamId) return t;
        const newMatch: HistoricalMatch = {
          ...matchInput,
          id: `${t.id}-custom-${Date.now()}`,
          result,
        };

        const splitKey = matchInput.isHome ? 'homeStats' : 'awayStats';
        const split = t[splitKey];
        const totalGoals = matchInput.goalsFor + matchInput.goalsAgainst;

        const updatedSplit = {
          ...split,
          played: split.played + 1,
          wins: split.wins + (result === 'V' ? 1 : 0),
          draws: split.draws + (result === 'E' ? 1 : 0),
          losses: split.losses + (result === 'D' ? 1 : 0),
          goalsFor: split.goalsFor + matchInput.goalsFor,
          goalsAgainst: split.goalsAgainst + matchInput.goalsAgainst,
          xgFor: Number((split.xgFor + matchInput.xgFor).toFixed(1)),
          xgAgainst: Number((split.xgAgainst + matchInput.xgAgainst).toFixed(1)),
          cleanSheets: split.cleanSheets + (matchInput.goalsAgainst === 0 ? 1 : 0),
          bttsCount:
            split.bttsCount +
            (matchInput.goalsFor > 0 && matchInput.goalsAgainst > 0 ? 1 : 0),
          over25Count: split.over25Count + (totalGoals > 2.5 ? 1 : 0),
        };

        const nextElo = t.elo + eloChange;
        const nextEloHistory = [...t.eloHistory.slice(1), nextElo];

        const latestSeasonName = t.seasons[t.seasons.length - 1]?.season;
        const updatedSeasons = t.seasons.map((s) => {
          if (s.season !== latestSeasonName) return s;
          const played = s.played + 1;
          const wins = s.wins + (result === 'V' ? 1 : 0);
          const draws = s.draws + (result === 'E' ? 1 : 0);
          const losses = s.losses + (result === 'D' ? 1 : 0);
          const gf = s.goalsFor + matchInput.goalsFor;
          const ga = s.goalsAgainst + matchInput.goalsAgainst;
          return {
            ...s,
            played,
            wins,
            draws,
            losses,
            goalsFor: gf,
            goalsAgainst: ga,
            points: wins * 3 + draws,
            xgFor: Number((s.xgFor + matchInput.xgFor).toFixed(1)),
            xgAgainst: Number((s.xgAgainst + matchInput.xgAgainst).toFixed(1)),
            avgGoalsMatch: Number(((gf + ga) / played).toFixed(2)),
          };
        });

        return {
          ...t,
          elo: nextElo,
          eloHistory: nextEloHistory,
          [splitKey]: updatedSplit,
          seasons: updatedSeasons,
          recentMatches: [newMatch, ...t.recentMatches],
        };
      })
    );

    showNotice('Resultado registrado en el historial estadístico');
  };

  const handleExportCurrentCsv = () => {
    if (activeTab === 'betslip' && picks.length > 0) {
      const headers = [
        'Partido',
        'Competicion',
        'Mercado',
        'Seleccion',
        'Probabilidad_Modelo',
        'Cuota_Justa',
        'Cuota_Casa',
        'EV_Pct',
        'Importe_EUR',
        'Estado',
      ];
      const rows = picks.map((p) => [
        `"${p.fixtureLabel}"`,
        `"${p.competition}"`,
        `"${p.market}"`,
        `"${p.selection}"`,
        (p.modelProb * 100).toFixed(2),
        p.fairOdds.toFixed(2),
        p.bookOdds.toFixed(2),
        p.evPercent.toFixed(2),
        p.customStake.toFixed(2),
        p.status,
      ]);
      const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'cuotabase_hoja_apuestas.csv';
      link.click();
      URL.revokeObjectURL(url);
      showNotice('Hoja de apuestas exportada en CSV');
      return;
    }

    const pred = predictMatch(homeTeam, awayTeam, modelConfig);
    const lines = [
      ['Partido', `${homeTeam.name} vs ${awayTeam.name}`],
      ['xG Local', pred.homeLambda.toFixed(3)],
      ['xG Visitante', pred.awayLambda.toFixed(3)],
      ['xG Total', pred.totalExpectedGoals.toFixed(2)],
      ['Probabilidad 1 (Local) %', (pred.homeWinProb * 100).toFixed(2)],
      ['Probabilidad X (Empate) %', (pred.drawProb * 100).toFixed(2)],
      ['Probabilidad 2 (Visitante) %', (pred.awayWinProb * 100).toFixed(2)],
      ['Ambos Marcan Si %', (pred.bttsYesProb * 100).toFixed(2)],
      ...pred.goalLines.map((g) => [
        `Mas de ${g.line} Goles %`,
        (g.overProb * 100).toFixed(2),
      ]),
      ...pred.topScorelines
        .slice(0, 5)
        .map((s) => [
          `Marcador Exacto ${s.homeGoals}-${s.awayGoals} %`,
          (s.probability * 100).toFixed(2),
        ]),
    ];
    const csv = ['Metrica,Valor', ...lines.map((r) => `"${r[0]}",${r[1]}`)].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cuotabase_${homeTeam.shortName}_vs_${awayTeam.shortName}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showNotice('Análisis del partido exportado en CSV');
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    mobileIcon: React.ReactNode;
    count?: number;
  }> = [
    {
      id: 'predictor',
      label: 'Predictor de Partidos',
      shortLabel: 'Predictor',
      icon: <Target className="w-4 h-4 shrink-0" />,
      mobileIcon: <Target className="w-5 h-5 shrink-0" />,
    },
    {
      id: 'combos',
      label: 'Mejores Combos',
      shortLabel: 'Combos',
      icon: <Layers className="w-4 h-4 shrink-0" />,
      mobileIcon: <Layers className="w-5 h-5 shrink-0" />,
    },
    {
      id: 'fixtures',
      label: 'Próximos Partidos',
      shortLabel: 'Partidos',
      icon: <TrendingUp className="w-4 h-4 shrink-0" />,
      mobileIcon: <TrendingUp className="w-5 h-5 shrink-0" />,
      count: upcomingFixtures.length,
    },
    {
      id: 'history',
      label: 'Análisis Histórico',
      shortLabel: 'Historial',
      icon: <BarChart3 className="w-4 h-4 shrink-0" />,
      mobileIcon: <BarChart3 className="w-5 h-5 shrink-0" />,
    },
    {
      id: 'betslip',
      label: 'Hoja de Apuestas',
      shortLabel: 'Hoja',
      icon: <Receipt className="w-4 h-4 shrink-0" />,
      mobileIcon: <Receipt className="w-5 h-5 shrink-0" />,
      count: picks.length,
    },
  ];

  const breadcrumbTail =
    activeTab === 'predictor'
      ? `${homeTeam.name} vs ${awayTeam.name}`
      : activeTab === 'combos'
      ? 'Combinadas Óptimas y Constructor'
      : activeTab === 'fixtures'
      ? 'Calendario Oficial y Valor EV+'
      : activeTab === 'history'
      ? inspectedTeam.name
      : `${picks.length} selecciones`;

  const activeSectionTitle =
    navItems.find((n) => n.id === activeTab)?.label || 'Predictor';

  return (
    <div className="min-h-screen bg-[#0B111A] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800 bg-[#0D1420]">
        <div className="h-14 flex items-center px-5 border-b border-slate-800">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('predictor');
            }}
            className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            CuotaBase
          </a>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Navegación principal">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-800/90 text-sky-300'
                    : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="font-mono text-xs text-sky-400 tabular-nums">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-4">
          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2.5">
              Promedios de Liga (Goles / +2.5)
            </div>
            <div className="space-y-2 text-[11px] font-mono tabular-nums">
              {Object.values(LEAGUE_BASELINES).map((lg) => (
                <div
                  key={lg.id}
                  className="flex items-center justify-between text-slate-400"
                >
                  <span className="font-sans text-slate-300 truncate pr-2">
                    {lg.name.replace(' EA Sports', '')}
                  </span>
                  <span>
                    {lg.avgTotalGoals.toFixed(2)} · {lg.over25Rate.toFixed(0)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile / Narrow Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#0D1420] border-r border-slate-800 flex flex-col z-10 overflow-y-auto">
            <div className="h-12 flex items-center justify-between px-4 border-b border-slate-800 shrink-0">
              <span className="text-base font-bold tracking-tight text-slate-100">
                CuotaBase
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Cerrar menú"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-slate-400 hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="px-3 py-3 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between rounded-md px-3 min-h-[44px] text-sm font-medium ${
                    activeTab === item.id
                      ? 'bg-slate-800 text-sky-300'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span className="font-mono text-xs text-sky-400 tabular-nums">
                      {item.count}
                    </span>
                  )}
                </button>
              ))}
            </nav>

            <div className="mt-auto p-4 border-t border-slate-800 space-y-4">
              <button
                type="button"
                onClick={() => {
                  handleExportCurrentCsv();
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-3 min-h-[44px] text-xs font-medium text-slate-200 hover:border-sky-500 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar CSV actual</span>
              </button>
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Promedios de Liga (Goles / +2.5)
                </div>
                <div className="space-y-1.5 text-[11px] font-mono tabular-nums">
                  {Object.values(LEAGUE_BASELINES).map((lg) => (
                    <div
                      key={lg.id}
                      className="flex items-center justify-between text-slate-400"
                    >
                      <span className="font-sans text-slate-300 truncate pr-2">
                        {lg.name.replace(' EA Sports', '')}
                      </span>
                      <span>
                        {lg.avgTotalGoals.toFixed(2)} · {lg.over25Rate.toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-12 lg:h-14 sticky top-0 z-30 flex items-center justify-between gap-3 lg:gap-8 px-3.5 sm:px-6 border-b border-slate-800 bg-[#0B111A]/95 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú"
              className="lg:hidden min-w-[40px] min-h-[40px] -ml-1.5 inline-flex items-center justify-center rounded-md text-slate-300 hover:text-white"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex lg:hidden items-center gap-2 min-w-0">
              <span className="text-sm font-bold tracking-tight text-slate-100 whitespace-nowrap">
                CuotaBase
              </span>
              <span className="text-slate-600" aria-hidden="true">/</span>
              <span className="text-xs font-medium text-sky-400 truncate">
                {activeSectionTitle}
              </span>
            </div>
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400 truncate">
              <span className="text-slate-300 font-medium whitespace-nowrap">
                CuotaBase
              </span>
              <span aria-hidden="true">/</span>
              <span className="whitespace-nowrap">{activeSectionTitle}</span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-100 font-medium truncate">
                {breadcrumbTail}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCurrentCsv}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 hover:bg-sky-500 px-3 sm:px-3.5 min-h-[36px] py-1.5 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Exportar CSV</span>
              <span className="sm:hidden">CSV</span>
            </button>
          </div>
        </header>

        {toastMessage && (
          <div className="fixed bottom-20 lg:bottom-5 right-3.5 left-3.5 sm:left-auto sm:right-5 z-40 rounded-md border border-sky-500/40 bg-[#111827] px-4 py-2.5 text-xs font-medium text-slate-100 shadow-lg flex items-center justify-between gap-3">
            <span className="truncate">{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center text-slate-400 hover:text-slate-200 shrink-0"
              aria-label="Cerrar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <main className="flex-1 px-3.5 sm:px-6 py-4 sm:py-6 pb-24 lg:pb-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'predictor' && (
            <PredictorWorkspace
              teams={teams}
              upcomingFixtures={upcomingFixtures}
              selectedFixtureId={selectedFixtureId}
              homeTeamId={homeTeamId}
              awayTeamId={awayTeamId}
              marketOdds={marketOdds}
              modelConfig={modelConfig}
              onSelectHomeTeam={handleSelectHomeTeam}
              onSelectAwayTeam={handleSelectAwayTeam}
              onSwapTeams={handleSwapTeams}
              onLoadFixture={handleLoadFixture}
              onUpdateOdd={handleUpdateOdd}
              onResetOdds={handleResetOdds}
              onUpdateModelConfig={setModelConfig}
              onAddPickToSlip={handleAddPickToSlip}
              onInspectTeamHistory={(teamId) => {
                setHistoryTeamId(teamId);
                setActiveTab('history');
              }}
              showCalibration={showCalibration}
              onToggleCalibration={() => setShowCalibration((p) => !p)}
            />
          )}

          {activeTab === 'combos' && (
            <CombosView
              teams={teams}
              fixtures={upcomingFixtures}
              isLoading={isLoadingLive}
              liveError={liveError}
              modelConfig={modelConfig}
              bankroll={bankroll}
              onRefresh={() => fetchLiveBootstrap(true)}
              onOpenInPredictor={handleLoadFixture}
              onAddComboToSlip={handleAddPickToSlip}
            />
          )}

          {activeTab === 'fixtures' && (
            <ValueFixturesView
              teams={teams}
              fixtures={upcomingFixtures}
              isLoading={isLoadingLive}
              liveError={liveError}
              lastUpdated={lastUpdated}
              modelConfig={modelConfig}
              onRefresh={() => fetchLiveBootstrap(true)}
              onOpenInPredictor={handleLoadFixture}
              onAddPickToSlip={handleAddPickToSlip}
            />
          )}

          {activeTab === 'history' && (
            <TeamHistoryView
              teams={teams}
              selectedTeamId={historyTeamId}
              onSelectTeam={setHistoryTeamId}
              onLogMatchResult={handleLogMatchResult}
            />
          )}

          {activeTab === 'betslip' && (
            <BetSlipView
              picks={picks}
              bankroll={bankroll}
              onUpdateBankroll={setBankroll}
              onUpdatePickStake={handleUpdatePickStake}
              onUpdatePickOdds={handleUpdatePickOdds}
              onUpdatePickStatus={handleUpdatePickStatus}
              onRemovePick={handleRemovePick}
              onClearAll={handleClearPicks}
              onExportCsv={handleExportCurrentCsv}
            />
          )}
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegación móvil"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-800 bg-[#0D1420]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 items-stretch h-16">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] px-1 transition-colors ${
                  isActive
                    ? 'text-sky-400 border-t-2 border-sky-400 -mt-[1px]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  {item.mobileIcon}
                  {item.id === 'betslip' && typeof item.count === 'number' && item.count > 0 && (
                    <span className="ml-1 font-mono text-[10px] font-semibold text-sky-300 tabular-nums">
                      {item.count}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap truncate max-w-full">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
