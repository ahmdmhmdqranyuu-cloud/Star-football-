import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMatchResultToChampions,
  applyMatchResultToStandings,
  checkPassInterception,
  checkPitchBoundary,
  completeNegotiatedContract,
  computeCrossDelivery,
  computeDribbleBallState,
  computeFinesseShotVelocity,
  computeGoalkeeperPositionTarget,
  computeOffBallRunTarget,
  computeOfficialMovementTarget,
  computePassingAccuracy,
  computePlayerFormRating,
  computePossessionBreakdown,
  computeShotVelocity,
  computeStanceAdjustedShotVelocity,
  computeStoppageMinutes,
  computeThroughPassTrajectory,
  computeVirtualMatchClock,
  createChampionsTournament,
  createEmptyHeatmapGrid,
  detectLocomotionTurnOrBrake,
  detectOffside,
  evaluateContractOffer,
  evaluateSupportSpots,
  evaluateTackleIncident,
  findBestPassTarget,
  findBestSwitchPlayer,
  formatDistanceKm,
  getFormationPositions,
  getNextUserChampionsMatch,
  getTurfPhysicsModifiers,
  GOAL_HEIGHT,
  GOAL_NET_COLOR_HEX,
  isInsidePenaltyBox,
  PITCH_HALF_LENGTH,
  PITCH_HALF_WIDTH,
  PlayerSimProxy,
  rebalanceClubBudget,
  recordHeatmapSample,
  resolveActiveHomeRoster,
  resolveEndlineRestart,
  resolveMovementFacingAndTurn,
  resolvePassAnimStyle,
  resolvePlayerRunStyle,
  sellSquadPlayer,
  shapeAnalogStickInput,
  signProContract,
  simulateCurrentChampionsRound,
  solveGoalkeeperSaveAttempt,
  stepBallPhysicsSubstepped,
  stepLocomotionKinematics,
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

test('shapeAnalogStickInput eliminates center drift and applies progressive precision curve', () => {
  const dead = shapeAnalogStickInput(0.03, -0.04);
  assert.equal(dead.magnitude, 0);
  assert.equal(dead.x, 0);

  const slight = shapeAnalogStickInput(0.3, 0);
  assert.ok(slight.magnitude > 0 && slight.magnitude < 0.28);

  const full = shapeAnalogStickInput(1, 0);
  assert.ok(Math.abs(full.magnitude - 1) < 1e-6);
  assert.ok(Math.abs(full.x - 1) < 1e-6);
});

test('stepLocomotionKinematics models attribute speed, braking, sharp cut inertia, and rain traction', () => {
  const dt = 1 / 60;
  let pace95 = { vx: 0, vz: 0 };
  let pace72 = { vx: 0, vz: 0 };

  for (let i = 0; i < 60; i++) {
    const rFast = stepLocomotionKinematics({
      vx: pace95.vx,
      vz: pace95.vz,
      inputX: 1,
      inputZ: 0,
      sprint: true,
      stamina: 100,
      hasBall: false,
      stats: { pace: 95, dribbling: 90, physical: 82 },
      weather: 'stadium_default',
      dt,
    });
    pace95 = { vx: rFast.vx, vz: rFast.vz };

    const rSlow = stepLocomotionKinematics({
      vx: pace72.vx,
      vz: pace72.vz,
      inputX: 1,
      inputZ: 0,
      sprint: true,
      stamina: 100,
      hasBall: false,
      stats: { pace: 72, dribbling: 74, physical: 74 },
      weather: 'stadium_default',
      dt,
    });
    pace72 = { vx: rSlow.vx, vz: rSlow.vz };
  }
  assert.ok(pace95.vx > pace72.vx + 1.5, '95-pace player must reach noticeably higher sprint speed');

  // Reversing 180 deg from sprint shows inertia + active braking (does not teleport backwards in 1 tick)
  const cut = stepLocomotionKinematics({
    vx: pace95.vx,
    vz: 0,
    inputX: -1,
    inputZ: 0,
    sprint: true,
    stamina: 100,
    hasBall: false,
    stats: { pace: 95, dribbling: 90, physical: 82 },
    weather: 'stadium_default',
    dt,
  });
  assert.equal(cut.isBraking, true);
  assert.ok(cut.vx > 0 && cut.vx < pace95.vx, 'Inertia prevents instant 180-degree velocity snap');
  assert.ok(cut.leanForward < 0.05, 'Hard braking shifts forward pitch backward');

  // Releasing input brakes smoothly to 0 without creeping
  let stopping = { vx: 6.0, vz: 0 };
  for (let i = 0; i < 30; i++) {
    const step = stepLocomotionKinematics({
      vx: stopping.vx,
      vz: stopping.vz,
      inputX: 0,
      inputZ: 0,
      sprint: false,
      stamina: 100,
      hasBall: false,
      stats: { pace: 84, dribbling: 82, physical: 84 },
      weather: 'stadium_default',
      dt,
    });
    stopping = { vx: step.vx, vz: step.vz };
  }
  assert.equal(stopping.vx, 0);

  // Rain lowers acceleration/grip slightly compared to dry stadium turf
  const dryStep = stepLocomotionKinematics({
    vx: 0,
    vz: 0,
    inputX: 1,
    inputZ: 0,
    sprint: false,
    stamina: 100,
    hasBall: false,
    stats: { pace: 85, dribbling: 85, physical: 85 },
    weather: 'stadium_default',
    dt,
  });
  const rainStep = stepLocomotionKinematics({
    vx: 0,
    vz: 0,
    inputX: 1,
    inputZ: 0,
    sprint: false,
    stamina: 100,
    hasBall: false,
    stats: { pace: 85, dribbling: 85, physical: 85 },
    weather: 'rain',
    dt,
  });
  assert.ok(rainStep.vx < dryStep.vx);
});

