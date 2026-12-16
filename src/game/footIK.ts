import * as THREE from 'three';
import { RigFamily } from './characterAssets';

// --- Gait Speed Calibration (prevents foot-sliding / moonwalking across speeds & stats) ---

export type GaitStateKey =
  | 'idle'
  | 'walk'
  | 'jog'
  | 'run'
  | 'sprint'
  | 'fast_sprint'
  | 'dribble'
  | 'strafe_left'
  | 'strafe_right'
  | 'backpedal'
  | 'gk_idle'
  | 'gk_sidestep';

export const GAIT_REFERENCE_SPEED_MPS: Record<GaitStateKey, number> = {
  idle: 0,
  walk: 1.55,
  jog: 3.65,
  run: 6.2,
  sprint: 8.85,
  fast_sprint: 9.75,
  dribble: 5.35,
  strafe_left: 2.35,
  strafe_right: 2.35,
  backpedal: 2.95,
  gk_idle: 0,
  gk_sidestep: 2.55,
};

/**
 * Scales authored clip stride speed by player's pace rating so faster players
 * don't look artificially sped up while keeping foot contact synchronized to ground velocity.
 */
export function strideReferenceScale(paceRating: number): number {
  const neutral = 78;
  const clamped = Number.isFinite(paceRating) ? Math.max(55, Math.min(99, paceRating)) : neutral;
  if (clamped >= neutral) {
    return 1 + ((clamped - neutral) / (99 - neutral)) * 0.14;
  }
  return 1 - ((neutral - clamped) / (neutral - 55)) * 0.12;
}

/**
 * Computes exact AnimationAction timeScale matching world planar travel velocity
 * to clip reference stride speed (eliminating skating/moonwalking).
 */
export function gaitPlaybackScale(
  state: GaitStateKey,
  speedMps: number,
  strideScale = 1,
  minScale = 0.65,
  maxScale = 1.48,
): number {
  const baseRef = GAIT_REFERENCE_SPEED_MPS[state];
  if (!baseRef || baseRef <= 0 || !Number.isFinite(speedMps)) return 1;
  const ref = baseRef * (Number.isFinite(strideScale) && strideScale > 0.5 ? strideScale : 1);
  return Math.max(minScale, Math.min(maxScale, speedMps / ref));
}

// --- Two-Bone Analytical Leg IK, Ground Clamping & Foot Locking ---

export interface FootLockTuning {
  contactEnterM: number;
  contactExitM: number;
  maxPlantTravelM: number;
}

export const DEFAULT_FOOT_LOCK_TUNING: FootLockTuning = {
  contactEnterM: 0.055,
  contactExitM: 0.11,
  maxPlantTravelM: 0.42,
};

export interface FootLockState {
  locked: boolean;
  anchor: THREE.Vector3;
}

export interface FootLockInput {
  ankle: THREE.Vector3;
  hip: THREE.Vector3;
  targetY: number;
  maxReachM: number;
  grounded: boolean;
}

export interface FootLockTarget {
  position: THREE.Vector3;
  justLocked: boolean;
  justReleased: boolean;
}

export function createFootLockState(): FootLockState {
  return { locked: false, anchor: new THREE.Vector3() };
}

export function resetFootLock(state: FootLockState): void {
  state.locked = false;
  state.anchor.set(0, 0, 0);
}

/**
 * Pins stance foot XZ world position while hips move forward over it so planted feet
 * never slide/skate on turf; immediately releases once heel lifts above `contactExitM`.
 */
