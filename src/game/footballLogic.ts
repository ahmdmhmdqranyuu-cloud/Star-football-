import {
  CareerState,
  ChampionsGroup,
  ChampionsMatch,
  ChampionsTournamentState,
  ContractOffer,
  FormationId,
  GoalNetColorId,
  LeagueId,
  LeagueStandingRow,
  MatchStats,
  NegotiationEvaluation,
  PassAnimStyle,
  ProContract,
  RunStyle,
  SquadPlayer,
  TacticalMentality,
  WeatherCondition,
} from './types';
import { STAR_FAVORITES } from './data';

export const PITCH_HALF_LENGTH = 52.5; // X: -52.5 .. +52.5 (105m)
export const PITCH_HALF_WIDTH = 34.0; // Z: -34.0 .. +34.0 (68m)
export const GOAL_HALF_WIDTH = 3.66; // 7.32m wide
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.4;
export const PENALTY_AREA_DEPTH = 16.5;
export const PENALTY_AREA_HALF_WIDTH = 20.16;

export const HEATMAP_COLS = 14;
export const HEATMAP_ROWS = 9;

export interface Vec2 {
  x: number;
  z: number;
}

export interface PlayerSimProxy {
  id: string;
  team: 'home' | 'away';
  x: number;
  z: number;
  vx: number;
  vz: number;
  role: 'GK' | 'DEF' | 'MID' | 'FWD';
  ovr: number;
}

export interface FormationSlot {
  x: number;
  z: number;
  role: 'GK' | 'DEF' | 'MID' | 'FWD';
}

const FORMATION_TEMPLATES: Record<FormationId, FormationSlot[]> = {
  '4-3-3': [
    { x: -49.5, z: 0, role: 'GK' },
    { x: -34, z: -21, role: 'DEF' },
    { x: -37, z: -7.5, role: 'DEF' },
    { x: -37, z: 7.5, role: 'DEF' },
    { x: -34, z: 21, role: 'DEF' },
    { x: -20, z: 0, role: 'MID' },
    { x: -15, z: -13, role: 'MID' },
    { x: -15, z: 13, role: 'MID' },
    { x: -6, z: -19, role: 'FWD' },
    { x: -3.5, z: 0, role: 'FWD' },
    { x: -6, z: 19, role: 'FWD' },
  ],
  '4-4-2': [
    { x: -49.5, z: 0, role: 'GK' },
    { x: -34, z: -21, role: 'DEF' },
    { x: -37, z: -7.5, role: 'DEF' },
    { x: -37, z: 7.5, role: 'DEF' },
    { x: -34, z: 21, role: 'DEF' },
    { x: -17, z: -20, role: 'MID' },
    { x: -19, z: -6.5, role: 'MID' },
    { x: -19, z: 6.5, role: 'MID' },
    { x: -17, z: 20, role: 'MID' },
    { x: -5, z: -8, role: 'FWD' },
    { x: -5, z: 8, role: 'FWD' },
  ],
  '3-5-2': [
    { x: -49.5, z: 0, role: 'GK' },
    { x: -37, z: -14, role: 'DEF' },
    { x: -39, z: 0, role: 'DEF' },
    { x: -37, z: 14, role: 'DEF' },
    { x: -22, z: -22, role: 'MID' },
    { x: -23, z: -8, role: 'MID' },
    { x: -18, z: 0, role: 'MID' },
    { x: -23, z: 8, role: 'MID' },
    { x: -22, z: 22, role: 'MID' },
    { x: -5, z: -8.5, role: 'FWD' },
    { x: -5, z: 8.5, role: 'FWD' },
  ],
};

export function getFormationPositions(
  formation: FormationId,
  side: 'home' | 'away',
  mentality: TacticalMentality = 'balanced',
): FormationSlot[] {
  const base = FORMATION_TEMPLATES[formation];
  const shift = mentality === 'attacking' ? 4.5 : mentality === 'defensive' ? -4.5 : 0;
  if (side === 'home') {
    return base.map((slot) => ({
      ...slot,
      x: slot.role === 'GK' ? slot.x : Math.max(-44, Math.min(-1.5, slot.x + shift)),
    }));
  }
  return base.map((slot) => ({
    x: slot.role === 'GK' ? -slot.x : Math.min(44, Math.max(1.5, -slot.x - shift)),
    z: -slot.z,
    role: slot.role,
  }));
}

export function detectOffside(
  passer: { x: number },
  receiver: { x: number },
  opponents: { x: number }[],
  attackingRight: boolean,
): boolean {
  // 1. Must be in opponent's half
  if (attackingRight ? receiver.x <= 0.25 : receiver.x >= -0.25) {
    return false;
  }
  // 2. Must be strictly ahead of the ball / passer
  if (attackingRight ? receiver.x <= passer.x + 0.4 : receiver.x >= passer.x - 0.4) {
    return false;
  }
  if (opponents.length < 2) return false;
  // Sort opponents from their goal line inward so index 1 is 2nd-last opponent
  const sorted = [...opponents].sort((a, b) => (attackingRight ? b.x - a.x : a.x - b.x));
  const secondLastX = sorted[1].x;
  return attackingRight ? receiver.x > secondLastX + 0.45 : receiver.x < secondLastX - 0.45;
}

export const MATCH_DURATION_MINUTES_OPTIONS = [5, 10, 15, 20, 25, 30] as const;

export function computeVirtualMatchClock(
  elapsedSec: number,
  totalDurationSec: number,
  half: 1 | 2,
): { clockMin: number; clockSec: number; totalVirtualSec: number; formatted: string } {
  const safeTotal = Math.max(10, totalDurationSec);
  const progress = Math.max(0, Math.min(1, elapsedSec / safeTotal));
  const rawVirtualSec = Math.round(progress * 90 * 60);
  const clampedVirtual =
    half === 1
      ? Math.min(45 * 60, rawVirtualSec)
      : Math.max(45 * 60, Math.min(90 * 60, rawVirtualSec));
  const clockMin = Math.floor(clampedVirtual / 60);
  const clockSec = clampedVirtual % 60;
  return {
    clockMin,
    clockSec,
    totalVirtualSec: clampedVirtual,
    formatted: `${String(clockMin).padStart(2, '0')}:${String(clockSec).padStart(2, '0')}`,
  };
}

