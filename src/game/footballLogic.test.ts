import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMatchResultToChampions,
  applyMatchResultToStandings,
  checkPitchBoundary,
  completeNegotiatedContract,
  computeOffBallRunTarget,
  computePassingAccuracy,
  computePlayerFormRating,
  computePossessionBreakdown,
  computeShotVelocity,
  computeStoppageMinutes,
  computeVirtualMatchClock,
  createChampionsTournament,
  createEmptyHeatmapGrid,
  detectOffside,
  evaluateContractOffer,
  evaluateTackleIncident,
  findBestPassTarget,
  findBestSwitchPlayer,
  formatDistanceKm,
  getFormationPositions,
  getNextUserChampionsMatch,
  getTurfPhysicsModifiers,
  GOAL_NET_COLOR_HEX,
  isInsidePenaltyBox,
  PITCH_HALF_LENGTH,
  PITCH_HALF_WIDTH,
  PlayerSimProxy,
  rebalanceClubBudget,
  recordHeatmapSample,
  resolveActiveHomeRoster,
  resolveEndlineRestart,
  resolvePassAnimStyle,
  resolvePlayerRunStyle,
  sellSquadPlayer,
  signProContract,
  simulateCurrentChampionsRound,
  solveGoalkeeperSaveAttempt,
  swapLineupSlots,
} from './footballLogic';
import { CLUBS, createDefaultCareerState, getClubById, getClubRatingsMap } from './data';

test('formations produce 11 players with mirrored away coordinates', () => {
  const home = getFormationPositions('4-3-3', 'home');
  const away = getFormationPositions('4-3-3', 'away');
  assert.equal(home.length, 11);
  assert.equal(away.length, 11);
  assert.equal(home[0].role, 'GK');
  assert.ok(home[0].x < 0);
  assert.ok(away[0].x > 0);
  assert.equal(home[0].x, -away[0].x);
});

test('findBestPassTarget picks forward runner on triangle through pass', () => {
  const passer: PlayerSimProxy = {
    id: 'p1',
    team: 'home',
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    role: 'MID',
    ovr: 86,
  };
  const mates: PlayerSimProxy[] = [
    passer,
    { id: 'p2', team: 'home', x: 18, z: 2, vx: 5, vz: 0, role: 'FWD', ovr: 90 },
    { id: 'p3', team: 'home', x: -12, z: 1, vx: 0, vz: 0, role: 'DEF', ovr: 84 },
  ];

  const res = findBestPassTarget(passer, mates, { x: 1, z: 0 }, true);
  assert.ok(res);
  assert.equal(res.target.id, 'p2');
  assert.ok(res.leadPoint.x > 18);
});

test('computeShotVelocity aims toward target goal with scaled power', () => {
  const low = computeShotVelocity({ x: 32, z: 0 }, { x: 1, z: 0.4 }, PITCH_HALF_LENGTH, 0.2, false);
  const high = computeShotVelocity({ x: 32, z: 0 }, { x: 1, z: 0.4 }, PITCH_HALF_LENGTH, 1.0, false);
  assert.ok(high.vx > low.vx);
  assert.ok(high.vz > 0);
});

test('findBestSwitchPlayer selects nearest outfield teammate to ball', () => {
  const players: PlayerSimProxy[] = [
    { id: 'gk', team: 'home', x: -49, z: 0, vx: 0, vz: 0, role: 'GK', ovr: 85 },
    { id: 'd1', team: 'home', x: -10, z: 5, vx: 0, vz: 0, role: 'DEF', ovr: 85 },
    { id: 'm1', team: 'home', x: 2, z: 1, vx: 0, vz: 0, role: 'MID', ovr: 86 },
  ];
  const picked = findBestSwitchPlayer(players, { x: 3, z: 2 }, 'd1');
  assert.ok(picked);
  assert.equal(picked.id, 'm1');
});