test('resolveMovementFacingAndTurn enforces smooth turning and defender strafe/backpedal', () => {
  const dt = 1 / 60;
  // Smooth turn (does not snap 180 deg in 1 frame)
  const turn = resolveMovementFacingAndTurn({
    currentFacing: 0,
    vx: 0,
    vz: -8,
    playerX: 0,
    playerZ: 0,
    ballX: 20,
    ballZ: 0,
    hasBall: true,
    teamHasBall: true,
    isGk: false,
    dribblingStat: 85,
    dt,
  });
  assert.ok(Math.abs(turn.facing) < Math.PI * 0.4, 'Turning toward opposite heading must take multiple frames');

  // Jockeying defender moving laterally while near ball keeps facing toward ball (strafe mode)
  const strafe = resolveMovementFacingAndTurn({
    currentFacing: Math.PI / 2,
    vx: 0,
    vz: 3.5,
    playerX: 0,
    playerZ: 0,
    ballX: 6,
    ballZ: 0,
    hasBall: false,
    teamHasBall: false,
    isGk: false,
    dribblingStat: 80,
    dt,
  });
  assert.equal(strafe.moveMode, 'strafe');

  // Jockeying defender retreating toward own goal reports backpedal mode
  const backpedal = resolveMovementFacingAndTurn({
    currentFacing: Math.PI / 2,
    vx: -3.2,
    vz: 0,
    playerX: 0,
    playerZ: 0,
    ballX: 6,
    ballZ: 0,
    hasBall: false,
    teamHasBall: false,
    isGk: false,
    dribblingStat: 80,
    dt,
  });
  assert.equal(backpedal.moveMode, 'backpedal');
});

test('computeDribbleBallState differentiates close control vs sprint knock-on coupled to gaitPhase', () => {
  const closeA = computeDribbleBallState({
    playerX: 0,
    playerZ: 0,
    vx: 4.5,
    vz: 0,
    facing: Math.PI / 2,
    gaitPhase: 0,
    isSprinting: false,
    dribblingStat: 90,
  });
  const closeB = computeDribbleBallState({
    playerX: 0,
    playerZ: 0,
    vx: 4.5,
    vz: 0,
    facing: Math.PI / 2,
    gaitPhase: Math.PI / 2,
    isSprinting: false,
    dribblingStat: 90,
  });
  assert.notEqual(closeA.ballX, closeB.ballX);

  const sprintTouch = computeDribbleBallState({
    playerX: 0,
    playerZ: 0,
    vx: 9.2,
    vz: 0,
    facing: Math.PI / 2,
    gaitPhase: Math.PI / 2,
    isSprinting: true,
    dribblingStat: 90,
  });
  assert.ok(sprintTouch.ballX > closeB.ballX + 0.15, 'Sprint dribble pushes ball further ahead on touch');
  assert.ok(sprintTouch.knockImpulse > closeB.knockImpulse);
});

