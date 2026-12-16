import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  animationStrideFor,
  computeFootPlantGrounding,
  createFootLockState,
  extractCharacterIKRig,
  gaitPlaybackScale,
  playerDetailForScreenHeight,
  projectedHeightPx,
  resetFootLock,
  selectShadowCasterIds,
  shouldAllowFootLock,
  shouldAnimateAtTick,
  solveCharacterFootIK,
  solveTwoBoneLegIK,
  strideReferenceScale,
  updateFootLock,
} from './footIK';

test('gaitPlaybackScale and strideReferenceScale prevent foot skating across pace stats', () => {
  const neutralStride = strideReferenceScale(78);
  const fastStride = strideReferenceScale(96);
  const slowStride = strideReferenceScale(62);
  assert.equal(neutralStride, 1);
  assert.ok(fastStride > 1.05 && fastStride <= 1.15);
  assert.ok(slowStride < 0.96 && slowStride >= 0.85);

  const exactRunScale = gaitPlaybackScale('run', 6.2, 1);
  assert.ok(Math.abs(exactRunScale - 1.0) < 1e-6);

  const fasterRunScale = gaitPlaybackScale('run', 7.4, fastStride);
  assert.ok(fasterRunScale > 1.0 && fasterRunScale <= 1.48);

  const idleScale = gaitPlaybackScale('idle', 0, 1);
  assert.equal(idleScale, 1);
});

test('solveTwoBoneLegIK preserves thigh/shin segment lengths and forward knee bend', () => {
  const hip = new THREE.Vector3(0, 0.9, 0);
  const knee = new THREE.Vector3(0, 0.48, 0.05);
  const ankle = new THREE.Vector3(0, 0.08, 0);
  const target = new THREE.Vector3(0, 0.14, 0.22);
  const forwardHint = new THREE.Vector3(0, 0, 1);

  const origL1 = hip.distanceTo(knee);
  const origL2 = knee.distanceTo(ankle);
  const solved = solveTwoBoneLegIK(hip, knee, ankle, target, forwardHint);

  const solvedL1 = hip.distanceTo(solved.knee);
  const solvedL2 = solved.knee.distanceTo(solved.ankle);
  assert.ok(Math.abs(solvedL1 - origL1) < 1e-4, `Thigh length drifted: ${solvedL1} vs ${origL1}`);
  assert.ok(Math.abs(solvedL2 - origL2) < 1e-4, `Shin length drifted: ${solvedL2} vs ${origL2}`);
  assert.ok(solved.knee.z > hip.z, 'Knee pole must bend anatomically forward');
  assert.ok(solved.ankle.distanceTo(target) < 0.01);
});

test('updateFootLock pins stance foot during plant and releases on heel lift or overstretch', () => {
  const lock = createFootLockState();
  const hip = new THREE.Vector3(0, 0.9, 0);
  const ankle = new THREE.Vector3(0.12, 0.1, 0.05);

  const locked = updateFootLock(lock, {
    ankle,
    hip,
    targetY: 0.085,
    maxReachM: 0.95,
    grounded: true,
  });
  assert.ok(locked && locked.justLocked);
  assert.ok(Math.abs(locked.position.x - 0.12) < 1e-5);
  assert.ok(Math.abs(locked.position.y - 0.085) < 1e-5);

  // Hips shift slightly while foot stays pinned on turf
  hip.z += 0.18;
  ankle.z += 0.14;
  const held = updateFootLock(lock, {
    ankle,
    hip,
    targetY: 0.085,
    maxReachM: 0.95,
    grounded: true,
  });
  assert.ok(held && !held.justReleased);
  assert.ok(Math.abs(held.position.z - 0.05) < 1e-5, 'Planted foot XZ must remain locked');

  // Lifting heel above exit threshold releases lock cleanly
  ankle.y = 0.25;
  const released = updateFootLock(lock, {
    ankle,
    hip,
    targetY: 0.085,
    maxReachM: 0.95,
    grounded: true,
  });
  assert.ok(released && released.justReleased);
  assert.equal(lock.locked, false);

  resetFootLock(lock);
  const ground = computeFootPlantGrounding(0.03, 0.18, 0.085);
  assert.ok(ground.rootLiftY > 0.04 && ground.rootLiftY <= 0.16);
  assert.equal(ground.leftTargetY, null);
});

