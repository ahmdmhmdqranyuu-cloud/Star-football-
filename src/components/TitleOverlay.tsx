import { useEffect, useState } from 'react';
import {
  CameraMode,
  CareerState,
  MatchDifficulty,
  StadiumId,
} from '../game/types';
import { getClubById, getStadiumById, STADIUMS } from '../game/data';
import { MATCH_DURATION_MINUTES_OPTIONS } from '../game/footballLogic';
import {
  getClubLogoUrl,
  getHomeDisplayName,
} from './ClubLogoBadge';
import type { HubTab } from './CareerHubModal';
import {
  Bell,
  Check,
  ChevronRight,
  ChevronsRight,
  Gem,
  Home,
  Mail,
  Mic,
  MicOff,
  Play,
  Plus,
  Settings,
  Shield,
  ShoppingCart,
  Trophy,
  User,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface TitleOverlayProps {
  career: CareerState;
  cameraMode: CameraMode;
  muted: boolean;
  commentaryMuted: boolean;
  onStartMatch: () => void;
  onOpenHubTab: (tab: HubTab) => void;
  onUpdateCareer: (next: CareerState) => void;
  onClaimDailyReward: () => void;
  onMarkInboxRead: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onToggleCommentary: () => void;
}

const CAMERA_LABEL: Record<CameraMode, string> = {
  broadcast: 'تلفزيونية (Broadcast)',
  dynamic: 'ديناميكية (Dynamic)',
  wide: 'ملعب كامل (Wide)',
};

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

function StarOfFootballCrest() {
  return (
    <svg
      viewBox="0 0 430 275"
      className="w-40 sm:w-52 md:w-56 h-auto drop-shadow-[0_12px_22px_rgba(0,0,0,0.9)] select-none"
      style={{ direction: 'ltr' }}
      role="img"
      aria-label="Star of Football Nagm El Kora 27"
    >
      <defs>
        <linearGradient id="goldRim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF3B0" />
          <stop offset="40%" stopColor="#F5B82E" />
          <stop offset="75%" stopColor="#C98212" />
          <stop offset="100%" stopColor="#FFE27A" />
        </linearGradient>
        <linearGradient id="silverMetal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor="#E5E7EB" />
          <stop offset="52%" stopColor="#9CA3AF" />
          <stop offset="100%" stopColor="#F8FAFC" />
        </linearGradient>
        <linearGradient id="shieldBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0C2E1B" />
          <stop offset="60%" stopColor="#071910" />
          <stop offset="100%" stopColor="#040D08" />
        </linearGradient>
        <linearGradient id="swooshGold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#D97706" stopOpacity="0.1" />
          <stop offset="35%" stopColor="#FBBF24" />
          <stop offset="75%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#B45309" stopOpacity="0.15" />
        </linearGradient>
      </defs>

      {/* Lower Emerald & Gold Shield Banner */}
      <path
        d="M52 128 L374 128 L344 212 L212 264 L82 212 Z"
        fill="url(#shieldBg)"
        stroke="url(#goldRim)"
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      <path
        d="M66 136 L360 136 L334 205 L212 252 L92 205 Z"
        fill="none"
        stroke="rgba(52, 211, 153, 0.35)"
        strokeWidth="1.5"
      />

      {/* NAGM EL KORA + Arabic نجم الكرة + 27 */}
      <text
        x="213"
        y="168"
        textAnchor="middle"
        fill="url(#goldRim)"
        fontFamily="Barlow Condensed, sans-serif"
        fontWeight="900"
        fontSize="27"
        letterSpacing="2.5"
        transform="skewX(-8) translate(22, 0)"
      >
        NAGM EL KORA
      </text>
      <text
        x="213"
        y="204"
        textAnchor="middle"
        fill="#FDE68A"
        stroke="#042F1A"
        strokeWidth="3"
        paintOrder="stroke"
        fontFamily="Cairo, sans-serif"
        fontWeight="900"
        fontSize="30"
      >
        نجم الكرة
      </text>
      <text
        x="213"
        y="249"
        textAnchor="middle"
        fill="url(#goldRim)"
        stroke="#02170D"
        strokeWidth="4"
        paintOrder="stroke"
        fontFamily="Barlow Condensed, sans-serif"
        fontWeight="900"
        fontStyle="italic"
        fontSize="48"
        letterSpacing="1"
      >
        27
      </text>

      {/* Winged Speed Lines Left */}
      <line x1="22" y1="45" x2="72" y2="45" stroke="url(#goldRim)" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="12" y1="56" x2="64" y2="56" stroke="#34D399" strokeWidth="2.2" strokeLinecap="round" />

      {/* Top Golden Star */}
      <polygon
        points="272,8 281,31 306,31 286,46 293,70 272,56 251,70 258,46 238,31 263,31"
        fill="url(#goldRim)"
        stroke="#451A03"
        strokeWidth="2"
      />
      {/* Tucked Soccer Ball beside Star */}
      <circle cx="305" cy="48" r="19" fill="#F8FAFC" stroke="#1E293B" strokeWidth="2.5" />
      <polygon points="305,37 313,43 310,53 300,53 297,43" fill="#0F172A" />
      <path d="M305,37 L305,29 M313,43 L321,39 M310,53 L317,60 M300,53 L293,60 M297,43 L289,39" stroke="#0F172A" strokeWidth="2" />

      {/* STAR OF */}
      <text
        x="162"
        y="61"
        textAnchor="middle"
        fill="url(#silverMetal)"
        stroke="#071A10"
        strokeWidth="4"
        paintOrder="stroke"
        fontFamily="Barlow Condensed, sans-serif"
        fontWeight="900"
        fontStyle="italic"
        fontSize="36"
        letterSpacing="2"
      >
        STAR OF
      </text>

      {/* Main Metallic FOOTBALL Wordmark */}
      <text
        x="212"
        y="124"
        textAnchor="middle"
        fill="url(#silverMetal)"
        stroke="#062214"
        strokeWidth="9"
        paintOrder="stroke"
        fontFamily="Barlow Condensed, sans-serif"
        fontWeight="900"
        fontStyle="italic"
        fontSize="74"
        letterSpacing="1.5"
      >
        FOOTBALL
      </text>
      <text
        x="212"
        y="124"
        textAnchor="middle"
        fill="url(#silverMetal)"
        stroke="url(#goldRim)"
        strokeWidth="2"
        paintOrder="stroke"
        fontFamily="Barlow Condensed, sans-serif"
        fontWeight="900"
        fontStyle="italic"
        fontSize="74"
        letterSpacing="1.5"
      >
        FOOTBALL
      </text>

      {/* Sweeping Gold & Emerald Ribbon under FOOTBALL */}
      <path
        d="M32 130 Q180 144 388 106 Q260 146 68 144 Z"
        fill="url(#swooshGold)"
      />
    </svg>
  );
}

export function TitleOverlay({
  career,
  cameraMode,
  muted,
  commentaryMuted,
  onStartMatch,
  onOpenHubTab,
  onUpdateCareer,
  onClaimDailyReward,
  onMarkInboxRead,
  onCycleCamera,
  onToggleMute,
  onToggleCommentary,
}: TitleOverlayProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const homeClub = getClubById(career.homeClubId);
  const homeDisplayName = getHomeDisplayName(career);
  const homeLogoUrl = getClubLogoUrl(career, homeClub.id);
  const stadium = getStadiumById(career.selectedStadiumId);

  const dailyCooldownMs = 24 * 60 * 60 * 1000;
  const elapsedSinceClaim = career.lastDailyClaimAt ? nowMs - career.lastDailyClaimAt : Infinity;
  const canClaimDaily = elapsedSinceClaim >= dailyCooldownMs;
  const remainingDailyMs = canClaimDaily
    ? 7 * 3600 * 1000 + 24 * 60 * 1000 + 18 * 1000
    : Math.max(0, dailyCooldownMs - elapsedSinceClaim);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const chamferClip =
    'polygon(0% 16%, 5% 0%, 91% 0%, 100% 50%, 91% 100%, 5% 100%, 0% 84%)';

  const handleOpenInbox = () => {
    setInboxOpen(true);
    if (career.unreadInbox) {
      onMarkInboxRead();
    }
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between overflow-hidden select-none bg-[#050C09]"
      dir="ltr"
    >
      <h1 className="sr-only">Star of Football Nagm El Kora 27</h1>

      {/* Atmospheric Sunset Stadium Backdrop + Hero Player Artwork (/assets/aistudio/IMG-20261213-WA1478_d580d03b.jpg) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 58% 42%, rgba(196, 138, 42, 0.34) 0%, rgba(11, 40, 24, 0.85) 55%, #040B08 100%)',
        }}
      >
        {/* Mobile / Portrait Layer: full hero player image with targeted atmospheric scrims covering baked-in UI zones cleanly */}
        <div className="md:hidden absolute inset-0">
          <img
            src="/assets/aistudio/IMG-20261213-WA1478_d580d03b.jpg"
            alt="Star of Football Nagm El Kora 27"
            referrerPolicy="no-referrer"
            data-testid="hero-cover-image-mobile"
            className="w-full h-full object-cover object-[58%_16%]"
          />
          {/* Left atmospheric emerald-dark stadium scrim fading cleanly before the #10 player */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(4,12,8,0.99) 0%, rgba(5,16,11,0.96) 36%, rgba(5,16,11,0.55) 47%, rgba(5,16,11,0) 58%)',
            }}
          />
          {/* Top-full header veil masking baked-in top currency bar cleanly */}
          <div
            className="absolute inset-x-0 top-0 h-28"
            style={{
              background:
                'linear-gradient(180deg, rgba(4,11,8,0.99) 0%, rgba(4,11,8,0.92) 52%, transparent 100%)',
            }}
          />
          {/* Top-left/center radial veil erasing baked-in BALL emblem without darkening player face */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 56% 38% at 26% 18%, rgba(4,12,8,0.99) 55%, rgba(4,12,8,0.78) 76%, transparent 96%)',
            }}
          />
          {/* Bottom-left radial veil erasing baked-in PLAY NOW glow */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 56% 32% at 22% 84%, rgba(4,12,8,0.99) 58%, rgba(4,12,8,0.72) 78%, transparent 96%)',
            }}
          />
          {/* Right Daily Reward edge veil erasing baked-in DAILY REWARD text */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(270deg, rgba(4,12,8,0.98) 0%, rgba(4,12,8,0.88) 14%, rgba(4,12,8,0.35) 26%, transparent 36%)',
            }}
          />
        </div>

        {/* Desktop Widescreen Layer: wide hero player showcase spanning behind buttons with zero ghost text */}
        <div className="hidden md:flex absolute inset-0 justify-center items-stretch">
          <div
            className="relative w-full max-w-[1060px] h-full overflow-hidden"
            style={{
              WebkitMaskImage:
                'linear-gradient(90deg, transparent 0%, black 10%, black 90%, transparent 100%)',
              maskImage:
                'linear-gradient(90deg, transparent 0%, black 10%, black 90%, transparent 100%)',
            }}
          >
            <img
              src="/assets/aistudio/IMG-20261213-WA1478_d580d03b.jpg"
              alt="Star of Football Nagm El Kora 27"
              referrerPolicy="no-referrer"
              data-testid="hero-cover-image-desktop"
              className="w-full h-full object-cover object-[54%_16%]"
            />
            {/* Smooth stadium-emerald vignette blending out baked-in left emblem/buttons & right box while keeping player #10 bright */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(4,12,8,0.99) 0%, rgba(5,16,11,0.99) 34%, rgba(5,16,11,0.92) 40%, rgba(5,16,11,0.16) 49%, rgba(5,16,11,0) 56%, rgba(5,16,11,0) 76%, rgba(4,12,8,0.96) 85%, rgba(4,12,8,0.99) 100%)',
              }}
            />
            {/* Top-left/center stadium sky vignette removing baked-in FOOTBALL / BALL / 27 */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 52% 48% at 32% 18%, rgba(5,16,11,0.99) 56%, rgba(5,16,11,0.88) 76%, transparent 96%)',
              }}
            />
            {/* Bottom-left/center vignette removing baked-in green PLAY NOW button */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 42% 32% at 30% 88%, rgba(4,12,8,0.99) 58%, rgba(4,12,8,0.82) 78%, transparent 98%)',
              }}
            />
            {/* Bottom-right vignette removing baked-in Claim Now below SEASON 27 card */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 30% 42% at 86% 74%, rgba(4,12,8,0.99) 56%, rgba(4,12,8,0.86) 78%, transparent 96%)',
              }}
            />
            <div
              className="absolute inset-x-0 top-0 h-24"
              style={{
                background:
                  'linear-gradient(180deg, rgba(4,11,8,0.99) 0%, rgba(4,11,8,0.82) 55%, transparent 100%)',
              }}
            />
          </div>
        </div>

        {/* Bottom Edge Scrim for clean 5-tab bar contrast & masking baked-in bottom watermark */}
        <div
          className="absolute inset-x-0 bottom-0 h-28"
          style={{
            background:
              'linear-gradient(0deg, rgba(3,7,11,0.99) 0%, rgba(3,7,11,0.86) 56%, transparent 100%)',
          }}
        />
      </div>

      {/* TOP BAR: Coins, Gems, Profile Avatar + Right Utility Column */}
      <header className="relative z-20 flex items-start justify-end px-4 sm:px-8 pt-3.5 sm:pt-5 pointer-events-none">
        <div className="flex flex-col items-end gap-2.5 pointer-events-auto">
          {/* Top Currency & Profile Row */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Coins Pill */}
            <div className="flex items-center gap-2 pl-2 pr-1 py-1 rounded-full bg-[#091410]/95 border border-amber-400/55 shadow-lg">
              <span className="w-6 h-6 rounded-full bg-gradient-to-br from-amber-300 to-amber-600 border border-amber-200 flex items-center justify-center text-[11px] font-black text-amber-950 shadow">
                $
              </span>
              <span
                className="font-broadcast font-extrabold text-sm sm:text-base text-white tabular-nums px-1"
                data-testid="wallet-coins"
              >
                {career.coins.toLocaleString('en-US')}
              </span>
              <button
                type="button"
                onClick={() => onOpenHubTab('contracts')}
                aria-label="إضافة عملات وسوق الانتقالات"
                className="w-6 h-6 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
              </button>
            </div>

            {/* Gems Pill */}
            <div className="flex items-center gap-2 pl-2 pr-1 py-1 rounded-full bg-[#091410]/95 border border-emerald-400/50 shadow-lg">
              <Gem className="w-5 h-5 text-sky-400 fill-sky-400/30" />
              <span
                className="font-broadcast font-extrabold text-sm sm:text-base text-white tabular-nums px-1"
                data-testid="wallet-gems"
              >
                {career.gems.toLocaleString('en-US')}
              </span>
              <button
                type="button"
                onClick={() => onOpenHubTab('favorite')}
                aria-label="ترقية النجم المفضل"
                className="w-6 h-6 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
              </button>
            </div>

            {/* Profile Avatar Button */}
            <button
              type="button"
              onClick={() => onOpenHubTab('customizer')}
              aria-label="تخصيص الفريق والشعار"
              className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#11241C] border-2 border-amber-400/75 flex items-center justify-center text-slate-200 hover:border-amber-300 cursor-pointer shadow-lg"
            >
              {homeLogoUrl ? (
                <img
                  src={homeLogoUrl}
                  alt={homeDisplayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                <User className="w-5 h-5" />
              )}
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center border border-[#050C09]">
                <Plus className="w-2.5 h-2.5 stroke-[3]" />
              </span>
            </button>
          </div>

          {/* Mail & Settings Utility Icons Stacked Under Profile */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              data-testid="open-inbox-btn"
              onClick={handleOpenInbox}
              aria-label="رسائل النادي"
              className="relative w-10 h-10 rounded-lg bg-[#0A1712]/95 hover:bg-[#132920] border border-amber-400/50 flex items-center justify-center text-amber-200 cursor-pointer shadow-lg transition-colors"
            >
              <Mail className="w-5 h-5" />
              {career.unreadInbox && (
                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">
                  1
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="top-settings-btn"
              onClick={() => setSettingsOpen(true)}
              aria-label="إعدادات اللعبة"
              className="relative w-10 h-10 rounded-lg bg-[#0A1712]/95 hover:bg-[#132920] border border-amber-400/50 flex items-center justify-center text-amber-200 cursor-pointer shadow-lg transition-colors"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN BODY: Compact Crest & Action Buttons Positioned Over Hero Player Artwork */}
      <main className="relative z-10 flex-1 w-full max-w-[1000px] mx-auto flex items-center justify-between px-3 sm:px-6 lg:px-10 pb-1 pointer-events-none">
        {/* LEFT COLUMN: Compact Shield Crest + 4 Compact Chamfered Command Buttons */}
        <div className="flex flex-col items-start justify-center w-full max-w-[192px] sm:max-w-[232px] lg:max-w-[248px] space-y-2 pointer-events-auto">
          <div className="-mt-2 sm:-mt-4 mb-0.5">
            <StarOfFootballCrest />
          </div>

          {/* 4 Compact Chamfered Hexagonal Command Buttons */}
          <div className="w-full space-y-1.5 sm:space-y-2">
            {/* 1. PLAY NOW (Primary Emerald-Gold Glow) */}
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStartMatch();
              }}
              className="group relative w-full p-[1.5px] cursor-pointer transition-transform duration-150 hover:scale-[1.02] active:scale-[0.99] drop-shadow-[0_0_14px_rgba(34,197,94,0.55)]"
              style={{
                clipPath: chamferClip,
                background:
                  'linear-gradient(90deg, #FACC15 0%, #4ADE80 48%, #FDE047 100%)',
              }}
            >
              <div
                className="w-full flex items-center justify-between px-2.5 sm:px-3.5 py-1.5 sm:py-2"
                style={{
                  clipPath: chamferClip,
                  background:
                    'linear-gradient(90deg, #092F17 0%, #157D38 45%, #55A624 85%, #124C21 100%)',
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-amber-300/90 bg-white/10 flex items-center justify-center shrink-0">
                    <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white fill-white ml-0.5" />
                  </span>
                  <div className="text-left min-w-0">
                    <div className="font-broadcast font-black italic text-base sm:text-xl text-white tracking-wide leading-none drop-shadow whitespace-nowrap">
                      PLAY NOW
                    </div>
                    <div className="text-[10px] font-bold text-amber-100/95 mt-0.5 truncate">
                      Quick Match · Online
                    </div>
                  </div>
                </div>
                <ChevronsRight className="w-4 h-4 sm:w-5 sm:h-5 text-amber-200 group-hover:translate-x-1 transition-transform shrink-0" />
              </div>
            </button>

            {/* 2. CAREER MODE */}
            <button
              type="button"
              data-testid="menu-career-btn"
              onClick={() => onOpenHubTab('champions')}
              className="group relative w-[94%] p-[1.5px] cursor-pointer transition-transform duration-150 hover:scale-[1.015] active:scale-[0.99]"
              style={{
                clipPath: chamferClip,
                background:
                  'linear-gradient(90deg, rgba(250,204,21,0.75) 0%, rgba(16,185,129,0.85) 60%, rgba(250,204,21,0.5) 100%)',
              }}
            >
              <div
                className="w-full flex items-center justify-between px-2.5 sm:px-3 py-1.5 sm:py-2"
                style={{
                  clipPath: chamferClip,
                  background:
                    'linear-gradient(90deg, rgba(7,17,14,0.92) 0%, rgba(11,35,24,0.9) 65%, rgba(7,17,14,0.92) 100%)',
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                    <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
                  </span>
                  <div className="text-left min-w-0">
                    <div className="font-broadcast font-extrabold text-xs sm:text-sm text-white tracking-wide leading-none whitespace-nowrap">
                      CAREER MODE
                    </div>
                    <div className="text-[10px] text-slate-300 font-semibold mt-0.5 truncate">
                      Build Your Legend
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-400 group-hover:translate-x-1 transition-transform shrink-0" />
              </div>
            </button>

            {/* 3. TEAMS */}
            <button
              type="button"
              data-testid="menu-teams-btn"
              onClick={() => onOpenHubTab('match')}
              className="group relative w-[94%] p-[1.5px] cursor-pointer transition-transform duration-150 hover:scale-[1.015] active:scale-[0.99]"
              style={{
                clipPath: chamferClip,
                background:
                  'linear-gradient(90deg, rgba(250,204,21,0.6) 0%, rgba(52,211,153,0.7) 60%, rgba(250,204,21,0.45) 100%)',
              }}
            >
              <div
                className="w-full flex items-center justify-between px-2.5 sm:px-3 py-1.5 sm:py-2"
                style={{
                  clipPath: chamferClip,
                  background:
                    'linear-gradient(90deg, rgba(7,17,14,0.92) 0%, rgba(11,31,24,0.9) 65%, rgba(7,17,14,0.92) 100%)',
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                    <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" />
                  </span>
                  <div className="text-left min-w-0">
                    <div className="font-broadcast font-extrabold text-xs sm:text-sm text-white tracking-wide leading-none whitespace-nowrap">
                      TEAMS
                    </div>
                    <div className="text-[10px] text-slate-300 font-semibold mt-0.5 truncate">
                      Squad & Tactics
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-400 group-hover:translate-x-1 transition-transform shrink-0" />
              </div>
            </button>

            {/* 4. SETTINGS */}
            <button
              type="button"
              data-testid="menu-settings-btn"
              onClick={() => setSettingsOpen(true)}
              className="group relative w-[94%] p-[1.5px] cursor-pointer transition-transform duration-150 hover:scale-[1.015] active:scale-[0.99]"
              style={{
                clipPath: chamferClip,
                background:
                  'linear-gradient(90deg, rgba(250,204,21,0.6) 0%, rgba(52,211,153,0.7) 60%, rgba(250,204,21,0.45) 100%)',
              }}
            >
              <div
                className="w-full flex items-center justify-between px-2.5 sm:px-3 py-1.5 sm:py-2"
                style={{
                  clipPath: chamferClip,
                  background:
                    'linear-gradient(90deg, rgba(7,17,14,0.92) 0%, rgba(11,31,24,0.9) 65%, rgba(7,17,14,0.92) 100%)',
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                    <Settings className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-200" />
                  </span>
                  <div className="text-left min-w-0">
                    <div className="font-broadcast font-extrabold text-xs sm:text-sm text-white tracking-wide leading-none whitespace-nowrap">
                      SETTINGS
                    </div>
                    <div className="text-[10px] text-slate-300 font-semibold mt-0.5 truncate">
                      Audio · Graphics · Controls
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-400 group-hover:translate-x-1 transition-transform shrink-0" />
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={onStartMatch}
            className="pt-0.5 text-left text-[10px] sm:text-[11px] font-semibold text-slate-100/95 drop-shadow hover:text-amber-300 transition-colors cursor-pointer leading-snug max-w-full"
          >
            {homeDisplayName} · {stadium.nameAr} · {career.difficulty === 'hard' ? 'صعب' : 'سهل'} ({Math.round(career.matchDurationSec / 60)}m)
          </button>
        </div>

        {/* RIGHT COLUMN: Compact DAILY REWARD & SEASON 27 LIVE CARDS */}
        <div className="flex flex-col items-end gap-2 pointer-events-auto self-center mt-16 sm:mt-8">
          {/* DAILY REWARD Card */}
          <div className="w-28 sm:w-36 rounded-xl bg-gradient-to-b from-[#13261A]/92 to-[#07110C]/95 border border-amber-400/65 p-2 sm:p-2.5 text-center shadow-2xl space-y-1.5">
            <div className="font-broadcast font-black text-xs sm:text-sm leading-tight text-amber-300 tracking-wide">
              <div>DAILY</div>
              <div>REWARD</div>
            </div>

            {/* Gift Box & Coins SVG */}
            <svg viewBox="0 0 96 64" className="w-11 h-8 sm:w-12 sm:h-9 mx-auto" aria-hidden="true">
              <rect x="26" y="24" width="44" height="32" rx="4" fill="#065F46" stroke="#FBBF24" strokeWidth="2" />
              <rect x="22" y="18" width="52" height="10" rx="2.5" fill="#047857" stroke="#FBBF24" strokeWidth="2" />
              <rect x="44" y="18" width="8" height="38" fill="#F59E0B" />
              <path d="M48 18 C36 6 28 14 42 18 M48 18 C60 6 68 14 54 18" fill="none" stroke="#FDE047" strokeWidth="3" />
              <circle cx="20" cy="48" r="7" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.5" />
              <circle cx="76" cy="50" r="6.5" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.5" />
            </svg>

            <button
              type="button"
              data-testid="claim-daily-btn"
              disabled={!canClaimDaily}
              onClick={onClaimDailyReward}
              className={`w-full py-1 rounded-full font-extrabold text-[10px] sm:text-[11px] transition-all cursor-pointer shadow ${
                canClaimDaily
                  ? 'bg-gradient-to-r from-emerald-500 to-lime-400 hover:brightness-110 text-slate-950'
                  : 'bg-slate-800 text-emerald-300 border border-emerald-400/30 cursor-default'
              }`}
            >
              {canClaimDaily ? 'Claim Now' : 'Claimed ✓'}
            </button>

            <div className="font-broadcast text-[10px] sm:text-[11px] text-slate-200 tabular-nums tracking-wider">
              {formatCountdown(remainingDailyMs)}
            </div>
          </div>

          {/* SEASON 27 LIVE Card */}
          <button
            type="button"
            data-testid="season-27-card"
            onClick={() => onOpenHubTab('champions')}
            className="w-28 sm:w-36 rounded-xl bg-[#07110E]/92 hover:bg-[#0D1E18] border border-white/20 px-2 py-1.5 sm:px-2.5 sm:py-2 text-center shadow-xl space-y-0.5 cursor-pointer transition-colors"
          >
            <div className="flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold text-slate-200">
              <User className="w-3 h-3 text-amber-400" />
              <span className="font-broadcast tracking-wide">v2.7.0</span>
            </div>
            <div className="font-broadcast font-extrabold text-[11px] sm:text-xs text-white tracking-wider">
              SEASON 27
            </div>
            <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-emerald-400">
              <span>LIVE</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            </div>
          </button>
        </div>
      </main>

      {/* BOTTOM 5-TAB NAVIGATION DOCK (Exact Match: HOME · TEAMS · MARKET · LEAGUE · PROFILE) */}
      <footer className="relative z-20 px-2 sm:px-8 pb-2 pt-1 bg-gradient-to-t from-[#03070A] via-[#06110D]/95 to-transparent border-t border-amber-400/25">
        <div className="max-w-5xl mx-auto grid grid-cols-5 items-center">
          {[
            { id: 'home', label: 'HOME', icon: Home, active: true, onClick: () => {} },
            {
              id: 'teams',
              label: 'TEAMS',
              icon: Shield,
              active: false,
              onClick: () => onOpenHubTab('match'),
            },
            {
              id: 'market',
              label: 'MARKET',
              icon: ShoppingCart,
              active: false,
              onClick: () => onOpenHubTab('contracts'),
            },
            {
              id: 'league',
              label: 'LEAGUE',
              icon: Trophy,
              active: false,
              onClick: () => onOpenHubTab('leagues'),
            },
            {
              id: 'profile',
              label: 'PROFILE',
              icon: User,
              active: false,
              onClick: () => onOpenHubTab('customizer'),
            },
          ].map((nav) => {
            const Icon = nav.icon;
            return (
              <button
                key={nav.id}
                type="button"
                data-testid={`bottom-nav-${nav.id}`}
                onClick={nav.onClick}
                className={`relative flex flex-col items-center justify-center gap-1 py-2 cursor-pointer transition-colors ${
                  nav.active
                    ? 'text-amber-300'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
                <span className="font-broadcast font-extrabold text-[11px] sm:text-xs tracking-wider">
                  {nav.label}
                </span>
                {nav.active && (
                  <span className="absolute bottom-0 w-16 h-1 rounded-full bg-gradient-to-r from-amber-400 via-emerald-400 to-amber-400 shadow-[0_0_10px_#FACC15]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom-Right Subtle Watermark Badge matching reference corner */}
        <div className="hidden lg:flex flex-col items-end absolute right-6 bottom-2.5 text-[10px] leading-tight text-slate-300/80 pointer-events-none">
          <span className="font-broadcast font-bold tracking-wider">STAR OF FOOTBALL</span>
          <span className="font-broadcast font-extrabold text-amber-300">SEASON 27</span>
          <span className="text-emerald-400 font-bold">● LIVE ●</span>
        </div>
      </footer>

      {/* FUNCTIONAL SETTINGS MODAL */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          data-testid="settings-modal"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#0B1120] border border-amber-400/35 p-5 sm:p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <Settings className="w-5 h-5 text-amber-400" />
                <h2 className="text-lg font-black text-white">إعدادات Star of Football 27</h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="إغلاق الإعدادات"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Pre-Match Difficulty */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-300">مستوى صعوبة المباراة</div>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      { id: 'easy', label: 'سهل', desc: 'لعب سلس ومناسب للجميع' },
                      { id: 'hard', label: 'صعب', desc: 'ذكاء وتنافسية عالية' },
                    ] as { id: MatchDifficulty; label: string; desc: string }[]
                  ).map((opt) => {
                    const active = career.difficulty === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`settings-difficulty-${opt.id}`}
                        onClick={() => onUpdateCareer({ ...career, difficulty: opt.id })}
                        className={`p-2.5 rounded-lg border text-right cursor-pointer flex items-center justify-between ${
                          active
                            ? 'bg-emerald-500/20 border-emerald-400 text-white'
                            : 'bg-slate-900 border-white/10 text-slate-300'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-black">{opt.label}</div>
                          <div className="text-[11px] text-slate-400">{opt.desc}</div>
                        </div>
                        {active && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Match Duration Scaled Across 90 Minutes */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-300">
                  مدة المباراة (مقسمة على عداد ٩٠ دقيقة)
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {MATCH_DURATION_MINUTES_OPTIONS.map((mins) => {
                    const sec = mins * 60;
                    const active = career.matchDurationSec === sec;
                    return (
                      <button
                        key={mins}
                        type="button"
                        data-testid={`settings-duration-${mins}`}
                        onClick={() => onUpdateCareer({ ...career, matchDurationSec: sec })}
                        className={`py-2 rounded-lg font-broadcast font-extrabold text-xs border cursor-pointer ${
                          active
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                            : 'bg-slate-900 text-slate-200 border-white/10'
                        }`}
                      >
                        {mins} د
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-900 border border-white/10 text-xs font-bold text-white cursor-pointer"
                >
                  <span>أصوات الملعب والجمهور</span>
                  {muted ? (
                    <span className="inline-flex items-center gap-1 text-rose-400">
                      <VolumeX className="w-4 h-4" /> مكتوم
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <Volume2 className="w-4 h-4" /> مُفعّل
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onToggleCommentary}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-900 border border-white/10 text-xs font-bold text-white cursor-pointer"
                >
                  <span>التعليق الصوتي العربي</span>
                  {commentaryMuted ? (
                    <span className="inline-flex items-center gap-1 text-rose-400">
                      <MicOff className="w-4 h-4" /> متوقف
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-400">
                      <Mic className="w-4 h-4" /> مباشر
                    </span>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={onCycleCamera}
                className="w-full flex items-center justify-between p-3 rounded-lg bg-slate-900 border border-white/10 text-xs font-bold text-white cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Video className="w-4 h-4 text-sky-400" />
                  <span>زاوية الكاميرا</span>
                </span>
                <span className="text-sky-300">{CAMERA_LABEL[cameraMode]}</span>
              </button>

              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-300">ملعب المباراة (٦ ملاعب)</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {STADIUMS.map((st) => {
                    const active = career.selectedStadiumId === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          onUpdateCareer({
                            ...career,
                            selectedStadiumId: st.id as StadiumId,
                          })
                        }
                        className={`p-2.5 rounded-lg border text-right text-xs font-bold cursor-pointer flex items-center justify-between ${
                          active
                            ? 'bg-emerald-500/20 border-emerald-400 text-white'
                            : 'bg-slate-900 border-white/10 text-slate-300'
                        }`}
                      >
                        <span className="truncate">{st.nameAr}</span>
                        {active && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-900/80 border border-white/10 text-xs text-slate-300 leading-relaxed">
                <div className="font-bold text-amber-400 mb-1">أزرار التحكم داخل المباراة:</div>
                الهزاز / الأسهم أو WASD للحركة · مربع (Space) شوط · إكس (K) باصة وقطع · دائرة (L) رفع وعرقلة · مثلث (I) ثرو باص · R2 للسرعة.
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                data-testid="settings-open-stadium-tab"
                onClick={() => {
                  setSettingsOpen(false);
                  onOpenHubTab('stadium');
                }}
                className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-amber-300 text-xs font-bold cursor-pointer"
              >
                تخصيص الملعب والطقس
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  onOpenHubTab('customizer');
                }}
                className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-bold cursor-pointer"
              >
                تخصيص الشعار والطقم
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
              >
                حفظ وإغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FUNCTIONAL CLUB INBOX MODAL */}
      {inboxOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          data-testid="inbox-modal"
        >
          <div className="w-full max-w-md rounded-xl bg-[#0B1120] border border-amber-400/35 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-amber-400" />
                <h2 className="text-lg font-black text-white">صندوق رسائل النادي · موسم 27</h2>
              </div>
              <button
                type="button"
                onClick={() => setInboxOpen(false)}
                aria-label="إغلاق الرسائل"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-400/35 space-y-1">
                <div className="font-bold text-emerald-300">دعوة دوري أبطال النخبة</div>
                <p className="text-slate-200 leading-relaxed">
                  فريقك <span className="font-bold text-white">{homeDisplayName}</span> جاهز لخوض مباريات دور المجموعات في موسم ٢٧!
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-1">
                <div className="font-bold text-amber-300">تقرير الكشافة وسوق الانتقالات</div>
                <p className="text-slate-300 leading-relaxed">
                  يتوفر لديك €{career.budgetM}M ميزانية انتقالات للتفاوض مع النجوم الجدد وتطوير تشكيلتك.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setInboxOpen(false);
                  onOpenHubTab('champions');
                }}
                className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer"
              >
                دخول دوري الأبطال
              </button>
              <button
                type="button"
                onClick={() => setInboxOpen(false)}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