export function updateFootLock(
  state: FootLockState,
  input: FootLockInput,
  tuning: FootLockTuning = DEFAULT_FOOT_LOCK_TUNING,
  targetOut = new THREE.Vector3(),
): FootLockTarget | null {
  if (
    !input.grounded ||
    !Number.isFinite(input.ankle.x) ||
    !Number.isFinite(input.ankle.y) ||
    !Number.isFinite(input.ankle.z) ||
    !Number.isFinite(input.hip.x) ||
    !Number.isFinite(input.hip.y) ||
    !Number.isFinite(input.hip.z) ||
    !Number.isFinite(input.targetY)
  ) {
    resetFootLock(state);
    return null;
  }

  const height = input.ankle.y - input.targetY;
  const candidateReach = Math.hypot(
    input.ankle.x - input.hip.x,
    input.targetY - input.hip.y,
    input.ankle.z - input.hip.z,
  );

  if (!state.locked) {
    if (height > tuning.contactEnterM || candidateReach > input.maxReachM) {
      return null;
    }
    state.locked = true;
    state.anchor.copy(input.ankle);
    targetOut.set(state.anchor.x, input.targetY, state.anchor.z);
    return { position: targetOut, justLocked: true, justReleased: false };
  }

  const travel = Math.hypot(input.hip.x - state.anchor.x, input.hip.z - state.anchor.z);
  const plantedReach = Math.hypot(
    state.anchor.x - input.hip.x,
    input.targetY - input.hip.y,
    state.anchor.z - input.hip.z,
  );
  if (
    height > tuning.contactExitM ||
    travel > tuning.maxPlantTravelM ||
    plantedReach > input.maxReachM
  ) {
    resetFootLock(state);
    return { position: targetOut, justLocked: false, justReleased: true };
  }

  targetOut.set(state.anchor.x, input.targetY, state.anchor.z);
  return { position: targetOut, justLocked: false, justReleased: false };
}

export interface TwoBoneSolveResult {
  knee: THREE.Vector3;
  ankle: THREE.Vector3;
}

const _ikHipToTarget = new THREE.Vector3();
const _ikPoleDir = new THREE.Vector3();
const _ikOrthoPole = new THREE.Vector3();

/**
 * Analytical two-bone IK solver (adapted from BYOMocap `ik_core.py` & analytical cosine law).
 * Preserves thigh + shin segment lengths (`L1`, `L2`) while keeping knee bend aligned to
 * natural forward anatomical pole vector.
 */
export function solveTwoBoneLegIK(
  hipPos: THREE.Vector3,
  kneePos: THREE.Vector3,
  anklePos: THREE.Vector3,
  targetAnklePos: THREE.Vector3,
  forwardHint: THREE.Vector3,
  outKnee = new THREE.Vector3(),
  outAnkle = new THREE.Vector3(),
): TwoBoneSolveResult {
  const l1 = Math.max(0.15, hipPos.distanceTo(kneePos));
  const l2 = Math.max(0.15, kneePos.distanceTo(anklePos));

  _ikHipToTarget.subVectors(targetAnklePos, hipPos);
  const rawDist = _ikHipToTarget.length();
  const minReach = Math.abs(l1 - l2) + 0.02;
  const maxReach = (l1 + l2) * 0.992;
  const dist = Math.max(minReach, Math.min(maxReach, rawDist));

  if (rawDist > 1e-5) {
    _ikHipToTarget.multiplyScalar(1 / rawDist);
  } else {
    _ikHipToTarget.set(0, -1, 0);
  }

  outAnkle.copy(hipPos).addScaledVector(_ikHipToTarget, dist);

  // Law of cosines: distance along hip->target to knee projection + perpendicular knee height
  const cosAngle = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const along = l1 * cosAngle;
  const perp = Math.sqrt(Math.max(0, l1 * l1 - along * along));

  // Keep human knee bending anatomically toward forwardHint orthogonal to hip->target
  const fhProj = forwardHint.dot(_ikHipToTarget);
  _ikOrthoPole.copy(forwardHint).addScaledVector(_ikHipToTarget, -fhProj);

  if (_ikOrthoPole.lengthSq() < 1e-4) {
    _ikPoleDir.subVectors(kneePos, hipPos);
    const projCur = _ikPoleDir.dot(_ikHipToTarget);
    _ikOrthoPole.copy(_ikPoleDir).addScaledVector(_ikHipToTarget, -projCur);
  } else {
    _ikOrthoPole.normalize();
    // Blend gentle lateral hip roll from animated knee only if it stays in the forward hemisphere
    _ikPoleDir.subVectors(kneePos, hipPos);
    const projCur = _ikPoleDir.dot(_ikHipToTarget);
    _ikPoleDir.addScaledVector(_ikHipToTarget, -projCur);
    if (_ikPoleDir.lengthSq() > 1e-4) {
      _ikPoleDir.normalize();
      if (_ikPoleDir.dot(_ikOrthoPole) > 0.15) {
        _ikOrthoPole.lerp(_ikPoleDir, 0.25).normalize();
      }
    }
  }

  if (_ikOrthoPole.lengthSq() < 1e-6) {
    _ikOrthoPole.set(0, 0, 1);
  } else {
    _ikOrthoPole.normalize();
  }

  outKnee
    .copy(hipPos)
    .addScaledVector(_ikHipToTarget, along)
    .addScaledVector(_ikOrthoPole, perp);

  return { knee: outKnee, ankle: outAnkle };
}