export function computePossessionBreakdown(stats: MatchStats): {
  homePct: number;
  awayPct: number;
  homeThirdsPct: [number, number, number];
  awayThirdsPct: [number, number, number];
} {
  const total = stats.homePossessionTicks + stats.awayPossessionTicks;
  const homePct = total > 0 ? Math.round((stats.homePossessionTicks / total) * 100) : 50;
  const awayPct = 100 - homePct;

  const normalizeThirds = (ticks: [number, number, number]): [number, number, number] => {
    const sum = ticks[0] + ticks[1] + ticks[2];
    if (sum <= 0) return [33, 34, 33];
    const p0 = Math.round((ticks[0] / sum) * 100);
    const p1 = Math.round((ticks[1] / sum) * 100);
    const p2 = Math.max(0, 100 - p0 - p1);
    return [p0, p1, p2];
  };

  return {
    homePct,
    awayPct,
    homeThirdsPct: normalizeThirds(stats.homeZoneTicks),
    awayThirdsPct: normalizeThirds(stats.awayZoneTicks),
  };
}

export function normalizeLineupSlotOrder(order?: number[]): number[] {
  const valid =
    Array.isArray(order) &&
    order.length === 11 &&
    new Set(order).size === 11 &&
    order.every((n) => Number.isInteger(n) && n >= 0 && n < 11);
  return valid ? [...order!] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
}

export function swapLineupSlots(order: number[], slotA: number, slotB: number): number[] {
  const normalized = normalizeLineupSlotOrder(order);
  if (
    slotA === slotB ||
    slotA < 0 ||
    slotA >= 11 ||
    slotB < 0 ||
    slotB >= 11
  ) {
    return normalized;
  }
  const next = [...normalized];
  const temp = next[slotA];
  next[slotA] = next[slotB];
  next[slotB] = temp;
  return next;
}

export function findBestPassTarget(
  passer: PlayerSimProxy,
  teammates: PlayerSimProxy[],
  aimDir: Vec2,
  isThroughBall: boolean,
  opponents: PlayerSimProxy[] = [],
): { target: PlayerSimProxy; leadPoint: Vec2 } | null {
  const aimLen = Math.hypot(aimDir.x, aimDir.z);
  const nx = aimLen > 0.05 ? aimDir.x / aimLen : passer.team === 'home' ? 1 : -1;
  const nz = aimLen > 0.05 ? aimDir.z / aimLen : 0;

  let best: PlayerSimProxy | null = null;
  let bestScore = -Infinity;

  const attackSign = passer.team === 'home' ? 1 : -1;

  for (const mate of teammates) {
    if (mate.id === passer.id) continue;
    const dx = mate.x - passer.x;
    const dz = mate.z - passer.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.2 || dist > 55) continue;

    const dot = (dx / dist) * nx + (dz / dist) * nz;
    if (dot < -0.15) continue;

    // Penalize obstructed passing lanes if opponents sit near the pass segment
    let lanePenalty = 0;
    if (opponents.length > 0) {
      const ux = dx / dist;
      const uz = dz / dist;
      for (const opp of opponents) {
        const ox = opp.x - passer.x;
        const oz = opp.z - passer.z;
        const proj = ox * ux + oz * uz;
        if (proj > 1.2 && proj < dist - 1.0) {
          const perpDist = Math.abs(ox * uz - oz * ux);
          if (perpDist < 2.2) {
            lanePenalty += (2.2 - perpDist) * 0.45;
          }
        }
      }
    }

    const forwardBonus = isThroughBall ? ((mate.x - passer.x) * attackSign) * 0.04 : 0;
    const distScore = 1 - Math.abs(dist - (isThroughBall ? 22 : 14)) / 50;
    const score = dot * 2.2 + distScore + forwardBonus - lanePenalty;

    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }

  if (!best) return null;

  const leadDist = isThroughBall ? 7.5 : 1.5;
  const leadX = Math.max(
    -PITCH_HALF_LENGTH + 2,
    Math.min(PITCH_HALF_LENGTH - 2, best.x + (isThroughBall ? attackSign * leadDist : best.vx * 0.25)),
  );
  const leadZ = Math.max(
    -PITCH_HALF_WIDTH + 2,
    Math.min(PITCH_HALF_WIDTH - 2, best.z + best.vz * 0.25),
  );

  return {
    target: best,
    leadPoint: { x: leadX, z: leadZ },
  };
}

export function computeShotVelocity(
  shooterPos: Vec2,
  aimDir: Vec2,
  targetGoalX: number,
  power01: number,
  isLofted: boolean,
): { vx: number; vy: number; vz: number } {
  const clampedPower = Math.max(0.2, Math.min(1, power01));
  const dx = targetGoalX - shooterPos.x;
  const aimLen = Math.hypot(aimDir.x, aimDir.z);

  let aimZ = 0;
  if (aimLen > 0.1) {
    aimZ = (aimDir.z / aimLen) * (GOAL_HALF_WIDTH * 0.82);
  }
  const dz = aimZ - shooterPos.z;
  const dist = Math.hypot(dx, dz) || 1;

  const speed = isLofted
    ? 18 + clampedPower * 12
    : 22 + clampedPower * 16;

  const vy = isLofted
    ? 8.5 + clampedPower * 4.5
    : 2.2 + clampedPower * 5.2;

  return {
    vx: (dx / dist) * speed,
    vy,
    vz: (dz / dist) * speed,
  };
}