test('user-controlled player turns toward run heading instead of locking into strafe when ball is behind', () => {
  const dt = 1 / 60;
  let facing = Math.PI; // facing left initially
  let lastMode = 'idle';

  // Run right (+x) at moderate speed while ball is behind at x = -8 and !teamHasBall
  for (let i = 0; i < 30; i++) {
    const res = resolveMovementFacingAndTurn({
      currentFacing: facing,
      vx: 5.8,
      vz: 0,
      playerX: 0,
      playerZ: 0,
      ballX: -8,
      ballZ: 0,
      hasBall: false,
      teamHasBall: false,
      isGk: false,
      isUserControlled: true,
      dribblingStat: 85,
      dt,
    });
    facing = res.facing;
    lastMode = res.moveMode;
  }

  assert.equal(lastMode, 'forward');
  assert.ok(Math.abs(facing - Math.PI / 2) < 0.08, `Expected facing ~PI/2 (+x), got ${facing}`);
});

test('full-match 5-minute fixed-timestep simulation validates walk/jog/run/sprint, cuts, stops, and dribble stride sync', () => {
  const dt = 1 / 60;
  const totalTicks = 18_000; // 300s (5-minute full match)
  let x = 0;
  let z = 0;
  let vx = 0;
  let vz = 0;
  let facing = Math.PI / 2;
  let gaitPhase = 0;
  let stamina = 100;

  let sawWalk = false;
  let sawJog = false;
  let sawSprint = false;
  let sawBrakeToZero = false;

  for (let tick = 0; tick < totalTicks; tick++) {
    const phase = tick % 900; // 15-second repeating movement drills across full match
    let rawX = 0;
    let rawZ = 0;
    let sprint = false;
    let hasBall = tick % 1800 < 900;

    if (phase < 150) {
      // Walk
      rawX = 0.28;
      rawZ = 0.05;
    } else if (phase < 300) {
      // Jog / diagonal
      rawX = 0.55;
      rawZ = 0.35;
    } else if (phase < 480) {
      // Full sprint + sharp directional cut halfway
      rawX = phase < 390 ? 1 : -1;
      rawZ = phase < 390 ? 0.1 : -0.25;
      sprint = true;
    } else if (phase < 620) {
      // Release stick to verify clean active braking to 0
      rawX = 0;
      rawZ = 0;
    } else if (phase < 780) {
      // Multi-directional diagonal circle turn
      const ang = (phase - 620) * 0.04;
      rawX = Math.cos(ang);
      rawZ = Math.sin(ang);
    } else {
      // Standstill idle pause
      rawX = 0;
      rawZ = 0;
    }

    const shaped = shapeAnalogStickInput(rawX, rawZ);
    const kin = stepLocomotionKinematics({
      vx,
      vz,
      inputX: shaped.x,
      inputZ: shaped.z,
      sprint,
      stamina,
      hasBall,
      stats: { pace: 89, dribbling: 88, physical: 82 },
      weather: 'stadium_default',
      dt,
    });

    vx = kin.vx;
    vz = kin.vz;
    x = Math.max(-52, Math.min(52, x + vx * dt));
    z = Math.max(-34, Math.min(34, z + vz * dt));
    stamina = kin.isSprinting ? Math.max(20, stamina - dt * 15) : Math.min(100, stamina + dt * 9.5);

    const dir = resolveMovementFacingAndTurn({
      currentFacing: facing,
      vx,
      vz,
      playerX: x,
      playerZ: z,
      ballX: x + Math.sin(facing),
      ballZ: z + Math.cos(facing),
      hasBall,
      teamHasBall: hasBall,
      isGk: false,
      isUserControlled: true,
      dribblingStat: 88,
      dt,
    });
    facing = dir.facing;

    if (kin.speed > 0.12) {
      gaitPhase += kin.speed * 1.48 * dt;
    }
    if (hasBall) {
      const dribble = computeDribbleBallState({
        playerX: x,
        playerZ: z,
        vx,
        vz,
        facing,
        gaitPhase,
        isSprinting: kin.isSprinting,
        dribblingStat: 88,
      });
      assert.ok(Number.isFinite(dribble.ballX) && Number.isFinite(dribble.ballZ));
      const ballDist = Math.hypot(dribble.ballX - x, dribble.ballZ - z);
      assert.ok(ballDist >= 0.45 && ballDist <= 1.35, `Dribble ball offset out of bounds: ${ballDist}`);
    }

    assert.ok(Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(kin.speed));
    if (phase === 140 && kin.speed > 1.0 && kin.speed < 3.4) sawWalk = true;
    if (phase === 290 && kin.speed >= 3.4 && kin.speed < 6.8) sawJog = true;
    if (phase === 385 && kin.speed >= 7.2) sawSprint = true;
    if (phase === 895 && kin.speed === 0) sawBrakeToZero = true;
  }

  assert.equal(sawWalk, true, 'Simulation must exercise walk band');
  assert.equal(sawJog, true, 'Simulation must exercise jog band');
  assert.equal(sawSprint, true, 'Simulation must exercise sprint band');
  assert.equal(sawBrakeToZero, true, 'Simulation must brake cleanly to 0 velocity');
});

