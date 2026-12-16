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

function pointToSegmentDist(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { perpDist: number; projRatio: number } {
  const sx = bx - ax;
  const sz = bz - az;
  const lenSq = sx * sx + sz * sz;
  if (lenSq < 1e-4) {
    return { perpDist: Math.hypot(px - ax, pz - az), projRatio: 0 };
  }
  const t = ((px - ax) * sx + (pz - az) * sz) / lenSq;
  const clamped = Math.max(0, Math.min(1, t));
  const cx = ax + sx * clamped;
  const cz = az + sz * clamped;
  return { perpDist: Math.hypot(px - cx, pz - cz), projRatio: t };
}

function computeCandidateThroughLead(
  passer: PlayerSimProxy,
  mate: PlayerSimProxy,
  opponents: PlayerSimProxy[],
  attackSign: number,
  isThroughBall: boolean,
): Vec2 {
  const oppGoalX = attackSign > 0 ? PITCH_HALF_LENGTH : -PITCH_HALF_LENGTH;

  if (!isThroughBall) {
    const rawDist = Math.hypot(mate.x - passer.x, mate.z - passer.z);
    const estFlight = Math.max(0.18, Math.min(0.65, rawDist / 20));
    return {
      x: Math.max(-PITCH_HALF_LENGTH + 2, Math.min(PITCH_HALF_LENGTH - 2, mate.x + mate.vx * estFlight * 0.55)),
      z: Math.max(-PITCH_HALF_WIDTH + 2, Math.min(PITCH_HALF_WIDTH - 2, mate.z + mate.vz * estFlight * 0.55)),
    };
  }

  // Solve realistic flight intercept time (~0.55s–1.45s) accounting for runner speed & turf drag
  const rawDist = Math.hypot(mate.x - passer.x, mate.z - passer.z);
  const estPassSpeed = Math.max(17, Math.min(27, 14.5 + rawDist * 0.36));
  const tFlight = Math.max(0.5, Math.min(1.42, rawDist / estPassSpeed));

  // Predict runner trajectory along their real velocity vector + smart forward space push
  const forwardVel = mate.vx * attackSign;
  const baseForwardLead =
    forwardVel > 2.0
      ? Math.min(5.4, 2.2 + forwardVel * 0.32)
      : mate.role === 'FWD' || mate.role === 'MID'
        ? 4.6
        : 2.8;

  let leadX = mate.x + mate.vx * tFlight * 0.88 + attackSign * baseForwardLead;
  let leadZ = mate.z + mate.vz * tFlight * 0.88;

  // Keep through balls safely short of the opposing goalkeeper (never gift it straight to GK)
  const gkBuffer = 11.5;
  if (attackSign > 0) {
    leadX = Math.min(leadX, Math.max(mate.x + 2.5, oppGoalX - gkBuffer));
    leadX = Math.min(leadX, PITCH_HALF_LENGTH - 2.5);
  } else {
    leadX = Math.max(leadX, Math.min(mate.x - 2.5, oppGoalX + gkBuffer));
    leadX = Math.max(leadX, -PITCH_HALF_LENGTH + 2.5);
  }

  // Space-seeking lateral channel adjustment away from the nearest closing defender
  let nearestOpp: PlayerSimProxy | null = null;
  let nearestOppDist = 6.2;
  for (const opp of opponents) {
    if (opp.role === 'GK') continue;
    const d = Math.hypot(opp.x - leadX, opp.z - leadZ);
    if (d < nearestOppDist) {
      nearestOppDist = d;
      nearestOpp = opp;
    }
  }
  if (nearestOpp) {
    const awaySign = leadZ >= nearestOpp.z ? 1 : -1;
    const nudge = Math.min(2.4, (6.2 - nearestOppDist) * 0.45);
    leadZ += awaySign * nudge;
  }

  return {
    x: Math.max(-PITCH_HALF_LENGTH + 2.5, Math.min(PITCH_HALF_LENGTH - 2.5, leadX)),
    z: Math.max(-PITCH_HALF_WIDTH + 2.5, Math.min(PITCH_HALF_WIDTH - 2.5, leadZ)),
  };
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
  let bestLead: Vec2 | null = null;
  let bestScore = -Infinity;
  let fallbackBest: PlayerSimProxy | null = null;
  let fallbackLead: Vec2 | null = null;
  let fallbackScore = -Infinity;

  const attackSign = passer.team === 'home' ? 1 : -1;

  for (const mate of teammates) {
    if (mate.id === passer.id) continue;
    if (isThroughBall && mate.role === 'GK') continue;

    const lead = computeCandidateThroughLead(passer, mate, opponents, attackSign, isThroughBall);
    const segX = isThroughBall ? lead.x - passer.x : mate.x - passer.x;
    const segZ = isThroughBall ? lead.z - passer.z : mate.z - passer.z;
    const rawDist = Math.hypot(mate.x - passer.x, mate.z - passer.z);
    const segDist = Math.hypot(segX, segZ);
    if (rawDist < 1.2 || segDist > 60) continue;

    const dirX = segX / Math.max(0.01, segDist);
    const dirZ = segZ / Math.max(0.01, segDist);
    const dot = dirX * nx + dirZ * nz;

    // Penalize obstructed passing corridor along the actual lead path
    let lanePenalty = 0;
    if (opponents.length > 0) {
      const endX = isThroughBall ? lead.x : mate.x;
      const endZ = isThroughBall ? lead.z : mate.z;
      for (const opp of opponents) {
        const { perpDist, projRatio } = pointToSegmentDist(opp.x, opp.z, passer.x, passer.z, endX, endZ);
        if (projRatio > 0.08 && projRatio < 0.96 && perpDist < 2.5) {
          lanePenalty += (2.5 - perpDist) * (isThroughBall ? 0.65 : 0.48);
        }
        if (isThroughBall) {
          const endClear = Math.hypot(opp.x - lead.x, opp.z - lead.z);
          if (opp.role === 'GK' && endClear < 7.5) {
            lanePenalty += (7.5 - endClear) * 0.42;
          } else if (endClear < 3.0) {
            lanePenalty += (3.0 - endClear) * 0.45;
          }
        }
      }
    }

    const forwardVelBonus = isThroughBall ? Math.max(-0.4, (mate.vx * attackSign) * 0.14) : 0;
    const forwardPosBonus = isThroughBall ? ((mate.x - passer.x) * attackSign) * 0.055 : 0;
    const roleBonus = isThroughBall ? (mate.role === 'FWD' ? 0.42 : mate.role === 'MID' ? 0.18 : 0) : 0;
    const distScore = 1 - Math.abs(segDist - (isThroughBall ? 23 : 13)) / 52;
    const score = dot * 2.25 + distScore + forwardPosBonus + forwardVelBonus + roleBonus - lanePenalty;

    if (dot >= -0.22 && score > bestScore) {
      bestScore = score;
      best = mate;
      bestLead = lead;
    }
    if (dot >= -0.72 && score > fallbackScore) {
      fallbackScore = score;
      fallbackBest = mate;
      fallbackLead = lead;
    }
  }

  const chosen = best ?? fallbackBest;
  const chosenLead = best ? bestLead : fallbackLead;
  if (!chosen || !chosenLead) return null;

  return {
    target: chosen,
    leadPoint: chosenLead,
  };
}

export interface ThroughPassTrajectoryResult {
  target: PlayerSimProxy | null;
  leadPoint: Vec2;
  vx: number;
  vy: number;
  vz: number;
  speed: number;
  curl: number;
  flightTime: number;
  lofted: boolean;
}

/**
 * Computes exact through-ball launch vector matching counter-attack runner speed,
 * turf friction decay, obstacle height clearance, and curl bend away from defenders.
 */
export function computeThroughPassTrajectory(params: {
  passer: PlayerSimProxy;
  teammates: PlayerSimProxy[];
  opponents: PlayerSimProxy[];
  aimDir: Vec2;
  weather: WeatherCondition;
  loftRequested?: boolean;
}): ThroughPassTrajectoryResult {
  const { passer, teammates, opponents, aimDir, weather, loftRequested = false } = params;
  const aimLen = Math.hypot(aimDir.x, aimDir.z);
  const attackSign = passer.team === 'home' ? 1 : -1;
  const nx = aimLen > 0.05 ? aimDir.x / aimLen : attackSign;
  const nz = aimLen > 0.05 ? aimDir.z / aimLen : 0;

  const found = findBestPassTarget(passer, teammates, aimDir, true, opponents);
  const leadPoint = found
    ? found.leadPoint
    : {
        x: Math.max(-PITCH_HALF_LENGTH + 3, Math.min(PITCH_HALF_LENGTH - 3, passer.x + nx * 21)),
        z: Math.max(-PITCH_HALF_WIDTH + 3, Math.min(PITCH_HALF_WIDTH - 3, passer.z + nz * 21)),
      };

  const dx = leadPoint.x - passer.x;
  const dz = leadPoint.z - passer.z;
  const dist = Math.max(2, Math.hypot(dx, dz));
  const ux = dx / dist;
  const uz = dz / dist;

  // Check if an opponent defender blocks the direct ground corridor
  let laneBlockerSide = 0;
  let tightLaneObstacle = false;
  for (const opp of opponents) {
    if (opp.role === 'GK') continue;
    const { perpDist, projRatio } = pointToSegmentDist(
      opp.x,
      opp.z,
      passer.x,
      passer.z,
      leadPoint.x,
      leadPoint.z,
    );
    if (projRatio > 0.14 && projRatio < 0.86 && perpDist < 1.75) {
      tightLaneObstacle = true;
      const cross = (opp.x - passer.x) * uz - (opp.z - passer.z) * ux;
      laneBlockerSide = cross >= 0 ? 1 : -1;
      break;
    }
  }

  const turf = getTurfPhysicsModifiers(weather);
  // Compensate initial ground speed for turf friction so the ball arrives at intercept point cleanly
  const desiredFlight = Math.max(0.45, Math.min(1.45, dist / 20.5));
  const dragCompensation = 1 + turf.rollingDecay * desiredFlight * 0.28;
  const lofted = Boolean(loftRequested || (tightLaneObstacle && dist > 16));
  const launchSpeed = Math.max(
    14.5,
    Math.min(28.5, (dist / desiredFlight) * (lofted ? 0.94 : dragCompensation * 0.92)),
  );
  const vy = lofted ? Math.max(3.4, Math.min(7.2, 2.2 + dist * 0.14)) : 0.56;
  const curl = laneBlockerSide !== 0 ? laneBlockerSide * 3.2 : 0;

  return {
    target: found?.target ?? null,
    leadPoint,
    vx: ux * launchSpeed,
    vy,
    vz: uz * launchSpeed,
    speed: launchSpeed,
    curl,
    flightTime: desiredFlight,
    lofted,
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
    const wingCrossSetup =
      owner.id !== player.id &&
      (attackSign > 0 ? ballPos.x > 24 : ballPos.x < -24) &&
      Math.abs(ballPos.z) > 15;

    if (wingCrossSetup && (player.role === 'FWD' || player.role === 'MID')) {
      const boxBaseX = attackSign > 0 ? PITCH_HALF_LENGTH - 8.5 : -PITCH_HALF_LENGTH + 8.5;
      const legalBoxX = attackSign > 0
        ? Math.min(boxBaseX, Math.max(ballPos.x - 1.5, offsideLineX - 0.9))
        : Math.max(boxBaseX, Math.min(ballPos.x + 1.5, offsideLineX + 0.9));
      const ballSide = Math.sign(ballPos.z) || 1;
      // Near-post, central penalty-spot, or far-post box run depending on player slot
      const targetZ =
        homeSlot.z * ballSide > 6
          ? ballSide * 2.4 // near-post dart
          : Math.abs(homeSlot.z) <= 6
            ? 0 // penalty spot
            : -ballSide * 4.4; // far-post header run
      return {
        x: Math.max(-48, Math.min(48, legalBoxX)),
        z: targetZ,
      };
    }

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

  // Defending out-of-possession: compact defensive block + goal-side cover shadow (no swarm chasing)
  const ownGoalX = attackSign > 0 ? -PITCH_HALF_LENGTH : PITCH_HALF_LENGTH;
  const compactFactor = mentality === 'attacking' ? 0.62 : mentality === 'defensive' ? 0.42 : 0.52;
  const coverPullX = player.role === 'DEF' ? (ownGoalX - ballPos.x) * 0.58 : (ownGoalX - ballPos.x) * compactFactor;
  const blockX = homeSlot.x * 0.62 + (ballPos.x + coverPullX) * 0.38 - attackSign * 3.5;
  const blockZ = homeSlot.z * 0.64 + ballPos.z * 0.36;
  return {
    x: Math.max(-46, Math.min(46, blockX)),
    z: Math.max(-31, Math.min(31, blockZ)),
  };
}

export function computeGoalkeeperPositionTarget(params: {
  team: 'home' | 'away';
  ballPos: Vec2;
  ownerTeam: 'home' | 'away' | null;
  rushActive: boolean;
}): Vec2 {
  const { team, ballPos, ownerTeam, rushActive } = params;
  const lineX = team === 'home' ? -PITCH_HALF_LENGTH : PITCH_HALF_LENGTH;
  const inward = team === 'home' ? 1 : -1;

  if (rushActive) {
    const dx = ballPos.x - lineX;
    const clampedX = team === 'home'
      ? Math.max(lineX + 1.2, Math.min(lineX + 24, ballPos.x))
      : Math.min(lineX - 1.2, Math.max(lineX - 24, ballPos.x));
    const dz = Math.max(-PENALTY_AREA_HALF_WIDTH * 0.75, Math.min(PENALTY_AREA_HALF_WIDTH * 0.75, ballPos.z));
    return {
      x: Math.abs(dx) < 1 ? lineX + inward * 1.6 : clampedX,
      z: dz,
    };
  }

  // Bisect the shooting angle between ball and center of goal
  const dxFromGoal = Math.max(2, Math.abs(ballPos.x - lineX));
  const threatening =
    (team === 'home' && ballPos.x < 0 && ownerTeam !== 'home') ||
    (team === 'away' && ballPos.x > 0 && ownerTeam !== 'away');
  const stepOut = threatening
    ? Math.max(1.5, Math.min(8.2, dxFromGoal * 0.22))
    : Math.max(1.8, Math.min(6.5, dxFromGoal * 0.12));

  const targetX = lineX + inward * stepOut;
  const ratio = stepOut / dxFromGoal;
  const rawZ = ballPos.z * ratio * 1.45;
  const targetZ = Math.max(-GOAL_HALF_WIDTH + 0.55, Math.min(GOAL_HALF_WIDTH - 0.55, rawZ));
  return { x: targetX, z: targetZ };
}

export type GoalkeeperSaveZone = 'low_ground' | 'mid_catch' | 'top_corner_dive' | 'foot_block';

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
  interceptY: number;
  saveZone: GoalkeeperSaveZone;
  reboundVel: { vx: number; vy: number; vz: number };
} {
  const { gkPos, gkOvr, ballPos, ballVel, goalLineX } = params;
  const outwardX = goalLineX > 0 ? -1 : 1;
  const zeroRebound = { vx: 0, vy: 0, vz: 0 };
  const towardGoal = goalLineX > 0 ? ballVel.x > 5.5 : ballVel.x < -5.5;
  if (!towardGoal) {
    return {
      action: 'none',
      diveDir: 1,
      interceptZ: gkPos.z,
      interceptY: 0.9,
      saveZone: 'mid_catch',
      reboundVel: zeroRebound,
    };
  }

  const distX = Math.abs(goalLineX - ballPos.x);
  const speedX = Math.abs(ballVel.x);
  if (distX > 22 || speedX < 5.5) {
    return {
      action: 'none',
      diveDir: 1,
      interceptZ: gkPos.z,
      interceptY: 0.9,
      saveZone: 'mid_catch',
      reboundVel: zeroRebound,
    };
  }

  const timeToLine = distX / speedX;
  const predictedZ = ballPos.z + ballVel.z * timeToLine;
  const predictedY = ballPos.y + ballVel.y * timeToLine - 0.5 * 21 * timeToLine * timeToLine;

  if (Math.abs(predictedZ) > GOAL_HALF_WIDTH + 0.85 || predictedY > GOAL_HEIGHT + 0.55 || predictedY < -0.25) {
    return {
      action: 'none',
      diveDir: 1,
      interceptZ: predictedZ,
      interceptY: Math.max(0.2, predictedY),
      saveZone: 'mid_catch',
      reboundVel: zeroRebound,
    };
  }

  const gkReach = 2.6 + ((gkOvr - 75) / 25) * 1.25;
  const lateralGap = Math.abs(predictedZ - gkPos.z);
  const diveDir: -1 | 1 = predictedZ >= gkPos.z ? 1 : -1;
  const clampedY = Math.max(0.22, Math.min(GOAL_HEIGHT + 0.25, predictedY));

  const saveZone: GoalkeeperSaveZone =
    clampedY <= 0.55 && lateralGap < 1.15
      ? 'foot_block'
      : clampedY <= 0.85
        ? 'low_ground'
        : clampedY >= 1.65 || lateralGap > 1.4
          ? 'top_corner_dive'
          : 'mid_catch';

  if (distX < 7.8 && lateralGap <= gkReach && predictedY <= GOAL_HEIGHT + 0.35) {
    const ballSpeed = Math.hypot(ballVel.x, ballVel.z);
    const catchThreshold = lateralGap < 1.28 && ballSpeed < 22.8 && clampedY < 1.75;
    const action = catchThreshold ? 'catch' : 'parry';
    const parryOutSpeed = Math.max(8.5, Math.min(13.5, ballSpeed * 0.42));
    const parryWideSpeed = Math.max(6.8, Math.min(11.5, 6.8 + lateralGap * 1.6));
    const reboundVel =
      action === 'parry'
        ? {
            vx: outwardX * parryOutSpeed,
            vy: saveZone === 'foot_block' ? 2.4 : saveZone === 'top_corner_dive' ? 4.8 : 3.6,
            vz: diveDir * parryWideSpeed,
          }
        : zeroRebound;

    return {
      action,
      diveDir,
      interceptZ: Math.max(-GOAL_HALF_WIDTH - 0.3, Math.min(GOAL_HALF_WIDTH + 0.3, predictedZ)),
      interceptY: clampedY,
      saveZone,
      reboundVel,
    };
  }

  return {
    action: 'none',
    diveDir,
    interceptZ: predictedZ,
    interceptY: clampedY,
    saveZone,
    reboundVel: zeroRebound,
  };
}

export function computeCrossDelivery(params: {
  crosser: PlayerSimProxy;
  teammates: PlayerSimProxy[];
  attackingRight: boolean;
  aimDir: Vec2;
  preferLowCutback?: boolean;
}): { vx: number; vy: number; vz: number; curl: number; targetId: string | null; isLowCutback: boolean } {
  const { crosser, teammates, attackingRight, aimDir, preferLowCutback = false } = params;
  const goalX = attackingRight ? PITCH_HALF_LENGTH : -PITCH_HALF_LENGTH;
  const inward = attackingRight ? -1 : 1;

  let bestMate: PlayerSimProxy | null = null;
  let bestScore = -Infinity;
  for (const m of teammates) {
    if (m.id === crosser.id || m.role === 'GK') continue;
    const distFromGoal = Math.abs(goalX - m.x);
    if (distFromGoal > 28) continue;
    const boxScore =
      (28 - distFromGoal) * 0.45 +
      (m.role === 'FWD' ? 8 : m.role === 'MID' ? 4 : 0) +
      Math.max(0, Math.abs(m.z - crosser.z) * 0.35);
    if (boxScore > bestScore) {
      bestScore = boxScore;
      bestMate = m;
    }
  }

  const defaultBoxX = goalX + inward * 10.5;
  const aimLen = Math.hypot(aimDir.x, aimDir.z);
  const defaultBoxZ =
    aimLen > 0.15
      ? Math.max(-6, Math.min(6, (aimDir.z / aimLen) * 5.5))
      : crosser.z > 0
        ? -2.8
        : 2.8;

  const targetX = bestMate
    ? Math.max(-PITCH_HALF_LENGTH + 3, Math.min(PITCH_HALF_LENGTH - 3, bestMate.x + (attackingRight ? 2.0 : -2.0) + bestMate.vx * 0.32))
    : defaultBoxX;
  const targetZ = bestMate
    ? Math.max(-PENALTY_AREA_HALF_WIDTH * 0.75, Math.min(PENALTY_AREA_HALF_WIDTH * 0.75, bestMate.z + bestMate.vz * 0.32))
    : defaultBoxZ;

  const dx = targetX - crosser.x;
  const dz = targetZ - crosser.z;
  const dist = Math.max(4, Math.hypot(dx, dz));
  const deepByline = Math.abs(goalX - crosser.x) < 11.5 && Math.abs(goalX - targetX) > Math.abs(goalX - crosser.x) + 1.2;
  const isLowCutback = Boolean(preferLowCutback || (deepByline && dist < 17));
  const flightTime = isLowCutback
    ? Math.max(0.42, Math.min(0.88, dist / 22.5))
    : Math.max(0.58, Math.min(1.35, dist / 19.5));
  // Gravity is 21 m/s^2: whipped aerial crosses arrive at header height (~1.55m), low cutbacks stay crisp & fast
  const vy = isLowCutback ? 1.85 : 0.5 * 21 * flightTime * 0.86;
  const vx = dx / flightTime;
  const vz = dz / flightTime;
  const curl = (crosser.z > 0 ? -1 : 1) * (attackingRight ? (isLowCutback ? 2.4 : 5.2) : isLowCutback ? -2.4 : -5.2);

  return { vx, vy, vz, curl, targetId: bestMate?.id ?? null, isLowCutback };
}

export function computeFinesseShotVelocity(
  shooterPos: Vec2,
  aimDir: Vec2,
  targetGoalX: number,
  power01: number,
): { vx: number; vy: number; vz: number; curl: number } {
  const clampedPower = Math.max(0.25, Math.min(1, power01));
  const dx = targetGoalX - shooterPos.x;
  const aimLen = Math.hypot(aimDir.x, aimDir.z);
  const preferredSide = aimLen > 0.15 && Math.abs(aimDir.z) > 0.12
    ? Math.sign(aimDir.z)
    : shooterPos.z >= 0
      ? -1
      : 1;
  const targetCornerZ = preferredSide * (GOAL_HALF_WIDTH * 0.84);
  const dz = targetCornerZ - shooterPos.z;
  const dist = Math.hypot(dx, dz) || 1;
  const speed = 20 + clampedPower * 13.5;
  const vy = 2.6 + clampedPower * 4.9;
  const curl = -preferredSide * (targetGoalX > 0 ? 7.2 : -7.2);

  return {
    vx: (dx / dist) * speed,
    vy,
    vz: (dz / dist) * speed,
    curl,
  };
}

export function checkPassInterception(params: {
  interceptorPos: Vec2;
  interceptorVel: Vec2;
  ballPos: { x: number; y: number; z: number };
  ballVel: { x: number; y: number; z: number };
  reachMeters?: number;
}): boolean {
  const { interceptorPos, ballPos, ballVel, reachMeters = 1.22 } = params;
  if (ballPos.y > 1.95) return false;
  const speed = Math.hypot(ballVel.x, ballVel.z);
  if (speed < 3.5) return false;
  const dist = Math.hypot(interceptorPos.x - ballPos.x, interceptorPos.z - ballPos.z);
  if (dist > reachMeters) return false;
  const towardDefender =
    (interceptorPos.x - ballPos.x) * (ballVel.x / speed) +
    (interceptorPos.z - ballPos.z) * (ballVel.z / speed);
  return towardDefender > -0.85 || dist < reachMeters * 0.72;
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

// --- Phase 1: Locomotion, Inertia, Directional Movement, Dribbling & Input Response ---

export interface ShapedStickInput {
  x: number;
  z: number;
  magnitude: number;
}

/**
 * Conditions raw analog stick / keyboard / gamepad input with a radial deadzone
 * and progressive precision curve so micro-tilts produce smooth walking/jogging
 * without jitter, while full tilts reach responsive sprint angles immediately.
 */
export function shapeAnalogStickInput(
  rawX: number,
  rawZ: number,
  deadzone = 0.08,
): ShapedStickInput {
  const len = Math.hypot(rawX, rawZ);
  if (len <= deadzone || !Number.isFinite(len)) {
    return { x: 0, z: 0, magnitude: 0 };
  }
  const clampedLen = Math.min(1, len);
  const remapped = Math.min(1, (clampedLen - deadzone) / Math.max(0.01, 1 - deadzone));
  // Smooth progressive curve: fine micro-control at low tilt, linear snap toward outer ring
  const curved = remapped * 0.65 + remapped * remapped * 0.35;
  const invLen = 1 / len;
  return {
    x: rawX * invLen * curved,
    z: rawZ * invLen * curved,
    magnitude: curved,
  };
}

export interface LocomotionStepParams {
  vx: number;
  vz: number;
  inputX: number;
  inputZ: number;
  sprint: boolean;
  stamina: number;
  hasBall: boolean;
  stats: {
    pace: number;
    dribbling: number;
    physical: number;
  };
  weather: WeatherCondition;
  dt: number;
}

export interface LocomotionStepResult {
  vx: number;
  vz: number;
  speed: number;
  isSprinting: boolean;
  isBraking: boolean;
  leanForward: number;
  bankSide: number;
}

/**
 * Steps player horizontal velocity using realistic acceleration, active braking,
 * physical inertia on sharp direction cuts, attribute scaling, and turf grip.
 */
export function stepLocomotionKinematics(params: LocomotionStepParams): LocomotionStepResult {
  const { vx, vz, inputX, inputZ, sprint, stamina, hasBall, stats, weather, dt } = params;
  const clampedDt = Math.max(0, Math.min(0.05, dt));
  if (clampedDt === 0) {
    const sp = Math.hypot(vx, vz);
    return {
      vx,
      vz,
      speed: sp,
      isSprinting: false,
      isBraking: false,
      leanForward: 0,
      bankSide: 0,
    };
  }

  const turf = getTurfPhysicsModifiers(weather);
  const inputLen = Math.min(1, Math.hypot(inputX, inputZ));
  const hasInput = inputLen > 0.04;

  // Attribute-based top speed & distinct R2 sprint burst (normal run ~6.2-6.9 m/s, R2 sprint ~8.0-9.9 m/s)
  const baseTopSpeed = (6.15 + (stats.pace - 75) * 0.055) * turf.sprintMultiplier;
  const canSprint = hasInput && sprint && stamina > 6;
  const fatigueBoost = canSprint
    ? 1.18 + Math.min(1, Math.max(0, (stamina - 6) / 34)) * 0.22
    : 1.0;

  // On-ball dribbling retains speed proportional to player's dribbling skill
  const dribbleControlNorm = Math.max(0, Math.min(1, (stats.dribbling - 65) / 34));
  const dribbleSpeedFactor = hasBall
    ? canSprint
      ? 0.87 + dribbleControlNorm * 0.08
      : 0.92 + dribbleControlNorm * 0.06
    : 1.0;

  const targetSpeed = hasInput ? inputLen * baseTopSpeed * fatigueBoost * dribbleSpeedFactor : 0;
  const nx = hasInput ? inputX / inputLen : 0;
  const nz = hasInput ? inputZ / inputLen : 0;
  const targetVx = nx * targetSpeed;
  const targetVz = nz * targetSpeed;

  const currSpeed = Math.hypot(vx, vz);

  // Weather grip affects traction for sharp accelerations and hard stops
  const turfGrip = weather === 'rain' ? 0.88 : weather === 'overcast_fog' ? 0.95 : 1.0;
  const agilityNorm = Math.max(0, Math.min(1, (stats.dribbling * 0.6 + stats.pace * 0.4 - 65) / 34));
  const powerNorm = Math.max(0, Math.min(1, (stats.physical - 65) / 34));

  // Crisp initial burst from low speeds so player response feels snappy
  const startBoost = currSpeed < 3.0 ? 1.38 : 1.0;
  const accelRate = (17.2 + agilityNorm * 4.8 + powerNorm * 2.4) * (hasBall ? 0.95 : 1.0) * turfGrip * startBoost;
  const brakeRate = (21.0 + powerNorm * 4.2 + agilityNorm * 2.5) * turfGrip;

  let nextVx = vx;
  let nextVz = vz;
  let isBraking = false;

  if (!hasInput) {
    // Active braking/deceleration back to standstill without endless micro-sliding
    const decelStep = brakeRate * clampedDt;
    if (currSpeed <= decelStep + 0.08) {
      nextVx = 0;
      nextVz = 0;
    } else {
      const keep = (currSpeed - decelStep) / currSpeed;
      nextVx = vx * keep;
      nextVz = vz * keep;
      isBraking = currSpeed > 2.2;
    }
  } else {
    const dirDot = currSpeed > 0.25 ? (vx / currSpeed) * nx + (vz / currSpeed) * nz : 1;
    // Sharp reversal or heavy cut above jogging speed engages braking inertia before accelerating into the new heading
    const isSharpCut = currSpeed > 3.9 && dirDot < 0.15;
    if (isSharpCut) {
      isBraking = dirDot < -0.2;
    }

    const effectiveRate = isSharpCut
      ? brakeRate * (dirDot < -0.2 ? 1.28 : 1.08)
      : targetSpeed < currSpeed - 0.5
        ? brakeRate * 0.92
        : dirDot >= 0.35 && currSpeed > 2.0
          ? accelRate * 1.12
          : accelRate;

    const diffX = targetVx - vx;
    const diffZ = targetVz - vz;
    const diffLen = Math.hypot(diffX, diffZ);
    const maxDelta = effectiveRate * clampedDt;

    if (diffLen <= maxDelta) {
      nextVx = targetVx;
      nextVz = targetVz;
    } else {
      nextVx = vx + (diffX / diffLen) * maxDelta;
      nextVz = vz + (diffZ / diffLen) * maxDelta;
    }
  }

  const nextSpeed = Math.hypot(nextVx, nextVz);
  const dvx = (nextVx - vx) / clampedDt;
  const dvz = (nextVz - vz) / clampedDt;

  // Project acceleration onto velocity/input heading for physical forward pitch & lateral banking lean
  const refX = nextSpeed > 0.35 ? nextVx / nextSpeed : nx;
  const refZ = nextSpeed > 0.35 ? nextVz / nextSpeed : nz;
  const forwardAccel = dvx * refX + dvz * refZ;
  const lateralAccel = dvx * refZ - dvz * refX;

  const baseLean = nextSpeed > 0.4 ? Math.min(0.11, nextSpeed * 0.011) : 0;
  const accelPitch = Math.max(-0.14, Math.min(0.08, forwardAccel * 0.0045));
  const leanForward = Math.max(-0.14, Math.min(0.17, baseLean + accelPitch));
  const bankSide = Math.max(-0.18, Math.min(0.18, lateralAccel * 0.0065));

  return {
    vx: nextVx,
    vz: nextVz,
    speed: nextSpeed,
    isSprinting: canSprint && nextSpeed > 6.6,
    isBraking,
    leanForward,
    bankSide,
  };
}

export type LocomotionMoveMode = 'idle' | 'forward' | 'strafe' | 'backpedal';

export interface DirectionalFacingResult {
  facing: number;
  moveMode: LocomotionMoveMode;
  forwardSpeed: number;
  strafeSpeed: number;
}

/**
 * Resolves smooth angular turning rate and tactical strafe/backpedal orientation
 * so players turn with momentum (never instant robotic snaps) and defenders/keepers
 * can sidestep or backpedal while keeping eyes on the ball.
 */
export function resolveMovementFacingAndTurn(params: {
  currentFacing: number;
  vx: number;
  vz: number;
  playerX: number;
  playerZ: number;
  ballX: number;
  ballZ: number;
  hasBall: boolean;
  teamHasBall: boolean;
  isGk: boolean;
  isUserControlled?: boolean;
  dribblingStat: number;
  dt: number;
}): DirectionalFacingResult {
  const {
    currentFacing,
    vx,
    vz,
    playerX,
    playerZ,
    ballX,
    ballZ,
    hasBall,
    teamHasBall,
    isGk,
    isUserControlled = false,
    dribblingStat,
    dt,
  } = params;
  const clampedDt = Math.max(0, Math.min(0.05, dt));
  const speed = Math.hypot(vx, vz);

  const toBallX = ballX - playerX;
  const toBallZ = ballZ - playerZ;
  const distToBall = Math.hypot(toBallX, toBallZ);
  const velDotToBall =
    speed > 0.25 && distToBall > 0.2
      ? (vx / speed) * (toBallX / distToBall) + (vz / speed) * (toBallZ / distToBall)
      : 1;

  // Determine tactical target facing:
  // - Goalkeepers always track the ball while sidestepping/backpedaling
  // - AI defenders jockey facing the ball when holding defensive shape near the ball
  // - User-controlled players run freely along stick heading (jockey only when creeping slowly in tight close-up defense)
  let targetFacing = currentFacing;
  const isJockeyingDefender =
    !isGk &&
    !hasBall &&
    !teamHasBall &&
    distToBall > 0.4 &&
    (isUserControlled
      ? distToBall < 3.4 && speed < 2.1 && velDotToBall > -0.15
      : distToBall < 12 && speed < 5.2 && velDotToBall > -0.5);

  if (isGk && distToBall > 0.2) {
    targetFacing = Math.atan2(toBallX, toBallZ);
  } else if (isJockeyingDefender) {
    targetFacing = Math.atan2(toBallX, toBallZ);
  } else if (speed > 0.2) {
    targetFacing = Math.atan2(vx, vz);
  }

  let angleDiff = targetFacing - currentFacing;
  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
  while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

  // Agility dictates turn rate; fast sprinting slightly widens turn arc cleanly without lagging sideways
  const agility = 0.85 + Math.max(0, Math.min(1, (dribblingStat - 65) / 34)) * 0.45;
  const speedTurnDamp = 1 / (1 + Math.max(0, speed - 4.5) * 0.065);
  const turnRate = (isGk ? 15 : 15.5 * agility * speedTurnDamp);
  const maxStep = turnRate * clampedDt;

  let nextFacing = currentFacing;
  if (Math.abs(angleDiff) <= maxStep) {
    nextFacing = targetFacing;
  } else {
    nextFacing += Math.sign(angleDiff) * maxStep;
  }
  while (nextFacing > Math.PI) nextFacing -= Math.PI * 2;
  while (nextFacing < -Math.PI) nextFacing += Math.PI * 2;

  if (speed <= 0.25) {
    return {
      facing: nextFacing,
      moveMode: 'idle',
      forwardSpeed: 0,
      strafeSpeed: 0,
    };
  }

  const fX = Math.sin(nextFacing);
  const fZ = Math.cos(nextFacing);
  const forwardSpeed = vx * fX + vz * fZ;
  const strafeSpeed = vx * fZ - vz * fX;

  let moveMode: LocomotionMoveMode = 'forward';
  if (forwardSpeed < -0.65 && Math.abs(forwardSpeed) >= Math.abs(strafeSpeed) * 0.8) {
    moveMode = 'backpedal';
  } else if (Math.abs(strafeSpeed) > Math.abs(forwardSpeed) * 1.15 && Math.abs(strafeSpeed) > 0.55) {
    moveMode = 'strafe';
  }

  return {
    facing: nextFacing,
    moveMode,
    forwardSpeed,
    strafeSpeed,
  };
}

export interface DribbleBallState {
  ballX: number;
  ballZ: number;
  knockImpulse: number;
}

/**
 * Couples ball position cleanly to the dribbler's footwork cadence (`gaitPhase`),
 * current velocity, heading direction, and normal close-control vs sprint knock-on style.
 */
export function computeDribbleBallState(params: {
  playerX: number;
  playerZ: number;
  vx: number;
  vz: number;
  facing: number;
  gaitPhase: number;
  isSprinting: boolean;
  dribblingStat: number;
}): DribbleBallState {
  const { playerX, playerZ, vx, vz, facing, gaitPhase, isSprinting, dribblingStat } = params;
  const speed = Math.hypot(vx, vz);
  const forwardX = Math.sin(facing);
  const forwardZ = Math.cos(facing);
  const rightX = forwardZ;
  const rightZ = -forwardX;

  const skillNorm = Math.max(0, Math.min(1, (dribblingStat - 65) / 34));
  const sprintTouch = isSprinting && speed > 6.6;

  // Foot tap rhythm driven directly by advancing gaitPhase
  const footSwing = Math.sin(gaitPhase);
  const footTouchPulse = Math.max(0, footSwing);
  const lateralSwing = Math.cos(gaitPhase * 0.5);

  // Close control keeps the ball tight under the toes; sprint knock-on pushes it ahead in stride
  const baseLead = speed < 0.35
    ? 0.52
    : sprintTouch
      ? 0.72 + Math.min(0.24, (speed - 6.6) * 0.05) + footTouchPulse * (0.24 - skillNorm * 0.06)
      : 0.55 + Math.min(0.1, speed * 0.014) + footTouchPulse * 0.09;

  // Subtle alternating touch left/right foot + slight turn lag on sudden cuts
  const lateralLead = speed < 0.35 ? 0.05 : lateralSwing * (sprintTouch ? 0.13 : 0.085);
  const turnSlip =
    speed > 1.5
      ? (1 - skillNorm * 0.55) * 0.04 * ((vx / speed) * rightX + (vz / speed) * rightZ) * speed
      : 0;

  return {
    ballX: playerX + forwardX * baseLead + rightX * (lateralLead + turnSlip),
    ballZ: playerZ + forwardZ * baseLead + rightZ * (lateralLead + turnSlip),
    knockImpulse: sprintTouch ? footTouchPulse : footTouchPulse * 0.45,
  };
}

// --- Phase 2: Sub-Stepped Ball Physics, Turn/Brake Classification, Stance Shots & Support Spots ---

export interface BallPhysicsStepParams {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  curl: number;
  ballRadius?: number;
  weather: WeatherCondition;
  dt: number;
  maxSubstepTravelM?: number;
  maxSubsteps?: number;
}

export interface BallPhysicsStepResult {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  curl: number;
  substeps: number;
  hitPost: boolean;
  hitCrossbar: boolean;
}

/**
 * Integrates free-ball trajectory with velocity-adaptive sub-stepping (preventing tunneling),
 * Magnus curl, weather-aware turf bounce/rolling drag, and cylindrical goalpost & crossbar reflections.
 */
export function stepBallPhysicsSubstepped(params: BallPhysicsStepParams): BallPhysicsStepResult {
  const {
    weather,
    dt,
    ballRadius = 0.22,
    maxSubstepTravelM = 0.25,
    maxSubsteps = 4,
  } = params;
  const clampedDt = Math.max(0, Math.min(0.05, dt));
  let x = params.x;
  let y = params.y;
  let z = params.z;
  let vx = params.vx;
  let vy = params.vy;
  let vz = params.vz;
  let curl = params.curl;

  if (clampedDt === 0) {
    return { x, y, z, vx, vy, vz, curl, substeps: 1, hitPost: false, hitCrossbar: false };
  }

  const speed3d = Math.hypot(vx, vy, vz);
  const substeps = Math.max(
    1,
    Math.min(maxSubsteps, Math.ceil((speed3d * clampedDt) / Math.max(0.1, maxSubstepTravelM))),
  );
  const subDt = clampedDt / substeps;
  const turf = getTurfPhysicsModifiers(weather);
  const postRadius = 0.08 + ballRadius;
  let hitPost = false;
  let hitCrossbar = false;

  for (let s = 0; s < substeps; s++) {
    if (Math.abs(curl) > 0.05) {
      const horiz = Math.hypot(vx, vz);
      if (horiz > 3) {
        const perpX = -vz / horiz;
        const perpZ = vx / horiz;
        vx += perpX * curl * subDt;
        vz += perpZ * curl * subDt;
      }
      curl *= Math.exp(-0.9 * subDt);
    }

    vy -= 21 * subDt;
    x += vx * subDt;
    y += vy * subDt;
    z += vz * subDt;

    if (y <= ballRadius) {
      y = ballRadius;
      if (vy < -2.0) {
        vy = -vy * turf.bounceRestitution;
      } else {
        vy = 0;
      }
      curl *= Math.pow(0.6, subDt / clampedDt);
      const friction = Math.exp(-turf.rollingDecay * subDt);
      vx *= friction;
      vz *= friction;
    } else {
      const airDrag = Math.exp(-0.22 * subDt);
      vx *= airDrag;
      vz *= airDrag;
    }

    // Cylindrical collision vs vertical goalposts & horizontal crossbar at both goal lines
    for (const gx of [-PITCH_HALF_LENGTH, PITCH_HALF_LENGTH]) {
      for (const gz of [-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH]) {
        if (y <= GOAL_HEIGHT + postRadius) {
          const dx = x - gx;
          const dz = z - gz;
          const d = Math.hypot(dx, dz);
          if (d < postRadius) {
            const nx = d > 1e-4 ? dx / d : Math.sign(-gx);
            const nz = d > 1e-4 ? dz / d : 0;
            const vn = vx * nx + vz * nz;
            if (vn < 0) {
              vx -= 1.7 * vn * nx;
              vz -= 1.7 * vn * nz;
            }
            x = gx + nx * (postRadius + 0.02);
            z = gz + nz * (postRadius + 0.02);
            hitPost = true;
          }
        }
      }

      if (Math.abs(z) <= GOAL_HALF_WIDTH + 0.1) {
        const dx = x - gx;
        const dy = y - GOAL_HEIGHT;
        const d = Math.hypot(dx, dy);
        if (d < postRadius) {
          const nx = d > 1e-4 ? dx / d : Math.sign(-gx);
          const ny = d > 1e-4 ? dy / d : 1;
          const vn = vx * nx + vy * ny;
          if (vn < 0) {
            vx -= 1.72 * vn * nx;
            vy -= 1.72 * vn * ny;
          }
          x = gx + nx * (postRadius + 0.02);
          y = GOAL_HEIGHT + ny * (postRadius + 0.02);
          hitCrossbar = true;
        }
      }
    }
    // Goal-net interior damping: once ball crosses goal line inside goal frame, nylon net slows it softly
    if (
      Math.abs(x) > PITCH_HALF_LENGTH + ballRadius &&
      Math.abs(z) < GOAL_HALF_WIDTH &&
      y < GOAL_HEIGHT
    ) {
      const netDrag = Math.exp(-4.6 * subDt);
      vx *= netDrag;
      vz *= netDrag;
    }
  }

  return { x, y, z, vx, vy, vz, curl, substeps, hitPost, hitCrossbar };
}

export type TurnBrakeTrigger = 'none' | 'brake' | 'turn_left' | 'turn_right' | 'turn_180';

/**
 * Classifies sharp cuts (`turn_left`, `turn_right`, `turn_180`) and hard stops (`brake`)
 * from velocity/facing/input shifts without interrupting normal 90° WASD running.
 */
export function detectLocomotionTurnOrBrake(params: {
  prevVx: number;
  prevVz: number;
  nextVx: number;
  nextVz: number;
  facing: number;
  inputX: number;
  inputZ: number;
  isBraking: boolean;
}): TurnBrakeTrigger {
  const prevSpeed = Math.hypot(params.prevVx, params.prevVz);
  const nextSpeed = Math.hypot(params.nextVx, params.nextVz);
  const inputLen = Math.hypot(params.inputX, params.inputZ);

  if (inputLen < 0.08 && params.isBraking && prevSpeed > 6.2 && nextSpeed > 0.6) {
    return 'brake';
  }

  if (inputLen >= 0.25 && prevSpeed > 4.8) {
    const fX = Math.sin(params.facing);
    const fZ = Math.cos(params.facing);
    const inNx = params.inputX / inputLen;
    const inNz = params.inputZ / inputLen;
    const dot = fX * inNx + fZ * inNz;
    if (dot < -0.55) {
      return 'turn_180';
    }
    if (dot < -0.15 && prevSpeed > 5.8) {
      // Cross product sign selects sharp cut direction only on steep reversals (>100°)
      const cross = fX * inNz - fZ * inNx;
      return cross >= 0 ? 'turn_right' : 'turn_left';
    }
  }

  return 'none';
}

/**
 * Computes shot velocity taking into account shooter balance/facing alignment,
 * movement momentum, shooting attribute, and finesse curve vs driven power.
 */
export function computeStanceAdjustedShotVelocity(params: {
  shooterPos: Vec2;
  shooterVel: Vec2;
  shooterFacing: number;
  aimDir: Vec2;
  targetGoalX: number;
  power01: number;
  shootingStat: number;
  isFinesse: boolean;
  isLofted?: boolean;
}): { vx: number; vy: number; vz: number; curl: number; shotQuality01: number } {
  const {
    shooterPos,
    shooterVel,
    shooterFacing,
    aimDir,
    targetGoalX,
    power01,
    shootingStat,
    isFinesse,
    isLofted = false,
  } = params;

  const base = isFinesse
    ? computeFinesseShotVelocity(shooterPos, aimDir, targetGoalX, power01)
    : { ...computeShotVelocity(shooterPos, aimDir, targetGoalX, power01, isLofted), curl: 0 };

  const dxGoal = targetGoalX - shooterPos.x;
  const dzGoal = -shooterPos.z;
  const gLen = Math.hypot(dxGoal, dzGoal) || 1;
  const fX = Math.sin(shooterFacing);
  const fZ = Math.cos(shooterFacing);
  const alignDot = (fX * dxGoal + fZ * dzGoal) / gLen;
  const balanceFactor = Math.max(0.55, Math.min(1.0, 0.72 + alignDot * 0.28));
  const skillFactor = Math.max(0.84, Math.min(1.08, 0.84 + ((shootingStat - 65) / 34) * 0.24));
  const speedScale = balanceFactor * skillFactor;

  const shotQuality01 = Number(
    Math.max(0.35, Math.min(1, balanceFactor * 0.65 + (shootingStat / 99) * 0.35)).toFixed(3),
  );

  // Add subtle off-balance lateral spray if twisting sharply away from goal
  const offBalance = Math.max(0, 0.5 - alignDot);
  const lateralPullZ = offBalance * shooterVel.z * 0.35;

  return {
    vx: base.vx * speedScale + shooterVel.x * 0.14,
    vy: base.vy * (0.94 + (1 - balanceFactor) * 0.25),
    vz: base.vz * speedScale + lateralPullZ,
    curl: base.curl * (0.85 + skillFactor * 0.2),
    shotQuality01,
  };
}

export interface SupportSpot {
  x: number;
  z: number;
  score: number;
}

/**
 * Grid-based SupportSpotCalculator: evaluates forward/lateral passing triangles around
 * the ball carrier to find open passing lanes clear of opponents & offside lines.
 */
export function evaluateSupportSpots(params: {
  carrier: PlayerSimProxy;
  teammates: PlayerSimProxy[];
  opponents: PlayerSimProxy[];
  attackingRight: boolean;
  mentality?: TacticalMentality;
}): SupportSpot[] {
  const { carrier, teammates, opponents, attackingRight, mentality = 'balanced' } = params;
  const attackSign = attackingRight ? 1 : -1;
  const oppGoalX = attackingRight ? PITCH_HALF_LENGTH : -PITCH_HALF_LENGTH;

  const sortedOpps = [...opponents].sort((a, b) => (attackingRight ? b.x - a.x : a.x - b.x));
  const offsideLineX = sortedOpps[1]?.x ?? attackSign * 36;

  const spots: SupportSpot[] = [];
  const xOffsets = mentality === 'attacking' ? [6, 13, 20] : mentality === 'defensive' ? [-4, 4, 11] : [2, 9, 16];
  const zOffsets = [-16, -9, -3, 3, 9, 16];

  for (const dxOff of xOffsets) {
    for (const dzOff of zOffsets) {
      const rawX = carrier.x + attackSign * dxOff;
      const rawZ = carrier.z + dzOff;
      if (Math.abs(rawX) > PITCH_HALF_LENGTH - 3 || Math.abs(rawZ) > PITCH_HALF_WIDTH - 2.5) {
        continue;
      }
      // Keep spot safely onside in attacking half
      const onside =
        attackingRight
          ? rawX <= 0 || rawX < offsideLineX - 0.75
          : rawX >= 0 || rawX > offsideLineX + 0.75;
      if (!onside) continue;

      const passDist = Math.hypot(rawX - carrier.x, rawZ - carrier.z);
      if (passDist < 5.5 || passDist > 30) continue;

      // Lane safety check against all opponents
      let minLaneClearance = 99;
      const ux = (rawX - carrier.x) / passDist;
      const uz = (rawZ - carrier.z) / passDist;
      for (const o of opponents) {
        const ox = o.x - carrier.x;
        const oz = o.z - carrier.z;
        const proj = ox * ux + oz * uz;
        if (proj > 0.8 && proj < passDist - 0.5) {
          const perp = Math.abs(ox * uz - oz * ux);
          if (perp < minLaneClearance) minLaneClearance = perp;
        }
        const distAtSpot = Math.hypot(o.x - rawX, o.z - rawZ);
        if (distAtSpot < minLaneClearance) minLaneClearance = distAtSpot;
      }

      // Spacing penalty if teammate already sits right on top of spot
      let nearestMate = 99;
      for (const m of teammates) {
        if (m.id === carrier.id) continue;
        const dm = Math.hypot(m.x - rawX, m.z - rawZ);
        if (dm < nearestMate) nearestMate = dm;
      }

      const progressScore = (1 - Math.abs(oppGoalX - rawX) / (PITCH_HALF_LENGTH * 2)) * 4.5;
      const safetyScore = Math.min(4.2, minLaneClearance * 0.9);
      const spacingScore = nearestMate < 4.5 ? -2.0 : Math.min(1.6, nearestMate * 0.14);
      const idealDistScore = 1.5 - Math.abs(passDist - 13) * 0.08;
      spots.push({
        x: rawX,
        z: rawZ,
        score: Number((progressScore + safetyScore + spacingScore + idealDistScore).toFixed(3)),
      });
    }
  }

  spots.sort((a, b) => b.score - a.score);
  return spots;
}

export interface OfficialMovementParams {
  id: 'ref' | 'lin-north' | 'lin-south';
  role: 'referee' | 'linesman';
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  ballPos: Vec2;
  ballVel: Vec2;
  offsideLineRight: number;
  offsideLineLeft: number;
  warmupOnly: boolean;
  titleAngle: number;
  dt: number;
}

export interface OfficialMovementResult {
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  facing: number;
  moveMode: LocomotionMoveMode;
  strafeSpeed: number;
}

/**
 * FIFA diagonal referee positioning + active ball-lane evasion + proper touchline
 * assistant sidestepping facing the pitch (switching to sprint only on long breakaways).
 */
export function computeOfficialMovementTarget(params: OfficialMovementParams): OfficialMovementResult {
  const {
    id,
    role,
    x,
    z,
    vx,
    vz,
    facing,
    ballPos,
    ballVel,
    offsideLineRight,
    offsideLineLeft,
    warmupOnly,
    titleAngle,
    dt,
  } = params;
  const clampedDt = Math.max(0, Math.min(0.05, dt));

  let targetX = x;
  let targetZ = z;
  let lookX = ballPos.x;
  let lookZ = ballPos.z;
  let forcePitchFacing = false;

  if (role === 'referee') {
    if (warmupOnly) {
      targetX = Math.cos(titleAngle * 1.1) * 10;
      targetZ = Math.sin(titleAngle * 1.1) * 8 + 6;
    } else {
      // FIFA diagonal system: position diagonally opposite the wing of play, trailing behind action
      const playFlowX = Math.abs(ballVel.x) > 2.5 ? Math.sign(ballVel.x) : Math.sign(ballPos.x || 1);
      const diagonalFlank = Math.abs(ballPos.z) > 3.5 ? -Math.sign(ballPos.z) : 1;
      targetX = Math.max(-42, Math.min(42, ballPos.x - playFlowX * 9.5));
      targetZ = Math.max(-28, Math.min(28, ballPos.z * 0.48 + diagonalFlank * 11.5));

      // Active ball & passing-lane evasion so center ref never stands inside play or blocks shots
      const distToBall = Math.hypot(x - ballPos.x, z - ballPos.z);
      if (distToBall < 4.8) {
        const awayX = distToBall > 0.1 ? (x - ballPos.x) / distToBall : -playFlowX;
        const awayZ = distToBall > 0.1 ? (z - ballPos.z) / distToBall : diagonalFlank;
        targetX = Math.max(-42, Math.min(42, ballPos.x + awayX * 7.2));
        targetZ = Math.max(-28, Math.min(28, ballPos.z + awayZ * 7.2));
      }
    }
  } else if (id === 'lin-north') {
    targetX = warmupOnly
      ? Math.sin(titleAngle * 1.4) * 20
      : Math.max(0, Math.min(PITCH_HALF_LENGTH - 3, offsideLineRight));
    targetZ = -PITCH_HALF_WIDTH - 1.35;
    lookX = targetX;
    lookZ = 0;
    forcePitchFacing = true;
  } else {
    targetX = warmupOnly
      ? -Math.sin(titleAngle * 1.4) * 20
      : Math.min(0, Math.max(-PITCH_HALF_LENGTH + 3, offsideLineLeft));
    targetZ = PITCH_HALF_WIDTH + 1.35;
    lookX = targetX;
    lookZ = 0;
    forcePitchFacing = true;
  }

  const dx = targetX - x;
  const dz = targetZ - z;
  const dist = Math.hypot(dx, dz);
  const maxSp = role === 'referee' ? (dist > 14 ? 7.8 : 6.4) : dist > 6.5 ? 6.8 : 4.2;

  let nextVx = vx;
  let nextVz = vz;
  const dampFactor = 1 - Math.exp(-9 * clampedDt);
  if (dist > 0.3) {
    const sp = Math.min(maxSp, dist * 2.6);
    const desVx = (dx / dist) * sp;
    const desVz = (dz / dist) * sp;
    nextVx = vx + (desVx - vx) * dampFactor;
    nextVz = vz + (desVz - vz) * dampFactor;
  } else {
    nextVx = vx + (0 - vx) * dampFactor;
    nextVz = vz + (0 - vz) * dampFactor;
    if (Math.hypot(nextVx, nextVz) < 0.08) {
      nextVx = 0;
      nextVz = 0;
    }
  }

  const nextX = x + nextVx * clampedDt;
  const nextZ = z + nextVz * clampedDt;
  const speed = Math.hypot(nextVx, nextVz);

  let faceTarget = Math.atan2(lookX - nextX, lookZ - nextZ);
  if (forcePitchFacing) {
    const longSprint = speed > 4.6 && Math.abs(dx) > 6.0;
    faceTarget = longSprint ? Math.atan2(nextVx, nextVz) : Math.atan2(lookX - nextX, lookZ - nextZ);
  } else if (speed > 4.5 && dist > 9.5) {
    faceTarget = Math.atan2(nextVx, nextVz);
  }

  let diff = faceTarget - facing;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  let nextFacing = facing + diff * Math.min(1, clampedDt * 10);
  while (nextFacing > Math.PI) nextFacing -= Math.PI * 2;
  while (nextFacing < -Math.PI) nextFacing += Math.PI * 2;

  if (speed <= 0.18) {
    return {
      x: nextX,
      z: nextZ,
      vx: nextVx,
      vz: nextVz,
      speed: 0,
      facing: nextFacing,
      moveMode: 'idle',
      strafeSpeed: 0,
    };
  }

  const fX = Math.sin(nextFacing);
  const fZ = Math.cos(nextFacing);
  const forwardSpeed = nextVx * fX + nextVz * fZ;
  const strafeSpeed = nextVx * fZ - nextVz * fX;
  const moveMode: LocomotionMoveMode =
    forwardSpeed < -0.65 && Math.abs(forwardSpeed) >= Math.abs(strafeSpeed) * 0.85
      ? 'backpedal'
      : Math.abs(strafeSpeed) > Math.abs(forwardSpeed) * 1.1 && Math.abs(strafeSpeed) > 0.35
        ? 'strafe'
        : 'forward';

  return {
    x: nextX,
    z: nextZ,
    vx: nextVx,
    vz: nextVz,
    speed,
    facing: nextFacing,
    moveMode,
    strafeSpeed,
  };
}



