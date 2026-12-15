import { CameraMode, CareerState, GamePhase, MatchHudSnapshot } from '../game/types';
import { getClubById } from '../game/data';
import { computePassingAccuracy } from '../game/footballLogic';
import {
  ClubLogoBadge,
  getClubLogoUrl,
  getHomeDisplayAbbr,
  getHomeDisplayName,
} from './ClubLogoBadge';
import { BarChart3, Home, Play, RotateCcw, Video } from 'lucide-react';

interface StatusModalProps {
  phase: GamePhase;
  career: CareerState;
  hud: MatchHudSnapshot;
  cameraMode: CameraMode;
  onResume: () => void;
  onRestart: () => void;
  onCycleCamera: () => void;
  onOpenStats: () => void;
  onBackToTitle: () => void;
}

const CAMERA_LABEL: Record<CameraMode, string> = {
  broadcast: 'تلفزيونية (Broadcast)',
  dynamic: 'ديناميكية (Dynamic)',
  wide: 'ملعب كامل (Wide)',
};

export function StatusModal({
  phase,
  career,
  hud,
  cameraMode,
  onResume,
  onRestart,
  onCycleCamera,
  onOpenStats,
  onBackToTitle,
}: StatusModalProps) {
  if (phase !== 'paused' && phase !== 'gameover') return null;

  const home = getClubById(career.homeClubId);
  const away = getClubById(career.awayClubId);
  const homeName = getHomeDisplayName(career);
  const homeAbbr = getHomeDisplayAbbr(career);
  const homeLogo = getClubLogoUrl(career, home.id);
  const awayLogo = getClubLogoUrl(career, away.id);
  const homeColor = career.customization.useCustomKit
    ? career.customization.primaryColor
    : home.primaryColor;

  const totalPoss = hud.stats.homePossessionTicks + hud.stats.awayPossessionTicks;
  const homePossPct =
    totalPoss > 0 ? Math.round((hud.stats.homePossessionTicks / totalPoss) * 100) : 50;
  const awayPossPct = 100 - homePossPct;

  const homePassAcc = computePassingAccuracy(
    hud.stats.homePasses,
    hud.stats.homePassesCompleted,
  );
  const awayPassAcc = computePassingAccuracy(
    hud.stats.awayPasses,
    hud.stats.awayPassesCompleted,
  );

  const isWin = hud.homeScore > hud.awayScore;
  const isDraw = hud.homeScore === hud.awayScore;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75"
      dir="rtl"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-xl bg-[#0B1120] border border-white/15 p-6 space-y-5 shadow-2xl">
        {phase === 'paused' ? (
          <>
            <div className="text-center space-y-1">
              <h2 className="text-2xl font-black text-white">إيقاف مؤقت</h2>
              <p className="text-xs text-slate-400">
                {homeName} {hud.homeScore} - {hud.awayScore} {away.nameAr} ·{' '}
                {String(hud.matchClockMin).padStart(2, '0')}:
                {String(hud.matchClockSec).padStart(2, '0')}
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onResume}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>استئناف المباراة</span>
              </button>

              <button
                type="button"
                onClick={onOpenStats}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm border border-white/10 cursor-pointer"
              >
                <BarChart3 className="w-4 h-4 text-emerald-400" />
                <span>إحصائيات اللاعبين والخريطة الحرارية</span>
              </button>

              <button
                type="button"
                onClick={onCycleCamera}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm border border-white/10 cursor-pointer"
              >
                <Video className="w-4 h-4 text-sky-400" />
                <span>الكاميرا: {CAMERA_LABEL[cameraMode]}</span>
              </button>

              <button
                type="button"
                onClick={onRestart}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm border border-white/10 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-amber-400" />
                <span>إعادة المباراة</span>
              </button>

              <button
                type="button"
                onClick={onBackToTitle}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 font-bold text-sm cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>القائمة الرئيسية والدوريات</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="text-center space-y-1.5">
              <div className="text-xs font-bold text-amber-400">
                {career.activeMatchMode === 'champions'
                  ? 'نهاية المباراة · تم تحديث جدول دوري الأبطال'
                  : 'نهاية المباراة · تم تحديث جدول الدوري'}
              </div>
              <h2 className="text-2xl font-black text-white">
                {isWin ? 'فوز مستحق!' : isDraw ? 'تعادل مثير' : 'نهاية المواجهة'}
              </h2>
              <div className="flex items-center justify-center gap-3 pt-2">
                <div className="flex items-center gap-2">
                  <ClubLogoBadge
                    club={home}
                    logoUrl={homeLogo}
                    primaryColor={homeColor}
                    abbrOverride={homeAbbr}
                    sizeClass="w-8 h-8"
                  />
                  <span className="text-sm sm:text-base font-bold text-white">{homeName}</span>
                </div>
                <span className="px-4 py-1 rounded bg-slate-800 font-broadcast font-extrabold text-2xl text-amber-400 tabular-nums">
                  {hud.homeScore} - {hud.awayScore}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-sm sm:text-base font-bold text-white">{away.nameAr}</span>
                  <ClubLogoBadge club={away} logoUrl={awayLogo} sizeClass="w-8 h-8" />
                </div>
              </div>
            </div>

            {/* Match Mastery Stats */}
            <div className="rounded-lg bg-slate-900/80 border border-white/10 p-4 space-y-2.5 text-xs tabular-nums">
              {[
                { label: 'التسديدات', h: hud.stats.homeShots, a: hud.stats.awayShots },
                {
                  label: 'على المرمى',
                  h: hud.stats.homeShotsOnTarget,
                  a: hud.stats.awayShotsOnTarget,
                },
                { label: 'الاستحواذ', h: `${homePossPct}%`, a: `${awayPossPct}%` },
                { label: 'دقة التمرير', h: `${homePassAcc}%`, a: `${awayPassAcc}%` },
                { label: 'التمريرات', h: hud.stats.homePasses, a: hud.stats.awayPasses },
                { label: 'قطع الكرة', h: hud.stats.homeTackles, a: hud.stats.awayTackles },
                { label: 'الركنيات', h: hud.stats.homeCorners, a: hud.stats.awayCorners },
                {
                  label: 'الأخطاء / البطاقات',
                  h: `${hud.stats.homeFouls} / ${hud.stats.homeYellowCards}`,
                  a: `${hud.stats.awayFouls} / ${hud.stats.awayYellowCards}`,
                },
                { label: 'التسللات', h: hud.stats.homeOffsides, a: hud.stats.awayOffsides },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between">
                  <span className="font-broadcast font-bold text-sm text-emerald-400">{row.h}</span>
                  <span className="text-slate-400">{row.label}</span>
                  <span className="font-broadcast font-bold text-sm text-sky-400">{row.a}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onOpenStats}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm border border-white/10 cursor-pointer"
              >
                <BarChart3 className="w-4 h-4 text-emerald-400" />
                <span>إحصائيات اللاعبين والخريطة الحرارية</span>
              </button>
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>مباراة جديدة</span>
              </button>
              <button
                type="button"
                onClick={onBackToTitle}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 font-bold text-sm cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>العودة للدوريات والعقود</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