export function findBestSwitchPlayer(
  players: PlayerSimProxy[],
  ballPos: Vec2,
  currentControlledId: string,
): PlayerSimProxy | null {
  let best: PlayerSimProxy | null = null;
  let bestDist = Infinity;

  for (const p of players) {
    if (p.role === 'GK') continue;
    if (p.id === currentControlledId) continue;
    const d = Math.hypot(p.x - ballPos.x, p.z - ballPos.z);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

export type PitchEvent =
  | { type: 'none' }
  | { type: 'goal'; scoringTeam: 'home' | 'away' }
  | { type: 'out_sideline'; restartX: number; restartZ: number }
  | { type: 'out_endline'; side: 'home' | 'away'; z: number };

export function checkPitchBoundary(
  ballX: number,
  ballY: number,
  ballZ: number,
): PitchEvent {
  if (Math.abs(ballZ) <= GOAL_HALF_WIDTH && ballY <= GOAL_HEIGHT + 0.15) {
    if (ballX >= PITCH_HALF_LENGTH + 0.25) {
      return { type: 'goal', scoringTeam: 'home' };
    }
    if (ballX <= -PITCH_HALF_LENGTH - 0.25) {
      return { type: 'goal', scoringTeam: 'away' };
    }
  }

  if (Math.abs(ballZ) > PITCH_HALF_WIDTH + 0.35) {
    return {
      type: 'out_sideline',
      restartX: Math.max(-PITCH_HALF_LENGTH + 2, Math.min(PITCH_HALF_LENGTH - 2, ballX)),
      restartZ: ballZ > 0 ? PITCH_HALF_WIDTH - 0.8 : -PITCH_HALF_WIDTH + 0.8,
    };
  }

  if (ballX > PITCH_HALF_LENGTH + 0.45) {
    return { type: 'out_endline', side: 'away', z: ballZ };
  }
  if (ballX < -PITCH_HALF_LENGTH - 0.45) {
    return { type: 'out_endline', side: 'home', z: ballZ };
  }

  return { type: 'none' };
}

export function applyMatchResultToStandings(
  standingsByLeague: Record<LeagueId, LeagueStandingRow[]>,
  leagueId: LeagueId,
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number,
): Record<LeagueId, LeagueStandingRow[]> {
  const rows = standingsByLeague[leagueId].map((r) => ({ ...r }));
  const home = rows.find((r) => r.clubId === homeClubId);
  const away = rows.find((r) => r.clubId === awayClubId);

  if (home) {
    home.played += 1;
    home.gf += homeGoals;
    home.ga += awayGoals;
    if (homeGoals > awayGoals) {
      home.won += 1;
      home.points += 3;
    } else if (homeGoals === awayGoals) {
      home.drawn += 1;
      home.points += 1;
    } else {
      home.lost += 1;
    }
  }

  if (away) {
    away.played += 1;
    away.gf += awayGoals;
    away.ga += homeGoals;
    if (awayGoals > homeGoals) {
      away.won += 1;
      away.points += 3;
    } else if (awayGoals === homeGoals) {
      away.drawn += 1;
      away.points += 1;
    } else {
      away.lost += 1;
    }
  }

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.gf - a.ga;
    const gdB = b.gf - b.ga;
    if (gdB !== gdA) return gdB - gdA;
    return b.gf - a.gf;
  });

  return {
    ...standingsByLeague,
    [leagueId]: rows,
  };
}

export function evaluateContractOffer(
  contract: ProContract,
  offer: ContractOffer,
  budgetM: number,
  wageBudgetK: number,
): NegotiationEvaluation {
  const totalUpfront = offer.transferFeeM + offer.signingBonusM;
  if (totalUpfront > budgetM) {
    return {
      status: 'rejected',
      messageAr: 'ميزانية الانتقالات الحالية لا تغطي هذا العرض والمكافأة.',
    };
  }
  if (offer.weeklySalaryK > wageBudgetK) {
    return {
      status: 'rejected',
      messageAr: 'الراتب المعروض يتجاوز سقف الرواتب الأسبوعي المتاح للنادي.',
    };
  }

  const effectiveFeeRatio =
    (offer.transferFeeM + offer.signingBonusM * 1.15) / contract.transferFeeM;
  const wageRatio = offer.weeklySalaryK / contract.weeklySalaryK;
  const yearFactor = offer.contractYears >= contract.contractYears ? 0.04 : -0.03;
  const compositeScore = effectiveFeeRatio * 0.62 + wageRatio * 0.38 + yearFactor;

  if (compositeScore >= 0.96) {
    return {
      status: 'accepted',
      messageAr: `وافق نادي ${contract.fromClubAr} ووكيل اللاعب على العرض الاحترافي!`,
    };
  }

  if (compositeScore >= 0.78) {
    const counterFee = Math.max(
      offer.transferFeeM + 3,
      Math.round(contract.transferFeeM * 0.95 - offer.signingBonusM * 0.5),
    );
    const counterWage = Math.max(
      offer.weeklySalaryK + 15,
      Math.round(contract.weeklySalaryK * 0.96),
    );
    return {
      status: 'counter',
      messageAr: `عرض مضاد: يطلب النادي €${counterFee}M رسوم انتقال وراتب €${counterWage}K أسبوعياً.`,
      counterOffer: {
        transferFeeM: counterFee,
        weeklySalaryK: counterWage,
      },
    };
  }

  return {
    status: 'rejected',
    messageAr: 'تم رفض العرض لكونه أقل بكثير من القيمة السوقية للاعب.',
  };
}

export function completeNegotiatedContract(
  career: CareerState,
  contractId: string,
  offer: ContractOffer,
): { ok: boolean; reason?: string; nextCareer: CareerState } {
  const target = career.contracts.find((c) => c.id === contractId);
  if (!target) {
    return { ok: false, reason: 'العقد غير موجود', nextCareer: career };
  }
  if (target.signed) {
    return { ok: false, reason: 'تم توقيع هذا العقد مسبقاً', nextCareer: career };
  }
  const totalUpfront = offer.transferFeeM + offer.signingBonusM;
  if (career.budgetM < totalUpfront) {
    return { ok: false, reason: 'ميزانية الانتقالات غير كافية', nextCareer: career };
  }
  if (career.wageBudgetK < offer.weeklySalaryK) {
    return { ok: false, reason: 'سقف الرواتب الأسبوعي غير كافٍ', nextCareer: career };
  }

  const nextContracts = career.contracts.map((c) =>
    c.id === contractId
      ? {
          ...c,
          transferFeeM: offer.transferFeeM,
          weeklySalaryK: offer.weeklySalaryK,
          contractYears: offer.contractYears,
          signed: true,
        }
      : c,
  );

  return {
    ok: true,
    nextCareer: {
      ...career,
      budgetM: career.budgetM - totalUpfront,
      wageBudgetK: career.wageBudgetK - offer.weeklySalaryK,
      contracts: nextContracts,
    },
  };
}

export function signProContract(
  career: CareerState,
  contractId: string,
): { ok: boolean; reason?: string; nextCareer: CareerState } {
  const target = career.contracts.find((c) => c.id === contractId);
  if (!target) {
    return { ok: false, reason: 'العقد غير موجود', nextCareer: career };
  }
  return completeNegotiatedContract(career, contractId, {
    transferFeeM: target.transferFeeM,
    weeklySalaryK: target.weeklySalaryK,
    contractYears: target.contractYears,
    signingBonusM: 0,
  });
}

export function getPlayerSaleValue(player: SquadPlayer): {
  feeM: number;
  wageK: number;
} {
  const overBase = Math.max(8, player.ovr - 66);
  return {
    feeM: Math.round(overBase * 2.1),
    wageK: Math.round(overBase * 8.5),
  };
}