test('solveCharacterFootIK grounds and aims both Avery and Mixamo Bryce GLB leg rigs without NaNs', async () => {
  const gScope = globalThis as unknown as Record<string, unknown>;
  if (!gScope.self) gScope.self = globalThis;
  if (!gScope.window) gScope.window = globalThis;
  if (!gScope.document) gScope.document = { createElementNS: () => ({}) };
  if (!gScope.createImageBitmap) {
    gScope.createImageBitmap = async () => ({ width: 2, height: 2, close() {} });
  }

  const loader = new GLTFLoader();
  const loadGlb = async (rel: string) => {
    const buf = fs.readFileSync(path.join(process.cwd(), 'public', rel));
    return loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  };

  const [averyGlb, bryceGlb] = await Promise.all([
    loadGlb('/assets/models/players/avery_pro.glb'),
    loadGlb('/assets/models/players/bryce.glb'),
  ]);

  const averyWrapper = new THREE.Group();
  averyWrapper.add(averyGlb.scene);
  const averyIK = extractCharacterIKRig(averyWrapper, 'avery');
  assert.ok(averyIK.leftLeg && averyIK.rightLeg && averyIK.hipsBone);

  solveCharacterFootIK({
    ik: averyIK,
    wrapper: averyWrapper,
    facing: 0,
    speed: 2.0,
    grounded: true,
    strikeBallWorldPos: new THREE.Vector3(0.15, 0.22, 0.65),
    strikeWeight: 0.85,
    strikeUseLeftFoot: false,
  });

  const rightAnkleWorld = new THREE.Vector3();
  averyIK.rightLeg.ankle.getWorldPosition(rightAnkleWorld);
  assert.ok(Number.isFinite(rightAnkleWorld.x) && Number.isFinite(rightAnkleWorld.y));
  assert.ok(rightAnkleWorld.y >= 0.05);

  const bryceWrapper = new THREE.Group();
  bryceWrapper.add(bryceGlb.scene);
  const bryceIK = extractCharacterIKRig(bryceWrapper, 'mixamo');
  assert.ok(bryceIK.leftLeg && bryceIK.rightLeg && bryceIK.hipsBone);

  solveCharacterFootIK({
    ik: bryceIK,
    wrapper: bryceWrapper,
    facing: Math.PI / 2,
    speed: 0.5,
    grounded: true,
  });

  const leftAnkleWorld = new THREE.Vector3();
  bryceIK.leftLeg.ankle.getWorldPosition(leftAnkleWorld);
  assert.ok(Number.isFinite(leftAnkleWorld.x) && Number.isFinite(leftAnkleWorld.y));
});

test('screen-space LOD projection, stride scheduling, and 10-caster shadow budgeting behave deterministically', () => {
  const closePx = projectedHeightPx(1.9, 18, 900, Math.PI / 4);
  const farPx = projectedHeightPx(1.9, 65, 900, Math.PI / 4);
  assert.ok(closePx > 100);
  assert.ok(farPx < 40);

  assert.equal(playerDetailForScreenHeight(closePx), 'full');
  assert.equal(playerDetailForScreenHeight(50), 'reduced');
  assert.equal(playerDetailForScreenHeight(20), 'minimal');

  assert.equal(animationStrideFor('full', true), 1);
  assert.equal(animationStrideFor('reduced', true), 2);
  assert.equal(animationStrideFor('minimal', true), 3);
  assert.equal(animationStrideFor('full', false), 4);

  let ticksHit = 0;
  for (let t = 0; t < 12; t++) {
    if (shouldAnimateAtTick(t, 3, 1)) ticksHit++;
  }
  assert.equal(ticksHit, 4);

  const entries = Array.from({ length: 18 }, (_, i) => ({
    id: `p-${i}`,
    distanceM: 12 + i * 3,
    screenHeightPx: Math.max(15, 110 - i * 5),
    onScreen: i < 16,
  }));
  const shadows = selectShadowCasterIds(entries);
  assert.equal(shadows.size, 10, 'Shadow casters must cap cleanly at 10 closest visible players');
  assert.equal(shadows.has('p-0'), true);
  assert.equal(shadows.has('p-17'), false);
});

test('shouldAllowFootLock only pins stance foot at idle/pivot speeds (< 1.15 m/s) and never during runs or strikes', () => {
  assert.equal(shouldAllowFootLock(0.0, 0, false), true);
  assert.equal(shouldAllowFootLock(0.9, 0.05, true), true);
  assert.equal(shouldAllowFootLock(1.4, 0, false), false);
  assert.equal(shouldAllowFootLock(6.2, 0, false), false);
  assert.equal(shouldAllowFootLock(0.4, 0.5, true), false);
});