test('computeGoalkeeperPositionTarget bisects shooting angle and rushes out on △ command', () => {
  const threat = computeGoalkeeperPositionTarget({
    team: 'home',
    ballPos: { x: -24, z: 16 },
    ownerTeam: 'away',
    rushActive: false,
  });
  assert.ok(threat.x > -PITCH_HALF_LENGTH + 1.5 && threat.x < -PITCH_HALF_LENGTH + 9);
  assert.ok(threat.z > 0.4, 'GK shifts laterally toward the near post to cut the angle');

  const rush = computeGoalkeeperPositionTarget({
    team: 'home',
    ballPos: { x: -34, z: 4 },
    ownerTeam: 'away',
    rushActive: true,
  });
  assert.ok(rush.x > threat.x + 8, 'GK rush advances decisively toward the attacker');
});

test('solveGoalkeeperSaveAttempt distinguishes routine catches from stretching corner parries', () => {
  const routineCatch = solveGoalkeeperSaveAttempt({
    gkPos: { x: PITCH_HALF_LENGTH - 2, z: 0 },
    gkOvr: 88,
    ballPos: { x: PITCH_HALF_LENGTH - 5, y: 1.0, z: 0.4 },
    ballVel: { x: 18, y: 1.0, z: 0 },
    goalLineX: PITCH_HALF_LENGTH,
  });
  assert.equal(routineCatch.action, 'catch');

  const cornerParry = solveGoalkeeperSaveAttempt({
    gkPos: { x: PITCH_HALF_LENGTH - 2, z: 0 },
    gkOvr: 92,
    ballPos: { x: PITCH_HALF_LENGTH - 6, y: 1.1, z: 2.6 },
    ballVel: { x: 28, y: 2.5, z: 1.2 },
    goalLineX: PITCH_HALF_LENGTH,
  });
  assert.equal(cornerParry.action, 'parry');
  assert.equal(cornerParry.diveDir, 1);
});

test('computeCrossDelivery, computeFinesseShotVelocity, and checkPassInterception work realistically', () => {
  const crosser: PlayerSimProxy = {
    id: 'w1',
    team: 'home',
    x: 40,
    z: 24,
    vx: 4,
    vz: -1,
    role: 'MID',
    ovr: 86,
  };
  const striker: PlayerSimProxy = {
    id: 's1',
    team: 'home',
    x: 39,
    z: -1,
    vx: 3.5,
    vz: 0,
    role: 'FWD',
    ovr: 90,
  };
  const cross = computeCrossDelivery({
    crosser,
    teammates: [crosser, striker],
    attackingRight: true,
    aimDir: { x: 0, z: -1 },
  });
  assert.equal(cross.targetId, 's1');
  assert.ok(cross.vy > 4.5, 'Cross lifts aerially into the box');
  assert.ok(cross.vz < -10, 'Cross whips across toward central striker');
  assert.notEqual(cross.curl, 0);

  const finesse = computeFinesseShotVelocity(
    { x: 34, z: 7 },
    { x: 1, z: -0.6 },
    PITCH_HALF_LENGTH,
    0.85,
  );
  assert.ok(finesse.vx > 20);
  assert.ok(finesse.vz < 0, 'Finesse curls toward far post');
  assert.notEqual(finesse.curl, 0);

  assert.equal(
    checkPassInterception({
      interceptorPos: { x: 10.4, z: 0.3 },
      interceptorVel: { x: 0, z: 0 },
      ballPos: { x: 10, y: 0.4, z: 0 },
      ballVel: { x: 18, y: 0, z: 0 },
    }),
    true,
  );
  assert.equal(
    checkPassInterception({
      interceptorPos: { x: 10.4, z: 0.3 },
      interceptorVel: { x: 0, z: 0 },
      ballPos: { x: 10, y: 2.6, z: 0 },
      ballVel: { x: 18, y: 0, z: 0 },
    }),
    false,
    'High lofted balls clear low defenders',
  );
});