export function sellSquadPlayer(
  career: CareerState,
  player: SquadPlayer,
): { ok: boolean; reason?: string; nextCareer: CareerState } {
  if (career.soldPlayerIds.includes(player.id)) {
    return { ok: false, reason: 'تم بيع هذا اللاعب مسبقاً', nextCareer: career };
  }
  if (player.role === 'GK') {
    return { ok: false, reason: 'لا يمكن بيع حارس المرمى الأساسي', nextCareer: career };
  }
  const val = getPlayerSaleValue(player);
  return {
    ok: true,
    nextCareer: {
      ...career,
      budgetM: career.budgetM + val.feeM,
      wageBudgetK: career.wageBudgetK + val.wageK,
      soldPlayerIds: [...career.soldPlayerIds, player.id],
    },
  };
}

export function rebalanceClubBudget(
  career: CareerState,
  transferDeltaM: number,
): { ok: boolean; nextCareer: CareerState } {
  // Converting €1M transfer budget <-> €20K weekly wage budget
  const wageDeltaK = -transferDeltaM * 20;
  const nextTransfer = career.budgetM + transferDeltaM;
  const nextWage = career.wageBudgetK + wageDeltaK;
  if (nextTransfer < 0 || nextWage < 0) {
    return { ok: false, nextCareer: career };
  }
  return {
    ok: true,
    nextCareer: {
      ...career,
      budgetM: nextTransfer,
      wageBudgetK: nextWage,
    },
  };
}

export function computePassingAccuracy(attempted: number, completed: number): number {
  if (attempted <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round((completed / attempted) * 100)));
}

export function formatDistanceKm(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} م`;
  }
  return `${(meters / 1000).toFixed(2)} كم`;
}

export function createEmptyHeatmapGrid(): number[][] {
  return Array.from({ length: HEATMAP_ROWS }, () =>
    Array.from({ length: HEATMAP_COLS }, () => 0),
  );
}

export function recordHeatmapSample(grid: number[][], x: number, z: number): void {
  const nx = (x + PITCH_HALF_LENGTH) / (PITCH_HALF_LENGTH * 2);
  const nz = (z + PITCH_HALF_WIDTH) / (PITCH_HALF_WIDTH * 2);
  const col = Math.max(0, Math.min(HEATMAP_COLS - 1, Math.floor(nx * HEATMAP_COLS)));
  const row = Math.max(0, Math.min(HEATMAP_ROWS - 1, Math.floor(nz * HEATMAP_ROWS)));
  grid[row][col] += 1;
}

export function resolveActiveHomeRoster(
  baseRoster: SquadPlayer[],
  career: CareerState,
): SquadPlayer[] {
  const soldSet = new Set(career.soldPlayerIds ?? []);
  const roster = baseRoster.map((p, idx) => {
    if (!soldSet.has(p.id) || p.role === 'GK') {
      return {
        ...p,
        stats: { ...p.stats },
      };
    }
    return {
      ...p,
      id: `acad-${p.id}`,
      nameAr: `صاعد الأكاديمية #${p.number}`,
      ovr: Math.max(76, p.ovr - 7),
      isStar: false,
      stats: {
        pace: Math.max(72, p.stats.pace - 6),
        shooting: Math.max(70, p.stats.shooting - 7),
        passing: Math.max(72, p.stats.passing - 6),
        dribbling: Math.max(72, p.stats.dribbling - 6),
        defending: Math.max(68, p.stats.defending - 6),
        physical: Math.max(72, p.stats.physical - 5),
      },
      face: baseRoster[idx].face,
    };
  });

  // Inject signed pro contract players into matching role slots
  for (const contract of career.contracts) {
    if (!contract.signed) continue;
    const alreadyPresent = roster.some((p) => p.nameAr === contract.player.nameAr);
    if (alreadyPresent) continue;

    const slotIdx = roster.findIndex(
      (p) => p.id.startsWith('acad-') && p.role === contract.player.role,
    );
    const fallbackIdx =
      slotIdx !== -1
        ? slotIdx
        : roster.findIndex((p) => p.role === contract.player.role && !p.isStar);
    const replaceIdx =
      fallbackIdx !== -1
        ? fallbackIdx
        : roster.findIndex((p) => p.role === contract.player.role);
    if (replaceIdx !== -1) {
      roster[replaceIdx] = {
        ...contract.player,
        stats: { ...contract.player.stats },
      };
    }
  }

  // Ensure selected favorite player is featured in the starting 11 and receives +3 captaincy boost
  const fav = STAR_FAVORITES.find((f) => f.id === career.favoritePlayerId);
  if (fav) {
    let favIdx = roster.findIndex((p) => p.nameAr === fav.nameAr);
    if (favIdx === -1) {
      favIdx = roster.findIndex((p) => p.role === fav.role) !== -1
        ? roster.findIndex((p) => p.role === fav.role)
        : 10;
      roster[favIdx] = { ...fav, stats: { ...fav.stats } };
    }
    const boosted = roster[favIdx];
    boosted.ovr = Math.min(99, boosted.ovr + 3);
    boosted.stats.pace = Math.min(99, boosted.stats.pace + 3);
    boosted.stats.shooting = Math.min(99, boosted.stats.shooting + 3);
    boosted.stats.passing = Math.min(99, boosted.stats.passing + 3);
    boosted.stats.dribbling = Math.min(99, boosted.stats.dribbling + 3);
    boosted.isStar = true;
  }

  // Apply user's interactive Drag-and-Drop tactical slot permutation
  const slotOrder = normalizeLineupSlotOrder(career.lineupSlotOrder);
  return slotOrder.map((idx) => roster[idx] ?? roster[0]);
}

const GROUP_META: { id: 'A' | 'B' | 'C' | 'D'; nameAr: string }[] = [
  { id: 'A', nameAr: 'المجموعة الأولى (A)' },
  { id: 'B', nameAr: 'المجموعة الثانية (B)' },
  { id: 'C', nameAr: 'المجموعة الثالثة (C)' },
  { id: 'D', nameAr: 'المجموعة الرابعة (D)' },
];

function sortStandingsRows(rows: LeagueStandingRow[]): LeagueStandingRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.gf - a.ga;
    const gdB = b.gf - b.ga;
    if (gdB !== gdA) return gdB - gdA;
    return b.gf - a.gf;
  });
}

