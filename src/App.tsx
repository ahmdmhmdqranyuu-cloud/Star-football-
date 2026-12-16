import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CameraMode,
  CareerState,
  ChampionsMatch,
  GamePhase,
  MatchHudSnapshot,
  TacticalMentality,
} from './game/types';
import {
  CLUBS,
  createDefaultCareerState,
  DEFAULT_CUSTOMIZATION,
  getClubById,
  getClubRatingsMap,
  STADIUMS,
} from './game/data';
import {
  applyMatchResultToChampions,
  applyMatchResultToStandings,
  createChampionsTournament,
  MATCH_DURATION_MINUTES_OPTIONS,
  normalizeLineupSlotOrder,
} from './game/footballLogic';
import { ActionButton, StadiumEngine } from './game/stadiumScene';
import { stadiumAudio } from './game/audio';
import { TitleOverlay } from './components/TitleOverlay';
import { CareerHubModal, HubTab } from './components/CareerHubModal';
import { MatchHud } from './components/MatchHud';
import { StatusModal } from './components/StatusModal';
import { PlayerStatsModal } from './components/PlayerStatsModal';
import { HalftimeModal } from './components/HalftimeModal';
import { getHomeDisplayName } from './components/ClubLogoBadge';

const STORAGE_KEY = 'star_football_career_v2';
const LEGACY_STORAGE_KEY = 'fifa2027_career_v1';

function loadCareerState(): CareerState {
  const defaults = createDefaultCareerState();
  const stadiumParam =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('stadium')
      : null;
  const validStadiumParam =
    stadiumParam && STADIUMS.some((s) => s.id === stadiumParam)
      ? (stadiumParam as CareerState['selectedStadiumId'])
      : null;
  if (validStadiumParam) {
    defaults.selectedStadiumId = validStadiumParam;
  }
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CareerState>;
    if (!parsed || !parsed.standingsByLeague || !parsed.contracts) {
      return defaults;
    }
    const parsedById = new Map(parsed.contracts.map((c) => [c.id, c]));
    const mergedContracts = defaults.contracts.map((def) => parsedById.get(def.id) ?? def);

    const homeClubId = parsed.homeClubId ?? defaults.homeClubId;
    const champions =
      parsed.champions && parsed.champions.groups?.length === 4
        ? parsed.champions
        : createChampionsTournament(
            homeClubId,
            CLUBS.map((c) => c.id),
          );

    const allowedDurations = new Set(MATCH_DURATION_MINUTES_OPTIONS.map((m) => m * 60));
    const normalizedDuration =
      typeof parsed.matchDurationSec === 'number' && allowedDurations.has(parsed.matchDurationSec)
        ? parsed.matchDurationSec
        : defaults.matchDurationSec;

    return {
      ...defaults,
      ...parsed,
      homeClubId,
      selectedStadiumId: validStadiumParam ?? parsed.selectedStadiumId ?? defaults.selectedStadiumId,
      difficulty: parsed.difficulty === 'hard' ? 'hard' : 'easy',
      tacticalMentality:
        parsed.tacticalMentality === 'defensive' || parsed.tacticalMentality === 'attacking'
          ? parsed.tacticalMentality
          : 'balanced',
      lineupSlotOrder: normalizeLineupSlotOrder(parsed.lineupSlotOrder),
      matchDurationSec: normalizedDuration,
      activeMatchMode: 'league',
      championsMatchId: null,
      champions,
      wageBudgetK:
        typeof parsed.wageBudgetK === 'number' ? parsed.wageBudgetK : defaults.wageBudgetK,
      coins: typeof parsed.coins === 'number' ? parsed.coins : defaults.coins,
      gems: typeof parsed.gems === 'number' ? parsed.gems : defaults.gems,
      lastDailyClaimAt:
        typeof parsed.lastDailyClaimAt === 'number' ? parsed.lastDailyClaimAt : null,
      unreadInbox:
        typeof parsed.unreadInbox === 'boolean' ? parsed.unreadInbox : defaults.unreadInbox,
      soldPlayerIds: Array.isArray(parsed.soldPlayerIds) ? parsed.soldPlayerIds : [],
      customization: {
        ...DEFAULT_CUSTOMIZATION,
        ...(parsed.customization ?? {}),
        clubLogosById: {
          ...DEFAULT_CUSTOMIZATION.clubLogosById,
          ...(parsed.customization?.clubLogosById ?? {}),
        },
      },
      contracts: mergedContracts,
    };
  } catch {
    return defaults;
  }
}