test('stepBallPhysicsSubstepped prevents tunneling and detects crossbar & post collisions', () => {
  // High-speed shot toward crossbar height (GOAL_HEIGHT = 2.44) uses multiple substeps and bounces back
  const crossbarHit = stepBallPhysicsSubstepped({
    x: PITCH_HALF_LENGTH - 0.35,
    y: GOAL_HEIGHT + 0.04,
    z: 0,
    vx: 36,
    vy: 0.2,
    vz: 0,
    curl: 0,
    weather: 'stadium_default',
    dt: 1 / 60,
  });
  assert.ok(crossbarHit.substeps >= 3, `Fast shot must substep (got ${crossbarHit.substeps})`);
  assert.equal(crossbarHit.hitCrossbar, true);
  assert.ok(crossbarHit.vx < 0, 'Crossbar impact must reflect ball back out');

  const postHit = stepBallPhysicsSubstepped({
    x: PITCH_HALF_LENGTH - 0.3,
    y: 1.1,
    z: 3.66,
    vx: 30,
    vy: 0,
    vz: 0,
    curl: 0,
    weather: 'rain',
    dt: 1 / 60,
  });
  assert.equal(postHit.hitPost, true);
  assert.ok(postHit.vx < 0);
});

test('detectLocomotionTurnOrBrake, computeStanceAdjustedShotVelocity, evaluateSupportSpots, and GK saveZones work cleanly', () => {
  assert.equal(
    detectLocomotionTurnOrBrake({
      prevVx: 7.5,
      prevVz: 0,
      nextVx: 6.4,
      nextVz: 0,
      facing: Math.PI / 2,
      inputX: 0,
      inputZ: 0,
      isBraking: true,
    }),
    'brake',
  );

  assert.equal(
    detectLocomotionTurnOrBrake({
      prevVx: 6.0,
      prevVz: 0,
      nextVx: 4.5,
      nextVz: 0,
      facing: Math.PI / 2,
      inputX: -1,
      inputZ: 0,
      isBraking: true,
    }),
    'turn_180',
  );

  const balancedShot = computeStanceAdjustedShotVelocity({
    shooterPos: { x: 34, z: 2 },
    shooterVel: { x: 4, z: 0 },
    shooterFacing: Math.PI / 2, // facing goal directly
    aimDir: { x: 1, z: 0 },
    targetGoalX: PITCH_HALF_LENGTH,
    power01: 0.85,
    shootingStat: 92,
    isFinesse: true,
  });
  const offBalanceShot = computeStanceAdjustedShotVelocity({
    shooterPos: { x: 34, z: 2 },
    shooterVel: { x: -3, z: 3 },
    shooterFacing: -Math.PI / 2, // facing away from goal
    aimDir: { x: 1, z: 0 },
    targetGoalX: PITCH_HALF_LENGTH,
    power01: 0.85,
    shootingStat: 74,
    isFinesse: true,
  });
  assert.ok(balancedShot.shotQuality01 > offBalanceShot.shotQuality01 + 0.2);

  const carrier: PlayerSimProxy = { id: 'c1', team: 'home', x: 10, z: 0, vx: 3, vz: 0, role: 'MID', ovr: 86 };
  const spots = evaluateSupportSpots({
    carrier,
    teammates: [
      carrier,
      { id: 'm2', team: 'home', x: 18, z: -12, vx: 0, vz: 0, role: 'MID', ovr: 84 },
    ],
    opponents: [
      { id: 'o1', team: 'away', x: 16, z: 3, vx: 0, vz: 0, role: 'MID', ovr: 84 },
      { id: 'o2', team: 'away', x: 38, z: 0, vx: 0, vz: 0, role: 'DEF', ovr: 85 },
      { id: 'agk', team: 'away', x: 50, z: 0, vx: 0, vz: 0, role: 'GK', ovr: 86 },
    ],
    attackingRight: true,
    mentality: 'attacking',
  });
  assert.ok(spots.length > 0);
  assert.ok(spots[0].x > carrier.x);

  // Wing cross box run triggers near/far-post movement while staying onside
  const winger: PlayerSimProxy = { id: 'w1', team: 'home', x: 38, z: 24, vx: 4, vz: 0, role: 'FWD', ovr: 89 };
  const striker: PlayerSimProxy = { id: 'st', team: 'home', x: 30, z: -2, vx: 2, vz: 0, role: 'FWD', ovr: 90 };
  const boxRun = computeOffBallRunTarget({
    player: striker,
    homeSlot: { x: -4, z: 0 },
    ballPos: { x: 38, z: 24 },
    owner: winger,
    allPlayers: [
      winger,
      striker,
      { id: 'ad', team: 'away', x: 42, z: 4, vx: 0, vz: 0, role: 'DEF', ovr: 85 },
      { id: 'agk', team: 'away', x: 50, z: 0, vx: 0, vz: 0, role: 'GK', ovr: 86 },
    ],
    mentality: 'balanced',
    isChaser: false,
  });
  assert.ok(boxRun.x > 36 && boxRun.x <= 42);

  // GK low shot triggers foot_block or low_ground with outward parry rebound
  const lowSave = solveGoalkeeperSaveAttempt({
    gkPos: { x: PITCH_HALF_LENGTH - 2, z: 0 },
    gkOvr: 88,
    ballPos: { x: PITCH_HALF_LENGTH - 5, y: 0.35, z: 0.4 },
    ballVel: { x: 28, y: 0, z: 0.5 },
    goalLineX: PITCH_HALF_LENGTH,
  });
  assert.equal(lowSave.action, 'parry');
  assert.ok(lowSave.saveZone === 'foot_block' || lowSave.saveZone === 'low_ground');
  assert.ok(lowSave.reboundVel.vx < -5, 'Parry must push rebound out away from goalmouth');
});