function recomputeGroupTables(
  groups: ChampionsGroup[],
  matches: ChampionsMatch[],
): ChampionsGroup[] {
  return groups.map((g) => {
    const map = new Map<string, LeagueStandingRow>();
    for (const cid of g.clubIds) {
      map.set(cid, {
        clubId: cid,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        points: 0,
      });
    }
    for (const m of matches) {
      if (!m.played || m.groupId !== g.id || m.homeGoals === null || m.awayGoals === null) {
        continue;
      }
      const h = map.get(m.homeClubId);
      const a = map.get(m.awayClubId);
      if (h) {
        h.played += 1;
        h.gf += m.homeGoals;
        h.ga += m.awayGoals;
        if (m.homeGoals > m.awayGoals) {
          h.won += 1;
          h.points += 3;
        } else if (m.homeGoals === m.awayGoals) {
          h.drawn += 1;
          h.points += 1;
        } else {
          h.lost += 1;
        }
      }
      if (a) {
        a.played += 1;
        a.gf += m.awayGoals;
        a.ga += m.homeGoals;
        if (m.awayGoals > m.homeGoals) {
          a.won += 1;
          a.points += 3;
        } else if (m.awayGoals === m.homeGoals) {
          a.drawn += 1;
          a.points += 1;
        } else {
          a.lost += 1;
        }
      }
    }
    return {
      ...g,
      rows: sortStandingsRows(Array.from(map.values())),
    };
  });
}

function simulateScore(
  homeOvr: number,
  awayOvr: number,
  allowDraw: boolean,
  seedOffset: number,
): { hg: number; ag: number } {
  const diff = (homeOvr - awayOvr) / 10;
  const r1 = Math.abs(Math.sin(seedOffset * 12.9898 + homeOvr * 0.7)) * 2.6;
  const r2 = Math.abs(Math.cos(seedOffset * 78.233 + awayOvr * 0.7)) * 2.4;
  let hg = Math.max(0, Math.min(4, Math.round(r1 + Math.max(0, diff * 0.6))));
  let ag = Math.max(0, Math.min(4, Math.round(r2 + Math.max(0, -diff * 0.6))));
  if (!allowDraw && hg === ag) {
    if (homeOvr >= awayOvr) hg += 1;
    else ag += 1;
  }
  return { hg, ag };
}

export function createChampionsTournament(
  userClubId: string,
  allClubIds: string[],
): ChampionsTournamentState {
  const pool = [
    userClubId,
    ...allClubIds.filter((id) => id !== userClubId),
  ].slice(0, 16);

  const groups: ChampionsGroup[] = GROUP_META.map((meta, gIdx) => {
    const clubIds = pool.slice(gIdx * 4, gIdx * 4 + 4);
    const rows: LeagueStandingRow[] = clubIds.map((cid) => ({
      clubId: cid,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      points: 0,
    }));
    return {
      id: meta.id,
      nameAr: meta.nameAr,
      clubIds,
      rows,
    };
  });

  const groupMatches: ChampionsMatch[] = [];
  for (const g of groups) {
    const [c0, c1, c2, c3] = g.clubIds;
    if (!c0 || !c1 || !c2 || !c3) continue;
    const schedule: [1 | 2 | 3, string, string][] = [
      [1, c0, c1],
      [1, c2, c3],
      [2, c0, c2],
      [2, c1, c3],
      [3, c0, c3],
      [3, c1, c2],
    ];
    schedule.forEach(([round, home, away], idx) => {
      groupMatches.push({
        id: `cl-g-${g.id}-r${round}-${idx}`,
        round,
        groupId: g.id,
        homeClubId: home,
        awayClubId: away,
        homeGoals: null,
        awayGoals: null,
        played: false,
      });
    });
  }

  return {
    stage: 'groups',
    userClubId,
    groupMatchday: 1,
    groups,
    groupMatches,
    qfMatches: [],
    sfMatches: [],
    finalMatch: null,
    championClubId: null,
  };
}

export function getNextUserChampionsMatch(
  t: ChampionsTournamentState,
): ChampionsMatch | null {
  if (t.stage === 'groups') {
    return (
      t.groupMatches.find(
        (m) =>
          !m.played &&
          m.round === t.groupMatchday &&
          (m.homeClubId === t.userClubId || m.awayClubId === t.userClubId),
      ) ?? null
    );
  }
  if (t.stage === 'qf') {
    return (
      t.qfMatches.find(
        (m) =>
          !m.played &&
          (m.homeClubId === t.userClubId || m.awayClubId === t.userClubId),
      ) ?? null
    );
  }
  if (t.stage === 'sf') {
    return (
      t.sfMatches.find(
        (m) =>
          !m.played &&
          (m.homeClubId === t.userClubId || m.awayClubId === t.userClubId),
      ) ?? null
    );
  }
  if (t.stage === 'final' && t.finalMatch && !t.finalMatch.played) {
    if (
      t.finalMatch.homeClubId === t.userClubId ||
      t.finalMatch.awayClubId === t.userClubId
    ) {
      return t.finalMatch;
    }
  }
  return null;
}

function resolveMatchWinner(
  m: ChampionsMatch,
  hg: number,
  ag: number,
  clubRatings: Record<string, number>,
): string {
  if (hg > ag) return m.homeClubId;
  if (ag > hg) return m.awayClubId;
  const hOvr = clubRatings[m.homeClubId] ?? 85;
  const aOvr = clubRatings[m.awayClubId] ?? 85;
  return hOvr >= aOvr ? m.homeClubId : m.awayClubId;
}

