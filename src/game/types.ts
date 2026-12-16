export type GamePhase = 'title' | 'playing' | 'halftime' | 'paused' | 'gameover';

export type CameraMode = 'broadcast' | 'dynamic' | 'wide';

export type FormationId = '4-3-3' | '4-4-2' | '3-5-2';

export type MatchDifficulty = 'easy' | 'hard';

export type TacticalMentality = 'defensive' | 'balanced' | 'attacking';

export type JerseyPattern =
  | 'solid'
  | 'stripes'
  | 'sash'
  | 'hoops'
  | 'halves'
  | 'chevron'
  | 'gradient';

export type CollarStyle = 'crew' | 'vneck' | 'polo' | 'mandarin' | 'zip';

export type SleeveStyle = 'short' | 'long';

export type SockStyle = 'solid' | 'hoops' | 'stripe' | 'cuff';

export type BootColor = 'obsidian' | 'white' | 'gold' | 'crimson' | 'volt';

export type GoalNetColorId = 'white' | 'gold' | 'sky' | 'crimson' | 'emerald' | 'black';

export type WeatherCondition =
  | 'stadium_default'
  | 'clear_night'
  | 'golden_sunset'
  | 'bright_day'
  | 'rain'
  | 'overcast_fog';

export type RunStyle = 'upright' | 'agile' | 'power' | 'speedster';

export type PassAnimStyle = 'standard' | 'trivela' | 'chip' | 'backheel';

export type GrassPattern = 'stripes' | 'checker' | 'diagonal' | 'rings';

export type StadiumId =
  | 'cairo_night'
  | 'europe_elite'
  | 'riyadh_desert'
  | 'coastal_sunset'
  | 'alex_arena'
  | 'wembley_royale'
  | 'club_grounds'
  | 'grand_bowl';

export type StadiumArchStyle =
  | 'classic_bowl'
  | 'uefa_arch'
  | 'desert_tent'
  | 'open_olympic'
  | 'coastal_tower'
  | 'royal_colosseum'
  | 'club_grounds_3d'
  | 'grand_bowl_3d';

export interface StadiumSpec {
  id: StadiumId;
  nameAr: string;
  cityAr: string;
  capacityAr: string;
  atmosphereAr: string;
  archStyle: StadiumArchStyle;
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  keyColorHex: number;
  keyIntensity: number;
  rimColorHex: number;
  rimIntensity: number;
  standHex: number;
  roofHex: number;
  trackHex: number;
  adAccentA: string;
  adAccentB: string;
  crowdPalette: number[];
}

export interface ClubCustomization {
  useCustomKit: boolean;
  primaryColor: string;
  secondaryColor: string;
  shortsColor: string;
  socksColor: string;
  sockStyle: SockStyle;
  jerseyPattern: JerseyPattern;
  collarStyle: CollarStyle;
  sleeveStyle: SleeveStyle;
  bootColor: BootColor;
  gkKitColor: string;
  sponsorText: string;
  grassPattern: GrassPattern;
  netColor: GoalNetColorId;
  weather: WeatherCondition;
  customTeamName: string;
  customTeamAbbr: string;
  customLogoDataUrl: string | null;
  clubLogosById: Record<string, string>;
}

export type HairStyle =
  | 'curly'
  | 'fade'
  | 'afro'
  | 'ponytail'
  | 'buzz'
  | 'parted'
  | 'mohawk';

export type FacialHair = 'none' | 'stubble' | 'beard' | 'goatee';

export interface FaceProfile {
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  facialHair: FacialHair;
  eyebrowThickness: number;
  eyeColor: string;
}

export type PlayerRole = 'GK' | 'DEF' | 'MID' | 'FWD';

export interface PlayerStats {
  pace: number;
  shooting: number;
  passing: number;
  dribbling: number;
  defending: number;
  physical: number;
}

export interface SquadPlayer {
  id: string;
  nameAr: string;
  number: number;
  role: PlayerRole;
  ovr: number;
  stats: PlayerStats;
  face: FaceProfile;
  isStar?: boolean;
}

export interface Club {
  id: string;
  nameAr: string;
  abbr: string;
  leagueId: LeagueId;
  primaryColor: string;
  secondaryColor: string;
  shortsColor: string;
  gkColor: string;
  att: number;
  mid: number;
  def: number;
  roster: SquadPlayer[];
}

export type LeagueId = 'premier' | 'laliga' | 'roshn' | 'champions';

export interface League {
  id: LeagueId;
  nameAr: string;
  countryAr: string;
  accentColor: string;
}