test('checkPitchBoundary detects goals, sidelines, and endlines', () => {
  assert.deepEqual(checkPitchBoundary(PITCH_HALF_LENGTH + 0.5, 0.5, 0), {
    type: 'goal',
    scoringTeam: 'home',
  });
  assert.deepEqual(checkPitchBoundary(-PITCH_HALF_LENGTH - 0.5, 0.5, 1.2), {
    type: 'goal',
    scoringTeam: 'away',
  });
  const side = checkPitchBoundary(10, 0.2, PITCH_HALF_WIDTH + 1);
  assert.equal(side.type, 'out_sideline');
  const end = checkPitchBoundary(PITCH_HALF_LENGTH + 1, 0.2, 14);
  assert.equal(end.type, 'out_endline');
});

test('league standings update points and goal difference accurately', () => {
  const career = createDefaultCareerState();
  const prevLiv = career.standingsByLeague.premier.find((r) => r.clubId === 'liv')!;
  const updated = applyMatchResultToStandings(
    career.standingsByLeague,
    'premier',
    'liv',
    'mci',
    3,
    1,
  );
  const nextLiv = updated.premier.find((r) => r.clubId === 'liv')!;
  assert.equal(nextLiv.points, prevLiv.points + 3);
  assert.equal(nextLiv.won, prevLiv.won + 1);
});

test('signing a pro contract deducts budget and adds star to active roster', () => {
  const career = createDefaultCareerState();
  const signed = signProContract(career, 'ctr-mbappe');
  assert.equal(signed.ok, true);
  assert.equal(signed.nextCareer.budgetM, 240 - 120);

  const club = getClubById('liv');
  const activeRoster = resolveActiveHomeRoster(club.roster, signed.nextCareer);
  assert.ok(activeRoster.some((p) => p.nameAr === 'كيليان مبابي'));
  const salah = activeRoster.find((p) => p.nameAr === 'محمد صلاح');
  assert.ok(salah);
  assert.equal(salah.ovr, 95);
});

test('contract negotiation evaluates accepted, counter, and rejected offers accurately', () => {
  const career = createDefaultCareerState();
  const ctr = career.contracts.find((c) => c.id === 'ctr-mbappe')!;

  const low = evaluateContractOffer(
    ctr,
    { transferFeeM: 40, weeklySalaryK: 200, contractYears: 3, signingBonusM: 0 },
    career.budgetM,
    career.wageBudgetK,
  );
  assert.equal(low.status, 'rejected');

  const mid = evaluateContractOffer(
    ctr,
    { transferFeeM: 95, weeklySalaryK: 420, contractYears: 4, signingBonusM: 5 },
    career.budgetM,
    career.wageBudgetK,
  );
  assert.equal(mid.status, 'counter');
  assert.ok(mid.counterOffer);

  const good = evaluateContractOffer(
    ctr,
    { transferFeeM: 115, weeklySalaryK: 500, contractYears: 5, signingBonusM: 5 },
    career.budgetM,
    career.wageBudgetK,
  );
  assert.equal(good.status, 'accepted');

  const done = completeNegotiatedContract(career, 'ctr-mbappe', {
    transferFeeM: 115,
    weeklySalaryK: 500,
    contractYears: 5,
    signingBonusM: 5,
  });
  assert.equal(done.ok, true);
  assert.equal(done.nextCareer.budgetM, 240 - 120);
  assert.equal(done.nextCareer.wageBudgetK, 1400 - 500);
});

test('selling squad players and rebalancing club budget work deterministically', () => {
  const career = createDefaultCareerState();
  const club = getClubById('liv');
  const defender = club.roster.find((p) => p.role === 'DEF')!;
  const sold = sellSquadPlayer(career, defender);
  assert.equal(sold.ok, true);
  assert.ok(sold.nextCareer.budgetM > career.budgetM);
  assert.ok(sold.nextCareer.wageBudgetK > career.wageBudgetK);

  const rebalanced = rebalanceClubBudget(career, -10);
  assert.equal(rebalanced.ok, true);
  assert.equal(rebalanced.nextCareer.budgetM, 230);
  assert.equal(rebalanced.nextCareer.wageBudgetK, 1600);
});

