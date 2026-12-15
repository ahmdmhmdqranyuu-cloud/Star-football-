import { CareerState, Club } from '../game/types';
import { getClubById } from '../game/data';

export function getHomeDisplayName(career: CareerState): string {
  const club = getClubById(career.homeClubId);
  return career.customization.customTeamName.trim() || club.nameAr;
}

export function getHomeDisplayAbbr(career: CareerState): string {
  const club = getClubById(career.homeClubId);
  return career.customization.customTeamAbbr.trim().toUpperCase() || club.abbr;
}

export function getClubLogoUrl(career: CareerState, clubId: string): string | null {
  if (clubId === career.homeClubId && career.customization.customLogoDataUrl) {
    return career.customization.customLogoDataUrl;
  }
  return career.customization.clubLogosById[clubId] ?? null;
}

interface ClubLogoBadgeProps {
  club: Club;
  logoUrl?: string | null;
  primaryColor?: string;
  abbrOverride?: string;
  sizeClass?: string;
}

export function ClubLogoBadge({
  club,
  logoUrl,
  primaryColor,
  abbrOverride,
  sizeClass = 'w-10 h-10',
}: ClubLogoBadgeProps) {
  const mainColor = primaryColor ?? club.primaryColor;
  const abbr = (abbrOverride ?? club.abbr).slice(0, 3);

  if (logoUrl) {
    return (
      <div
        className={`${sizeClass} rounded-lg overflow-hidden bg-slate-900/90 border border-white/25 flex items-center justify-center shrink-0 shadow`}
      >
        <img
          src={logoUrl}
          alt={club.nameAr}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <svg
      viewBox="0 0 48 52"
      className={`${sizeClass} shrink-0 drop-shadow`}
      style={{ direction: 'ltr' }}
      aria-label={club.nameAr}
    >
      <path
        d="M24 3 L43 10 L40 31 C38 40 31 46 24 49 C17 46 10 40 8 31 L5 10 Z"
        fill={mainColor}
        stroke={club.secondaryColor}
        strokeWidth="2.5"
      />
      <path
        d="M24 7 L38 12.5 L35.8 30 C34.2 37 29 42 24 44.5 C19 42 13.8 37 12.2 30 L10 12.5 Z"
        fill="none"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.2"
      />
      <text
        x="24"
        y="30"
        textAnchor="middle"
        fill="#FFFFFF"
        stroke="#0F172A"
        strokeWidth="2.5"
        paintOrder="stroke"
        fontFamily="Barlow Condensed, sans-serif"
        fontWeight="900"
        fontSize="13"
      >
        {abbr}
      </text>
    </svg>
  );
}