export function applyMatchResultToChampions(
  t: ChampionsTournamentState,
  matchId: string,
  homeGoals: number,
  awayGoals: number,
  clubRatings: Record<string, number>,
): ChampionsTournamentState {
  if (t.stage === 'completed') return t;

  if (t.stage === 'groups') {
    const md = t.groupMatchday;
    const nextMatches = t.groupMatches.map((m, idx) => {
      if (m.id === matchId) {
        return {
          ...m,
          homeGoals,
          awayGoals,
          played: true,
        };
      }
      if (!m.played && m.round === md) {
        const sim = simulateScore(
          clubRatings[m.homeClubId] ?? 84,
          clubRatings[m.awayClubId] ?? 84,
          true,
          idx + md * 17,
        );
        return {
          ...m,
          homeGoals: sim.hg,
          awayGoals: sim.ag,
          played: true,
        };
      }
      return m;
    });

    const nextGroups = recomputeGroupTables(t.groups, nextMatches);
    const mdDone = nextMatches
      .filter((m) => m.round === md)
      .every((m) => m.played);

    if (mdDone && md < 3) {
      return {
        ...t,
        groupMatchday: (md + 1) as 1 | 2 | 3,
        groups: nextGroups,
        groupMatches: nextMatches,
      };
    }

    if (mdDone && md === 3) {
      const gA = nextGroups.find((g) => g.id === 'A')?.rows ?? [];
      const gB = nextGroups.find((g) => g.id === 'B')?.rows ?? [];
      const gC = nextGroups.find((g) => g.id === 'C')?.rows ?? [];
      const gD = nextGroups.find((g) => g.id === 'D')?.rows ?? [];

      const qfMatches: ChampionsMatch[] = [
        {
          id: 'cl-qf-1',
          round: 1,
          homeClubId: gA[0]?.clubId ?? 'liv',
          awayClubId: gB[1]?.clubId ?? 'bar',
          homeGoals: null,
          awayGoals: null,
          played: false,
        },
        {
          id: 'cl-qf-2',
          round: 1,
          homeClubId: gC[0]?.clubId ?? 'hil',
          awayClubId: gD[1]?.clubId ?? 'bay',
          homeGoals: null,
          awayGoals: null,
          played: false,
        },
        {
          id: 'cl-qf-3',
          round: 1,
          homeClubId: gB[0]?.clubId ?? 'rma',
          awayClubId: gA[1]?.clubId ?? 'mci',
          homeGoals: null,
          awayGoals: null,
          played: false,
        },
        {
          id: 'cl-qf-4',
          round: 1,
          homeClubId: gD[0]?.clubId ?? 'psg',
          awayClubId: gC[1]?.clubId ?? 'nsr',
          homeGoals: null,
          awayGoals: null,
          played: false,
        },
      ];

      return {
        ...t,
        stage: 'qf',
        groups: nextGroups,
        groupMatches: nextMatches,
        qfMatches,
      };
    }

    return {
      ...t,
      groups: nextGroups,
      groupMatches: nextMatches,
    };
  }

  if (t.stage === 'qf') {
    const nextQf = t.qfMatches.map((m, idx) => {
      if (m.id === matchId) {
        return {
          ...m,
          homeGoals,
          awayGoals,
          played: true,
          winnerClubId: resolveMatchWinner(m, homeGoals, awayGoals, clubRatings),
        };
      }
      if (!m.played) {
        const sim = simulateScore(
          clubRatings[m.homeClubId] ?? 85,
          clubRatings[m.awayClubId] ?? 85,
          false,
          idx + 91,
        );
        return {
          ...m,
          homeGoals: sim.hg,
          awayGoals: sim.ag,
          played: true,
          winnerClubId: resolveMatchWinner(m, sim.hg, sim.ag, clubRatings),
        };
      }
      return m;
    });

    if (nextQf.every((m) => m.played)) {
      const sfMatches: ChampionsMatch[] = [
        {
          id: 'cl-sf-1',
          round: 1,
          homeClubId: nextQf[0].winnerClubId ?? nextQf[0].homeClubId,
          awayClubId: nextQf[1].winnerClubId ?? nextQf[1].homeClubId,
          homeGoals: null,
          awayGoals: null,
          played: false,
        },
        {
          id: 'cl-sf-2',
          round: 1,
          homeClubId: nextQf[2].winnerClubId ?? nextQf[2].homeClubId,
          awayClubId: nextQf[3].winnerClubId ?? nextQf[3].homeClubId,
          homeGoals: null,
          awayGoals: null,
          played: false,
        },
      ];
      return {
        ...t,
        stage: 'sf',
        qfMatches: nextQf,
        sfMatches,
      };
    }
    return { ...t, qfMatches: nextQf };
  }

  if (t.stage === 'sf') {
    const nextSf = t.sfMatches.map((m, idx) => {
      if (m.id === matchId) {
        return {
          ...m,
          homeGoals,
          awayGoals,
          played: true,
          winnerClubId: resolveMatchWinner(m, homeGoals, awayGoals, clubRatings),
        };
      }
      if (!m.played) {
        const sim = simulateScore(
          clubRatings[m.homeClubId] ?? 86,
          clubRatings[m.awayClubId] ?? 86,
          false,
          idx + 143,
        );
        return {
          ...m,
          homeGoals: sim.hg,
          awayGoals: sim.ag,
          played: true,
          winnerClubId: resolveMatchWinner(m, sim.hg, sim.ag, clubRatings),
        };
      }
      return m;
    });

    if (nextSf.every((m) => m.played)) {
      const finalMatch: ChampionsMatch = {
        id: 'cl-final',
        round: 1,
        homeClubId: nextSf[0].winnerClubId ?? nextSf[0].homeClubId,
        awayClubId: nextSf[1].winnerClubId ?? nextSf[1].homeClubId,
        homeGoals: null,
        awayGoals: null,
        played: false,
      };
      return {
        ...t,
        stage: 'final',
        sfMatches: nextSf,
        finalMatch,
      };
    }
    return { ...t, sfMatches: nextSf };
  }

  if (t.stage === 'final' && t.finalMatch) {
    const winner = resolveMatchWinner(t.finalMatch, homeGoals, awayGoals, clubRatings);
    return {
      ...t,
      stage: 'completed',
      finalMatch: {
        ...t.finalMatch,
        homeGoals,
        awayGoals,
        played: true,
        winnerClubId: winner,
      },
      championClubId: winner,
    };
  }

  return t;
}

export function simulateCurrentChampionsRound(
  t: ChampionsTournamentState,
  clubRatings: Record<string, number>,
): ChampionsTournamentState {
  if (t.stage === 'completed') return t;
  const userMatch = getNextUserChampionsMatch(t);
  const fallbackMatch =
    userMatch ??
    (t.stage === 'groups'
      ? t.groupMatches.find((m) => !m.played && m.round === t.groupMatchday)
      : t.stage === 'qf'
        ? t.qfMatches.find((m) => !m.played)
        : t.stage === 'sf'
          ? t.sfMatches.find((m) => !m.played)
          : t.finalMatch);

  if (!fallbackMatch) return t;
  const sim = simulateScore(
    clubRatings[fallbackMatch.homeClubId] ?? 85,
    clubRatings[fallbackMatch.awayClubId] ?? 85,
    t.stage === 'groups',
    t.groupMatchday * 31 + 7,
  );
  return applyMatchResultToChampions(t, fallbackMatch.id, sim.hg, sim.ag, clubRatings);
}