test('heatmap sampling, passing accuracy, and distance formatting work accurately', () => {
  const grid = createEmptyHeatmapGrid();
  recordHeatmapSample(grid, 0, 0);
  recordHeatmapSample(grid, PITCH_HALF_LENGTH, PITCH_HALF_WIDTH);
  const total = grid.flat().reduce((acc, v) => acc + v, 0);
  assert.equal(total, 2);

  assert.equal(computePassingAccuracy(10, 8), 80);
  assert.equal(computePassingAccuracy(0, 0), 100);
  assert.equal(formatDistanceKm(450), '450 م');
  assert.equal(formatDistanceKm(2450), '2.45 كم');
});

test('Champions League progresses from 4 groups to quarterfinals, semifinals, final, and champion', () => {
  const clubIds = CLUBS.map((c) => c.id);
  const ratings = getClubRatingsMap();
  let t = createChampionsTournament('liv', clubIds);

  assert.equal(t.groups.length, 4);
  assert.equal(t.groups[0].clubIds[0], 'liv');
  assert.equal(t.stage, 'groups');

  // Play all 3 group matchdays with user winning every match
  for (let md = 1; md <= 3; md++) {
    const nextMatch = getNextUserChampionsMatch(t);
    assert.ok(nextMatch);
    const hg = nextMatch.homeClubId === 'liv' ? 3 : 0;
    const ag = nextMatch.awayClubId === 'liv' ? 3 : 0;
    t = applyMatchResultToChampions(t, nextMatch.id, hg, ag, ratings);
  }

  assert.equal(t.stage, 'qf');
  assert.equal(t.qfMatches.length, 4);

  // Advance QF -> SF -> Final -> Completed
  while (t.stage !== 'completed') {
    const userM = getNextUserChampionsMatch(t);
    if (userM) {
      const hg = userM.homeClubId === 'liv' ? 2 : 0;
      const ag = userM.awayClubId === 'liv' ? 2 : 0;
      t = applyMatchResultToChampions(t, userM.id, hg, ag, ratings);
    } else {
      t = simulateCurrentChampionsRound(t, ratings);
    }
  }

  assert.equal(t.stage, 'completed');
  assert.equal(t.championClubId, 'liv');
});

test('detectOffside enforces FIFA Law 11 accurately', () => {
  const opponents = [{ x: 49 }, { x: 30 }, { x: 25 }, { x: 18 }];
  // Ahead of passer & 2nd-last opponent (x=30) inside opponent half -> offside
  assert.equal(detectOffside({ x: 12 }, { x: 35 }, opponents, true), true);
  // Behind 2nd-last opponent -> onside
  assert.equal(detectOffside({ x: 12 }, { x: 28 }, opponents, true), false);
  // In own half -> onside
  assert.equal(detectOffside({ x: -12 }, { x: -2 }, [{ x: 49 }, { x: -5 }], true), false);
  // Behind passer/ball -> onside
  assert.equal(detectOffside({ x: 36 }, { x: 34 }, opponents, true), false);
});

test('computeVirtualMatchClock scales 5-30 real minutes cleanly to 90 match minutes', () => {
  // 5-minute match (300s): 150s = halftime 45:00, 75s = 22:30
  const q1 = computeVirtualMatchClock(75, 300, 1);
  assert.equal(q1.clockMin, 22);
  assert.equal(q1.clockSec, 30);

  // 30-minute match (1800s): 900s = 45:00, 1350s = 67:30
  const half2 = computeVirtualMatchClock(1350, 1800, 2);
  assert.equal(half2.clockMin, 67);
  assert.equal(half2.clockSec, 30);
});

