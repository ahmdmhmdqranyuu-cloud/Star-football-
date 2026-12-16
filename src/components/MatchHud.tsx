import React, { useRef, useState } from 'react';
import { CameraMode, CareerState, MatchHudSnapshot, TacticalMentality } from '../game/types';
import { getClubById } from '../game/data';
import { ActionButton } from '../game/stadiumScene';
import { getClubLogoUrl, getHomeDisplayAbbr } from './ClubLogoBadge';
import { BarChart3, Mic, MicOff, Pause, Video, Volume2, VolumeX } from 'lucide-react';

interface MatchHudProps {
  career: CareerState;
  hud: MatchHudSnapshot;
  cameraMode: CameraMode;
  muted: boolean;
  commentaryMuted: boolean;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onToggleCommentary: () => void;
  onChangeMentality?: (m: TacticalMentality) => void;
  onOpenStats: () => void;
  onPause: () => void;
  onStickMove: (x: number, z: number) => void;
  onButtonPress: (btn: ActionButton) => void;
  onButtonRelease: (btn: ActionButton) => void;
}

const CAMERA_LABEL: Record<CameraMode, string> = {
  broadcast: 'تلفزيونية',
  dynamic: 'ديناميكية',
  wide: 'ملعب كامل',
};

export function MatchHud({
  career,
  hud,
  cameraMode,
  muted,
  commentaryMuted,
  onCycleCamera,
  onToggleMute,
  onToggleCommentary,
  onChangeMentality,
  onOpenStats,
  onPause,
  onStickMove,
  onButtonPress,
  onButtonRelease,
}: MatchHudProps) {
  const home = getClubById(career.homeClubId);
  const away = getClubById(career.awayClubId);
  const homeAbbr = getHomeDisplayAbbr(career);
  const homeLogo = getClubLogoUrl(career, home.id);
  const awayLogo = getClubLogoUrl(career, away.id);
  const homeKitColor = career.customization.useCustomKit
    ? career.customization.primaryColor
    : home.primaryColor;

  const stickRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const [stickActive, setStickActive] = useState(false);
  const activePointerId = useRef<number | null>(null);

  const pulseHaptic = (ms = 8) => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore on unsupported desktop/iframe contexts
      }
    }
  };

  const applyKnobTransform = (dx: number, dy: number) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }
  };

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = Math.max(1, rect.width * 0.36);
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    applyKnobTransform(dx, dy);
    onStickMove(dx / maxR, dy / maxR);
  };

  const resetStick = () => {
    activePointerId.current = null;
    setStickActive(false);
    applyKnobTransform(0, 0);
    onStickMove(0, 0);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerId.current = e.pointerId;
    setStickActive(true);
    pulseHaptic(6);
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const attacking = hud.possessionTeam !== 'away';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Top Bar: Broadcast Scorebug (Left) & Utility Icons (Right) */}
      <div className="flex items-start justify-between p-3 sm:p-4" dir="ltr">
        {/* Broadcast Scorebug */}
        <div className="flex flex-col items-start gap-1.5 min-w-0">
          <div className="w-fit flex items-center rounded-md overflow-hidden bg-[#090E1A]/90 border border-white/15 shadow-lg">
            {/* Home Club */}
            <div className="flex items-center gap-1.5 sm:gap-2 px-1.5 sm:px-2.5 py-1.5">
              {homeLogo ? (
                <img
                  src={homeLogo}
                  alt={homeAbbr}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 sm:w-5 sm:h-5 rounded-xs object-cover border border-white/25"
                />
              ) : (
                <span
                  className="w-2 h-4 sm:h-5 rounded-xs"
                  style={{ backgroundColor: homeKitColor }}
                />
              )}
              <span
                className="font-broadcast font-extrabold text-xs sm:text-base text-white tracking-wide"
                data-testid="hud-home-abbr"
              >
                {homeAbbr}
              </span>
            </div>

            {/* Score */}
            <div
              className="px-2 sm:px-3 py-1.5 bg-[#111827] font-broadcast font-extrabold text-sm sm:text-lg text-amber-400 tabular-nums"
              data-testid="match-score"
            >
              {hud.homeScore} - {hud.awayScore}
            </div>

            {/* Away Club */}
            <div className="flex items-center gap-1.5 sm:gap-2 px-1.5 sm:px-2.5 py-1.5">
              <span className="font-broadcast font-extrabold text-xs sm:text-base text-white tracking-wide">
                {away.abbr}
              </span>
              {awayLogo ? (
                <img
                  src={awayLogo}
                  alt={away.abbr}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 sm:w-5 sm:h-5 rounded-xs object-cover border border-white/25"
                />
              ) : (
                <span
                  className="w-2 h-4 sm:h-5 rounded-xs"
                  style={{ backgroundColor: away.primaryColor }}
                />
              )}
            </div>

            {/* Match Clock */}
            <div
              className="px-2 sm:px-3 py-1.5 bg-emerald-500 text-slate-950 font-broadcast font-extrabold text-xs sm:text-base tabular-nums flex items-center gap-1"
              data-testid="match-clock"
            >
              <span>
                {String(hud.matchClockMin).padStart(2, '0')}:
                {String(hud.matchClockSec).padStart(2, '0')}
              </span>
              {((hud.half === 1 && hud.matchClockMin >= 44) ||
                (hud.half === 2 && hud.matchClockMin >= 89)) &&
                hud.stoppageMin > 0 && (
                  <span
                    className="px-1 py-0.2 rounded bg-slate-950 text-amber-300 text-[10px] sm:text-xs"
                    data-testid="stoppage-time-badge"
                  >
                    +{hud.stoppageMin}
                  </span>
                )}
            </div>
          </div>

          {/* Active Controlled Player Nameplate & Stamina */}
          <div
            className="inline-flex items-center gap-1.5 sm:gap-2.5 px-2 sm:px-2.5 py-1 rounded bg-[#090E1A]/85 border border-white/10 w-fit whitespace-nowrap max-w-[calc(100vw-24px)]"
            dir="rtl"
          >
            <span className="font-broadcast font-bold text-xs text-sky-400 tabular-nums">
              #{hud.activePlayerNumber}
            </span>
            <span className="text-[11px] sm:text-xs font-bold text-white truncate max-w-[120px] sm:max-w-none">
              {hud.activePlayerName}
            </span>
            {hud.activeIsFavorite && (
              <span className="text-[10px] font-bold text-amber-400">نجمك</span>
            )}
            <div className="w-10 sm:w-14 h-1.5 rounded-full bg-slate-800 overflow-hidden shrink-0">
              <div
                className="h-full bg-emerald-400 transition-transform origin-left"
                style={{ transform: `scaleX(${hud.activePlayerStamina / 100})` }}
              />
            </div>
            <span className="hidden sm:inline text-[11px] text-slate-400">
              {hud.half === 1 ? 'ش١' : 'ش٢'} · {career.difficulty === 'hard' ? 'صعب' : 'سهل'}
            </span>
          </div>

          {/* Live Arabic Match Commentary Strip (yields while center event banner is visible) */}
          {hud.commentaryText && !hud.bannerText && (
            <div
              className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1 rounded bg-[#090E1A]/88 border border-amber-400/35 max-w-[calc(100vw-24px)] sm:max-w-md shadow"
              dir="rtl"
              data-testid="live-commentary-ticker"
            >
              <Mic className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-[11px] sm:text-xs font-bold text-slate-100 truncate">
                {hud.commentaryText}
              </span>
            </div>
          )}

          {/* Live In-Match Tactical Mentality Selector */}
          {onChangeMentality && (
            <div
              className="hidden sm:inline-flex items-center gap-1 p-0.5 rounded bg-[#090E1A]/85 border border-white/15 pointer-events-auto"
              dir="rtl"
              data-testid="live-tactics-bar"
            >
              {(
                [
                  { id: 'defensive', label: 'دفاعي', cls: 'bg-sky-500 text-slate-950' },
                  { id: 'balanced', label: 'متوازن', cls: 'bg-emerald-500 text-slate-950' },
                  { id: 'attacking', label: 'هجومي', cls: 'bg-rose-500 text-white' },
                ] as const
              ).map((t) => {
                const active = career.tacticalMentality === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    tabIndex={-1}
                    data-testid={`hud-tactic-${t.id}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onChangeMentality(t.id);
                    }}
                    className={`px-2 py-0.5 rounded-xs text-[10px] font-extrabold cursor-pointer transition-colors ${
                      active ? t.cls : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Top-Right Compact Controls */}
        <div className="flex items-center gap-1 sm:gap-2 pointer-events-auto shrink-0" dir="rtl">
          <button
            type="button"
            tabIndex={-1}
            data-testid="open-stats-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenStats();
            }}
            aria-label="إحصائيات اللاعبين والخريطة الحرارية"
            className="flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-2 rounded-md bg-[#090E1A]/90 hover:bg-[#131D33] border border-white/15 text-xs font-bold text-slate-100 cursor-pointer"
          >
            <BarChart3 className="w-4 h-4 text-emerald-400" />
            <span className="hidden md:inline">إحصائيات</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="toggle-commentary-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCommentary();
            }}
            aria-label={commentaryMuted ? 'تفعيل التعليق الصوتي' : 'كتم التعليق الصوتي'}
            className="flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-2 rounded-md bg-[#090E1A]/90 hover:bg-[#131D33] border border-white/15 text-xs font-bold text-slate-100 cursor-pointer"
          >
            {commentaryMuted ? (
              <MicOff className="w-4 h-4 text-rose-400" />
            ) : (
              <Mic className="w-4 h-4 text-amber-400" />
            )}
            <span className="hidden lg:inline">التعليق</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            aria-label={`الكاميرا: ${CAMERA_LABEL[cameraMode]}`}
            className="flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-2 rounded-md bg-[#090E1A]/90 hover:bg-[#131D33] border border-white/15 text-xs font-bold text-slate-100 cursor-pointer"
          >
            <Video className="w-4 h-4 text-sky-400" />
            <span className="hidden md:inline">{CAMERA_LABEL[cameraMode]}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="p-1.5 sm:p-2 rounded-md bg-[#090E1A]/90 hover:bg-[#131D33] border border-white/15 text-slate-100 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="إيقاف مؤقت"
            className="p-1.5 sm:p-2 rounded-md bg-[#090E1A]/90 hover:bg-[#131D33] border border-white/15 text-slate-100 cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Transient Event / Goal / Offside Banner */}
      {hud.bannerText && (
        <div
          className={`absolute top-24 sm:top-20 left-1/2 -translate-x-1/2 flex flex-col items-center px-5 sm:px-6 py-2 rounded-lg bg-[#090E1A]/94 border shadow-xl max-w-[calc(100vw-24px)] text-center ${
            hud.offsideActive ? 'border-rose-400/75' : 'border-amber-400/50'
          }`}
          dir="rtl"
        >
          <div className={`text-xl sm:text-2xl font-black ${hud.offsideActive ? 'text-rose-400' : 'text-amber-400'}`}>
            {hud.bannerText}
          </div>
          {hud.bannerSubtext && (
            <div className="text-xs sm:text-sm font-bold text-white">
              {hud.bannerSubtext}
            </div>
          )}
        </div>
      )}

      {/* Shot Power Bar */}
      {hud.shotCharge > 0 && (
        <div className="absolute bottom-36 left-1/2 -translate-x-1/2 w-40 h-2.5 rounded-full bg-slate-900/90 border border-white/20 overflow-hidden">
          <div
            className="h-full transition-none"
            style={{
              width: `${Math.round(hud.shotCharge * 100)}%`,
              backgroundColor:
                hud.shotCharge > 0.78
                  ? '#EF4444'
                  : hud.shotCharge > 0.45
                    ? '#F59E0B'
                    : '#10B981',
            }}
          />
        </div>
      )}

      {/* Bottom Perimeter Controls + Tactical Radar */}
      <div
        className="absolute bottom-3 inset-x-3 sm:inset-x-5 flex items-end justify-between"
        dir="ltr"
      >
        {/* Bottom-Left: Virtual Analog Stick ("الهزاز") + R2 Sprint */}
        <div className="flex items-end gap-3 pointer-events-auto">
          <div className="flex flex-col items-center gap-1">
            <div
              ref={stickRef}
              onPointerDown={handleStickDown}
              onPointerMove={handleStickMove}
              onPointerUp={resetStick}
              onPointerCancel={resetStick}
              aria-label="الهزاز لتحريك اللاعب"
              data-testid="virtual-analog-stick"
              className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none ${
                stickActive
                  ? 'bg-[#090E1A]/90 border-sky-400'
                  : 'bg-[#090E1A]/75 border-white/25'
              }`}
            >
              <div className="absolute inset-3 rounded-full border border-white/10 pointer-events-none" />
              <div
                ref={knobRef}
                className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#1E293B] border-2 border-slate-300/70 shadow-lg pointer-events-none flex items-center justify-center will-change-transform"
              >
                <div className="w-4 h-4 rounded-full bg-sky-400/80" />
              </div>
            </div>
            <span className="text-[11px] font-bold text-slate-200 bg-[#090E1A]/80 px-2 py-0.5 rounded">
              الهزاز
            </span>
          </div>

          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => {
              e.preventDefault();
              pulseHaptic(6);
              onButtonPress('sprint');
            }}
            onPointerUp={() => onButtonRelease('sprint')}
            onPointerCancel={() => onButtonRelease('sprint')}
            onPointerLeave={() => onButtonRelease('sprint')}
            aria-label="سرعة R2"
            className="w-12 h-12 rounded-full bg-[#090E1A]/85 active:bg-amber-500 active:text-slate-950 border border-white/25 text-white flex flex-col items-center justify-center cursor-pointer mb-6 touch-none"
          >
            <span className="font-broadcast font-extrabold text-xs">R2</span>
            <span className="text-[10px] font-bold">سرعة</span>
          </button>
        </div>

        {/* Bottom-Center: Compact 2D Tactical Pitch Radar */}
        <div
          className="hidden md:block relative w-36 h-22 rounded bg-[#0A2614]/90 border border-white/20 overflow-hidden mb-1"
          aria-label="رادار الملعب"
        >
          <div className="absolute top-0 bottom-0 left-1/2 w-px bg-white/30" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border border-white/30" />
          {hud.radarDots.map((dot, idx) => {
            const leftPct = 50 + dot.x * 46;
            const topPct = 50 + dot.z * 44;
            const bg =
              dot.team === 'ball'
                ? '#F8FAFC'
                : dot.team === 'ref'
                  ? '#FACC15'
                  : dot.team === 'home'
                    ? dot.controlled
                      ? '#38BDF8'
                      : dot.isFavorite
                        ? '#FBBF24'
                        : homeKitColor
                    : away.primaryColor;
            const size = dot.team === 'ball' ? 5 : dot.controlled ? 7 : dot.team === 'ref' ? 4 : 5;
            return (
              <div
                key={idx}
                className="absolute rounded-full -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  width: `${size}px`,
                  height: `${size}px`,
                  backgroundColor: bg,
                  border: dot.controlled
                    ? '1.5px solid #FFFFFF'
                    : dot.team === 'ref'
                      ? '1px solid #090E1A'
                      : undefined,
                }}
              />
            );
          })}
        </div>

        {/* Bottom-Right: PlayStation Diamond Buttons (△ ○ ✕ □) */}
        <div className="relative w-40 h-38 sm:w-44 sm:h-42 pointer-events-auto touch-none">
          <button
            type="button"
            tabIndex={-1}
            data-testid="ps-triangle"
            onPointerDown={(e) => {
              e.preventDefault();
              pulseHaptic(10);
              onButtonPress('triangle');
            }}
            onPointerUp={() => onButtonRelease('triangle')}
            onPointerCancel={() => onButtonRelease('triangle')}
            onPointerLeave={() => onButtonRelease('triangle')}
            aria-label="مثلث ثرو باص"
            className="absolute top-0 left-1/2 -translate-x-1/2 w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#090E1A]/90 active:bg-emerald-500/30 border-2 border-emerald-400/80 flex flex-col items-center justify-center cursor-pointer shadow-lg touch-none"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
              <polygon
                points="12,4 21,19 3,19"
                fill="none"
                stroke="#34D399"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
            </svg>
            <span className="text-[9px] font-bold text-emerald-300 leading-none">
              {attacking ? 'ثرو باص' : 'حارس'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="ps-square"
            onPointerDown={(e) => {
              e.preventDefault();
              pulseHaptic(10);
              onButtonPress('square');
            }}
            onPointerUp={() => onButtonRelease('square')}
            onPointerCancel={() => onButtonRelease('square')}
            onPointerLeave={() => onButtonRelease('square')}
            aria-label="مربع شوط"
            className="absolute top-1/2 left-0 -translate-y-1/2 w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#090E1A]/90 active:bg-pink-500/30 border-2 border-pink-400/80 flex flex-col items-center justify-center cursor-pointer shadow-lg touch-none"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
              <rect
                x="5"
                y="5"
                width="14"
                height="14"
                rx="1.5"
                fill="none"
                stroke="#F472B6"
                strokeWidth="2.6"
              />
            </svg>
            <span className="text-[9px] font-bold text-pink-300 leading-none">
              {attacking ? 'شوط' : 'ضغط'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="ps-circle"
            onPointerDown={(e) => {
              e.preventDefault();
              pulseHaptic(10);
              onButtonPress('circle');
            }}
            onPointerUp={() => onButtonRelease('circle')}
            onPointerCancel={() => onButtonRelease('circle')}
            onPointerLeave={() => onButtonRelease('circle')}
            aria-label="دائرة رفع الكرة وعرقلة اللاعب"
            className="absolute top-1/2 right-0 -translate-y-1/2 w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#090E1A]/90 active:bg-rose-500/30 border-2 border-rose-400/80 flex flex-col items-center justify-center cursor-pointer shadow-lg touch-none"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
              <circle
                cx="12"
                cy="12"
                r="7.5"
                fill="none"
                stroke="#FB7185"
                strokeWidth="2.6"
              />
            </svg>
            <span className="text-[9px] font-bold text-rose-300 leading-none">
              {attacking ? 'رفع' : 'عرقلة'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="ps-cross"
            onPointerDown={(e) => {
              e.preventDefault();
              pulseHaptic(10);
              onButtonPress('cross');
            }}
            onPointerUp={() => onButtonRelease('cross')}
            onPointerCancel={() => onButtonRelease('cross')}
            onPointerLeave={() => onButtonRelease('cross')}
            aria-label="إكس باصة وقطع الكرة"
            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#090E1A]/90 active:bg-sky-500/30 border-2 border-sky-400/80 flex flex-col items-center justify-center cursor-pointer shadow-lg touch-none"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
              <path
                d="M6 6 L18 18 M18 6 L6 18"
                stroke="#38BDF8"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </svg>
            <span className="text-[9px] font-bold text-sky-300 leading-none">
              {attacking ? 'باصة' : 'قطع'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
