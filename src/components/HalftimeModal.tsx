import { useMemo, useState } from 'react';
import { CareerState, MatchHudSnapshot, PlayerMatchTelemetry } from '../game/types';
import { getClubById } from '../game/data';
import {
  computePassingAccuracy,
  computePossessionBreakdown,
  createEmptyHeatmapGrid,
  formatDistanceKm,
  HEATMAP_COLS,
  HEATMAP_ROWS,
} from '../game/footballLogic';
import {
  ClubLogoBadge,
  getClubLogoUrl,
  getHomeDisplayAbbr,
  getHomeDisplayName,
} from './ClubLogoBadge';
import { Activity, Flame, Play, ShieldAlert, Star, Target } from 'lucide-react';

interface HalftimeModalProps {
  open: boolean;
  hud: MatchHudSnapshot;
  career: CareerState;
  onStartSecondHalf: () => void;
}

const ROLE_AR: Record<PlayerMatchTelemetry['role'], string> = {
  GK: 'حارس',
  DEF: 'دفاع',
  MID: 'وسط',
  FWD: 'هجوم',
};

function getHeatCellColor(intensity: number): string {
  if (intensity <= 0.02) return 'transparent';
  if (intensity < 0.25) return `rgba(34, 197, 94, ${0.24 + intensity * 1.1})`;
  if (intensity < 0.55) return `rgba(250, 204, 21, ${0.44 + intensity * 0.5})`;
  if (intensity < 0.8) return `rgba(249, 115, 22, ${0.62 + intensity * 0.34})`;
  return `rgba(239, 68, 68, ${0.78 + intensity * 0.2})`;
}