export interface GroundPlantResult {
  rootLiftY: number;
  leftTargetY: number | null;
  rightTargetY: number | null;
}

/**
 * Prevents feet from sinking beneath `groundY = 0` after AnimationMixer evaluation
 * by clamping lowest ankle at `minAnkleClearance` and returning subtle pelvis/root Y adjustment.
 */
export function computeFootPlantGrounding(
  leftAnkleY: number,
  rightAnkleY: number,
  minAnkleClearance = 0.085,
): GroundPlantResult {
  const minFootY = Math.min(leftAnkleY, rightAnkleY);
  const rootLiftY = minFootY < minAnkleClearance ? minAnkleClearance - minFootY : 0;
  return {
    rootLiftY: Math.min(0.16, rootLiftY),
    leftTargetY: leftAnkleY + rootLiftY < minAnkleClearance ? minAnkleClearance : null,
    rightTargetY: rightAnkleY + rootLiftY < minAnkleClearance ? minAnkleClearance : null,
  };
}

export interface LegBoneChain {
  hip: THREE.Object3D;
  knee: THREE.Object3D;
  ankle: THREE.Object3D;
  toe?: THREE.Object3D;
}

export interface CharacterIKRig {
  leftLeg: LegBoneChain | null;
  rightLeg: LegBoneChain | null;
  hipsBone: THREE.Object3D | null;
  headBone: THREE.Object3D | null;
  minAnkleClearance: number;
  leftLock: FootLockState;
  rightLock: FootLockState;
}

function findBoneCaseInsensitive(root: THREE.Object3D, candidates: string[]): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  const lowerCandidates = candidates.map((c) => c.toLowerCase());
  root.traverse((o) => {
    if (found) return;
    if (!(o as THREE.Bone).isBone && o.type !== 'Bone') return;
    const raw = o.name.replace(/^(mixamorig\d*|Alexis):?/i, '').toLowerCase();
    if (lowerCandidates.includes(raw) || lowerCandidates.includes(o.name.toLowerCase())) {
      found = o;
    }
  });
  return found;
}

export function extractCharacterIKRig(root: THREE.Object3D, rigFamily: RigFamily): CharacterIKRig {
  const isAvery = rigFamily === 'avery';
  const lHip = findBoneCaseInsensitive(root, isAvery ? ['thigh_l'] : ['LeftUpLeg']);
  const lKnee = findBoneCaseInsensitive(root, isAvery ? ['calf_l'] : ['LeftLeg']);
  const lAnkle = findBoneCaseInsensitive(root, isAvery ? ['foot_l'] : ['LeftFoot']);
  const lToe = findBoneCaseInsensitive(root, isAvery ? ['ball_l'] : ['LeftToeBase']);

  const rHip = findBoneCaseInsensitive(root, isAvery ? ['thigh_r'] : ['RightUpLeg']);
  const rKnee = findBoneCaseInsensitive(root, isAvery ? ['calf_r'] : ['RightLeg']);
  const rAnkle = findBoneCaseInsensitive(root, isAvery ? ['foot_r'] : ['RightFoot']);
  const rToe = findBoneCaseInsensitive(root, isAvery ? ['ball_r'] : ['RightToeBase']);

  const hipsBone = findBoneCaseInsensitive(root, isAvery ? ['pelvis'] : ['Hips']);
  const headBone = findBoneCaseInsensitive(root, isAvery ? ['head'] : ['Head']);

  return {
    leftLeg: lHip && lKnee && lAnkle ? { hip: lHip, knee: lKnee, ankle: lAnkle, toe: lToe ?? undefined } : null,
    rightLeg: rHip && rKnee && rAnkle ? { hip: rHip, knee: rKnee, ankle: rAnkle, toe: rToe ?? undefined } : null,
    hipsBone,
    headBone,
    minAnkleClearance: isAvery ? 0.088 : 0.092,
    leftLock: createFootLockState(),
    rightLock: createFootLockState(),
  };
}

