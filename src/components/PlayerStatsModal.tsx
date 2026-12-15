import { useState } from 'react';
import { MatchHudSnapshot, PlayerMatchTelemetry, PlayerStats } from '../game/types';
import {
  computePassingAccuracy,
  formatDistanceKm,
  HEATMAP_COLS,
  HEATMAP_ROWS,
} from '../game/footballLogic';
import { Activity, Crosshair, Footprints, Shield, Star, X } from 'lucide-react';

interface PlayerStatsModalProps {
  open: boolean;
  hud: MatchHudSnapshot;
  clubNameAr: string;
  clubColor: string;
  onClose: () => void;
}

const ROLE_AR: Record<PlayerMatchTelemetry['role'], string> = {
  GK: 'حارس',
  DEF: 'دفاع',
  MID: 'وسط',
  FWD: 'هجوم',
};

const RADAR_AXES: { key: keyof PlayerStats; label: string }[] = [
  { key: 'pace', label: 'السرعة' },
  { key: 'shooting', label: 'التسديد' },
  { key: 'passing', label: 'التمرير' },
  { key: 'dribbling', label: 'المراوغة' },
  { key: 'defending', label: 'الدفاع' },
  { key: 'physical', label: 'اللياقة' },
];

function PlayerRadarChart({
  stats,
  accentColor,
}: {
  stats: PlayerStats;
  accentColor: string;
}) {
  const cx = 130;
  const cy = 115;
  const radius = 72;
  const levels = [0.4, 0.6, 0.8, 1];

  const pointAt = (idx: number, scale: number) => {
    const angle = -Math.PI / 2 + (idx * Math.PI * 2) / RADAR_AXES.length;
    return {
      x: cx + Math.cos(angle) * radius * scale,
      y: cy + Math.sin(angle) * radius * scale,
    };
  };

  const dataPoints = RADAR_AXES.map((ax, idx) => {
    const val = Math.max(30, Math.min(99, stats[ax.key] ?? 70));
    return pointAt(idx, val / 100);
  });

  return (
    <svg
      viewBox="0 0 260 230"
      className="w-full max-w-[260px] mx-auto"
      style={{ direction: 'ltr' }}
      data-testid="player-radar-chart"
      role="img"
      aria-label="مخطط الرادار لقدرات اللاعب"
    >
      {/* Concentric Hex Grid */}
      {levels.map((lvl) => (
        <polygon
          key={lvl}
          points={RADAR_AXES.map((_, idx) => {
            const p = pointAt(idx, lvl);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ')}
          fill="none"
          stroke="rgba(148,163,184,0.22)"
          strokeWidth="1"
        />
      ))}

      {/* Axis Spokes */}
      {RADAR_AXES.map((_, idx) => {
        const edge = pointAt(idx, 1);
        return (
          <line
            key={idx}
            x1={cx}
            y1={cy}
            x2={edge.x}
            y2={edge.y}
            stroke="rgba(148,163,184,0.24)"
            strokeWidth="1"
          />
        );
      })}

      {/* Player Stat Polygon */}
      <polygon
        points={dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
        fill={accentColor}
        fillOpacity="0.34"
        stroke={accentColor}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Vertices */}
      {dataPoints.map((p, idx) => (
        <circle key={idx} cx={p.x} cy={p.y} r="3.4" fill="#F8FAFC" stroke={accentColor} strokeWidth="1.8" />
      ))}

      {/* Labels + Values */}
      {RADAR_AXES.map((ax, idx) => {
        const lbl = pointAt(idx, 1.24);
        const val = stats[ax.key] ?? 70;
        return (
          <g key={ax.key}>
            <text
              x={lbl.x}
              y={lbl.y - 4}
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize="10"
              fontWeight="700"
              fontFamily="Cairo, sans-serif"
            >
              {ax.label}
            </text>
            <text
              x={lbl.x}
              y={lbl.y + 8}
              textAnchor="middle"
              fill="#FACC15"
              fontSize="11"
              fontWeight="900"
              fontFamily="Barlow Condensed, sans-serif"
            >
              {val}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function getHeatCellColor(intensity: number): string {
  if (intensity <= 0.02) return 'transparent';
  if (intensity < 0.25) return `rgba(34, 197, 94, ${0.22 + intensity * 1.1})`;
  if (intensity < 0.55) return `rgba(250, 204, 21, ${0.42 + intensity * 0.5})`;
  if (intensity < 0.8) return `rgba(249, 115, 22, ${0.6 + intensity * 0.35})`;
  return `rgba(239, 68, 68, ${0.75 + intensity * 0.22})`;
}

export function PlayerStatsModal({
  open,
  hud,
  clubNameAr,
  clubColor,
  onClose,
}: PlayerStatsModalProps) {
  const players = hud.playerTelemetry;
  const defaultId =
    players.find((p) => p.id === hud.activePlayerId)?.id ??
    players.find((p) => p.isFavorite)?.id ??
    players[0]?.id ??
    '';
  const [selectedId, setSelectedId] = useState<string>(defaultId);

  if (!open) return null;

  const selected =
    players.find((p) => p.id === selectedId) ??
    players.find((p) => p.id === hud.activePlayerId) ??
    players[0];

  const maxHeat = selected
    ? Math.max(1, ...selected.heatmap.flat())
    : 1;

  const passAccuracy = selected
    ? computePassingAccuracy(selected.passesAttempted, selected.passesCompleted)
    : 100;

  const teamPassAccuracy = computePassingAccuracy(
    hud.stats.homePasses,
    hud.stats.homePassesCompleted,
  );
  const totalTeamDistance = players.reduce((acc, p) => acc + p.distanceMeters, 0);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5 bg-black/80"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="إحصائيات اللاعبين والخريطة الحرارية"
      data-testid="player-stats-modal"
    >
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-xl bg-[#0B1120] border border-white/15 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#080D1A]">
          <div className="flex items-center gap-3">
            <span
              className="w-3 h-7 rounded-xs shrink-0"
              style={{ backgroundColor: clubColor }}
            />
            <div>
              <h2 className="text-base sm:text-lg font-black text-white">
                إحصائيات اللاعبين والرادار الحراري · {clubNameAr}
              </h2>
              <p className="text-xs text-slate-400 tabular-nums">
                دقة تمرير الفريق: <span className="text-emerald-400 font-bold">{teamPassAccuracy}%</span> · إجمالي الجري: <span className="text-sky-400 font-bold">{formatDistanceKm(totalTeamDistance)}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الإحصائيات"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Player Selector List */}
          <div className="lg:col-span-4 space-y-1.5 max-h-64 lg:max-h-[480px] overflow-y-auto pl-1">
            <div className="text-xs font-bold text-slate-400 mb-2">
              اختر لاعباً لعرض بياناته:
            </div>
            {players.map((p) => {
              const active = selected?.id === p.id;
              const acc = computePassingAccuracy(p.passesAttempted, p.passesCompleted);
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`stats-player-${p.id}`}
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-right transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-800 border-emerald-400 text-white'
                      : 'bg-slate-900/65 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-broadcast font-extrabold text-sm text-sky-400 tabular-nums w-6 text-center">
                      #{p.number}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold truncate flex items-center gap-1">
                        <span>{p.nameAr}</span>
                        {p.isFavorite && (
                          <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                        )}
                        {p.redCard && (
                          <span className="inline-block w-2 h-3 rounded-xs bg-rose-500" title="بطاقة حمراء" />
                        )}
                        {!p.redCard && p.yellowCards > 0 && (
                          <span className="inline-block w-2 h-3 rounded-xs bg-amber-400" title="بطاقة صفراء" />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {ROLE_AR[p.role]} · OVR {p.ovr} · تقييم {p.formRating.toFixed(1)}
                      </div>
                    </div>
                  </div>
                  <div className="text-left text-[11px] tabular-nums shrink-0">
                    <div className="font-bold text-emerald-400">{acc}%</div>
                    <div className="text-slate-400">{formatDistanceKm(p.distanceMeters)}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Player Analytics, 6-Axis Radar & Heatmap */}
          {selected ? (
            <div className="lg:col-span-8 space-y-4">
              {/* Player Header Card */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-900/80 border border-white/10">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-lg bg-slate-800 border border-white/15 flex items-center justify-center font-broadcast font-black text-xl text-amber-400 tabular-nums">
                    {selected.number}
                  </div>
                  <div>
                    <div className="text-base font-black text-white flex items-center gap-1.5 flex-wrap">
                      <span>{selected.nameAr}</span>
                      {selected.isFavorite && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 border border-amber-400/30">
                          نجمك المفضل
                        </span>
                      )}
                      <span
                        data-testid="player-form-rating"
                        className="text-[11px] font-broadcast font-extrabold px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 tabular-nums"
                      >
                        تقييم المباراة {selected.formRating.toFixed(1)}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 flex items-center gap-2.5 flex-wrap mt-0.5">
                      <span>المركز: {ROLE_AR[selected.role]}</span>
                      <span>· OVR {selected.ovr}</span>
                      <span>· أهداف {selected.goals}</span>
                      <span>· صناعة {selected.assists}</span>
                      {selected.role === 'GK' && <span>· تصديات {selected.saves}</span>}
                      {selected.yellowCards > 0 && (
                        <span className="text-amber-300 font-bold">· إنذار {selected.yellowCards}</span>
                      )}
                      {selected.redCard && (
                        <span className="text-rose-400 font-bold">· طرد</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  الوقت {String(hud.matchClockMin).padStart(2, '0')}:
                  {String(hud.matchClockSec).padStart(2, '0')}
                </div>
              </div>

              {/* 4 Key Stat Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                <div className="p-3 rounded-lg bg-slate-900/80 border border-white/10">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                    <Activity className="w-3.5 h-3.5 text-emerald-400" />
                    <span>دقة التمرير</span>
                  </div>
                  <div
                    className="font-broadcast font-black text-2xl text-emerald-400"
                    data-testid="stat-pass-accuracy"
                  >
                    {passAccuracy}%
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {selected.passesCompleted} من {selected.passesAttempted} ناجحة
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-900/80 border border-white/10">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                    <Footprints className="w-3.5 h-3.5 text-sky-400" />
                    <span>المسافة المقطوعة</span>
                  </div>
                  <div
                    className="font-broadcast font-black text-2xl text-sky-400"
                    data-testid="stat-distance-covered"
                  >
                    {formatDistanceKm(selected.distanceMeters)}
                  </div>
                  <div className="text-[11px] text-slate-400">تغطية الملعب</div>
                </div>

                <div className="p-3 rounded-lg bg-slate-900/80 border border-white/10">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                    <Crosshair className="w-3.5 h-3.5 text-amber-400" />
                    <span>التسديدات</span>
                  </div>
                  <div className="font-broadcast font-black text-2xl text-amber-400">
                    {selected.shots}
                  </div>
                  <div className="text-[11px] text-slate-400">على المرمى</div>
                </div>

                <div className="p-3 rounded-lg bg-slate-900/80 border border-white/10">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                    <Shield className="w-3.5 h-3.5 text-rose-400" />
                    <span>قطع الكرة</span>
                  </div>
                  <div className="font-broadcast font-black text-2xl text-rose-400">
                    {selected.tackles}
                  </div>
                  <div className="text-[11px] text-slate-400">استخلاص ناجح</div>
                </div>
              </div>

              {/* 6-Axis Radar Chart + 2D Pitch Heatmap */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
                {/* 6-Axis Attributes Radar */}
                <div className="md:col-span-5 p-3.5 rounded-lg bg-slate-900/80 border border-white/10 flex flex-col justify-between">
                  <div className="text-xs font-bold text-white mb-1">رادار القدرات (٦ محاور)</div>
                  <PlayerRadarChart stats={selected.attributes} accentColor={clubColor} />
                </div>

                {/* 2D Pitch Heatmap */}
                <div className="md:col-span-7 p-3.5 rounded-lg bg-slate-900/80 border border-white/10 space-y-2.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">الخريطة الحرارية للتحركات</span>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span>منخفض</span>
                      <span className="w-14 h-2 rounded-full bg-gradient-to-l from-red-500 via-amber-400 to-emerald-500" />
                      <span>مرتفع</span>
                    </div>
                  </div>

                  <div
                    className="relative w-full aspect-[105/68] rounded-md overflow-hidden border-2 border-white/35 bg-[#195328]"
                    style={{ direction: 'ltr' }}
                    data-testid="player-heatmap-pitch"
                  >
                    <svg
                      viewBox="0 0 105 68"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                      style={{ direction: 'ltr' }}
                    >
                      <rect x="0" y="0" width="105" height="68" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.6" />
                      <line x1="52.5" y1="0" x2="52.5" y2="68" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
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
                      {selected.heatmap.map((row, rIdx) =>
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

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>اتجاه الهجوم ━━▶ مرمى الخصم</span>
                    <span>◀━━ مرماك</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="lg:col-span-8 flex items-center justify-center p-10 text-sm text-slate-400">
              ابدأ المباراة لتظهر إحصائيات اللاعبين والخرائط الحرارية.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