test('stepBallPhysicsSubstepped prevents tunneling and detects crossbar & post collisions', () => {
  // High-speed shot toward crossbar height (GOAL_HEIGHT = 2.44) uses multiple substeps and bounces back
  const crossbarHit = stepBallPhysicsSubstepped({
    x: PITCH_HALF_LENGTH - 0.35,
    y: GOAL_HEIGHT + 0.04,
    z: 0,
    vx: 36,
    vy: 0.2,
    vz: 0,
    curl: 0,
    weather: 'stadium_default',
    dt: 1 / 60,
  });
  assert.ok(crossbarHit.substeps >= 3, `Fast shot must substep (got ${crossbarHit.substeps})`);
  assert.equal(crossbarHit.hitCrossbar, true);
  assert.ok(crossbarHit.vx < 0, 'Crossbar impact must reflect ball back out');

  const postHit = stepBallPhysicsSubstepped({
    x: PITCH_HALF_LENGTH - 0.3,
    y: 1.1,
    z: 3.66,
    vx: 30,
    vy: 0,
    vz: 0,
    curl: 0,
    weather: 'rain',
    dt: 1 / 60,
  });
  assert.equal(postHit.hitPost, true);
  assert.ok(postHit.vx < 0);
});

test('detectLocomotionTurnOrBrake, computeStanceAdjustedShotVelocity, evaluateSupportSpots, and GK saveZones work cleanly', () => {
  assert.equal(
    detectLocomotionTurnOrBrake({
      prevVx: 7.5,
      prevVz: 0,
      nextVx: 6.4,
      nextVz: 0,
      facing: Math.PI / 2,
      inputX: 0,
      inputZ: 0,
      isBraking: true,
    }),
    'brake',
  );

  assert.equal(
    detectLocomotionTurnOrBrake({
      prevVx: 6.0,
      prevVz: 0,
      nextVx: 4.5,
      nextVz: 0,
      facing: Math.PI / 2,
      inputX: -1,
      inputZ: 0,
      isBraking: true,
    }),
    'turn_180',
  );

  const balancedShot = computeStanceAdjustedShotVelocity({
    shooterPos: { x: 34, z: 2 },
    shooterVel: { x: 4, z: 0 },
    shooterFacing: Math.PI / 2, // facing goal directly
    aimDir: { x: 1, z: 0 },
    targetGoalX: PITCH_HALF_LENGTH,
    power01: 0.85,
    shootingStat: 92,
    isFinesse: true,
  });
  const offBalanceShot = computeStanceAdjustedShotVelocity({
    shooterPos: { x: 34, z: 2 },
    shooterVel: { x: -3, z: 3 },
    shooterFacing: -Math.PI / 2, // facing away from goal
    aimDir: { x: 1, z: 0 },
    targetGoalX: PITCH_HALF_LENGTH,
    power01: 0.85,
    shootingStat: 74,
    isFinesse: true,
  });
  assert.ok(balancedShot.shotQuality01 > offBalanceShot.shotQuality01 + 0.2);

  const carrier: PlayerSimProxy = { id: 'c1', team: 'home', x: 10, z: 0, vx: 3, vz: 0, role: 'MID', ovr: 86 };
  const spots = evaluateSupportSpots({
    carrier,
    teammates: [
      carrier,
      { id: 'm2', team: 'home', x: 18, z: -12, vx: 0, vz: 0, role: 'MID', ovr: 84 },
    ],
    opponents: [
      { id: 'o1', team: 'away', x: 16, z: 3, vx: 0, vz: 0, role: 'MID', ovr: 84 },
      { id: 'o2', team: 'away', x: 38, z: 0, vx: 0, vz: 0, role: 'DEF', ovr: 85 },
      { id: 'agk', team: 'away', x: 50, z: 0, vx: 0, vz: 0, role: 'GK', ovr: 86 },
    ],
    attackingRight: true,
    mentality: 'attacking',
  });
  assert.ok(spots.length > 0);
  assert.ok(spots[0].x > carrier.x);

  // Wing cross box run triggers near/far-post movement while staying onside
  const winger: PlayerSimProxy = { id: 'w1', team: 'home', x: 38, z: 24, vx: 4, vz: 0, role: 'FWD', ovr: 89 };
  const striker: PlayerSimProxy = { id: 'st', team: 'home', x: 30, z: -2, vx: 2, vz: 0, role: 'FWD', ovr: 90 };
  const boxRun = computeOffBallRunTarget({
    player: striker,
    homeSlot: { x: -4, z: 0 },
    ballPos: { x: 38, z: 24 },
    owner: winger,
    allPlayers: [
      winger,
      striker,
      { id: 'ad', team: 'away', x: 42, z: 4, vx: 0, vz: 0, role: 'DEF', ovr: 85 },
      { id: 'agk', team: 'away', x: 50, z: 0, vx: 0, vz: 0, role: 'GK', ovr: 86 },
    ],
    mentality: 'balanced',
    isChaser: false,
  });
  assert.ok(boxRun.x > 36 && boxRun.x <= 42);

  // GK low shot triggers foot_block or low_ground with outward parry rebound
  const lowSave = solveGoalkeeperSaveAttempt({
    gkPos: { x: PITCH_HALF_LENGTH - 2, z: 0 },
    gkOvr: 88,
    ballPos: { x: PITCH_HALF_LENGTH - 5, y: 0.35, z: 0.4 },
    ballVel: { x: 28, y: 0, z: 0.5 },
    goalLineX: PITCH_HALF_LENGTH,
  });
  assert.equal(lowSave.action, 'parry');
  assert.ok(lowSave.saveZone === 'foot_block' || lowSave.saveZone === 'low_ground');
  assert.ok(lowSave.reboundVel.vx < -5, 'Parry must push rebound out away from goalmouth');
});