// Reused scratch objects for hot-path zero-GC IK solving
const _wHip = new THREE.Vector3();
const _wKnee = new THREE.Vector3();
const _wAnkle = new THREE.Vector3();
const _wTarget = new THREE.Vector3();
const _wOutKnee = new THREE.Vector3();
const _wOutAnkle = new THREE.Vector3();
const _wForward = new THREE.Vector3();
const _curDir = new THREE.Vector3();
const _tgtDir = new THREE.Vector3();
const _deltaQ = new THREE.Quaternion();
const _curWorldQ = new THREE.Quaternion();
const _parentWorldQ = new THREE.Quaternion();
const _desiredWorldQ = new THREE.Quaternion();
const _desiredLocalQ = new THREE.Quaternion();
const _lockTargetOut = new THREE.Vector3();
const _strikeTarget = new THREE.Vector3();

function aimBoneSegmentWorld(
  bone: THREE.Object3D,
  childEndWorld: THREE.Vector3,
  desiredEndWorld: THREE.Vector3,
  blendWeight: number,
) {
  if (!bone.parent) return;
  bone.getWorldPosition(_wHip);
  _curDir.subVectors(childEndWorld, _wHip);
  _tgtDir.subVectors(desiredEndWorld, _wHip);
  if (_curDir.lengthSq() < 1e-6 || _tgtDir.lengthSq() < 1e-6) return;
  _curDir.normalize();
  _tgtDir.normalize();

  _deltaQ.setFromUnitVectors(_curDir, _tgtDir);
  bone.getWorldQuaternion(_curWorldQ);
  _desiredWorldQ.multiplyQuaternions(_deltaQ, _curWorldQ);
  bone.parent.getWorldQuaternion(_parentWorldQ);
  _desiredLocalQ.copy(_parentWorldQ).invert().multiply(_desiredWorldQ);
  bone.quaternion.slerp(_desiredLocalQ, Math.max(0, Math.min(1, blendWeight)));
}

function applyLegTargetWorld(
  chain: LegBoneChain,
  targetAnkleWorld: THREE.Vector3,
  forwardHint: THREE.Vector3,
  blendWeight: number,
) {
  chain.hip.getWorldPosition(_wHip);
  chain.knee.getWorldPosition(_wKnee);
  chain.ankle.getWorldPosition(_wAnkle);

  solveTwoBoneLegIK(
    _wHip,
    _wKnee,
    _wAnkle,
    targetAnkleWorld,
    forwardHint,
    _wOutKnee,
    _wOutAnkle,
  );

  // Rotate upper leg so knee aims at solved knee
  aimBoneSegmentWorld(chain.hip, _wKnee, _wOutKnee, blendWeight);
  chain.hip.updateWorldMatrix(false, true);

  // Re-read post-hip-rotation knee & ankle, rotate shin so ankle aims at solved ankle
  chain.knee.getWorldPosition(_wKnee);
  chain.ankle.getWorldPosition(_wAnkle);
  aimBoneSegmentWorld(chain.knee, _wAnkle, _wOutAnkle, blendWeight);
  chain.knee.updateWorldMatrix(false, true);
}

export interface SolveCharacterIKParams {
  ik: CharacterIKRig;
  wrapper: THREE.Group;
  facing: number;
  speed: number;
  grounded: boolean;
  /** Optional world-space ball target when player is in kick/pass/cross strike contact window */
  strikeBallWorldPos?: THREE.Vector3 | null;
  strikeWeight?: number;
  strikeUseLeftFoot?: boolean;
}

export function shouldAllowFootLock(
  speed: number,
  strikeWeight = 0,
  hasStrikeTarget = false,
): boolean {
  return speed < 1.15 && (!hasStrikeTarget || strikeWeight < 0.15);
}

/**
 * Post-mixer Foot IK pass:
 * 1) Grounds ankles so cleats never clip below pitch `y = 0`
 * 2) Applies stance Foot Locking strictly at idle/pivot speeds (< 1.15 m/s) without dragging runs
 * 3) Aims kicking foot cleanly toward ball surface during pass/shot strike windows
 */