test('computePossessionBreakdown and swapLineupSlots work accurately', () => {
  const breakdown = computePossessionBreakdown({
    homeShots: 4,
    awayShots: 2,
    homeShotsOnTarget: 3,
    awayShotsOnTarget: 1,
    homePasses: 20,
    awayPasses: 15,
    homePassesCompleted: 18,
    awayPassesCompleted: 11,
    homeTackles: 5,
    awayTackles: 4,
    homeOffsides: 1,
    awayOffsides: 0,
    homeFouls: 2,
    awayFouls: 1,
    homeYellowCards: 1,
    awayYellowCards: 0,
    homeCorners: 3,
    awayCorners: 2,
    homePossessionTicks: 60,
    awayPossessionTicks: 40,
    homeZoneTicks: [10, 30, 20],
    awayZoneTicks: [20, 10, 10],
  });
  assert.equal(breakdown.homePct, 60);
  assert.equal(breakdown.awayPct, 40);
  assert.deepEqual(breakdown.homeThirdsPct, [17, 50, 33]);

  const career = createDefaultCareerState();
  const base = getClubById('liv').roster;
  const swappedOrder = swapLineupSlots(career.lineupSlotOrder, 8, 10);
  const resolvedBase = resolveActiveHomeRoster(base, career);
  const resolvedSwapped = resolveActiveHomeRoster(base, {
    ...career,
    lineupSlotOrder: swappedOrder,
  });
  assert.equal(resolvedSwapped[8].nameAr, resolvedBase[10].nameAr);
  assert.equal(resolvedSwapped[10].nameAr, resolvedBase[8].nameAr);
});

test('resolvePlayerRunStyle and resolvePassAnimStyle produce individualized movement and pass styles', () => {
  const club = getClubById('rma');
  const mbappe = club.roster.find((p) => p.nameAr === 'كيليان مبابي')!;
  assert.equal(resolvePlayerRunStyle(mbappe), 'speedster');

  const mci = getClubById('mci');
  const haaland = mci.roster.find((p) => p.nameAr === 'إيرلينج هالاند')!;
  assert.equal(resolvePlayerRunStyle(haaland), 'power');

  assert.equal(
    resolvePassAnimStyle({ x: 1, z: 0 }, { x: -1, z: 0 }, false, false),
    'backheel',
  );
  assert.equal(
    resolvePassAnimStyle({ x: 1, z: 0 }, { x: 0.7, z: 0.7 }, true, false),
    'trivela',
  );
  assert.equal(
    resolvePassAnimStyle({ x: 1, z: 0 }, { x: 1, z: 0 }, false, true),
    'chip',
  );
});

test('findBestPassTarget avoids heavily obstructed passing lanes when open teammate exists', () => {
  const passer: PlayerSimProxy = {
    id: 'p1',
    team: 'home',
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    role: 'MID',
    ovr: 88,
  };
  const mates: PlayerSimProxy[] = [
    passer,
    { id: 'blocked', team: 'home', x: 15, z: 0, vx: 0, vz: 0, role: 'FWD', ovr: 89 },
    { id: 'open', team: 'home', x: 14, z: 7, vx: 2, vz: 0, role: 'FWD', ovr: 86 },
  ];
  const opponents: PlayerSimProxy[] = [
    { id: 'o1', team: 'away', x: 6, z: 0.1, vx: 0, vz: 0, role: 'DEF', ovr: 85 },
    { id: 'o2', team: 'away', x: 10, z: -0.2, vx: 0, vz: 0, role: 'DEF', ovr: 85 },
  ];
  const res = findBestPassTarget(passer, mates, { x: 1, z: 0.1 }, false, opponents);
  assert.ok(res);
  assert.equal(res.target.id, 'open');
});