export function resolvePlayerRunStyle(player: SquadPlayer): RunStyle {
  if (player.stats.pace >= 92 && player.stats.physical < 84) {
    return 'speedster';
  }
  if (player.stats.dribbling >= 88) {
    return 'agile';
  }
  if (player.stats.physical >= 84 || player.role === 'DEF') {
    return 'power';
  }
  return 'upright';
}

export function resolvePassAnimStyle(
  passerFacing: Vec2,
  passDir: Vec2,
  isThroughBall: boolean,
  isLofted: boolean,
): PassAnimStyle {
  if (isLofted) return 'chip';
  const fLen = Math.hypot(passerFacing.x, passerFacing.z) || 1;
  const pLen = Math.hypot(passDir.x, passDir.z) || 1;
  const dot = (passerFacing.x / fLen) * (passDir.x / pLen) + (passerFacing.z / fLen) * (passDir.z / pLen);
  if (dot < -0.35) return 'backheel';
  const cross = (passerFacing.x / fLen) * (passDir.z / pLen) - (passerFacing.z / fLen) * (passDir.x / pLen);
  if (isThroughBall && Math.abs(cross) > 0.25) return 'trivela';
  return 'standard';
}

export const GOAL_NET_COLOR_HEX: Record<GoalNetColorId, { hex: number; css: string; label: string }> = {
  white: { hex: 0xf1f5f9, css: '#F1F5F9', label: 'أبيض كلاسيكي' },
  gold: { hex: 0xfbbf24, css: '#FBBF24', label: 'ذهبي ملكي' },
  sky: { hex: 0x38bdf8, css: '#38BDF8', label: 'أزرق سماوي' },
  crimson: { hex: 0xf43f5e, css: '#F43F5E', label: 'أحمر ناري' },
  emerald: { hex: 0x34d399, css: '#34D399', label: 'أخضر زمردي' },
  black: { hex: 0x1e293b, css: '#1E293B', label: 'أسود كربوني' },
};

export function getTurfPhysicsModifiers(weather: WeatherCondition = 'stadium_default'): {
  rollingDecay: number;
  bounceRestitution: number;
  sprintMultiplier: number;
  wetnessIntensity: number;
} {
  if (weather === 'rain') {
    return {
      rollingDecay: 0.98,
      bounceRestitution: 0.51,
      sprintMultiplier: 0.96,
      wetnessIntensity: 1,
    };
  }
  if (weather === 'overcast_fog') {
    return {
      rollingDecay: 1.32,
      bounceRestitution: 0.55,
      sprintMultiplier: 0.99,
      wetnessIntensity: 0.35,
    };
  }
  return {
    rollingDecay: 1.55,
    bounceRestitution: 0.58,
    sprintMultiplier: 1.0,
    wetnessIntensity: 0,
  };
}

export function resolveEndlineRestart(
  defendingSide: 'home' | 'away',
  ballZ: number,
  lastTouchTeam: 'home' | 'away',
): {
  type: 'corner' | 'goal_kick';
  kickingTeam: 'home' | 'away';
  spotX: number;
  spotZ: number;
} {
  const attackingTeam: 'home' | 'away' = defendingSide === 'home' ? 'away' : 'home';
  // If defending team touched the ball last before crossing their own endline -> corner kick
  if (lastTouchTeam === defendingSide) {
    const cornerX = defendingSide === 'away' ? PITCH_HALF_LENGTH - 0.65 : -PITCH_HALF_LENGTH + 0.65;
    const cornerZ = (ballZ >= 0 ? 1 : -1) * (PITCH_HALF_WIDTH - 0.65);
    return {
      type: 'corner',
      kickingTeam: attackingTeam,
      spotX: cornerX,
      spotZ: cornerZ,
    };
  }
  const gkX = defendingSide === 'home' ? -PITCH_HALF_LENGTH + 5.2 : PITCH_HALF_LENGTH - 5.2;
  return {
    type: 'goal_kick',
    kickingTeam: defendingSide,
    spotX: gkX,
    spotZ: ballZ >= 0 ? 4.2 : -4.2,
  };
}

export function isInsidePenaltyBox(x: number, z: number, defendingSide: 'home' | 'away'): boolean {
  const inZ = Math.abs(z) <= PENALTY_AREA_HALF_WIDTH;
  if (!inZ) return false;
  if (defendingSide === 'home') {
    return x <= -PITCH_HALF_LENGTH + PENALTY_AREA_DEPTH && x >= -PITCH_HALF_LENGTH - 0.5;
  }
  return x >= PITCH_HALF_LENGTH - PENALTY_AREA_DEPTH && x <= PITCH_HALF_LENGTH + 0.5;
}

export function evaluateTackleIncident(params: {
  tacklerTeam: 'home' | 'away';
  victimPos: Vec2;
  distToBall: number;
  distToVictim: number;
  alreadyYellowCards: number;
  fromBehind: boolean;
}): {
  outcome: 'clean' | 'foul_free_kick' | 'foul_penalty' | 'miss';
  card: 'none' | 'yellow' | 'red';
} {
  const { tacklerTeam, victimPos, distToBall, distToVictim, alreadyYellowCards, fromBehind } = params;
  // Clean win if tackler reaches ball closer/sooner than clipping the opponent
  if (distToBall <= 2.3 && distToBall <= distToVictim + 0.45 && !fromBehind) {
    return { outcome: 'clean', card: 'none' };
  }
  if (distToVictim <= 1.85 && (distToBall > 2.05 || fromBehind)) {
    const victimAttackingSide: 'home' | 'away' = tacklerTeam; // tackler defends their own box
    const inBox = isInsidePenaltyBox(victimPos.x, victimPos.z, victimAttackingSide);
    const harsh = fromBehind || distToBall > 2.6;
    const card: 'none' | 'yellow' | 'red' = harsh
      ? alreadyYellowCards >= 1
        ? 'red'
        : 'yellow'
      : 'none';
    return {
      outcome: inBox ? 'foul_penalty' : 'foul_free_kick',
      card,
    };
  }
  return { outcome: 'miss', card: 'none' };
}