export function solveCharacterFootIK(params: SolveCharacterIKParams): void {
  const {
    ik,
    wrapper,
    facing,
    speed,
    grounded,
    strikeBallWorldPos = null,
    strikeWeight = 0,
    strikeUseLeftFoot = false,
  } = params;

  if (!grounded || !ik.leftLeg || !ik.rightLeg) {
    resetFootLock(ik.leftLock);
    resetFootLock(ik.rightLock);
    return;
  }

  wrapper.updateMatrixWorld(true);
  _wForward.set(Math.sin(facing), 0, Math.cos(facing)).normalize();

  ik.leftLeg.ankle.getWorldPosition(_wAnkle);
  const leftAnkleY = _wAnkle.y;
  ik.rightLeg.ankle.getWorldPosition(_wAnkle);
  const rightAnkleY = _wAnkle.y;

  // Ground clamping: smoothly raise/lower wrapper root slightly if deepest cleat dips under turf
  const plant = computeFootPlantGrounding(leftAnkleY, rightAnkleY, ik.minAnkleClearance);
  wrapper.position.y = wrapper.position.y + (plant.rootLiftY - wrapper.position.y) * 0.45;
  if (Math.abs(wrapper.position.y) > 0.0005) {
    wrapper.updateMatrixWorld(true);
  }

  const allowLock = shouldAllowFootLock(speed, strikeWeight, Boolean(strikeBallWorldPos));

  // Left leg IK: strike reach OR foot locking OR gentle ground clamp
  if (strikeBallWorldPos && strikeWeight > 0.05 && strikeUseLeftFoot) {
    _strikeTarget.copy(strikeBallWorldPos);
    _strikeTarget.y = Math.max(ik.minAnkleClearance, _strikeTarget.y);
    applyLegTargetWorld(ik.leftLeg, _strikeTarget, _wForward, Math.min(0.88, strikeWeight));
    resetFootLock(ik.leftLock);
  } else {
    ik.leftLeg.hip.getWorldPosition(_wHip);
    ik.leftLeg.ankle.getWorldPosition(_wAnkle);
    const maxReachL = _wHip.distanceTo(ik.leftLeg.knee.getWorldPosition(_wKnee)) +
      _wKnee.distanceTo(_wAnkle) * 0.99;

    const lockedL = allowLock
      ? updateFootLock(
          ik.leftLock,
          {
            ankle: _wAnkle,
            hip: _wHip,
            targetY: ik.minAnkleClearance,
            maxReachM: maxReachL,
            grounded: true,
          },
          DEFAULT_FOOT_LOCK_TUNING,
          _lockTargetOut,
        )
      : null;

    if (!allowLock) resetFootLock(ik.leftLock);

    if (lockedL) {
      applyLegTargetWorld(ik.leftLeg, lockedL.position, _wForward, 0.72);
    } else if (_wAnkle.y < ik.minAnkleClearance) {
      _wTarget.set(_wAnkle.x, ik.minAnkleClearance, _wAnkle.z);
      applyLegTargetWorld(ik.leftLeg, _wTarget, _wForward, 0.85);
    }
  }

  // Right leg IK: strike reach OR foot locking OR gentle ground clamp
  if (strikeBallWorldPos && strikeWeight > 0.05 && !strikeUseLeftFoot) {
    _strikeTarget.copy(strikeBallWorldPos);
    _strikeTarget.y = Math.max(ik.minAnkleClearance, _strikeTarget.y);
    applyLegTargetWorld(ik.rightLeg, _strikeTarget, _wForward, Math.min(0.88, strikeWeight));
    resetFootLock(ik.rightLock);
  } else {
    ik.rightLeg.hip.getWorldPosition(_wHip);
    ik.rightLeg.ankle.getWorldPosition(_wAnkle);
    const maxReachR = _wHip.distanceTo(ik.rightLeg.knee.getWorldPosition(_wKnee)) +
      _wKnee.distanceTo(_wAnkle) * 0.99;

    const lockedR = allowLock
      ? updateFootLock(
          ik.rightLock,
          {
            ankle: _wAnkle,
            hip: _wHip,
            targetY: ik.minAnkleClearance,
            maxReachM: maxReachR,
            grounded: true,
          },
          DEFAULT_FOOT_LOCK_TUNING,
          _lockTargetOut,
        )
      : null;

    if (!allowLock) resetFootLock(ik.rightLock);

    if (lockedR) {
      applyLegTargetWorld(ik.rightLeg, lockedR.position, _wForward, 0.72);
    } else if (_wAnkle.y < ik.minAnkleClearance) {
      _wTarget.set(_wAnkle.x, ik.minAnkleClearance, _wAnkle.z);
      applyLegTargetWorld(ik.rightLeg, _wTarget, _wForward, 0.85);
    }
  }
}