export function HalftimeModal({
  open,
  hud,
  career,
  onStartSecondHalf,
}: HalftimeModalProps) {
  const [selectedScope, setSelectedScope] = useState<string>('team');

  const teamHeatmap = useMemo(() => {
    const grid = createEmptyHeatmapGrid();
    for (const p of hud.playerTelemetry) {
      for (let r = 0; r < HEATMAP_ROWS; r++) {
        for (let c = 0; c < HEATMAP_COLS; c++) {
          grid[r][c] += p.heatmap[r]?.[c] ?? 0;
        }
      }
    }
    return grid;
  }, [hud.playerTelemetry]);

  if (!open) return null;

  const home = getClubById(career.homeClubId);
  const away = getClubById(career.awayClubId);
  const homeName = getHomeDisplayName(career);
  const homeAbbr = getHomeDisplayAbbr(career);
  const homeLogo = getClubLogoUrl(career, home.id);
  const awayLogo = getClubLogoUrl(career, away.id);
  const homeColor = career.customization.useCustomKit
    ? career.customization.primaryColor
    : home.primaryColor;

  const possession = computePossessionBreakdown(hud.stats);
  const homePassAcc = computePassingAccuracy(
    hud.stats.homePasses,
    hud.stats.homePassesCompleted,
  );
  const awayPassAcc = computePassingAccuracy(
    hud.stats.awayPasses,
    hud.stats.awayPassesCompleted,
  );

  const selectedPlayer =
    selectedScope === 'team'
      ? null
      : hud.playerTelemetry.find((p) => p.id === selectedScope) ?? null;

  const activeGrid = selectedPlayer ? selectedPlayer.heatmap : teamHeatmap;
  const maxHeat = Math.max(1, ...activeGrid.flat());

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5 bg-black/82"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="إحصائيات ما بين الشوطين"
      data-testid="halftime-modal"
    >
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-xl bg-[#0B1120] border border-amber-400/35 shadow-2xl overflow-hidden">
        {/* Halftime Broadcast Header */}
        <div className="px-5 py-4 bg-[#080D1A] border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded bg-amber-400 text-slate-950 font-broadcast font-black text-xs">
              HT · 45:00
            </span>
            <div>
              <h2 className="text-base sm:text-xl font-black text-white">
                استراحة ما بين الشوطين · التحليل الفني المتقدم
              </h2>
              <p className="text-xs text-slate-400">
                خريطة الحرارة الحية وتوزيع الاستحواذ حسب مناطق الملعب
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3" dir="ltr">
            <div className="flex items-center gap-2">
              <ClubLogoBadge
                club={home}
                logoUrl={homeLogo}
                primaryColor={homeColor}
                abbrOverride={homeAbbr}
                sizeClass="w-8 h-8"
              />
              <span className="font-bold text-sm text-white hidden sm:inline">{homeName}</span>
            </div>
            <div className="px-4 py-1 rounded-md bg-slate-900 border border-white/15 font-broadcast font-black text-2xl text-amber-400 tabular-nums">
              {hud.homeScore} - {hud.awayScore}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-white hidden sm:inline">{away.nameAr}</span>
              <ClubLogoBadge club={away} logoUrl={awayLogo} sizeClass="w-8 h-8" />
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Possession & Advanced Stats */}
          <div className="lg:col-span-5 space-y-4">
            {/* Possession Split Card */}
            <div className="p-4 rounded-xl bg-slate-900/85 border border-white/10 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-emerald-400 flex items-center gap-1.5">
                  <Activity className="w-4 h-4" />
                  <span>نسبة الاستحواذ الدقيقة</span>
                </span>
                <span className="text-slate-400">الشوط الأول</span>
              </div>

              <div className="flex items-center justify-between font-broadcast font-black text-2xl tabular-nums">
                <span className="text-emerald-400" data-testid="ht-home-poss">
                  {possession.homePct}%
                </span>
                <span className="text-xs text-slate-400 font-sans">الاستحواذ الكلي</span>
                <span className="text-sky-400" data-testid="ht-away-poss">
                  {possession.awayPct}%
                </span>
              </div>

              <div className="h-3 rounded-full bg-sky-500/80 overflow-hidden flex" dir="ltr">
                <div
                  className="h-full bg-emerald-400 transition-all"
                  style={{ width: `${possession.homePct}%` }}
                />
              </div>

              {/* Zone Possession Thirds */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="text-[11px] font-bold text-slate-300">
                  توزيع سيطرة فريقك على أثلاث الملعب:
                </div>
                <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                  {[
                    { label: 'ثلث الدفاع', pct: possession.homeThirdsPct[0], tone: 'text-sky-300' },
                    { label: 'وسط الملعب', pct: possession.homeThirdsPct[1], tone: 'text-amber-300' },
                    { label: 'الثلث الهجومي', pct: possession.homeThirdsPct[2], tone: 'text-emerald-400' },
                  ].map((z) => (
                    <div
                      key={z.label}
                      className="p-2 rounded-lg bg-slate-950/75 border border-white/10"
                    >
                      <div className={`font-broadcast font-black text-lg ${z.tone}`}>{z.pct}%</div>
                      <div className="text-[10px] text-slate-400">{z.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Detailed Match Numbers */}
            <div className="p-4 rounded-xl bg-slate-900/85 border border-white/10 space-y-2.5 text-xs tabular-nums">
              <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5 pb-1 border-b border-white/10">
                <Target className="w-4 h-4" />
                <span>مقارنة الأداء بين الفريقين</span>
              </div>
              {[
                { label: 'إجمالي التسديدات', h: hud.stats.homeShots, a: hud.stats.awayShots },
                {
                  label: 'تسديدات على المرمى',
                  h: hud.stats.homeShotsOnTarget,
                  a: hud.stats.awayShotsOnTarget,
                },
                { label: 'دقة التمرير', h: `${homePassAcc}%`, a: `${awayPassAcc}%` },
                {
                  label: 'التمريرات المكتملة',
                  h: `${hud.stats.homePassesCompleted}/${hud.stats.homePasses}`,
                  a: `${hud.stats.awayPassesCompleted}/${hud.stats.awayPasses}`,
                },
                { label: 'استخلاص وقطع الكرة', h: hud.stats.homeTackles, a: hud.stats.awayTackles },
                { label: 'حالات التسلل', h: hud.stats.homeOffsides, a: hud.stats.awayOffsides },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between py-0.5">
                  <span className="font-broadcast font-extrabold text-sm text-emerald-400">
                    {row.h}
                  </span>
                  <span className="text-slate-300 font-semibold">{row.label}</span>
                  <span className="font-broadcast font-extrabold text-sm text-sky-400">
                    {row.a}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Interactive Team & Player 2D Heatmap */}
          <div className="lg:col-span-7 space-y-3.5">
            <div className="p-4 rounded-xl bg-slate-900/85 border border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-white">
                  <Flame className="w-4 h-4 text-amber-400" />
                  <span>
                    {selectedPlayer
                      ? `خريطة حرارة: #${selectedPlayer.number} ${selectedPlayer.nameAr}`
                      : `خريطة حرارة الفريق المجمّعة (${homeName})`}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span>منخفض</span>
                  <span className="w-16 h-2 rounded-full bg-gradient-to-l from-red-500 via-amber-400 to-emerald-500" />
                  <span>مرتفع</span>
                </div>
              </div>

              {/* Player / Team Filter Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedScope('team')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 border cursor-pointer ${
                    selectedScope === 'team'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-slate-950 text-slate-300 border-white/10 hover:border-white/25'
                  }`}
                >
                  الفريق بالكامل
                </button>
                {hud.playerTelemetry.map((p) => {
                  const active = selectedScope === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedScope(p.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 border cursor-pointer inline-flex items-center gap-1 ${
                        active
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-950 text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <span className="font-broadcast">#{p.number}</span>
                      <span>{p.nameAr.split(' ')[0]}</span>
                      {p.isFavorite && <Star className="w-3 h-3 fill-current" />}
                    </button>
                  );
                })}
              </div>

              {/* 2D Pitch Heatmap Canvas */}
              <div
                className="relative w-full aspect-[105/68] rounded-lg overflow-hidden border-2 border-white/35 bg-[#195328]"
                style={{ direction: 'ltr' }}
                data-testid="halftime-heatmap-pitch"
              >
                <svg
                  viewBox="0 0 105 68"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  style={{ direction: 'ltr' }}
                >
                  <rect x="0" y="0" width="105" height="68" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.6" />
                  <line x1="52.5" y1="0" x2="52.5" y2="68" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
                  <line x1="35" y1="0" x2="35" y2="68" stroke="rgba(255,255,255,0.16)" strokeDasharray="1.5 1.5" strokeWidth="0.35" />
                  <line x1="70" y1="0" x2="70" y2="68" stroke="rgba(255,255,255,0.16)" strokeDasharray="1.5 1.5" strokeWidth="0.35" />
                  <circle cx="52.5" cy="34" r="9.15" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
                  <circle cx="52.5" cy="34" r="0.6" fill="rgba(255,255,255,0.65)" />
                  <rect x="0" y="13.84" width="16.5" height="40.32" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
                  <rect x="0" y="24.84" width="5.5" height="18.32" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
                  <rect x="88.5" y="13.84" width="16.5" height="40.32" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
                  <rect x="99.5" y="24.84" width="5.5" height="18.32" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
                </svg>

                <div
                  className="absolute inset-0 grid"
                  style={{
                    gridTemplateColumns: `repeat(${HEATMAP_COLS}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${HEATMAP_ROWS}, minmax(0, 1fr))`,
                  }}
                >
                  {activeGrid.map((row, rIdx) =>
                    row.map((val, cIdx) => {
                      const intensity = val / maxHeat;
                      const color = getHeatCellColor(intensity);
                      return (
                        <div
                          key={`${rIdx}-${cIdx}`}
                          className="w-full h-full"
                          style={{
                            background:
                              intensity > 0.02
                                ? `radial-gradient(circle, ${color} 15%, transparent 85%)`
                                : undefined,
                          }}
                        />
                      );
                    }),
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>اتجاه هجوم فريقك ━━▶</span>
                {selectedPlayer ? (
                  <span className="text-slate-200 font-bold tabular-nums">
                    {ROLE_AR[selectedPlayer.role]} · مسافة: {formatDistanceKm(selectedPlayer.distanceMeters)} · تمرير:{' '}
                    {computePassingAccuracy(
                      selectedPlayer.passesAttempted,
                      selectedPlayer.passesCompleted,
                    )}
                    %
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                    تسللات الشوط الأول: {hud.stats.homeOffsides} لك · {hud.stats.awayOffsides} للخصم
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-5 py-3.5 bg-[#080D1A] border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            مستوى الصعوبة: <span className="text-white font-bold">{career.difficulty === 'hard' ? 'صعب' : 'سهل'}</span> · التشكيلة:{' '}
            <span className="text-emerald-400 font-broadcast font-bold">{career.formation}</span>
          </div>
          <button
            type="button"
            data-testid="start-second-half-btn"
            onClick={onStartSecondHalf}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer shadow-lg"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>بدء الشوط الثاني</span>
          </button>
        </div>
      </div>
    </div>
  );
}