export interface ProContract {
  id: string;
  player: SquadPlayer;
  fromClubAr: string;
  transferFeeM: number;
  weeklySalaryK: number;
  contractYears: number;
  releaseClauseM: number;
  signed: boolean;
}

export interface ContractOffer {
  transferFeeM: number;
  weeklySalaryK: number;
  contractYears: number;
  signingBonusM: number;
}

export interface NegotiationEvaluation {
  status: 'accepted' | 'counter' | 'rejected';
  messageAr: string;
  counterOffer?: {
    transferFeeM: number;
    weeklySalaryK: number;
  };
}

export interface LeagueStandingRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

export type ChampionsStage = 'groups' | 'qf' | 'sf' | 'final' | 'completed';

export interface ChampionsMatch {
  id: string;
  round: 1 | 2 | 3;
  groupId?: 'A' | 'B' | 'C' | 'D';
  homeClubId: string;
  awayClubId: string;
  homeGoals: number | null;
  awayGoals: number | null;
  played: boolean;
  winnerClubId?: string;
}

export interface ChampionsGroup {
  id: 'A' | 'B' | 'C' | 'D';
  nameAr: string;
  clubIds: string[];
  rows: LeagueStandingRow[];
}

export interface ChampionsTournamentState {
  stage: ChampionsStage;
  userClubId: string;
  groupMatchday: 1 | 2 | 3;
  groups: ChampionsGroup[];
  groupMatches: ChampionsMatch[];
  qfMatches: ChampionsMatch[];
  sfMatches: ChampionsMatch[];
  finalMatch: ChampionsMatch | null;
  championClubId: string | null;
}

export interface CareerState {
  selectedLeagueId: LeagueId;
  selectedStadiumId: StadiumId;
  activeMatchMode: 'league' | 'champions';
  championsMatchId: string | null;
  homeClubId: string;
  awayClubId: string;
  formation: FormationId;
  tacticalMentality: TacticalMentality;
  lineupSlotOrder: number[];
  difficulty: MatchDifficulty;
  favoritePlayerId: string;
  budgetM: number;
  wageBudgetK: number;
  coins: number;
  gems: number;
  lastDailyClaimAt: number | null;
  unreadInbox: boolean;
  soldPlayerIds: string[];
  customization: ClubCustomization;
  contracts: ProContract[];
  standingsByLeague: Record<LeagueId, LeagueStandingRow[]>;
  champions: ChampionsTournamentState;
  matchDurationSec: number;
}

export interface MatchStats {
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homePasses: number;
  awayPasses: number;
  homePassesCompleted: number;
  awayPassesCompleted: number;
  homeTackles: number;
  awayTackles: number;
  homeFouls: number;
  awayFouls: number;
  homeYellowCards: number;
  awayYellowCards: number;
  homeCorners: number;
  awayCorners: number;
  homeOffsides: number;
  awayOffsides: number;
  homePossessionTicks: number;
  awayPossessionTicks: number;
  homeZoneTicks: [number, number, number];
  awayZoneTicks: [number, number, number];
}

export interface PlayerMatchTelemetry {
  id: string;
  nameAr: string;
  number: number;
  role: PlayerRole;
  ovr: number;
  isFavorite: boolean;
  attributes: PlayerStats;
  distanceMeters: number;
  passesAttempted: number;
  passesCompleted: number;
  shots: number;
  goals: number;
  assists: number;
  tackles: number;
  saves: number;
  yellowCards: number;
  redCard: boolean;
  formRating: number;
  heatmap: number[][];
}

export interface RadarDot {
  x: number;
  z: number;
  team: 'home' | 'away' | 'ball' | 'ref';
  controlled?: boolean;
  isFavorite?: boolean;
}

export interface MatchHudSnapshot {
  homeScore: number;
  awayScore: number;
  matchClockMin: number;
  matchClockSec: number;
  stoppageMin: number;
  half: 1 | 2;
  activePlayerId: string;
  activePlayerName: string;
  activePlayerNumber: number;
  activePlayerOvr: number;
  activePlayerStamina: number;
  activeIsFavorite: boolean;
  possessionTeam: 'home' | 'away' | 'none';
  shotCharge: number;
  bannerText: string | null;
  bannerSubtext: string | null;
  commentaryText: string | null;
  offsideActive?: boolean;
  stats: MatchStats;
  radarDots: RadarDot[];
  playerTelemetry: PlayerMatchTelemetry[];
}