// --- Screen-Space Player Animation & Shadow LOD Budgeting (Performance Optimization) ---

export type PlayerLodDetail = 'full' | 'reduced' | 'minimal';

export interface PlayerLodTuning {
  referenceHeightM: number;
  fullDetailScreenPx: number;
  reducedDetailScreenPx: number;
  shadowMinScreenPx: number;
  shadowDistanceM: number;
  maxShadowCasters: number;
  screenMarginNdc: number;
  strides: {
    full: number;
    reduced: number;
    minimal: number;
    hidden: number;
  };
}

export const DEFAULT_PLAYER_LOD_TUNING: PlayerLodTuning = {
  referenceHeightM: 1.9,
  fullDetailScreenPx: 68,
  reducedDetailScreenPx: 34,
  shadowMinScreenPx: 26,
  shadowDistanceM: 68,
  maxShadowCasters: 10,
  screenMarginNdc: 0.18,
  strides: {
    full: 1,
    reduced: 2,
    minimal: 3,
    hidden: 4,
  },
};

export interface PlayerLodInput {
  id: string;
  distanceM: number;
  screenHeightPx: number;
  onScreen: boolean;
}

export function projectedHeightPx(
  referenceHeightM: number,
  distanceM: number,
  viewportHeightPx: number,
  verticalFovRadians: number,
): number {
  if (
    !Number.isFinite(referenceHeightM) ||
    !Number.isFinite(distanceM) ||
    !Number.isFinite(viewportHeightPx) ||
    !Number.isFinite(verticalFovRadians) ||
    referenceHeightM <= 0 ||
    distanceM <= 0 ||
    viewportHeightPx <= 0 ||
    verticalFovRadians <= 0 ||
    verticalFovRadians >= Math.PI
  ) {
    return 0;
  }
  const visibleHeightM = 2 * distanceM * Math.tan(verticalFovRadians / 2);
  return visibleHeightM > 0 ? (referenceHeightM * viewportHeightPx) / visibleHeightM : 0;
}

export function playerDetailForScreenHeight(
  screenHeightPx: number,
  tuning: PlayerLodTuning = DEFAULT_PLAYER_LOD_TUNING,
): PlayerLodDetail {
  if (!Number.isFinite(screenHeightPx) || screenHeightPx <= 0) return 'minimal';
  if (screenHeightPx >= tuning.fullDetailScreenPx) return 'full';
  if (screenHeightPx >= tuning.reducedDetailScreenPx) return 'reduced';
  return 'minimal';
}

export function animationStrideFor(
  detail: PlayerLodDetail,
  onScreen: boolean,
  tuning: PlayerLodTuning = DEFAULT_PLAYER_LOD_TUNING,
): number {
  if (!onScreen) return Math.max(1, tuning.strides.hidden);
  return Math.max(1, tuning.strides[detail]);
}

export function shouldAnimateAtTick(tick: number, stride: number, phase: number): boolean {
  if (!Number.isFinite(tick) || !Number.isFinite(stride) || stride <= 1) return true;
  const div = Math.max(1, Math.floor(stride));
  const normPhase = ((Math.floor(phase) % div) + div) % div;
  const normTick = ((Math.floor(tick) % div) + div) % div;
  return normPhase === normTick;
}

export function selectShadowCasterIds(
  entries: readonly PlayerLodInput[],
  tuning: PlayerLodTuning = DEFAULT_PLAYER_LOD_TUNING,
): Set<string> {
  const eligible = entries
    .filter(
      (e) =>
        e.onScreen &&
        Number.isFinite(e.distanceM) &&
        Number.isFinite(e.screenHeightPx) &&
        e.distanceM <= tuning.shadowDistanceM &&
        e.screenHeightPx >= tuning.shadowMinScreenPx,
    )
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, tuning.maxShadowCasters);
  return new Set(eligible.map((e) => e.id));
}
