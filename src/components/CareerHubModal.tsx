import React, { useEffect, useState } from 'react';
import {
  BootColor,
  CareerState,
  ChampionsMatch,
  CollarStyle,
  ContractOffer,
  FaceProfile,
  FormationId,
  GoalNetColorId,
  GrassPattern,
  JerseyPattern,
  LeagueId,
  MatchDifficulty,
  NegotiationEvaluation,
  ProContract,
  SleeveStyle,
  SockStyle,
  SquadPlayer,
  StadiumId,
  TacticalMentality,
  WeatherCondition,
} from '../game/types';
import {
  CLUBS,
  getClubById,
  getClubRatingsMap,
  LEAGUES,
  STADIUMS,
  STAR_FAVORITES,
} from '../game/data';
import {
  completeNegotiatedContract,
  createChampionsTournament,
  evaluateContractOffer,
  getFormationPositions,
  getNextUserChampionsMatch,
  getPlayerSaleValue,
  GOAL_NET_COLOR_HEX,
  MATCH_DURATION_MINUTES_OPTIONS,
  rebalanceClubBudget,
  resolveActiveHomeRoster,
  sellSquadPlayer,
  simulateCurrentChampionsRound,
  swapLineupSlots,
} from '../game/footballLogic';
import {
  ClubLogoBadge,
  getClubLogoUrl,
  getHomeDisplayAbbr,
  getHomeDisplayName,
} from './ClubLogoBadge';
import {
  ArrowLeftRight,
  Check,
  CloudFog,
  CloudRain,
  CloudSun,
  Coins,
  Crown,
  FileSignature,
  ImagePlus,
  Loader2,
  MapPin,
  Moon,
  Palette,
  Play,
  RefreshCw,
  Shield,
  Sparkles,
  Star,
  Sun,
  Sunset,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';

export type HubTab =
  | 'match'
  | 'stadium'
  | 'champions'
  | 'leagues'
  | 'contracts'
  | 'customizer'
  | 'favorite';

interface CareerHubModalProps {
  career: CareerState;
  initialTab?: HubTab;
  onUpdateCareer: (next: CareerState) => void;
  onClose: () => void;
  onStartMatch: () => void;
  onStartChampionsMatch: (match: ChampionsMatch) => void;
}

const COLOR_PRESETS = [
  '#C8102E',
  '#0F172A',
  '#F8FAFC',
  '#1D4ED8',
  '#047857',
  '#F59E0B',
  '#7C3AED',
  '#06B6D4',
];

const JERSEY_PATTERNS: { id: JerseyPattern; label: string }[] = [
  { id: 'solid', label: 'لون موحد' },
  { id: 'stripes', label: 'خطوط طولية' },
  { id: 'sash', label: 'وشاح مائل' },
  { id: 'hoops', label: 'حلقات أفقية' },
  { id: 'halves', label: 'نصفان' },
  { id: 'chevron', label: 'حرف V رياضي' },
  { id: 'gradient', label: 'تدرج حديث' },
];

const COLLAR_STYLES: { id: CollarStyle; label: string }[] = [
  { id: 'crew', label: 'دائرية' },
  { id: 'vneck', label: 'ياقة V' },
  { id: 'polo', label: 'كلاسيكية' },
  { id: 'mandarin', label: 'واقفة' },
  { id: 'zip', label: 'سحّاب' },
];

const SLEEVE_STYLES: { id: SleeveStyle; label: string }[] = [
  { id: 'short', label: 'أكمام قصيرة' },
  { id: 'long', label: 'أكمام طويلة' },
];

const SOCK_STYLES: { id: SockStyle; label: string }[] = [
  { id: 'solid', label: 'موحد' },
  { id: 'hoops', label: 'حلقات' },
  { id: 'stripe', label: 'شريط' },
  { id: 'cuff', label: 'طرف مزدوج' },
];

const BOOT_COLORS: { id: BootColor; label: string; hex: string }[] = [
  { id: 'obsidian', label: 'أسود كربوني', hex: '#0F172A' },
  { id: 'white', label: 'أبيض لؤلؤي', hex: '#F8FAFC' },
  { id: 'gold', label: 'ذهبي ملكي', hex: '#F59E0B' },
  { id: 'crimson', label: 'أحمر ناري', hex: '#DC2626' },
  { id: 'volt', label: 'فسفوري نيون', hex: '#A3E635' },
];

const GRASS_PATTERNS: { id: GrassPattern; label: string; desc: string }[] = [
  { id: 'stripes', label: 'شرائط كلاسيكية', desc: 'تصميم الدوريات الكبرى' },
  { id: 'checker', label: 'مربعات شطرنج', desc: 'ملاعب النخبة الأوروبية' },
  { id: 'diagonal', label: 'قص مائل', desc: 'مظهر تلفزيوني عصري' },
  { id: 'rings', label: 'دوائر ملعب', desc: 'إبراز دائرة المنتصف' },
];

const WEATHER_OPTIONS: {
  id: WeatherCondition;
  label: string;
  desc: string;
  skyTop: string;
  skyBottom: string;
  icon: typeof Sun;
}[] = [
  {
    id: 'stadium_default',
    label: 'إضاءة الملعب الافتراضية',
    desc: 'أجواء وإضاءة الملعب المختار تلقائياً',
    skyTop: '#0F172A',
    skyBottom: '#1E293B',
    icon: CloudSun,
  },
  {
    id: 'clear_night',
    label: 'ليلة أبطال صافية',
    desc: 'كشافات ساطعة وسماء ليلية واضحة',
    skyTop: '#020617',
    skyBottom: '#0F172A',
    icon: Moon,
  },
  {
    id: 'golden_sunset',
    label: 'غروب ذهبي',
    desc: 'أشعة دافئة وظلال سينمائية طويلة',
    skyTop: '#7C2D12',
    skyBottom: '#F59E0B',
    icon: Sunset,
  },
  {
    id: 'bright_day',
    label: 'نهار مشمس',
    desc: 'ضوء نهاري طبيعي وسطوع عشبي عالٍ',
    skyTop: '#0284C7',
    skyBottom: '#7DD3FC',
    icon: Sun,
  },
  {
    id: 'rain',
    label: 'أمطار غزيرة',
    desc: 'تساقط مطر وعشب رطب أسرع في دحرجة الكرة',
    skyTop: '#1E293B',
    skyBottom: '#334155',
    icon: CloudRain,
  },
  {
    id: 'overcast_fog',
    label: 'غائم وضبابي',
    desc: 'ضباب خفيف وإضاءة متوازنة على العشب',
    skyTop: '#475569',
    skyBottom: '#94A3B8',
    icon: CloudFog,
  },
];

const CREST_MOTIFS = [
  'نجمة ذهبية وكرة كلاسيكية',
  'نسر محلق وأجنحة',
  'أسد ملكي ودرع',
  'تاج الأبطال الذهبي',
  'صقر الصحراء والهلال',
];

function PlayerFacePortrait({
  face,
  jerseyColor,
  number,
}: {
  face: FaceProfile;
  jerseyColor: string;
  number: number;
}) {
  return (
    <svg
      viewBox="0 0 88 96"
      className="w-16 h-18 shrink-0 rounded-lg bg-slate-900/90 border border-white/15"
    >
      <path d="M12 96 C14 74 28 70 44 70 C60 70 74 74 76 96 Z" fill={jerseyColor} />
      <text
        x="44"
        y="90"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="12"
        fontWeight="800"
        fontFamily="Barlow Condensed, sans-serif"
      >
        #{number}
      </text>
      <rect x="37" y="60" width="14" height="14" rx="4" fill={face.skinTone} />
      <ellipse cx="44" cy="44" rx="18" ry="22" fill={face.skinTone} />
      {face.hairStyle === 'curly' && (
        <path
          d="M24 38 C22 20 34 15 44 16 C56 15 66 22 64 38 C59 29 52 27 44 28 C36 27 29 29 24 38 Z"
          fill={face.hairColor}
        />
      )}
      {face.hairStyle === 'ponytail' && (
        <>
          <path d="M26 36 C26 18 62 18 62 36 C56 26 32 26 26 36 Z" fill={face.hairColor} />
          <ellipse cx="44" cy="17" rx="7" ry="5" fill={face.hairColor} />
        </>
      )}
      {(face.hairStyle === 'fade' ||
        face.hairStyle === 'buzz' ||
        face.hairStyle === 'parted') && (
        <path d="M26 35 C27 19 61 19 62 35 C55 27 33 27 26 35 Z" fill={face.hairColor} />
      )}
      <path
        d="M32 39 Q37 36 41 39"
        stroke={face.hairColor}
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M47 39 Q51 36 56 39"
        stroke={face.hairColor}
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="37" cy="43" r="2.2" fill={face.eyeColor} />
      <circle cx="51" cy="43" r="2.2" fill={face.eyeColor} />
      <path d="M44 43 L43 50 L46 51" stroke="rgba(0,0,0,0.28)" strokeWidth="1.4" fill="none" />
      <path d="M39 55 Q44 58 49 55" stroke="#7C3E35" strokeWidth="1.8" fill="none" />
      {face.facialHair === 'beard' && (
        <path
          d="M27 47 C27 64 36 68 44 68 C52 68 61 64 61 47 C58 58 51 62 44 62 C37 62 30 58 27 47 Z"
          fill={face.hairColor}
          opacity="0.9"
        />
      )}
      {face.facialHair === 'stubble' && (
        <path
          d="M28 49 C29 63 37 66 44 66 C51 66 59 63 60 49"
          stroke={face.hairColor}
          strokeWidth="3"
          opacity="0.28"
          fill="none"
        />
      )}
    </svg>
  );
}

function KitPreviewSvg({
  primaryColor,
  secondaryColor,
  shortsColor,
  socksColor,
  sockStyle,
  pattern,
  collarStyle,
  sleeveStyle,
  bootColor,
  sponsorText,
}: {
  primaryColor: string;
  secondaryColor: string;
  shortsColor: string;
  socksColor: string;
  sockStyle: SockStyle;
  pattern: JerseyPattern;
  collarStyle: CollarStyle;
  sleeveStyle: SleeveStyle;
  bootColor: BootColor;
  sponsorText: string;
}) {
  const bootHex = BOOT_COLORS.find((b) => b.id === bootColor)?.hex ?? '#0F172A';
  const jerseyPath =
    sleeveStyle === 'long'
      ? 'M48 24 L10 56 L18 112 L34 108 L34 66 L52 62 L52 126 L128 126 L128 62 L146 66 L146 108 L162 112 L170 56 L132 24 L108 18 C102 28 78 28 72 18 Z'
      : 'M48 24 L20 46 L34 74 L52 62 L52 126 L128 126 L128 62 L146 74 L160 46 L132 24 L108 18 C102 28 78 28 72 18 Z';

  return (
    <svg
      viewBox="0 0 180 250"
      className="w-44 h-56 mx-auto"
      style={{ direction: 'ltr' }}
      aria-label="معاينة طقم النادي"
    >
      <defs>
        <clipPath id="jerseyClipAdv">
          <path d={jerseyPath} />
        </clipPath>
        <linearGradient id="kitGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={primaryColor} />
          <stop offset="62%" stopColor={primaryColor} />
          <stop offset="100%" stopColor={secondaryColor} />
        </linearGradient>
      </defs>
      <g clipPath="url(#jerseyClipAdv)">
        <rect
          x="0"
          y="0"
          width="180"
          height="135"
          fill={pattern === 'gradient' ? 'url(#kitGrad)' : primaryColor}
        />
        {pattern === 'stripes' && (
          <>
            <rect x="60" y="16" width="14" height="120" fill={secondaryColor} opacity="0.9" />
            <rect x="83" y="16" width="14" height="120" fill={secondaryColor} opacity="0.9" />
            <rect x="106" y="16" width="14" height="120" fill={secondaryColor} opacity="0.9" />
          </>
        )}
        {pattern === 'sash' && (
          <polygon points="36,120 132,16 150,28 54,132" fill={secondaryColor} opacity="0.92" />
        )}
        {pattern === 'hoops' && (
          <>
            <rect x="20" y="42" width="140" height="16" fill={secondaryColor} opacity="0.9" />
            <rect x="20" y="74" width="140" height="16" fill={secondaryColor} opacity="0.9" />
            <rect x="20" y="104" width="140" height="14" fill={secondaryColor} opacity="0.9" />
          </>
        )}
        {pattern === 'halves' && (
          <rect x="90" y="16" width="80" height="120" fill={secondaryColor} opacity="0.92" />
        )}
        {pattern === 'chevron' && (
          <polygon
            points="48,50 90,82 132,50 132,68 90,100 48,68"
            fill={secondaryColor}
            opacity="0.92"
          />
        )}
        {sleeveStyle === 'long' && (
          <>
            <rect x="14" y="102" width="22" height="10" fill={secondaryColor} />
            <rect x="144" y="102" width="22" height="10" fill={secondaryColor} />
          </>
        )}
      </g>
      <path d={jerseyPath} fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="2.5" />

      {/* Collar Variants */}
      {collarStyle === 'crew' && (
        <path d="M72 18 C78 29 102 29 108 18" fill="none" stroke={secondaryColor} strokeWidth="5" />
      )}
      {collarStyle === 'vneck' && (
        <path d="M71 18 L90 38 L109 18" fill="none" stroke={secondaryColor} strokeWidth="5" strokeLinejoin="round" />
      )}
      {collarStyle === 'polo' && (
        <>
          <polygon points="70,18 90,32 76,34" fill={secondaryColor} />
          <polygon points="110,18 90,32 104,34" fill={secondaryColor} />
          <rect x="88" y="30" width="4" height="15" rx="1" fill={secondaryColor} />
        </>
      )}
      {collarStyle === 'mandarin' && (
        <path
          d="M73 16 L107 16 L105 26 C99 30 81 30 75 26 Z"
          fill={secondaryColor}
          stroke="rgba(15,23,42,0.45)"
          strokeWidth="1"
        />
      )}
      {collarStyle === 'zip' && (
        <>
          <path d="M72 18 C78 28 102 28 108 18" fill="none" stroke={secondaryColor} strokeWidth="4.5" />
          <rect x="88.5" y="24" width="3" height="21" rx="1.5" fill={secondaryColor} />
          <circle cx="90" cy="44" r="2.2" fill="#F8FAFC" />
        </>
      )}

      {/* Sponsor / Front Number */}
      {sponsorText.trim() && (
        <text
          x="90"
          y="74"
          textAnchor="middle"
          fill="#FFFFFF"
          stroke="#0F172A"
          strokeWidth="2"
          paintOrder="stroke"
          fontSize="11"
          fontWeight="800"
          fontFamily="Barlow Condensed, sans-serif"
          letterSpacing="1"
        >
          {sponsorText.trim().slice(0, 12)}
        </text>
      )}
      <text
        x="90"
        y="108"
        textAnchor="middle"
        fill="#FFFFFF"
        stroke="#0F172A"
        strokeWidth="2.5"
        paintOrder="stroke"
        fontSize="26"
        fontWeight="900"
        fontFamily="Barlow Condensed, sans-serif"
      >
        10
      </text>

      {/* Shorts */}
      <path
        d="M52 132 L128 132 L136 184 L96 184 L90 156 L84 184 L44 184 Z"
        fill={shortsColor}
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="2.2"
      />

      {/* Socks + Style Variants */}
      <rect x="55" y="190" width="22" height="36" rx="4" fill={socksColor} stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />
      <rect x="103" y="190" width="22" height="36" rx="4" fill={socksColor} stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />
      <rect x="55" y="193" width="22" height="4.5" fill={secondaryColor} />
      <rect x="103" y="193" width="22" height="4.5" fill={secondaryColor} />
      {sockStyle === 'hoops' && (
        <>
          <rect x="55" y="204" width="22" height="3.5" fill={secondaryColor} />
          <rect x="55" y="214" width="22" height="3.5" fill={secondaryColor} />
          <rect x="103" y="204" width="22" height="3.5" fill={secondaryColor} />
          <rect x="103" y="214" width="22" height="3.5" fill={secondaryColor} />
        </>
      )}
      {sockStyle === 'stripe' && (
        <>
          <rect x="58" y="192" width="4" height="32" fill={secondaryColor} />
          <rect x="118" y="192" width="4" height="32" fill={secondaryColor} />
        </>
      )}
      {sockStyle === 'cuff' && (
        <>
          <rect x="55" y="200" width="22" height="3" fill="#FFFFFF" opacity="0.85" />
          <rect x="103" y="200" width="22" height="3" fill="#FFFFFF" opacity="0.85" />
        </>
      )}

      {/* Football Boots */}
      <path d="M51 228 L79 228 L82 240 L44 240 Z" fill={bootHex} stroke="#F8FAFC" strokeWidth="1.4" />
      <path d="M101 228 L129 228 L136 240 L98 240 Z" fill={bootHex} stroke="#F8FAFC" strokeWidth="1.4" />
    </svg>
  );
}

const STAGE_LABEL: Record<string, string> = {
  groups: 'دور المجموعات',
  qf: 'ربع النهائي',
  sf: 'نصف النهائي',
  final: 'المباراة النهائية',
  completed: 'تم تتويج البطل!',
};

export function CareerHubModal({
  career,
  initialTab = 'match',
  onUpdateCareer,
  onClose,
  onStartMatch,
  onStartChampionsMatch,
}: CareerHubModalProps) {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [contractNotice, setContractNotice] = useState<string | null>(null);
  const [negotiatingContract, setNegotiatingContract] = useState<ProContract | null>(null);
  const [offer, setOffer] = useState<ContractOffer>({
    transferFeeM: 80,
    weeklySalaryK: 300,
    contractYears: 4,
    signingBonusM: 4,
  });
  const [evaluation, setEvaluation] = useState<NegotiationEvaluation | null>(null);

  // Crest generator & upload state
  const [crestTargetId, setCrestTargetId] = useState<string>('home');
  const [crestMotif, setCrestMotif] = useState<string>(CREST_MOTIFS[0]);
  const [crestBusy, setCrestBusy] = useState(false);
  const [crestError, setCrestError] = useState<string | null>(null);
  const [crestSuccess, setCrestSuccess] = useState<string | null>(null);

  // Interactive Tactical Drag-and-Drop / Tap-to-Swap State
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);
  const [draggedSlotIdx, setDraggedSlotIdx] = useState<number | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const homeClub = getClubById(career.homeClubId);
  const homeDisplayName = getHomeDisplayName(career);
  const homeDisplayAbbr = getHomeDisplayAbbr(career);
  const homeLogoUrl = getClubLogoUrl(career, homeClub.id);
  const leagueClubs = CLUBS.filter((c) => c.leagueId === career.selectedLeagueId);
  const standings = career.standingsByLeague[career.selectedLeagueId] ?? [];
  const activeKitColor = career.customization.useCustomKit
    ? career.customization.primaryColor
    : homeClub.primaryColor;

  const activeHomeRoster = resolveActiveHomeRoster(homeClub.roster, career);
  const formationSlots = getFormationPositions(
    career.formation,
    'home',
    career.tacticalMentality,
  );

  const champions = career.champions;
  const nextUserClMatch = getNextUserChampionsMatch(champions);
  const ratingsMap = getClubRatingsMap();

  const resolveTeamName = (clubId: string) =>
    clubId === career.homeClubId ? homeDisplayName : getClubById(clubId).nameAr;

  const handleSwapSlots = (a: number, b: number) => {
    if (a === b) return;
    onUpdateCareer({
      ...career,
      lineupSlotOrder: swapLineupSlots(career.lineupSlotOrder, a, b),
    });
    setSelectedSlotIdx(null);
    setDraggedSlotIdx(null);
  };

  const handleSelectLeague = (leagueId: LeagueId) => {
    const clubs = CLUBS.filter((c) => c.leagueId === leagueId);
    setSelectedSlotIdx(null);
    onUpdateCareer({
      ...career,
      selectedLeagueId: leagueId,
      homeClubId: clubs[0]?.id ?? career.homeClubId,
      awayClubId: clubs[1]?.id ?? clubs[0]?.id ?? career.awayClubId,
      lineupSlotOrder: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    });
  };

  const handleSelectStadium = (stadiumId: StadiumId) => {
    onUpdateCareer({
      ...career,
      selectedStadiumId: stadiumId,
    });
  };

  const handleUploadDeviceLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCrestError(null);
    setCrestSuccess(null);

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('تعذر قراءة الملف من الذاكرة'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('صيغة الصورة غير مدعومة'));
          img.onload = () => {
            const size = 192;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('تعذر معالجة الصورة'));
              return;
            }
            ctx.clearRect(0, 0, size, size);
            const scale = Math.min(size / img.width, size / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
            resolve(canvas.toDataURL('image/png'));
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });

      onUpdateCareer({
        ...career,
        customization: {
          ...career.customization,
          customLogoDataUrl: dataUrl,
        },
      });
      setCrestSuccess('تم تحميل شعار فريقك من ذاكرة الجهاز وحفظه بنجاح!');
    } catch (err) {
      setCrestError(err instanceof Error ? err.message : 'تعذر تحميل الشعار');
    } finally {
      e.target.value = '';
    }
  };

  const handleGenerateAiCrest = async () => {
    setCrestBusy(true);
    setCrestError(null);
    setCrestSuccess(null);

    const isUserCustom = crestTargetId === 'home';
    const targetClub = isUserCustom ? homeClub : getClubById(crestTargetId);
    const clubName = isUserCustom ? homeDisplayName : targetClub.nameAr;
    const primaryColor = isUserCustom ? activeKitColor : targetClub.primaryColor;
    const secondaryColor = isUserCustom
      ? career.customization.secondaryColor
      : targetClub.secondaryColor;

    try {
      const resp = await fetch('/api/generate-crest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clubName,
          primaryColor,
          secondaryColor,
          motif: crestMotif,
        }),
      });
      const payload = (await resp.json()) as { dataUrl?: string; error?: string };
      if (!resp.ok || !payload.dataUrl) {
        throw new Error(payload.error || 'تعذر توليد الشعار عبر الذكاء الاصطناعي حالياً');
      }

      if (isUserCustom) {
        onUpdateCareer({
          ...career,
          customization: {
            ...career.customization,
            customLogoDataUrl: payload.dataUrl,
          },
        });
      } else {
        onUpdateCareer({
          ...career,
          customization: {
            ...career.customization,
            clubLogosById: {
              ...career.customization.clubLogosById,
              [targetClub.id]: payload.dataUrl,
            },
          },
        });
      }
      setCrestSuccess(`تم تصميم وتعيين شعار احترافي بالذكاء الاصطناعي لنادي ${clubName}!`);
    } catch (err) {
      setCrestError(err instanceof Error ? err.message : 'تعذر الاتصال بخدمة توليد الشعار');
    } finally {
      setCrestBusy(false);
    }
  };

  const openNegotiation = (contract: ProContract) => {
    setNegotiatingContract(contract);
    setOffer({
      transferFeeM: Math.round(contract.transferFeeM * 0.92),
      weeklySalaryK: Math.round(contract.weeklySalaryK * 0.95),
      contractYears: contract.contractYears,
      signingBonusM: 4,
    });
    setEvaluation(null);
  };

  const handleSubmitOffer = () => {
    if (!negotiatingContract) return;
    const evalResult = evaluateContractOffer(
      negotiatingContract,
      offer,
      career.budgetM,
      career.wageBudgetK,
    );
    setEvaluation(evalResult);

    if (evalResult.status === 'accepted') {
      const done = completeNegotiatedContract(career, negotiatingContract.id, offer);
      if (done.ok) {
        onUpdateCareer(done.nextCareer);
        setContractNotice(
          `تمت الصفقة بنجاح! انضم ${negotiatingContract.player.nameAr} بعقد لمدة ${offer.contractYears} سنوات.`,
        );
        setNegotiatingContract(null);
        setEvaluation(null);
      } else {
        setContractNotice(done.reason ?? 'تعذر إتمام التعاقد');
      }
    }
  };

  const handleAcceptCounter = () => {
    if (!negotiatingContract || !evaluation?.counterOffer) return;
    const finalOffer: ContractOffer = {
      ...offer,
      transferFeeM: evaluation.counterOffer.transferFeeM,
      weeklySalaryK: evaluation.counterOffer.weeklySalaryK,
    };
    const done = completeNegotiatedContract(career, negotiatingContract.id, finalOffer);
    if (done.ok) {
      onUpdateCareer(done.nextCareer);
      setContractNotice(
        `تم قبول العرض المضاد! انضم ${negotiatingContract.player.nameAr} رسمياً إلى ${homeDisplayName}.`,
      );
      setNegotiatingContract(null);
      setEvaluation(null);
    } else {
      setContractNotice(done.reason ?? 'الميزانية الحالية لا تكفي للعرض المضاد');
    }
  };

  const handleSellPlayer = (player: SquadPlayer) => {
    const res = sellSquadPlayer(career, player);
    if (res.ok) {
      onUpdateCareer(res.nextCareer);
      const val = getPlayerSaleValue(player);
      setContractNotice(
        `تم بيع ${player.nameAr} مقابل +€${val.feeM}M وتوفير €${val.wageK}K في سقف الرواتب.`,
      );
    } else {
      setContractNotice(res.reason ?? 'تعذر بيع اللاعب');
    }
  };

  const handleRebalance = (deltaM: number) => {
    const res = rebalanceClubBudget(career, deltaM);
    if (res.ok) {
      onUpdateCareer(res.nextCareer);
      setContractNotice('تمت إعادة موازنة ميزانية الانتقالات والرواتب بنجاح.');
    } else {
      setContractNotice('الرصيد المتاح لا يسمح بهذا التحويل.');
    }
  };

  const handleSelectFavorite = (player: SquadPlayer) => {
    onUpdateCareer({
      ...career,
      favoritePlayerId: player.id,
    });
  };

  const renderKnockoutRow = (match: ChampionsMatch, label: string) => {
    const hClub = getClubById(match.homeClubId);
    const aClub = getClubById(match.awayClubId);
    const hName = resolveTeamName(match.homeClubId);
    const aName = resolveTeamName(match.awayClubId);
    const includesUser =
      match.homeClubId === career.homeClubId || match.awayClubId === career.homeClubId;
    return (
      <div
        key={match.id}
        className={`p-3 rounded-lg border flex items-center justify-between gap-2 text-xs ${
          includesUser
            ? 'bg-emerald-500/10 border-emerald-400/50'
            : 'bg-slate-900/75 border-white/10'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <ClubLogoBadge
            club={hClub}
            logoUrl={getClubLogoUrl(career, hClub.id)}
            sizeClass="w-6 h-6"
          />
          <span className="font-bold text-white truncate">{hName}</span>
        </div>

        <div className="px-2.5 py-1 rounded bg-slate-800 font-broadcast font-black text-amber-400 tabular-nums shrink-0">
          {match.played ? `${match.homeGoals} - ${match.awayGoals}` : label}
        </div>

        <div className="flex items-center justify-end gap-2 min-w-0 flex-1 text-left">
          <span className="font-bold text-white truncate">{aName}</span>
          <ClubLogoBadge
            club={aClub}
            logoUrl={getClubLogoUrl(career, aClub.id)}
            sizeClass="w-6 h-6"
          />
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-black/75"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="مركز Star Football لإدارة النادي والملاعب ودوري الأبطال"
      data-testid="career-hub-modal"
    >
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-xl bg-[#0B1120] border border-white/15 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 border-b border-white/10 bg-[#080D1A]">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/IMG-20261213-WA0008_4aa40d37.jpg"
              alt="Star Football"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-cover border border-amber-400/80 shrink-0"
            />
            <div>
              <h2 className="text-base sm:text-xl font-black text-white">
                مركز Star Football · إدارة النادي والبطولات
              </h2>
              <p className="text-xs text-slate-400 tabular-nums">
                فريقك: <span className="text-white font-bold">{homeDisplayName}</span> · الميزانية:{' '}
                <span className="text-emerald-400 font-bold">€{career.budgetM}M</span> · سقف الرواتب:{' '}
                <span className="text-sky-400 font-bold">€{career.wageBudgetK}K</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-4 sm:px-5 py-2.5 bg-[#080D1A] border-b border-white/10 overflow-x-auto">
          {[
            { id: 'match', label: 'الفريق والملعب', icon: MapPin },
            { id: 'stadium', label: 'تخصيص الملعب', icon: Sun },
            { id: 'champions', label: 'دوري الأبطال', icon: Crown },
            { id: 'customizer', label: 'الاسم والشعار والطقم', icon: Palette },
            { id: 'leagues', label: 'ترتيب الدوريات', icon: Trophy },
            { id: 'contracts', label: 'سوق الانتقالات', icon: FileSignature },
            { id: 'favorite', label: 'اللاعب المفضل', icon: Star },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`hub-tab-${item.id}`}
                onClick={() => setTab(item.id as HubTab)}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {tab === 'match' && (
            <div className="space-y-6">
              {/* Stadium Selection (6 distinct 3D Stadiums) */}
              <div>
                <h3 className="text-sm font-bold text-slate-300 mb-3 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-400" />
                  <span>اختر ملعب المباراة ({STADIUMS.length} ملاعب ثلاثية الأبعاد)</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {STADIUMS.map((st) => {
                    const selected = career.selectedStadiumId === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        data-testid={`stadium-card-${st.id}`}
                        onClick={() => handleSelectStadium(st.id)}
                        className={`p-3 rounded-lg border text-right transition-colors cursor-pointer space-y-1 ${
                          selected
                            ? 'bg-slate-800 border-emerald-400 text-white'
                            : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold">{st.nameAr}</span>
                          {selected && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-amber-300 font-bold">
                          {st.cityAr} · {st.capacityAr}
                        </div>
                        <div className="text-[11px] text-slate-400">{st.atmosphereAr}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* League Picker */}
              <div>
                <h3 className="text-sm font-bold text-slate-300 mb-3">اختر الدوري</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {LEAGUES.map((lg) => (
                    <button
                      key={lg.id}
                      type="button"
                      onClick={() => handleSelectLeague(lg.id)}
                      className={`p-3 rounded-lg border text-right transition-colors cursor-pointer ${
                        career.selectedLeagueId === lg.id
                          ? 'bg-slate-800 border-emerald-400 text-white'
                          : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-sm font-bold">{lg.nameAr}</div>
                      <div className="text-xs text-slate-400">{lg.countryAr}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Home & Away Clubs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-300 mb-2">
                    فريقك (أصحاب الأرض)
                  </label>
                  <div className="space-y-2">
                    {leagueClubs.map((club) => {
                      const isSelected = career.homeClubId === club.id;
                      const displayName = isSelected ? homeDisplayName : club.nameAr;
                      const logo = getClubLogoUrl(career, club.id);
                      return (
                        <button
                          key={club.id}
                          type="button"
                          onClick={() =>
                            onUpdateCareer({
                              ...career,
                              homeClubId: club.id,
                              awayClubId:
                                career.awayClubId === club.id
                                  ? leagueClubs.find((c) => c.id !== club.id)?.id ?? club.id
                                  : career.awayClubId,
                            })
                          }
                          className={`w-full flex items-center justify-between p-3 rounded-lg border transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-slate-800 border-emerald-400'
                              : 'bg-slate-900/60 border-white/10 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <ClubLogoBadge
                              club={club}
                              logoUrl={logo}
                              primaryColor={isSelected ? activeKitColor : club.primaryColor}
                              abbrOverride={isSelected ? homeDisplayAbbr : club.abbr}
                              sizeClass="w-8 h-8"
                            />
                            <div className="text-right">
                              <div className="text-sm font-bold text-white">{displayName}</div>
                              <div className="text-xs text-slate-400 font-broadcast">
                                هجوم {club.att} · وسط {club.mid} · دفاع {club.def}
                              </div>
                            </div>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-emerald-400" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-300 mb-2">
                    الفريق المنافس
                  </label>
                  <div className="space-y-2">
                    {CLUBS.filter((c) => c.id !== career.homeClubId)
                      .slice(0, 6)
                      .map((club) => (
                        <button
                          key={club.id}
                          type="button"
                          onClick={() => onUpdateCareer({ ...career, awayClubId: club.id })}
                          className={`w-full flex items-center justify-between p-3 rounded-lg border transition-colors cursor-pointer ${
                            career.awayClubId === club.id
                              ? 'bg-slate-800 border-amber-400'
                              : 'bg-slate-900/60 border-white/10 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <ClubLogoBadge
                              club={club}
                              logoUrl={getClubLogoUrl(career, club.id)}
                              sizeClass="w-8 h-8"
                            />
                            <div className="text-right">
                              <div className="text-sm font-bold text-white">{club.nameAr}</div>
                              <div className="text-xs text-slate-400 font-broadcast">
                                هجوم {club.att} · وسط {club.mid} · دفاع {club.def}
                              </div>
                            </div>
                          </div>
                          {career.awayClubId === club.id && (
                            <Check className="w-4 h-4 text-amber-400" />
                          )}
                        </button>
                      ))}
                  </div>
                </div>
              </div>

              {/* Pre-Match General Settings: Difficulty & 90-Min Scaled Duration */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-white/10">
                <div className="space-y-2">
                  <div className="text-sm font-bold text-slate-300">إعدادات الصعوبة قبل البدء</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'easy', label: 'سهل', sub: 'ضغط متوازن للخصم' },
                        { id: 'hard', label: 'صعب', sub: 'ذكاء وتنافسية عالية' },
                      ] as { id: MatchDifficulty; label: string; sub: string }[]
                    ).map((opt) => {
                      const active = career.difficulty === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`hub-difficulty-${opt.id}`}
                          onClick={() => onUpdateCareer({ ...career, difficulty: opt.id })}
                          className={`p-2.5 rounded-lg border text-right cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-500/20 border-emerald-400 text-white'
                              : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div className="text-sm font-black">{opt.label}</div>
                          <div className="text-[11px] text-slate-400">{opt.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-sm font-bold text-slate-300">
                    مدة المباراة (مقسمة على ٩٠ دقيقة)
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {MATCH_DURATION_MINUTES_OPTIONS.map((mins) => {
                      const sec = mins * 60;
                      const active = career.matchDurationSec === sec;
                      return (
                        <button
                          key={mins}
                          type="button"
                          data-testid={`hub-duration-${mins}`}
                          onClick={() => onUpdateCareer({ ...career, matchDurationSec: sec })}
                          className={`py-2.5 rounded-lg font-broadcast font-extrabold text-xs border cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-slate-900 text-slate-200 border-white/10 hover:border-white/25'
                          }`}
                        >
                          {mins} د
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Interactive Drag-and-Drop / Tap-to-Swap Tactical Formation Board */}
              <div className="p-4 rounded-xl bg-slate-900/80 border border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                      <ArrowLeftRight className="w-4 h-4 text-emerald-400" />
                      <span>لوحة التشكيلة والخطط الفنية (سحب وإفلات أو نقر للتبديل)</span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      اسحب أي لاعب وأفلته فوق زميله لتبديل المراكز، أو انقر على لاعبين متتاليين للتبديل الفوري.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="reset-lineup-btn"
                    onClick={() => {
                      setSelectedSlotIdx(null);
                      onUpdateCareer({
                        ...career,
                        lineupSlotOrder: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
                      });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-200 border border-white/10 cursor-pointer"
                  >
                    إعادة ضبط التشكيلة
                  </button>
                </div>

                {/* Formation & Tactical Mentality Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex gap-2">
                    {(['4-3-3', '4-4-2', '3-5-2'] as FormationId[]).map((form) => (
                      <button
                        key={form}
                        type="button"
                        data-testid={`formation-${form}`}
                        onClick={() => onUpdateCareer({ ...career, formation: form })}
                        className={`flex-1 py-2 rounded-lg font-broadcast font-bold text-sm border cursor-pointer ${
                          career.formation === form
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                            : 'bg-slate-950 text-slate-200 border-white/10'
                        }`}
                      >
                        {form}
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    {(
                      [
                        { id: 'defensive', label: 'خطة دفاعية' },
                        { id: 'balanced', label: 'متوازن' },
                        { id: 'attacking', label: 'ضغط هجومي' },
                      ] as { id: TacticalMentality; label: string }[]
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        data-testid={`mentality-${m.id}`}
                        onClick={() => onUpdateCareer({ ...career, tacticalMentality: m.id })}
                        className={`flex-1 py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                          career.tacticalMentality === m.id
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-slate-950 text-slate-200 border-white/10'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Interactive 2D Pitch Canvas */}
                <div
                  className="relative w-full aspect-[16/10] sm:aspect-[18/10] rounded-xl overflow-hidden border-2 border-white/30 bg-[#174E26] shadow-inner select-none"
                  style={{ direction: 'ltr' }}
                  data-testid="tactical-formation-board"
                >
                  {/* Pitch Markings */}
                  <svg
                    viewBox="0 0 105 68"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    preserveAspectRatio="none"
                  >
                    <rect x="0" y="0" width="105" height="68" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.6" />
                    <line x1="52.5" y1="0" x2="52.5" y2="68" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
                    <circle cx="52.5" cy="34" r="9.15" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
                    <rect x="0" y="13.84" width="16.5" height="40.32" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
                    <rect x="0" y="24.84" width="5.5" height="18.32" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
                    <rect x="88.5" y="13.84" width="16.5" height="40.32" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.4" />
                  </svg>

                  {/* 11 Draggable / Swappable Player Tokens */}
                  {formationSlots.map((slot, idx) => {
                    const player = activeHomeRoster[idx];
                    if (!player) return null;
                    // Spread home formation cleanly across the tactical pitch width (GK left -> FWD right)
                    const leftPct = Math.max(7, Math.min(90, ((slot.x + 52.5) / 55) * 82 + 6));
                    const topPct = Math.max(11, Math.min(89, ((slot.z + 34) / 68) * 82 + 9));
                    const isSelected = selectedSlotIdx === idx;
                    const isDragging = draggedSlotIdx === idx;
                    const tokenColor = slot.role === 'GK' ? '#F59E0B' : activeKitColor;

                    return (
                      <div
                        key={`slot-${idx}`}
                        draggable
                        role="button"
                        tabIndex={0}
                        data-testid={`tactical-slot-${idx}`}
                        onDragStart={(e) => {
                          setDraggedSlotIdx(idx);
                          e.dataTransfer.setData('text/plain', String(idx));
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => setDraggedSlotIdx(null)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const raw = e.dataTransfer.getData('text/plain');
                          const fromIdx = draggedSlotIdx ?? (raw !== '' ? Number(raw) : -1);
                          if (fromIdx >= 0 && fromIdx < 11) {
                            handleSwapSlots(fromIdx, idx);
                          }
                        }}
                        onClick={() => {
                          if (selectedSlotIdx === null) {
                            setSelectedSlotIdx(idx);
                          } else if (selectedSlotIdx === idx) {
                            setSelectedSlotIdx(null);
                          } else {
                            handleSwapSlots(selectedSlotIdx, idx);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (selectedSlotIdx === null) setSelectedSlotIdx(idx);
                            else if (selectedSlotIdx === idx) setSelectedSlotIdx(null);
                            else handleSwapSlots(selectedSlotIdx, idx);
                          }
                        }}
                        style={{
                          left: `${leftPct}%`,
                          top: `${topPct}%`,
                        }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing transition-transform ${
                          isSelected
                            ? 'scale-115 z-20'
                            : isDragging
                              ? 'opacity-50 scale-95 z-10'
                              : 'hover:scale-105 z-10'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-broadcast font-black text-xs sm:text-sm text-white shadow-lg border-2 ${
                            isSelected
                              ? 'border-amber-300 ring-2 ring-amber-400'
                              : 'border-white/85'
                          }`}
                          style={{ backgroundColor: tokenColor }}
                        >
                          {player.number}
                        </div>
                        <div
                          className="mt-0.5 px-1.5 py-0.5 rounded bg-[#080D1A]/92 border border-white/15 text-[9px] sm:text-[10px] font-bold text-white whitespace-nowrap shadow"
                          dir="rtl"
                        >
                          {player.nameAr.split(' ').slice(-1)[0]} · {slot.role}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'champions' && (
            <div className="space-y-5" data-testid="champions-panel">
              {/* Champions League Banner & Controls */}
              <div className="p-4 rounded-xl bg-gradient-to-l from-[#0F172A] via-[#131E3A] to-[#0F172A] border border-amber-400/35 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                    <Crown className="w-6 h-6 text-amber-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base sm:text-lg font-black text-white">
                        دوري أبطال النخبة · Star Champions
                      </h3>
                      <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[11px] font-bold">
                        {STAGE_LABEL[champions.stage]}
                        {champions.stage === 'groups'
                          ? ` · الجولة ${champions.groupMatchday}/3`
                          : ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      ١٦ نادياً في ٤ مجموعات، يتأهل أول وثاني كل مجموعة إلى ربع النهائي حتى التتويج بالكأس.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {nextUserClMatch && (
                    <button
                      type="button"
                      data-testid="play-champions-match-btn"
                      onClick={() => onStartChampionsMatch(nextUserClMatch)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm cursor-pointer shadow"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>
                        العب ضد{' '}
                        {resolveTeamName(
                          nextUserClMatch.homeClubId === career.homeClubId
                            ? nextUserClMatch.awayClubId
                            : nextUserClMatch.homeClubId,
                        )}
                      </span>
                    </button>
                  )}

                  {champions.stage !== 'completed' && (
                    <button
                      type="button"
                      data-testid="sim-champions-round-btn"
                      onClick={() =>
                        onUpdateCareer({
                          ...career,
                          champions: simulateCurrentChampionsRound(champions, ratingsMap),
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 font-bold text-xs cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>محاكاة الجولة الحالية</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="reset-champions-btn"
                    onClick={() =>
                      onUpdateCareer({
                        ...career,
                        champions: createChampionsTournament(
                          career.homeClubId,
                          CLUBS.map((c) => c.id),
                        ),
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 font-bold text-xs cursor-pointer"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>بطولة جديدة</span>
                  </button>
                </div>
              </div>

              {champions.championClubId && (
                <div className="p-4 rounded-xl bg-amber-400/15 border border-amber-400/60 flex items-center justify-center gap-3 text-center">
                  <Trophy className="w-7 h-7 text-amber-400" />
                  <div className="text-base sm:text-lg font-black text-amber-200">
                    بطل دوري أبطال Star Football: {resolveTeamName(champions.championClubId)}!
                  </div>
                </div>
              )}

              {/* Knockout Bracket Section */}
              {(champions.qfMatches.length > 0 ||
                champions.sfMatches.length > 0 ||
                champions.finalMatch) && (
                <div className="space-y-3">
                  <h4 className="text-sm font-extrabold text-amber-300">
                    الأدوار الإقصائية (Quarter / Semi / Final)
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-400">ربع النهائي</div>
                      {champions.qfMatches.map((m) => renderKnockoutRow(m, 'QF'))}
                    </div>
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-400">نصف النهائي</div>
                      {champions.sfMatches.length > 0 ? (
                        champions.sfMatches.map((m) => renderKnockoutRow(m, 'SF'))
                      ) : (
                        <div className="p-3 rounded-lg bg-slate-900/40 border border-white/5 text-xs text-slate-500">
                          يتحدد بعد انتهاء ربع النهائي
                        </div>
                      )}
                    </div>
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-amber-400">النهائي الكبير</div>
                      {champions.finalMatch ? (
                        renderKnockoutRow(champions.finalMatch, 'FINAL')
                      ) : (
                        <div className="p-3 rounded-lg bg-slate-900/40 border border-white/5 text-xs text-slate-500">
                          يتحدد بعد نصف النهائي
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 4 Group Tables */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-extrabold text-slate-200">
                  ترتيب المجموعات الأربع (يتأهل الأول والثاني)
                </h4>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {champions.groups.map((grp) => (
                    <div
                      key={grp.id}
                      className="rounded-xl bg-slate-900/75 border border-white/10 overflow-hidden"
                    >
                      <div className="px-3.5 py-2 bg-slate-900 border-b border-white/10 flex items-center justify-between">
                        <span className="text-xs font-black text-amber-400">{grp.nameAr}</span>
                        <span className="text-[11px] text-slate-400">المتأهلان باللون الأخضر</span>
                      </div>
                      <table className="w-full text-right text-xs tabular-nums">
                        <thead className="text-slate-400 bg-slate-950/50">
                          <tr>
                            <th className="py-2 px-2.5">#</th>
                            <th className="py-2 px-2.5">النادي</th>
                            <th className="py-2 px-2">لعب</th>
                            <th className="py-2 px-2">ف</th>
                            <th className="py-2 px-2">ت</th>
                            <th className="py-2 px-2">خ</th>
                            <th className="py-2 px-2.5">نقاط</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {grp.rows.map((row, idx) => {
                            const club = getClubById(row.clubId);
                            const isUser = row.clubId === career.homeClubId;
                            const qualifies = idx < 2;
                            return (
                              <tr
                                key={row.clubId}
                                className={
                                  isUser
                                    ? 'bg-emerald-500/15 text-white font-bold'
                                    : qualifies
                                      ? 'bg-emerald-500/5 text-slate-100'
                                      : 'text-slate-300'
                                }
                              >
                                <td className="py-2 px-2.5 font-broadcast">{idx + 1}</td>
                                <td className="py-2 px-2.5">
                                  <div className="flex items-center gap-2">
                                    <ClubLogoBadge
                                      club={club}
                                      logoUrl={getClubLogoUrl(career, club.id)}
                                      sizeClass="w-5 h-5"
                                    />
                                    <span className="truncate">{resolveTeamName(row.clubId)}</span>
                                  </div>
                                </td>
                                <td className="py-2 px-2 font-broadcast">{row.played}</td>
                                <td className="py-2 px-2 font-broadcast">{row.won}</td>
                                <td className="py-2 px-2 font-broadcast">{row.drawn}</td>
                                <td className="py-2 px-2 font-broadcast">{row.lost}</td>
                                <td className="py-2 px-2.5 font-broadcast font-black text-amber-400">
                                  {row.points}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'customizer' && (
            <div className="space-y-6">
              {/* Custom Team Name, Device Logo Upload & AI Crest Generator */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Team Identity + Device Upload */}
                <div className="lg:col-span-6 p-4 rounded-xl bg-slate-900/80 border border-white/10 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                      <Shield className="w-4 h-4 text-emerald-400" />
                      <span>اسم فريقك وشعاره من ذاكرة الجهاز</span>
                    </h3>
                    <ClubLogoBadge
                      club={homeClub}
                      logoUrl={homeLogoUrl}
                      primaryColor={activeKitColor}
                      abbrOverride={homeDisplayAbbr}
                      sizeClass="w-12 h-12"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <label className="col-span-2 block space-y-1">
                      <span className="text-xs font-bold text-slate-300">اسم الفريق المخصص</span>
                      <input
                        type="text"
                        maxLength={24}
                        data-testid="custom-team-name-input"
                        placeholder={homeClub.nameAr}
                        value={career.customization.customTeamName}
                        onChange={(e) =>
                          onUpdateCareer({
                            ...career,
                            customization: {
                              ...career.customization,
                              customTeamName: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-sm font-bold text-white focus:outline-none focus:border-emerald-400"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-bold text-slate-300">الاختصار</span>
                      <input
                        type="text"
                        maxLength={3}
                        data-testid="custom-team-abbr-input"
                        placeholder={homeClub.abbr}
                        value={career.customization.customTeamAbbr}
                        onChange={(e) =>
                          onUpdateCareer({
                            ...career,
                            customization: {
                              ...career.customization,
                              customTeamAbbr: e.target.value.toUpperCase(),
                            },
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-sm font-broadcast font-bold text-amber-400 uppercase focus:outline-none focus:border-emerald-400"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs cursor-pointer">
                      <ImagePlus className="w-4 h-4" />
                      <span>اختر شعاراً من ذاكرة التخزين</span>
                      <input
                        type="file"
                        accept="image/*"
                        data-testid="upload-logo-input"
                        onChange={handleUploadDeviceLogo}
                        className="hidden"
                      />
                    </label>

                    {career.customization.customLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCareer({
                            ...career,
                            customization: {
                              ...career.customization,
                              customLogoDataUrl: null,
                            },
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-rose-500/20 border border-white/15 text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                        <span>إزالة الشعار</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* AI Club Crest Studio */}
                <div className="lg:col-span-6 p-4 rounded-xl bg-slate-900/80 border border-amber-400/25 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <span>مصمم شعارات الأندية بالذكاء الاصطناعي</span>
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-xs font-bold text-slate-300">النادي المستهدف</span>
                      <select
                        value={crestTargetId}
                        onChange={(e) => setCrestTargetId(e.target.value)}
                        data-testid="crest-target-select"
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-bold text-white"
                      >
                        <option value="home">فريقي: {homeDisplayName}</option>
                        {CLUBS.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nameAr}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs font-bold text-slate-300">الرمز والشكل</span>
                      <select
                        value={crestMotif}
                        onChange={(e) => setCrestMotif(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-bold text-white"
                      >
                        {CREST_MOTIFS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <button
                    type="button"
                    data-testid="generate-ai-crest-btn"
                    disabled={crestBusy}
                    onClick={handleGenerateAiCrest}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-black text-xs sm:text-sm cursor-pointer"
                  >
                    {crestBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جارٍ تصميم الشعار بالذكاء الاصطناعي...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>توليد شعار احترافي بالذكاء الاصطناعي</span>
                      </>
                    )}
                  </button>

                  {crestSuccess && (
                    <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-bold">
                      {crestSuccess}
                    </div>
                  )}
                  {crestError && (
                    <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-400/40 text-rose-200 text-xs font-bold">
                      {crestError}
                    </div>
                  )}
                </div>
              </div>

              {/* Kit Preview + Colors + Grass Patterns */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                <div className="md:col-span-5 md:sticky md:top-2 p-4 rounded-xl bg-slate-900/80 border border-white/10 flex flex-col items-center justify-start gap-3">
                  <div className="w-full flex items-center justify-between">
                    <span className="text-sm font-bold text-white">معاينة الطقم الثلاثي الأبعاد</span>
                    <button
                      type="button"
                      data-testid="toggle-custom-kit"
                      onClick={() =>
                        onUpdateCareer({
                          ...career,
                          customization: {
                            ...career.customization,
                            useCustomKit: !career.customization.useCustomKit,
                          },
                        })
                      }
                      className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                        career.customization.useCustomKit
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 border border-white/15'
                      }`}
                    >
                      {career.customization.useCustomKit ? 'مُفعّل بالمباراة' : 'تفعيل الطقم المخصص'}
                    </button>
                  </div>

                  <KitPreviewSvg
                    primaryColor={career.customization.primaryColor}
                    secondaryColor={career.customization.secondaryColor}
                    shortsColor={career.customization.shortsColor}
                    socksColor={career.customization.socksColor}
                    sockStyle={career.customization.sockStyle}
                    pattern={career.customization.jerseyPattern}
                    collarStyle={career.customization.collarStyle}
                    sleeveStyle={career.customization.sleeveStyle}
                    bootColor={career.customization.bootColor}
                    sponsorText={career.customization.sponsorText}
                  />

                  <p className="text-[11px] text-slate-400 text-center">
                    تنعكس ألوان القميص والشورت والجوارب والأكمام والياقة والحذاء ونمط العشب مباشرة داخل الملعب ثلاثي الأبعاد.
                  </p>
                </div>

                <div className="md:col-span-7 space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                      <span>اللون الأساسي للقميص</span>
                      <input
                        type="color"
                        value={career.customization.primaryColor}
                        onChange={(e) =>
                          onUpdateCareer({
                            ...career,
                            customization: {
                              ...career.customization,
                              useCustomKit: true,
                              primaryColor: e.target.value,
                            },
                          })
                        }
                        aria-label="اللون الأساسي للقميص"
                        className="w-8 h-6 rounded bg-transparent cursor-pointer"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {COLOR_PRESETS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            onUpdateCareer({
                              ...career,
                              customization: {
                                ...career.customization,
                                useCustomKit: true,
                                primaryColor: c,
                              },
                            })
                          }
                          aria-label={`لون ${c}`}
                          className={`w-8 h-8 rounded-md border-2 cursor-pointer ${
                            career.customization.primaryColor === c
                              ? 'border-amber-400 scale-105'
                              : 'border-white/20'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Secondary, Shorts, Socks & GK Kit Colors */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <label className="flex items-center justify-between p-2 rounded-lg bg-slate-900/70 border border-white/10 text-xs font-bold text-slate-300">
                      <span>الزخرفة</span>
                      <input
                        type="color"
                        value={career.customization.secondaryColor}
                        onChange={(e) =>
                          onUpdateCareer({
                            ...career,
                            customization: {
                              ...career.customization,
                              useCustomKit: true,
                              secondaryColor: e.target.value,
                            },
                          })
                        }
                        className="w-7 h-6 rounded bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between p-2 rounded-lg bg-slate-900/70 border border-white/10 text-xs font-bold text-slate-300">
                      <span>الشورت</span>
                      <input
                        type="color"
                        value={career.customization.shortsColor}
                        onChange={(e) =>
                          onUpdateCareer({
                            ...career,
                            customization: {
                              ...career.customization,
                              useCustomKit: true,
                              shortsColor: e.target.value,
                            },
                          })
                        }
                        className="w-7 h-6 rounded bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between p-2 rounded-lg bg-slate-900/70 border border-white/10 text-xs font-bold text-slate-300">
                      <span>الجوارب</span>
                      <input
                        type="color"
                        value={career.customization.socksColor}
                        onChange={(e) =>
                          onUpdateCareer({
                            ...career,
                            customization: {
                              ...career.customization,
                              useCustomKit: true,
                              socksColor: e.target.value,
                            },
                          })
                        }
                        className="w-7 h-6 rounded bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between p-2 rounded-lg bg-slate-900/70 border border-white/10 text-xs font-bold text-slate-300">
                      <span>طقم الحارس</span>
                      <input
                        type="color"
                        value={career.customization.gkKitColor}
                        onChange={(e) =>
                          onUpdateCareer({
                            ...career,
                            customization: {
                              ...career.customization,
                              useCustomKit: true,
                              gkKitColor: e.target.value,
                            },
                          })
                        }
                        className="w-7 h-6 rounded bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Jersey Pattern (7 options) */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-300">تصميم القميص (٧ أنماط)</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {JERSEY_PATTERNS.map((jp) => (
                        <button
                          key={jp.id}
                          type="button"
                          data-testid={`jersey-pattern-${jp.id}`}
                          onClick={() =>
                            onUpdateCareer({
                              ...career,
                              customization: {
                                ...career.customization,
                                useCustomKit: true,
                                jerseyPattern: jp.id,
                              },
                            })
                          }
                          className={`py-2 px-2 rounded-lg border text-xs font-bold cursor-pointer ${
                            career.customization.jerseyPattern === jp.id
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-slate-900 text-slate-200 border-white/10 hover:border-white/25'
                          }`}
                        >
                          {jp.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Collar Style (5 options) & Sleeve Length */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-7 space-y-1.5">
                      <div className="text-xs font-bold text-slate-300">شكل الياقة (٥ خيارات)</div>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                        {COLLAR_STYLES.map((cs) => (
                          <button
                            key={cs.id}
                            type="button"
                            data-testid={`collar-style-${cs.id}`}
                            onClick={() =>
                              onUpdateCareer({
                                ...career,
                                customization: {
                                  ...career.customization,
                                  useCustomKit: true,
                                  collarStyle: cs.id,
                                },
                              })
                            }
                            className={`py-1.5 px-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              career.customization.collarStyle === cs.id
                                ? 'bg-amber-400 text-slate-950 border-amber-300'
                                : 'bg-slate-900 text-slate-200 border-white/10'
                            }`}
                          >
                            {cs.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="sm:col-span-5 space-y-1.5">
                      <div className="text-xs font-bold text-slate-300">طول الأكمام</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {SLEEVE_STYLES.map((ss) => (
                          <button
                            key={ss.id}
                            type="button"
                            data-testid={`sleeve-style-${ss.id}`}
                            onClick={() =>
                              onUpdateCareer({
                                ...career,
                                customization: {
                                  ...career.customization,
                                  useCustomKit: true,
                                  sleeveStyle: ss.id,
                                },
                              })
                            }
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              career.customization.sleeveStyle === ss.id
                                ? 'bg-amber-400 text-slate-950 border-amber-300'
                                : 'bg-slate-900 text-slate-200 border-white/10'
                            }`}
                          >
                            {ss.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Sock Pattern Style */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-slate-300">تصميم الجوارب</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {SOCK_STYLES.map((ss) => (
                        <button
                          key={ss.id}
                          type="button"
                          data-testid={`sock-style-${ss.id}`}
                          onClick={() =>
                            onUpdateCareer({
                              ...career,
                              customization: {
                                ...career.customization,
                                useCustomKit: true,
                                sockStyle: ss.id,
                              },
                            })
                          }
                          className={`py-1.5 px-2 rounded-lg border text-xs font-bold cursor-pointer ${
                            career.customization.sockStyle === ss.id
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-slate-900 text-slate-200 border-white/10'
                          }`}
                        >
                          {ss.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Football Boots & Sponsor Text */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-7 space-y-1.5">
                      <div className="text-xs font-bold text-slate-300">لون حذاء اللاعبين</div>
                      <div className="flex flex-wrap gap-2">
                        {BOOT_COLORS.map((bc) => (
                          <button
                            key={bc.id}
                            type="button"
                            data-testid={`boot-color-${bc.id}`}
                            onClick={() =>
                              onUpdateCareer({
                                ...career,
                                customization: {
                                  ...career.customization,
                                  useCustomKit: true,
                                  bootColor: bc.id,
                                },
                              })
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              career.customization.bootColor === bc.id
                                ? 'bg-emerald-500/20 border-emerald-400 text-white'
                                : 'bg-slate-900 border-white/10 text-slate-300'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full border border-white/40"
                              style={{ backgroundColor: bc.hex }}
                            />
                            <span>{bc.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="sm:col-span-5 block space-y-1">
                      <span className="text-xs font-bold text-slate-300">اسم الراعي على الصدر</span>
                      <input
                        type="text"
                        maxLength={12}
                        data-testid="sponsor-text-input"
                        placeholder="STAR 27"
                        value={career.customization.sponsorText}
                        onChange={(e) =>
                          onUpdateCareer({
                            ...career,
                            customization: {
                              ...career.customization,
                              useCustomKit: true,
                              sponsorText: e.target.value.toUpperCase(),
                            },
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-xs font-broadcast font-bold text-amber-300 uppercase focus:outline-none focus:border-emerald-400"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs text-slate-300">
                    <span>لتغيير قص العشب ولون الشباك والطقس والإضاءة:</span>
                    <button
                      type="button"
                      onClick={() => setTab('stadium')}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-emerald-400/40 text-emerald-300 font-bold cursor-pointer"
                    >
                      تخصيص الملعب والطقس
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'stadium' && (() => {
            const activeWeather =
              WEATHER_OPTIONS.find((w) => w.id === career.customization.weather) ?? WEATHER_OPTIONS[0];
            const netSpec = GOAL_NET_COLOR_HEX[career.customization.netColor] ?? GOAL_NET_COLOR_HEX.white;
            const currentStadium =
              STADIUMS.find((s) => s.id === career.selectedStadiumId) ?? STADIUMS[0];
            return (
              <div className="space-y-6" data-testid="stadium-customizer-panel">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Live Stadium & Pitch Preview */}
                  <div className="lg:col-span-5 p-4 rounded-xl bg-slate-900/85 border border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black text-white">معاينة أجواء الملعب</span>
                      <span className="text-[11px] font-bold text-amber-300">{currentStadium.nameAr}</span>
                    </div>

                    <div
                      className="relative w-full aspect-[16/10] rounded-lg overflow-hidden border border-white/20"
                      style={{
                        background: `linear-gradient(180deg, ${activeWeather.skyTop} 0%, ${activeWeather.skyBottom} 45%, #14532D 46%, #166534 100%)`,
                      }}
                    >
                      <svg viewBox="0 0 320 200" className="w-full h-full">
                        {/* Sky Backdrop */}
                        <rect x="0" y="0" width="320" height="92" fill="url(#stadSky)" opacity="0.25" />
                        <defs>
                          <linearGradient id="stadSky" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={activeWeather.skyTop} />
                            <stop offset="100%" stopColor={activeWeather.skyBottom} />
                          </linearGradient>
                          <pattern id="netGrid" width="6" height="6" patternUnits="userSpaceOnUse">
                            <path d="M 6 0 L 0 0 0 6" fill="none" stroke={netSpec.css} strokeWidth="0.9" />
                          </pattern>
                        </defs>
                        {/* Floodlights */}
                        <circle cx="48" cy="24" r="6" fill="#FEF08A" opacity={career.customization.weather === 'bright_day' ? 0.35 : 0.92} />
                        <circle cx="272" cy="24" r="6" fill="#FEF08A" opacity={career.customization.weather === 'bright_day' ? 0.35 : 0.92} />
                        {/* Grandstand silhouette */}
                        <path d="M0 92 L24 58 L296 58 L320 92 Z" fill="#0F172A" opacity="0.72" />
                        {/* Turf Base */}
                        <rect x="0" y="92" width="320" height="108" fill="#166534" />
                        {/* Grass Pattern Preview */}
                        {career.customization.grassPattern === 'stripes' &&
                          Array.from({ length: 8 }).map((_, idx) => (
                            <rect
                              key={idx}
                              x={idx * 40}
                              y="92"
                              width="20"
                              height="108"
                              fill="#22C55E"
                              opacity="0.22"
                            />
                          ))}
                        {career.customization.grassPattern === 'checker' &&
                          Array.from({ length: 8 }).map((_, rIdx) =>
                            Array.from({ length: 4 }).map((__, cIdx) =>
                              (rIdx + cIdx) % 2 === 0 ? (
                                <rect
                                  key={`${rIdx}-${cIdx}`}
                                  x={rIdx * 40}
                                  y={92 + cIdx * 27}
                                  width="40"
                                  height="27"
                                  fill="#22C55E"
                                  opacity="0.24"
                                />
                              ) : null,
                            ),
                          )}
                        {career.customization.grassPattern === 'diagonal' &&
                          Array.from({ length: 10 }).map((_, idx) => (
                            <polygon
                              key={idx}
                              points={`${idx * 40 - 40},200 ${idx * 40 - 20},200 ${idx * 40 + 40},92 ${idx * 40 + 20},92`}
                              fill="#22C55E"
                              opacity="0.22"
                            />
                          ))}
                        {career.customization.grassPattern === 'rings' && (
                          <>
                            <circle cx="160" cy="148" r="24" fill="none" stroke="#22C55E" strokeWidth="10" opacity="0.22" />
                            <circle cx="160" cy="148" r="48" fill="none" stroke="#22C55E" strokeWidth="10" opacity="0.18" />
                          </>
                        )}
                        {/* Pitch Lines */}
                        <rect x="20" y="102" width="280" height="88" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="2" />
                        <line x1="160" y1="102" x2="160" y2="190" stroke="rgba(255,255,255,0.7)" strokeWidth="1.8" />
                        <circle cx="160" cy="146" r="18" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="1.8" />
                        {/* Goal Frame & Net Color */}
                        <rect x="116" y="76" width="88" height="28" fill="url(#netGrid)" opacity="0.88" />
                        <polyline points="116,104 116,76 204,76 204,104" fill="none" stroke="#F8FAFC" strokeWidth="3.2" />
                        {/* Rain / Fog Atmosphere */}
                        {career.customization.weather === 'rain' &&
                          Array.from({ length: 18 }).map((_, idx) => (
                            <line
                              key={idx}
                              x1={15 + idx * 17}
                              y1={(idx * 23) % 80}
                              x2={8 + idx * 17}
                              y2={((idx * 23) % 80) + 26}
                              stroke="#BAE6FD"
                              strokeWidth="1.3"
                              opacity="0.65"
                            />
                          ))}
                        {career.customization.weather === 'overcast_fog' && (
                          <rect x="0" y="0" width="320" height="200" fill="#CBD5E1" opacity="0.22" />
                        )}
                      </svg>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                      <div className="p-2 rounded-lg bg-slate-950 border border-white/10">
                        <div className="text-slate-400">العشب</div>
                        <div className="font-bold text-emerald-300">
                          {GRASS_PATTERNS.find((g) => g.id === career.customization.grassPattern)?.label}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-950 border border-white/10">
                        <div className="text-slate-400">الشباك</div>
                        <div className="font-bold text-white flex items-center justify-center gap-1">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/50"
                            style={{ backgroundColor: netSpec.css }}
                          />
                          <span>{netSpec.label}</span>
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-950 border border-white/10">
                        <div className="text-slate-400">الطقس</div>
                        <div className="font-bold text-amber-300 truncate">{activeWeather.label}</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onStartMatch();
                      }}
                      className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>دخول الملعب بهذه الإعدادات</span>
                    </button>
                  </div>

                  {/* Stadium Customization Controls */}
                  <div className="lg:col-span-7 space-y-5">
                    {/* Weather & Lighting */}
                    <div className="space-y-2.5">
                      <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-2">
                        <Sun className="w-4 h-4 text-amber-400" />
                        <span>حالة الطقس والإضاءة</span>
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {WEATHER_OPTIONS.map((w) => {
                          const Icon = w.icon;
                          const active = career.customization.weather === w.id;
                          return (
                            <button
                              key={w.id}
                              type="button"
                              data-testid={`weather-${w.id}`}
                              onClick={() =>
                                onUpdateCareer({
                                  ...career,
                                  customization: {
                                    ...career.customization,
                                    weather: w.id,
                                  },
                                })
                              }
                              className={`p-3 rounded-lg border text-right transition-colors cursor-pointer flex items-start gap-2.5 ${
                                active
                                  ? 'bg-slate-800 border-amber-400 text-white'
                                  : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25'
                              }`}
                            >
                              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${active ? 'text-amber-300' : 'text-slate-400'}`} />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-extrabold flex items-center justify-between">
                                  <span>{w.label}</span>
                                  {active && <Check className="w-3.5 h-3.5 text-amber-300" />}
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5">{w.desc}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Goal Net Color */}
                    <div className="space-y-2.5">
                      <h3 className="text-xs sm:text-sm font-black text-white">لون شباك المرمى</h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {(Object.entries(GOAL_NET_COLOR_HEX) as [GoalNetColorId, { css: string; label: string }][]).map(
                          ([id, info]) => {
                            const active = career.customization.netColor === id;
                            return (
                              <button
                                key={id}
                                type="button"
                                data-testid={`net-color-${id}`}
                                onClick={() =>
                                  onUpdateCareer({
                                    ...career,
                                    customization: {
                                      ...career.customization,
                                      netColor: id,
                                    },
                                  })
                                }
                                className={`flex items-center justify-between px-3 py-2.5 rounded-lg border text-xs font-bold cursor-pointer ${
                                  active
                                    ? 'bg-slate-800 border-emerald-400 text-white'
                                    : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25'
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <span
                                    className="w-4 h-4 rounded-sm border border-white/40 shrink-0"
                                    style={{ backgroundColor: info.css }}
                                  />
                                  <span>{info.label}</span>
                                </span>
                                {active && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>

                    {/* Pitch Grass Pattern */}
                    <div className="space-y-2.5">
                      <h3 className="text-xs sm:text-sm font-black text-white">نمط قص عشب الملعب</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {GRASS_PATTERNS.map((gp) => {
                          const active = career.customization.grassPattern === gp.id;
                          return (
                            <button
                              key={gp.id}
                              type="button"
                              data-testid={`grass-pattern-${gp.id}`}
                              onClick={() =>
                                onUpdateCareer({
                                  ...career,
                                  customization: {
                                    ...career.customization,
                                    grassPattern: gp.id,
                                  },
                                })
                              }
                              className={`p-3 rounded-lg border text-right transition-colors cursor-pointer ${
                                active
                                  ? 'bg-slate-800 border-emerald-400 text-white'
                                  : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs sm:text-sm font-bold">{gp.label}</span>
                                {active && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                              </div>
                              <div className="text-[11px] text-slate-400">{gp.desc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {tab === 'leagues' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {LEAGUES.map((lg) => (
                  <button
                    key={lg.id}
                    type="button"
                    onClick={() => handleSelectLeague(lg.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      career.selectedLeagueId === lg.id
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {lg.nameAr}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto rounded-lg border border-white/10">
                <table className="w-full text-right text-sm tabular-nums">
                  <thead className="bg-slate-900 text-slate-400 text-xs">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">الفريق</th>
                      <th className="py-2.5 px-3">لعب</th>
                      <th className="py-2.5 px-3">فوز</th>
                      <th className="py-2.5 px-3">تعادل</th>
                      <th className="py-2.5 px-3">خسارة</th>
                      <th className="py-2.5 px-3">له/عليه</th>
                      <th className="py-2.5 px-3">النقاط</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {standings.map((row, index) => {
                      const club = getClubById(row.clubId);
                      const isHome = club.id === career.homeClubId;
                      return (
                        <tr
                          key={row.clubId}
                          className={
                            isHome ? 'bg-emerald-500/10 text-white font-bold' : 'text-slate-200'
                          }
                        >
                          <td className="py-2.5 px-3 font-broadcast">{index + 1}</td>
                          <td className="py-2.5 px-3 flex items-center gap-2">
                            <ClubLogoBadge
                              club={club}
                              logoUrl={getClubLogoUrl(career, club.id)}
                              sizeClass="w-6 h-6"
                            />
                            <span>{isHome ? homeDisplayName : club.nameAr}</span>
                          </td>
                          <td className="py-2.5 px-3 font-broadcast">{row.played}</td>
                          <td className="py-2.5 px-3 font-broadcast">{row.won}</td>
                          <td className="py-2.5 px-3 font-broadcast">{row.drawn}</td>
                          <td className="py-2.5 px-3 font-broadcast">{row.lost}</td>
                          <td className="py-2.5 px-3 font-broadcast">
                            {row.gf}:{row.ga}
                          </td>
                          <td className="py-2.5 px-3 font-broadcast text-amber-400 font-bold">
                            {row.points}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'contracts' && (
            <div className="space-y-5">
              <div className="p-4 rounded-lg bg-slate-900/90 border border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-5 tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-400">ميزانية الانتقالات</div>
                    <div className="font-broadcast font-black text-xl text-emerald-400">
                      €{career.budgetM}M
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">سقف الرواتب الأسبوعي</div>
                    <div className="font-broadcast font-black text-xl text-sky-400">
                      €{career.wageBudgetK}K
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRebalance(10)}
                    disabled={career.wageBudgetK < 200}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/5 hover:bg-white/15 disabled:opacity-40 text-xs font-bold text-slate-200 border border-white/10 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-400" />
                    <span>+€10M انتقالات ⇄ -€200K رواتب</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRebalance(-10)}
                    disabled={career.budgetM < 10}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/5 hover:bg-white/15 disabled:opacity-40 text-xs font-bold text-slate-200 border border-white/10 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
                    <span>-€10M انتقالات ⇄ +€200K رواتب</span>
                  </button>
                </div>
              </div>

              {contractNotice && (
                <div className="px-4 py-2.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-bold">
                  {contractNotice}
                </div>
              )}

              {negotiatingContract && (
                <div
                  className="p-4 rounded-xl bg-[#0F172A] border border-amber-400/50 space-y-4"
                  data-testid="negotiation-panel"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-black text-white">
                        غرفة التفاوض: {negotiatingContract.player.nameAr}
                      </h3>
                      <p className="text-xs text-slate-400 tabular-nums">
                        النادي الحالي: {negotiatingContract.fromClubAr} · القيمة المطلوبة: €
                        {negotiatingContract.transferFeeM}M · الراتب: €
                        {negotiatingContract.weeklySalaryK}K
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNegotiatingContract(null);
                        setEvaluation(null);
                      }}
                      className="text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                    >
                      إلغاء التفاوض
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 tabular-nums">
                    <label className="block space-y-1">
                      <div className="flex justify-between text-xs font-bold text-slate-300">
                        <span>رسوم الانتقال المعروضة</span>
                        <span className="text-emerald-400">€{offer.transferFeeM}M</span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={220}
                        value={offer.transferFeeM}
                        onChange={(e) =>
                          setOffer((prev) => ({ ...prev, transferFeeM: Number(e.target.value) }))
                        }
                        className="w-full accent-emerald-400"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-xs font-bold text-slate-300">
                        <span>الراتب الأسبوعي</span>
                        <span className="text-sky-400">€{offer.weeklySalaryK}K</span>
                      </div>
                      <input
                        type="range"
                        min={100}
                        max={900}
                        step={10}
                        value={offer.weeklySalaryK}
                        onChange={(e) =>
                          setOffer((prev) => ({ ...prev, weeklySalaryK: Number(e.target.value) }))
                        }
                        className="w-full accent-sky-400"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-xs font-bold text-slate-300">
                        <span>مكافأة التوقيع</span>
                        <span className="text-amber-400">€{offer.signingBonusM}M</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={25}
                        value={offer.signingBonusM}
                        onChange={(e) =>
                          setOffer((prev) => ({ ...prev, signingBonusM: Number(e.target.value) }))
                        }
                        className="w-full accent-amber-400"
                      />
                    </label>

                    <div className="space-y-1">
                      <div className="text-xs font-bold text-slate-300">مدة العقد</div>
                      <div className="flex gap-2">
                        {[2, 3, 4, 5].map((yrs) => (
                          <button
                            key={yrs}
                            type="button"
                            onClick={() => setOffer((prev) => ({ ...prev, contractYears: yrs }))}
                            className={`flex-1 py-1.5 rounded text-xs font-bold border cursor-pointer ${
                              offer.contractYears === yrs
                                ? 'bg-amber-400 text-slate-950 border-amber-300'
                                : 'bg-slate-800 text-slate-200 border-white/10'
                            }`}
                          >
                            {yrs} سنوات
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {evaluation && (
                    <div
                      className={`p-3 rounded-lg text-xs font-bold border ${
                        evaluation.status === 'counter'
                          ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                          : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                      }`}
                    >
                      {evaluation.messageAr}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      data-testid="submit-contract-offer"
                      onClick={handleSubmitOffer}
                      className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs cursor-pointer"
                    >
                      تقديم العرض الرسمي (€{offer.transferFeeM + offer.signingBonusM}M)
                    </button>
                    {evaluation?.status === 'counter' && evaluation.counterOffer && (
                      <button
                        type="button"
                        onClick={handleAcceptCounter}
                        className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer"
                      >
                        قبول العرض المضاد (€{evaluation.counterOffer.transferFeeM}M)
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-sm font-bold text-slate-300 mb-3">نجوم سوق الانتقالات</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {career.contracts.map((contract) => (
                    <div
                      key={contract.id}
                      className="flex items-center gap-3.5 p-3.5 rounded-lg bg-slate-900/75 border border-white/10"
                    >
                      <PlayerFacePortrait
                        face={contract.player.face}
                        jerseyColor={activeKitColor}
                        number={contract.player.number}
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white truncate">
                            {contract.player.nameAr}
                          </span>
                          <span className="font-broadcast font-extrabold text-amber-400 text-base">
                            OVR {contract.player.ovr}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400">
                          النادي: {contract.fromClubAr} · المركز: {contract.player.role}
                        </div>
                        <div className="text-xs text-slate-300 tabular-nums">
                          القيمة: €{contract.transferFeeM}M · راتب: €{contract.weeklySalaryK}K ·{' '}
                          {contract.contractYears} سنوات
                        </div>
                        <div className="pt-1">
                          {contract.signed ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                              <Check className="w-4 h-4" />
                              تم التوقيع والانضمام للتشكيلة
                            </span>
                          ) : (
                            <button
                              type="button"
                              data-testid={`negotiate-${contract.id}`}
                              onClick={() => openNegotiation(contract)}
                              className="px-3.5 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                            >
                              تفاوض وشراء
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-white/10">
                <h3 className="text-sm font-bold text-slate-300 mb-3 flex items-center gap-2">
                  <Coins className="w-4 h-4 text-amber-400" />
                  <span>قائمة ناديك ({homeDisplayName}) · بيع لاعبين لتمويل الصفقات</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {homeClub.roster.map((player) => {
                    const isSold = career.soldPlayerIds.includes(player.id);
                    const val = getPlayerSaleValue(player);
                    return (
                      <div
                        key={player.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-900/65 border border-white/10 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            #{player.number} {player.nameAr}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {player.role} · OVR {player.ovr}
                          </div>
                        </div>
                        {isSold ? (
                          <span className="text-[11px] font-bold text-slate-500">تم البيع</span>
                        ) : player.role === 'GK' ? (
                          <span className="text-[11px] text-slate-500">حارس أساسي</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSellPlayer(player)}
                            className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 border border-amber-400/30 font-bold tabular-nums shrink-0 cursor-pointer"
                          >
                            بيع (+€{val.feeM}M)
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'favorite' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-400">
                يشارك اللاعب المفضل فوراً في تشكيلتك الأساسية مع حلقة ذهبية مميزة وزيادة +3 في التقييم العام والسرعة والتسديد.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {STAR_FAVORITES.map((star) => {
                  const selected = career.favoritePlayerId === star.id;
                  return (
                    <button
                      key={star.id}
                      type="button"
                      onClick={() => handleSelectFavorite(star)}
                      className={`flex items-center gap-3.5 p-3.5 rounded-lg border text-right transition-colors cursor-pointer ${
                        selected
                          ? 'bg-slate-800 border-amber-400'
                          : 'bg-slate-900/70 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <PlayerFacePortrait
                        face={star.face}
                        jerseyColor={activeKitColor}
                        number={star.number}
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-white">{star.nameAr}</span>
                          <span className="font-broadcast font-extrabold text-amber-400 text-base">
                            OVR {star.ovr} (+3)
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 text-xs text-slate-300 tabular-nums font-broadcast">
                          <span>سرعة {star.stats.pace}</span>
                          <span>شوط {star.stats.shooting}</span>
                          <span>باص {star.stats.passing}</span>
                          <span>مهارة {star.stats.dribbling}</span>
                          <span>دفاع {star.stats.defending}</span>
                          <span>بدني {star.stats.physical}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 bg-[#080D1A] border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 text-sm font-bold cursor-pointer"
          >
            عودة
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onStartMatch();
            }}
            className="px-6 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-extrabold cursor-pointer"
          >
            دخول الملعب الآن
          </button>
        </div>
      </div>
    </div>
  );
}