export function computeOffBallRunTarget(params: {
  player: PlayerSimProxy;
  homeSlot: Vec2;
  ballPos: Vec2;
  owner: PlayerSimProxy | null;
  allPlayers: PlayerSimProxy[];
  mentality: TacticalMentality;
  isChaser: boolean;
}): Vec2 {
  const { player, homeSlot, ballPos, owner, allPlayers, mentality, isChaser } = params;
  if (isChaser) {
    return { x: ballPos.x, z: ballPos.z };
  }

  const attackSign = player.team === 'home' ? 1 : -1;
  const mentalityShift = mentality === 'attacking' ? 7.5 : mentality === 'defensive' ? -6.5 : 0;
  const teamHasBall = owner?.team === player.team;

  if (teamHasBall && owner) {
    // Calculate 2nd-last opponent X so attackers time runs right on the shoulder of the defense (staying onside!)
    const opps = allPlayers.filter((o) => o.team !== player.team).sort((a, b) => (attackSign > 0 ? b.x - a.x : a.x - b.x));
    const offsideLineX = opps[1]?.x ?? attackSign * 34;

    if (player.role === 'FWD') {
      // Penetrating run behind/along defensive line with width separation from ball
      const maxLegalX = attackSign > 0 ? Math.min(46, offsideLineX - 0.8) : Math.max(-46, offsideLineX + 0.8);
      const runX = attackSign > 0
        ? Math.max(ballPos.x + 8, Math.min(maxLegalX, homeSlot.x + 22 + mentalityShift))
        : Math.min(ballPos.x - 8, Math.max(maxLegalX, homeSlot.x - 22 - mentalityShift));
      const wideSign = homeSlot.z === 0 ? (ballPos.z >= 0 ? -1 : 1) : Math.sign(homeSlot.z);
      const targetZ = Math.max(-30, Math.min(30, homeSlot.z * 0.72 + wideSign * 4.5));
      return { x: runX, z: targetZ };
    }

    if (player.role === 'MID') {
      // Offer open passing triangles around ball carrier (10-15m offset)
      const relZ = homeSlot.z - owner.z;
      const laneZ = Math.abs(relZ) < 5 ? (homeSlot.z >= 0 ? owner.z + 9.5 : owner.z - 9.5) : homeSlot.z * 0.65 + ballPos.z * 0.35;
      const supportX = Math.max(-44, Math.min(44, ballPos.x + attackSign * (mentality === 'attacking' ? 9 : 4) + (homeSlot.x - owner.x) * 0.25));
      return { x: supportX, z: Math.max(-31, Math.min(31, laneZ)) };
    }

    // Fullbacks overlap on wings while center-backs hold rest-defense line
    const isFullback = Math.abs(homeSlot.z) > 13;
    const defPush = isFullback ? 12 + mentalityShift * 0.6 : 4;
    return {
      x: Math.max(-46, Math.min(46, homeSlot.x + ballPos.x * 0.42 + attackSign * defPush)),
      z: Math.max(-31, Math.min(31, homeSlot.z + ballPos.z * 0.22)),
    };
  }

  // Defending out-of-possession: compact defensive block + screen passing lanes toward goal
  const ownGoalX = attackSign > 0 ? -PITCH_HALF_LENGTH : PITCH_HALF_LENGTH;
  const compactFactor = mentality === 'attacking' ? 0.62 : mentality === 'defensive' ? 0.42 : 0.52;
  const blockX = homeSlot.x * 0.65 + (ballPos.x + (ownGoalX - ballPos.x) * compactFactor) * 0.35 - attackSign * 3.5;
  const blockZ = homeSlot.z * 0.65 + ballPos.z * 0.35;
  return {
    x: Math.max(-46, Math.min(46, blockX)),
    z: Math.max(-31, Math.min(31, blockZ)),
  };
}

export function solveGoalkeeperSaveAttempt(params: {
  gkPos: Vec2;
  gkOvr: number;
  ballPos: { x: number; y: number; z: number };
  ballVel: { x: number; y: number; z: number };
  goalLineX: number;
}): {
  action: 'none' | 'catch' | 'parry';
  diveDir: -1 | 1;
  interceptZ: number;
} {
  const { gkPos, gkOvr, ballPos, ballVel, goalLineX } = params;
  const towardGoal = goalLineX > 0 ? ballVel.x > 6 : ballVel.x < -6;
  if (!towardGoal) return { action: 'none', diveDir: 1, interceptZ: gkPos.z };

  const distX = Math.abs(goalLineX - ballPos.x);
  const speedX = Math.abs(ballVel.x);
  if (distX > 16 || speedX < 6) return { action: 'none', diveDir: 1, interceptZ: gkPos.z };

  const timeToLine = distX / speedX;
  const predictedZ = ballPos.z + ballVel.z * timeToLine;
  const predictedY = ballPos.y + ballVel.y * timeToLine - 0.5 * 21 * timeToLine * timeToLine;

  if (Math.abs(predictedZ) > GOAL_HALF_WIDTH + 0.6 || predictedY > GOAL_HEIGHT + 0.4 || predictedY < -0.2) {
    return { action: 'none', diveDir: 1, interceptZ: predictedZ };
  }

  const gkReach = 2.0 + ((gkOvr - 75) / 25) * 1.1;
  const lateralGap = Math.abs(predictedZ - gkPos.z);
  const diveDir: -1 | 1 = predictedZ >= gkPos.z ? 1 : -1;

  if (distX < 4.5 && lateralGap <= gkReach && predictedY <= GOAL_HEIGHT + 0.25) {
    const catchThreshold = lateralGap < 1.15 && Math.hypot(ballVel.x, ballVel.z) < 22;
    return {
      action: catchThreshold ? 'catch' : 'parry',
      diveDir,
      interceptZ: predictedZ,
    };
  }

  return { action: 'none', diveDir, interceptZ: predictedZ };
}

export function computeStoppageMinutes(fouls: number, goals: number, corners: number): number {
  const raw = Math.round(fouls * 0.4 + goals * 0.5 + corners * 0.25);
  return Math.max(1, Math.min(4, raw));
}

export function computePlayerFormRating(params: {
  ovr: number;
  goals: number;
  assists: number;
  tackles: number;
  saves: number;
  passesAttempted: number;
  passesCompleted: number;
  yellowCards: number;
  redCard: boolean;
}): number {
  const acc = computePassingAccuracy(params.passesAttempted, params.passesCompleted);
  let score =
    6.2 +
    (params.ovr - 80) * 0.03 +
    params.goals * 1.15 +
    params.assists * 0.75 +
    params.tackles * 0.28 +
    params.saves * 0.45 +
    (acc - 75) * 0.015 -
    params.yellowCards * 0.35 -
    (params.redCard ? 1.5 : 0);
  score = Math.max(4.5, Math.min(10.0, score));
  return Number(score.toFixed(1));
}