const INITIAL_HUD: MatchHudSnapshot = {
  homeScore: 0,
  awayScore: 0,
  matchClockMin: 0,
  matchClockSec: 0,
  stoppageMin: 0,
  half: 1,
  activePlayerId: 'home-9',
  activePlayerName: 'محمد صلاح',
  activePlayerNumber: 11,
  activePlayerOvr: 95,
  activePlayerStamina: 100,
  activeIsFavorite: true,
  possessionTeam: 'home',
  shotCharge: 0,
  bannerText: null,
  bannerSubtext: null,
  commentaryText: null,
  offsideActive: false,
  stats: {
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homePasses: 0,
    awayPasses: 0,
    homePassesCompleted: 0,
    awayPassesCompleted: 0,
    homeTackles: 0,
    awayTackles: 0,
    homeFouls: 0,
    awayFouls: 0,
    homeYellowCards: 0,
    awayYellowCards: 0,
    homeCorners: 0,
    awayCorners: 0,
    homeOffsides: 0,
    awayOffsides: 0,
    homePossessionTicks: 0,
    awayPossessionTicks: 0,
    homeZoneTicks: [0, 0, 0],
    awayZoneTicks: [0, 0, 0],
  },
  radarDots: [],
  playerTelemetry: [],
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StadiumEngine | null>(null);

  const [career, setCareer] = useState<CareerState>(loadCareerState);
  const careerRef = useRef(career);
  careerRef.current = career;

  const [phase, setPhase] = useState<GamePhase>('title');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') !== '1';
  });
  const showIntroRef = useRef(showIntro);
  showIntroRef.current = showIntro;

  const [hubOpen, setHubOpen] = useState(false);
  const [hubInitialTab, setHubInitialTab] = useState<HubTab>('match');
  const hubOpenRef = useRef(hubOpen);
  hubOpenRef.current = hubOpen;

  const [statsOpen, setStatsOpen] = useState(false);
  const statsOpenRef = useRef(statsOpen);
  statsOpenRef.current = statsOpen;
  const pausedByStatsRef = useRef(false);

  const [cameraMode, setCameraMode] = useState<CameraMode>('broadcast');
  const [muted, setMuted] = useState(false);
  const [commentaryMuted, setCommentaryMuted] = useState(false);
  const [hud, setHud] = useState<MatchHudSnapshot>(INITIAL_HUD);

  const updateCareer = useCallback((next: CareerState) => {
    setCareer(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    engineRef.current?.updateCareer(next);
  }, []);

  const handleStartMatch = useCallback(() => {
    setHubOpen(false);
    setStatsOpen(false);
    pausedByStatsRef.current = false;
    setPhase('playing');
    engineRef.current?.startNewMatch();
  }, []);

  const handleStartChampionsMatch = useCallback(
    (match: ChampionsMatch) => {
      const curr = careerRef.current;
      const opponentId =
        match.homeClubId === curr.homeClubId ? match.awayClubId : match.homeClubId;
      const next: CareerState = {
        ...curr,
        awayClubId: opponentId,
        activeMatchMode: 'champions',
        championsMatchId: match.id,
      };
      updateCareer(next);
      setHubOpen(false);
      setStatsOpen(false);
      pausedByStatsRef.current = false;
      setPhase('playing');
      engineRef.current?.startNewMatch();
    },
    [updateCareer],
  );

  const handleCloseStats = useCallback(() => {
    setStatsOpen(false);
    if (pausedByStatsRef.current && phaseRef.current === 'playing') {
      pausedByStatsRef.current = false;
      engineRef.current?.setPhase('playing');
    }
  }, []);

  const handleTogglePause = useCallback(() => {
    if (statsOpenRef.current) {
      handleCloseStats();
      return;
    }
    if (phaseRef.current === 'playing') {
      setPhase('paused');
      engineRef.current?.setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      setStatsOpen(false);
      pausedByStatsRef.current = false;
      setPhase('playing');
      engineRef.current?.setPhase('playing');
    }
  }, [handleCloseStats]);

  const handleOpenStats = useCallback(() => {
    if (phaseRef.current === 'playing') {
      pausedByStatsRef.current = true;
      engineRef.current?.setPhase('paused');
    } else {
      pausedByStatsRef.current = false;
    }
    setStatsOpen(true);
  }, []);

  const handleCycleCamera = useCallback(() => {
    const order: CameraMode[] = ['broadcast', 'dynamic', 'wide'];
    setCameraMode((prev) => {
      const next = order[(order.indexOf(prev) + 1) % order.length];
      engineRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      stadiumAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleToggleCommentary = useCallback(() => {
    setCommentaryMuted((prev) => {
      const next = !prev;
      stadiumAudio.setCommentaryEnabled(!next);
      return next;
    });
  }, []);

  const handleBackToTitle = useCallback(() => {
    setStatsOpen(false);
    pausedByStatsRef.current = false;
    setPhase('title');
    engineRef.current?.setPhase('title');
  }, []);

  const handleClaimDailyReward = useCallback(() => {
    const curr = careerRef.current;
    updateCareer({
      ...curr,
      coins: curr.coins + 1500,
      gems: curr.gems + 25,
      budgetM: curr.budgetM + 15,
      lastDailyClaimAt: Date.now(),
    });
  }, [updateCareer]);

  const handleMarkInboxRead = useCallback(() => {
    const curr = careerRef.current;
    if (!curr.unreadInbox) return;
    updateCareer({
      ...curr,
      unreadInbox: false,
    });
  }, [updateCareer]);

  const handleStartSecondHalf = useCallback(() => {
    setStatsOpen(false);
    pausedByStatsRef.current = false;
    setPhase('playing');
    engineRef.current?.startSecondHalf();
  }, []);

  const handleMatchFinish = useCallback(
    (finalHud: MatchHudSnapshot) => {
      setHud(finalHud);
      setPhase('gameover');
      const curr = careerRef.current;
      const coinBonus =
        finalHud.homeScore > finalHud.awayScore
          ? 2500
          : finalHud.homeScore === finalHud.awayScore
            ? 1200
            : 500;

      if (curr.activeMatchMode === 'champions' && curr.championsMatchId) {
        const matchId = curr.championsMatchId;
        const allMatches = [
          ...curr.champions.groupMatches,
          ...curr.champions.qfMatches,
          ...curr.champions.sfMatches,
          ...(curr.champions.finalMatch ? [curr.champions.finalMatch] : []),
        ];
        const targetMatch = allMatches.find((m) => m.id === matchId);
        let mHomeGoals = finalHud.homeScore;
        let mAwayGoals = finalHud.awayScore;
        if (targetMatch && targetMatch.awayClubId === curr.homeClubId) {
          mHomeGoals = finalHud.awayScore;
          mAwayGoals = finalHud.homeScore;
        }
        const nextChampions = applyMatchResultToChampions(
          curr.champions,
          matchId,
          mHomeGoals,
          mAwayGoals,
          getClubRatingsMap(),
        );
        updateCareer({
          ...curr,
          coins: curr.coins + coinBonus,
          champions: nextChampions,
          activeMatchMode: 'league',
          championsMatchId: null,
        });
        return;
      }

      const nextStandings = applyMatchResultToStandings(
        curr.standingsByLeague,
        curr.selectedLeagueId,
        curr.homeClubId,
        curr.awayClubId,
        finalHud.homeScore,
        finalHud.awayScore,
      );
      updateCareer({
        ...curr,
        coins: curr.coins + coinBonus,
        standingsByLeague: nextStandings,
      });
    },
    [updateCareer],
  );

  // Mount Three.js StadiumEngine once
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new StadiumEngine(mountEl, careerRef.current, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onHalftime: (snapshot) => {
        setHud(snapshot);
        setStatsOpen(false);
        pausedByStatsRef.current = false;
        setPhase('halftime');
      },
      onMatchFinish: (snapshot) => handleMatchFinish(snapshot),
      onTogglePause: () => handleTogglePause(),
    });
    engineRef.current = engine;
    document.body.dataset.state = 'title';

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setShowIntro(false);
      setPhase('playing');
      engine.startNewMatch();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleMatchFinish, handleTogglePause]);

  // Auto-dismiss splash intro after showing official app icon
  useEffect(() => {
    if (phase !== 'title' || !showIntro) return;
    const timer = window.setTimeout(() => {
      setShowIntro(false);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [phase, showIntro]);

  // Title Enter/Space start & global C/M shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current === 'title' && showIntroRef.current) {
        if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape') {
          e.preventDefault();
          setShowIntro(false);
        }
        return;
      }
      if (phaseRef.current === 'title' && !hubOpenRef.current) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartMatch();
        }
      } else if (phaseRef.current === 'playing') {
        if (e.code === 'KeyC') {
          handleCycleCamera();
        } else if (e.code === 'KeyM') {
          handleToggleMute();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStartMatch, handleCycleCamera, handleToggleMute]);

  const handleStickMove = useCallback((x: number, z: number) => {
    engineRef.current?.setVirtualStick(x, z);
  }, []);

  const handleButtonPress = useCallback((btn: ActionButton) => {
    engineRef.current?.pressActionButton(btn);
  }, []);

  const handleButtonRelease = useCallback((btn: ActionButton) => {
    engineRef.current?.releaseActionButton(btn);
  }, []);

  const homeClub = getClubById(career.homeClubId);
  const homeDisplayName = getHomeDisplayName(career);
  const homeKitColor = career.customization.useCustomKit
    ? career.customization.primaryColor
    : homeClub.primaryColor;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#070B14]">
      <div
        ref={canvasMountRef}
        className="fixed inset-0 w-full h-full"
        data-testid="stadium-canvas"
      />

      {phase === 'title' && showIntro && (
        <div
          data-testid="app-splash-screen"
          onClick={() => setShowIntro(false)}
          role="button"
          tabIndex={0}
          aria-label="الدخول إلى شاشة البداية"
          className="fixed inset-0 z-30 flex flex-col items-center justify-center p-6 bg-[#040B08] cursor-pointer select-none"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(20, 83, 45, 0.55) 0%, rgba(180, 130, 35, 0.14) 36%, #040B08 75%)',
          }}
        >
          <div className="flex flex-col items-center gap-5 max-w-sm w-full text-center">
            <div className="relative w-52 sm:w-64 aspect-square rounded-3xl overflow-hidden border-2 border-amber-400/85 shadow-[0_0_55px_rgba(250,204,21,0.35)] bg-[#06150E]">
              <img
                src="/assets/aistudio/IMG-20261213-WA0008_4aa40d37.jpg"
                alt="Star of Football Official App Icon"
                referrerPolicy="no-referrer"
                data-testid="splash-icon-image"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="space-y-1">
              <div className="font-broadcast font-black italic text-2xl sm:text-3xl tracking-wider text-amber-300 drop-shadow">
                STAR OF FOOTBALL
              </div>
              <div className="text-sm sm:text-base font-black text-emerald-300 tracking-wide">
                نجم الكرة ٢٧ · SEASON 27
              </div>
            </div>

            <div className="w-48 h-1.5 rounded-full bg-slate-900 border border-amber-400/35 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-emerald-400"
                style={{ width: '100%' }}
              />
            </div>

            <button
              type="button"
              data-testid="splash-skip-btn"
              onClick={(e) => {
                e.stopPropagation();
                setShowIntro(false);
              }}
              className="px-4 py-1.5 rounded-full bg-[#091811] hover:bg-[#112A1E] border border-amber-400/45 text-[11px] font-bold text-amber-200 transition-colors cursor-pointer"
            >
              اضغط للدخول · Tap to Continue
            </button>
          </div>
        </div>
      )}

      {phase === 'title' && !showIntro && (
        <TitleOverlay
          career={career}
          cameraMode={cameraMode}
          muted={muted}
          commentaryMuted={commentaryMuted}
          onStartMatch={() => {
            if (career.activeMatchMode !== 'league') {
              updateCareer({ ...career, activeMatchMode: 'league', championsMatchId: null });
            }
            handleStartMatch();
          }}
          onOpenHubTab={(tab) => {
            setHubInitialTab(tab);
            setHubOpen(true);
          }}
          onUpdateCareer={updateCareer}
          onClaimDailyReward={handleClaimDailyReward}
          onMarkInboxRead={handleMarkInboxRead}
          onCycleCamera={handleCycleCamera}
          onToggleMute={handleToggleMute}
          onToggleCommentary={handleToggleCommentary}
        />
      )}

      {phase === 'title' && !showIntro && hubOpen && (
        <CareerHubModal
          career={career}
          initialTab={hubInitialTab}
          onUpdateCareer={updateCareer}
          onClose={() => setHubOpen(false)}
          onStartMatch={handleStartMatch}
          onStartChampionsMatch={handleStartChampionsMatch}
        />
      )}

      {(phase === 'playing' || phase === 'paused') && (
        <MatchHud
          career={career}
          hud={hud}
          cameraMode={cameraMode}
          muted={muted}
          commentaryMuted={commentaryMuted}
          onCycleCamera={handleCycleCamera}
          onToggleMute={handleToggleMute}
          onToggleCommentary={handleToggleCommentary}
          onChangeMentality={(m: TacticalMentality) =>
            updateCareer({ ...careerRef.current, tacticalMentality: m })
          }
          onOpenStats={handleOpenStats}
          onPause={handleTogglePause}
          onStickMove={handleStickMove}
          onButtonPress={handleButtonPress}
          onButtonRelease={handleButtonRelease}
        />
      )}

      <HalftimeModal
        open={phase === 'halftime'}
        hud={hud}
        career={career}
        onStartSecondHalf={handleStartSecondHalf}
      />

      <StatusModal
        phase={phase}
        career={career}
        hud={hud}
        cameraMode={cameraMode}
        onResume={handleTogglePause}
        onRestart={handleStartMatch}
        onCycleCamera={handleCycleCamera}
        onOpenStats={handleOpenStats}
        onBackToTitle={handleBackToTitle}
      />

      <PlayerStatsModal
        open={statsOpen}
        hud={hud}
        clubNameAr={homeDisplayName}
        clubColor={homeKitColor}
        onClose={handleCloseStats}
      />
    </div>
  );
}