test('normal running vs R2 sprint gap, wide fallback pass selection, and goal-net damping work accurately', () => {
  const dt = 1 / 60;
  let normVx = 0;
  let sprintVx = 0;
  for (let i = 0; i < 90; i++) {
    normVx = stepLocomotionKinematics({
      vx: normVx,
      vz: 0,
      inputX: 1,
      inputZ: 0,
      sprint: false,
      stamina: 100,
      hasBall: false,
      stats: { pace: 88, dribbling: 85, physical: 80 },
      weather: 'stadium_default',
      dt,
    }).vx;
    sprintVx = stepLocomotionKinematics({
      vx: sprintVx,
      vz: 0,
      inputX: 1,
      inputZ: 0,
      sprint: true,
      stamina: 100,
      hasBall: false,
      stats: { pace: 88, dribbling: 85, physical: 80 },
      weather: 'stadium_default',
      dt,
    }).vx;
  }
  assert.ok(normVx >= 6.4 && normVx <= 7.2, `Normal run speed expected ~6.8 m/s, got ${normVx}`);
  assert.ok(sprintVx >= normVx * 1.25, `R2 sprint (${sprintVx}) must clearly exceed normal run (${normVx})`);

  // Fallback pass target works even when aimed slightly wide/backward of the only open teammate
  const passer: PlayerSimProxy = { id: 'p1', team: 'home', x: 0, z: 0, vx: 0, vz: 0, role: 'MID', ovr: 85 };
  const angledMate: PlayerSimProxy = { id: 'p2', team: 'home', x: -5, z: 8, vx: 0, vz: 0, role: 'DEF', ovr: 83 };
  const widePass = findBestPassTarget(passer, [passer, angledMate], { x: 1, z: 0.4 }, false);
  assert.ok(widePass && widePass.target.id === 'p2', 'Wide angled pass should fall back to nearby open teammate');

  // Goal-net interior drag slows ball inside the goal frame much faster than open pitch air
  const inNet = stepBallPhysicsSubstepped({
    x: PITCH_HALF_LENGTH + 0.6,
    y: 1.0,
    z: 0,
    vx: 25,
    vy: 0,
    vz: 0,
    curl: 0,
    weather: 'stadium_default',
    dt: 0.05,
  });
  assert.ok(inNet.vx < 21.5, `Goal net drag must noticeably damp ball inside goal frame (got ${inNet.vx})`);
});