test('weather turf physics, net palettes, endline corners/goal kicks work accurately', () => {
  assert.equal(GOAL_NET_COLOR_HEX.gold.hex, 0xfbbf24);
  const dry = getTurfPhysicsModifiers('stadium_default');
  const rain = getTurfPhysicsModifiers('rain');
  assert.ok(rain.rollingDecay < dry.rollingDecay);
  assert.ok(rain.bounceRestitution < dry.bounceRestitution);
  assert.equal(rain.wetnessIntensity, 1);

  const corner = resolveEndlineRestart('away', 12, 'away');
  assert.equal(corner.type, 'corner');
  assert.equal(corner.kickingTeam, 'home');
  assert.ok(corner.spotX > 50 && corner.spotZ > 30);

  const gkKick = resolveEndlineRestart('away', -8, 'home');
  assert.equal(gkKick.type, 'goal_kick');
  assert.equal(gkKick.kickingTeam, 'away');
});

test('tackle fouls, penalty box checks, and card escalations behave per FIFA rules', () => {
  assert.equal(isInsidePenaltyBox(PITCH_HALF_LENGTH - 8, 5, 'away'), true);
  assert.equal(isInsidePenaltyBox(0, 0, 'away'), false);

  const clean = evaluateTackleIncident({
    tacklerTeam: 'home',
    victimPos: { x: -30, z: 0 },
    distToBall: 1.4,
    distToVictim: 1.9,
    alreadyYellowCards: 0,
    fromBehind: false,
  });
  assert.equal(clean.outcome, 'clean');
  assert.equal(clean.card, 'none');

  const pen = evaluateTackleIncident({
    tacklerTeam: 'away',
    victimPos: { x: PITCH_HALF_LENGTH - 9, z: 4 },
    distToBall: 2.9,
    distToVictim: 1.1,
    alreadyYellowCards: 1,
    fromBehind: true,
  });
  assert.equal(pen.outcome, 'foul_penalty');
  assert.equal(pen.card, 'red');
});

test('goalkeeper save solver, off-ball runs, stoppage time, and form ratings work deterministically', () => {
  const save = solveGoalkeeperSaveAttempt({
    gkPos: { x: PITCH_HALF_LENGTH - 2, z: 0 },
    gkOvr: 90,
    ballPos: { x: PITCH_HALF_LENGTH - 3, y: 0.7, z: 1.2 },
    ballVel: { x: 25, y: 1.5, z: 0 },
    goalLineX: PITCH_HALF_LENGTH,
  });
  assert.notEqual(save.action, 'none');
  assert.equal(save.diveDir, 1);

  const striker: PlayerSimProxy = {
    id: 'f1',
    team: 'home',
    x: 10,
    z: 8,
    vx: 2,
    vz: 0,
    role: 'FWD',
    ovr: 91,
  };
  const owner: PlayerSimProxy = {
    id: 'm1',
    team: 'home',
    x: 4,
    z: 0,
    vx: 1,
    vz: 0,
    role: 'MID',
    ovr: 88,
  };
  const opps: PlayerSimProxy[] = [
    { id: 'agk', team: 'away', x: 50, z: 0, vx: 0, vz: 0, role: 'GK', ovr: 86 },
    { id: 'ad1', team: 'away', x: 34, z: 2, vx: 0, vz: 0, role: 'DEF', ovr: 85 },
  ];
  const offBall = computeOffBallRunTarget({
    player: striker,
    homeSlot: { x: -6, z: 19 },
    ballPos: { x: 4, z: 0 },
    owner,
    allPlayers: [striker, owner, ...opps],
    mentality: 'attacking',
    isChaser: false,
  });
  assert.ok(offBall.x > owner.x && offBall.x <= 34);

  assert.equal(computeStoppageMinutes(6, 2, 4), 4);
  const starRating = computePlayerFormRating({
    ovr: 92,
    goals: 2,
    assists: 1,
    tackles: 2,
    saves: 0,
    passesAttempted: 20,
    passesCompleted: 18,
    yellowCards: 0,
    redCard: false,
  });
  assert.ok(starRating >= 9.0 && starRating <= 10.0);
});