test('computeThroughPassTrajectory leads diagonal counter-attack runners away from GK and defenders', () => {
  const passer: PlayerSimProxy = { id: 'm1', team: 'home', x: -4, z: 2, vx: 4, vz: 0, role: 'MID', ovr: 89 };
  const sprintingStriker: PlayerSimProxy = {
    id: 'st1',
    team: 'home',
    x: 18,
    z: -5,
    vx: 8.5,
    vz: -2.4,
    role: 'FWD',
    ovr: 92,
  };
  const deepMid: PlayerSimProxy = {
    id: 'm2',
    team: 'home',
    x: -10,
    z: 8,
    vx: 1,
    vz: 0,
    role: 'MID',
    ovr: 84,
  };
  const opponents: PlayerSimProxy[] = [
    { id: 'cb1', team: 'away', x: 24, z: -1, vx: 0, vz: 0, role: 'DEF', ovr: 86 },
    { id: 'gk', team: 'away', x: 50, z: 0, vx: 0, vz: 0, role: 'GK', ovr: 88 },
  ];

  const traj = computeThroughPassTrajectory({
    passer,
    teammates: [passer, sprintingStriker, deepMid],
    opponents,
    aimDir: { x: 1, z: -0.25 },
    weather: 'stadium_default',
  });

  assert.equal(traj.target?.id, 'st1', 'Must pick sprinting counter-attack striker ahead');
  assert.ok(traj.leadPoint.x > sprintingStriker.x + 5, `Lead X (${traj.leadPoint.x}) should lead sprinting striker`);
  assert.ok(traj.leadPoint.x <= PITCH_HALF_LENGTH - 11.5, `Through pass must stay short of GK (${traj.leadPoint.x})`);
  assert.ok(traj.leadPoint.z < sprintingStriker.z - 0.5, `Diagonal Z lead (${traj.leadPoint.z}) should track runner & space away from CB`);
  assert.ok(traj.vx > 14 && traj.vy < 1.2, 'Clean open lane through ball should slice fast across turf');
});

test('computeOfficialMovementTarget enforces FIFA diagonal positioning, evasion, and linesman sidestepping', () => {
  // Center referee tracks ball diagonally opposite wing and evades close ball
  const refTooClose = computeOfficialMovementTarget({
    id: 'ref',
    role: 'referee',
    x: 11,
    z: 10.5,
    vx: 0,
    vz: 0,
    facing: 0,
    ballPos: { x: 10, z: 10 },
    ballVel: { x: 4, z: 0 },
    offsideLineRight: 28,
    offsideLineLeft: -28,
    warmupOnly: false,
    titleAngle: 0,
    dt: 1 / 60,
  });
  assert.ok(refTooClose.speed > 0.5, 'Referee must actively move away from close ball/lane');

  // Linesman sidesteps facing the pitch on moderate lateral adjustments
  let linState = computeOfficialMovementTarget({
    id: 'lin-north',
    role: 'linesman',
    x: 20,
    z: -PITCH_HALF_WIDTH - 1.35,
    vx: 0,
    vz: 0,
    facing: 0, // facing +Z into pitch
    ballPos: { x: 14, z: 4 },
    ballVel: { x: 2, z: 0 },
    offsideLineRight: 23,
    offsideLineLeft: -25,
    warmupOnly: false,
    titleAngle: 0,
    dt: 1 / 60,
  });
  for (let i = 0; i < 12; i++) {
    linState = computeOfficialMovementTarget({
      id: 'lin-north',
      role: 'linesman',
      x: linState.x,
      z: linState.z,
      vx: linState.vx,
      vz: linState.vz,
      facing: linState.facing,
      ballPos: { x: 14, z: 4 },
      ballVel: { x: 2, z: 0 },
      offsideLineRight: 23,
      offsideLineLeft: -25,
      warmupOnly: false,
      titleAngle: 0,
      dt: 1 / 60,
    });
  }
  assert.equal(linState.moveMode, 'strafe', 'Assistant referee must sidestep facing the pitch for moderate shifts');
  assert.ok(Math.abs(linState.facing) < 0.35, 'Assistant referee should stay facing toward the pitch (z=0)');
});





