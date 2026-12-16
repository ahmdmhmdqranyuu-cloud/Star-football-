import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Club, ClubCustomization, PlayerRole, SquadPlayer } from './types';

import {
  CharacterIKRig,
  extractCharacterIKRig,
  gaitPlaybackScale,
  strideReferenceScale,
} from './footIK';

export type RigFamily = 'avery' | 'mixamo';

export type AnimationStateKey =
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
  | 'brake'
  | 'turn_left'
  | 'turn_right'
  | 'turn_180'
  | 'spin_dribble'
  | 'pass'
  | 'finesse_kick'
  | 'kick'
  | 'header'
  | 'throw_in'
  | 'tackle'
  | 'trip'
  | 'dive_left'
  | 'dive_right'
  | 'celebrate'
  | 'frustration'
  | 'landing'
  | 'gk_idle'
  | 'gk_directing'
  | 'gk_sidestep'
  | 'gk_save'
  | 'gk_throw'
  | 'gk_kick';

export interface PlayerModelSpec {
  id: string;
  displayName: string;
  url: string;
  sourceName: string;
  sourcePageUrl: string;
  downloadUrl: string;
  license: string;
  boneCount: number;
  skinnedMeshCount: number;
  hasSkinWeights: boolean;
  materialCount: number;
  textureCount: number;
  triangleCount: number;
  rigFamily: RigFamily;
  targetHeightMeters: number;
  facingOffset: number;
  preferredRoles: PlayerRole[];
  hasSeparateKitMaterials: boolean;
}

export interface AnimationAssetSpec {
  key: string;
  url: string;
  sourceName: string;
  downloadUrl: string;
  license: string;
  loop: boolean;
}

export interface HairAssetSpec {
  key: string;
  url: string;
  license: string;
}

export const PLAYER_MODEL_MANIFEST: readonly PlayerModelSpec[] = [
  {
    id: 'avery_pro',
    displayName: 'Avery Pro Match Kit',
    url: '/assets/models/players/avery_pro.glb',
    sourceName: 'GitHub: ArjunD717/Web-Based-Football-Game (MakeHuman/MPFB CC0)',
    sourcePageUrl: 'https://github.com/ArjunD717/Web-Based-Football-Game/blob/main/assets/README.md',
    downloadUrl: 'https://raw.githubusercontent.com/ArjunD717/Web-Based-Football-Game/main/assets/characters/player-01.glb',
    license: 'CC0-1.0',
    boneCount: 53,
    skinnedMeshCount: 16,
    hasSkinWeights: true,
    materialCount: 10,
    textureCount: 6,
    triangleCount: 19358,
    rigFamily: 'avery',
    targetHeightMeters: 1.96,
    facingOffset: 0,
    preferredRoles: ['FWD', 'MID'],
    hasSeparateKitMaterials: true,
  },
  {
    id: 'avery_hq',
    displayName: 'Avery Elite Striker',
    url: '/assets/models/players/avery_hq.glb',
    sourceName: 'GitHub: ArjunD717/Web-Based-Football-Game (MakeHuman/MPFB CC0)',
    sourcePageUrl: 'https://github.com/ArjunD717/Web-Based-Football-Game/blob/main/assets/README.md',
    downloadUrl: 'https://raw.githubusercontent.com/ArjunD717/Web-Based-Football-Game/main/assets/characters/player-01-match-hq.glb',
    license: 'CC0-1.0',
    boneCount: 53,
    skinnedMeshCount: 16,
    hasSkinWeights: true,
    materialCount: 10,
    textureCount: 6,
    triangleCount: 19358,
    rigFamily: 'avery',
    targetHeightMeters: 1.97,
    facingOffset: 0,
    preferredRoles: ['FWD', 'MID'],
    hasSeparateKitMaterials: true,
  },
  {
    id: 'avery_footballer',
    displayName: 'Avery Pro Goalkeeper',
    url: '/assets/models/players/avery_footballer.glb',
    sourceName: 'GitHub: ArjunD717/Web-Based-Football-Game (MakeHuman/MPFB CC0)',
    sourcePageUrl: 'https://github.com/ArjunD717/Web-Based-Football-Game/blob/main/assets/README.md',
    downloadUrl: 'https://raw.githubusercontent.com/ArjunD717/Web-Based-Football-Game/main/assets/characters/player-01-match.glb',
    license: 'CC0-1.0',
    boneCount: 53,
    skinnedMeshCount: 10,
    hasSkinWeights: true,
    materialCount: 8,
    textureCount: 6,
    triangleCount: 7385,
    rigFamily: 'avery',
    targetHeightMeters: 2.02,
    facingOffset: 0,
    preferredRoles: ['GK', 'DEF'],
    hasSeparateKitMaterials: true,
  },
  {
    id: 'avery_low',
    displayName: 'Avery Agile Footballer',
    url: '/assets/models/players/avery_low.glb',
    sourceName: 'GitHub: ArjunD717/Web-Based-Football-Game (MakeHuman/MPFB CC0)',
    sourcePageUrl: 'https://github.com/ArjunD717/Web-Based-Football-Game/blob/main/assets/README.md',
    downloadUrl: 'https://raw.githubusercontent.com/ArjunD717/Web-Based-Football-Game/main/assets/characters/player-01-low.glb',
    license: 'CC0-1.0',
    boneCount: 53,
    skinnedMeshCount: 6,
    hasSkinWeights: true,
    materialCount: 6,
    textureCount: 5,
    triangleCount: 3491,
    rigFamily: 'avery',
    targetHeightMeters: 1.99,
    facingOffset: 0,
    preferredRoles: ['GK', 'DEF', 'MID'],
    hasSeparateKitMaterials: true,
  },
  {
    id: 'bryce',
    displayName: 'Bryce Athletic Striker',
    url: '/assets/models/players/bryce.glb',
    sourceName: 'three.ws / Adobe Mixamo',
    sourcePageUrl: 'https://huggingface.co/datasets/Linzhan/Mixamo-Animations-Characters',
    downloadUrl: 'https://pub-2534e921bf9c4314addcd4d8a6e98b7b.r2.dev/avatars/mixamo/glb/bryce.glb',
    license: 'Adobe Mixamo Royalty-Free',
    boneCount: 65,
    skinnedMeshCount: 6,
    hasSkinWeights: true,
    materialCount: 2,
    textureCount: 4,
    triangleCount: 50182,
    rigFamily: 'mixamo',
    targetHeightMeters: 2.0,
    facingOffset: 0,
    preferredRoles: ['FWD', 'DEF'],
    hasSeparateKitMaterials: true,
  },
];

export const HAIR_MANIFEST: readonly HairAssetSpec[] = [
  { key: 'hair_1', url: '/assets/models/hair/hair_1.glb', license: 'CC0-1.0' },
  { key: 'hair_2', url: '/assets/models/hair/hair_2.glb', license: 'CC0-1.0' },
  { key: 'hair_3', url: '/assets/models/hair/hair_3.glb', license: 'CC0-1.0' },
  { key: 'hair_5', url: '/assets/models/hair/hair_5.glb', license: 'CC0-1.0' },
];

export const ANIMATION_MANIFEST: readonly AnimationAssetSpec[] = [
  { key: 'idle', url: '/assets/animations/idle.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Idle.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'soccer_idle', url: '/assets/animations/soccer_idle.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Soccer_Idle.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'happy_idle', url: '/assets/animations/happy_idle.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Happy_Idle.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'walk', url: '/assets/animations/walk.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Walking.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'jog', url: '/assets/animations/jog.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Jogging.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'jog_backward', url: '/assets/animations/jog_backward.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Jog_Backward.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'run_backward', url: '/assets/animations/run_backward.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Run_Backward.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'run', url: '/assets/animations/run.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Running.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'run_forward_left', url: '/assets/animations/run_forward_left.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Run_Forward_Left.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'run_forward_right', url: '/assets/animations/run_forward_right.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Run_Forward_Right.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'sprint', url: '/assets/animations/sprint.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Standard_Run.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'fast_sprint', url: '/assets/animations/fast_sprint.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Sprint.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'dribble', url: '/assets/animations/dribble.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Dribble.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'run_to_stop', url: '/assets/animations/run_to_stop.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Running_To_Stop.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'running_to_turn', url: '/assets/animations/running_to_turn.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Running_To_Turn.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'quick_180_turn', url: '/assets/animations/quick_180_turn.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Quick_180_Turn.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'turn_left', url: '/assets/animations/turn_left.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Left_Turn.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'turn_right', url: '/assets/animations/turn_right.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Right_Turn.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'soccer_spin', url: '/assets/animations/soccer_spin.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Soccer_Spin.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'strafe_left', url: '/assets/animations/strafe_left.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Strafe_Left.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'strafe_left_walk', url: '/assets/animations/strafe_left_walk.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Strafe_Left_Walk.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'strafe_right', url: '/assets/animations/strafe_right.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Strafe_Right.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'strafe_right_walk', url: '/assets/animations/strafe_right_walk.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Strafe_Right_Walk.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'penalty_kick', url: '/assets/animations/penalty_kick.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Soccer_Penalty_Kick.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'inside_crescent_kick', url: '/assets/animations/inside_crescent_kick.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Inside_Crescent_Kick.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'kick', url: '/assets/animations/kick.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Kicking.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'drop_kick', url: '/assets/animations/drop_kick.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Drop_Kick.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'header', url: '/assets/animations/header.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Soccer_Header.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'throw_in', url: '/assets/animations/throw_in.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Throw_In.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'tackle', url: '/assets/animations/tackle.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Soccer_Tackle.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'soccer_trip', url: '/assets/animations/soccer_trip.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Soccer_Trip.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'gk_idle', url: '/assets/animations/gk_idle.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Idle.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'gk_directing', url: '/assets/animations/gk_directing.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Directing.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'gk_sidestep', url: '/assets/animations/gk_sidestep.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Sidestep.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'gk_catch', url: '/assets/animations/gk_catch.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Catch.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'gk_block', url: '/assets/animations/gk_block.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Body_Block.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'gk_diving_save', url: '/assets/animations/gk_diving_save.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Diving_Save.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'gk_throw', url: '/assets/animations/gk_throw.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Overhand_Throw.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'gk_drop_kick', url: '/assets/animations/gk_drop_kick.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Drop_Kick.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'gk_placing_ball', url: '/assets/animations/gk_placing_ball.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Placing_Ball.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'cheering', url: '/assets/animations/cheering.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Cheering.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'victory', url: '/assets/animations/victory.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Victory_Idle.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'defeat', url: '/assets/animations/defeat.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Defeat.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'jumping', url: '/assets/animations/jumping.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Jumping.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'landing', url: '/assets/animations/landing.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Standing_Land_To_Standing_Idle.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
];

const HOME_OUTFIELD_POOL = [
  'avery_pro',
  'avery_hq',
  'bryce',
  'avery_footballer',
  'avery_pro',
  'avery_hq',
  'bryce',
  'avery_low',
  'avery_hq',
  'avery_pro',
];

const AWAY_OUTFIELD_POOL = [
  'avery_hq',
  'bryce',
  'avery_pro',
  'avery_low',
  'avery_hq',
  'bryce',
  'avery_pro',
  'avery_footballer',
  'avery_pro',
  'bryce',
];

const GK_POOL_HOME = 'avery_footballer';
const GK_POOL_AWAY = 'avery_low';

export function getModelSpecById(id: string): PlayerModelSpec {
  return PLAYER_MODEL_MANIFEST.find((m) => m.id === id) ?? PLAYER_MODEL_MANIFEST[0];
}

export function selectModelSpecForPlayer(
  _player: SquadPlayer,
  team: 'home' | 'away',
  slotIndex: number,
  isGoalkeeper: boolean,
): PlayerModelSpec {
  if (isGoalkeeper) {
    return getModelSpecById(team === 'home' ? GK_POOL_HOME : GK_POOL_AWAY);
  }
  const pool = team === 'home' ? HOME_OUTFIELD_POOL : AWAY_OUTFIELD_POOL;
  const outfieldIdx = Math.max(0, slotIndex - 1);
  return getModelSpecById(pool[outfieldIdx % pool.length]);
}

export function selectModelSpecForOfficial(role: 'referee' | 'linesman'): PlayerModelSpec {
  return getModelSpecById(role === 'referee' ? 'avery_low' : 'avery_footballer');
}

export function computePlayerHeightScaleFactor(
  spec: PlayerModelSpec,
  player: SquadPlayer,
  isGoalkeeper: boolean,
): number {
  const physicalOffset = ((player.stats.physical - 78) / 22) * 0.045;
  const roleBoost = isGoalkeeper ? 0.045 : player.role === 'DEF' ? 0.02 : 0;
  return THREE.MathUtils.clamp(
    spec.targetHeightMeters * (1 + physicalOffset + roleBoost),
    1.84,
    2.14,
  );
}

/**
 * Trims idle windup/follow-through from an AnimationClip using Three.js track trimming
 * so kicks, dives, throws, and slide tackles fire crisply on input.
 */
export function trimAnimationClip(
  rawClip: THREE.AnimationClip,
  startSec: number,
  endSec: number,
  name?: string,
): THREE.AnimationClip {
  const safeStart = Math.max(0, Math.min(rawClip.duration - 0.15, startSec));
  const safeEnd = Math.min(rawClip.duration, Math.max(safeStart + 0.15, endSec));
  const fps = 30;
  const sub = THREE.AnimationUtils.subclip(
    rawClip,
    name ?? rawClip.name,
    Math.round(safeStart * fps),
    Math.round(safeEnd * fps),
    fps,
  );
  return sub;
}

/**
 * Pre-computed mapping from standard Mixamo bone names to Avery's 53-bone skeleton.
 */
const MIXAMO_TO_AVERY_BONE: Record<string, string> = {
  Hips: 'pelvis',
  Spine: 'spine_01',
  Spine1: 'spine_02',
  Spine2: 'spine_03',
  Neck: 'neck_01',
  Head: 'head',
  LeftShoulder: 'clavicle_l',
  LeftArm: 'upperarm_l',
  LeftForeArm: 'lowerarm_l',
  LeftHand: 'hand_l',
  RightShoulder: 'clavicle_r',
  RightArm: 'upperarm_r',
  RightForeArm: 'lowerarm_r',
  RightHand: 'hand_r',
  LeftUpLeg: 'thigh_l',
  LeftLeg: 'calf_l',
  LeftFoot: 'foot_l',
  LeftToeBase: 'ball_l',
  RightUpLeg: 'thigh_r',
  RightLeg: 'calf_r',
  RightFoot: 'foot_r',
  RightToeBase: 'ball_r',
};

function stripMixamoPrefix(name: string): string {
  return name.replace(/^(mixamorig\d*|Alexis):?/i, '');
}

/**
 * Pure helper: adapts a Mixamo animation clip to a Mixamo-skeleton target root,
 * normalizing prefixes, handling Armature parent rotation, and optionally keeping
 * relative vertical Hips height (for diving saves & slide tackles).
 */
export function adaptMixamoClipForRig(
  rawClip: THREE.AnimationClip,
  targetRoot: THREE.Object3D,
  targetClipName?: string,
  keepHipsY = false,
): THREE.AnimationClip {
  const bonesByNorm = new Map<string, string>();
  const hipsParentQ = new THREE.Quaternion();
  let hipsRestY = 0.96;
  const hipsRestLocal = new THREE.Vector3();
  let foundHipsParent = false;

  targetRoot.updateMatrixWorld(true);
  targetRoot.traverse((obj) => {
    const bone = obj as THREE.Bone;
    if (!bone.isBone || !bone.name) return;
    const normalized = stripMixamoPrefix(bone.name);
    bonesByNorm.set(normalized, bone.name);
    bonesByNorm.set(bone.name, bone.name);
    if (normalized === 'Hips' && bone.parent && !foundHipsParent) {
      bone.parent.getWorldQuaternion(hipsParentQ);
      const wp = new THREE.Vector3();
      bone.getWorldPosition(wp);
      hipsRestY = wp.y > 0.2 ? wp.y : 0.96;
      hipsRestLocal.copy(bone.position);
      foundHipsParent = true;
    }
  });

  const qInv = hipsParentQ.clone().invert();
  const needsAxisRemap =
    foundHipsParent &&
    (Math.abs(hipsParentQ.x) > 0.3 ||
      Math.abs(hipsParentQ.y) > 0.3 ||
      Math.abs(hipsParentQ.z) > 0.3);

  const adaptedTracks: THREE.KeyframeTrack[] = [];
  for (const track of rawClip.tracks) {
    const dot = track.name.indexOf('.');
    if (dot < 0) continue;
    const rawBone = stripMixamoPrefix(track.name.slice(0, dot));
    const prop = track.name.slice(dot);

    if (prop === '.position') {
      if (!keepHipsY || rawBone !== 'Hips') continue;
      const targetBoneName = bonesByNorm.get('Hips');
      if (!targetBoneName) continue;
      const cloned = track.clone();
      cloned.name = `${targetBoneName}.position`;
      const values = cloned.values;
      const srcBaseY = Math.abs(values[1] ?? 1) > 0.05 ? values[1] : hipsRestY;
      const scaleY = hipsRestY / Math.max(0.2, Math.abs(srcBaseY));
      for (let i = 0; i < values.length; i += 3) {
        const dy = (values[i + 1] - srcBaseY) * scaleY;
        values[i] = hipsRestLocal.x;
        values[i + 1] = hipsRestLocal.y + dy;
        values[i + 2] = hipsRestLocal.z;
      }
      adaptedTracks.push(cloned);
      continue;
    }

    const targetBoneName = bonesByNorm.get(rawBone);
    if (!targetBoneName) continue;

    const cloned = track.clone();
    cloned.name = `${targetBoneName}${prop}`;
    if (needsAxisRemap && rawBone === 'Hips' && prop === '.quaternion') {
      const values = cloned.values;
      const tmp = new THREE.Quaternion();
      for (let i = 0; i < values.length; i += 4) {
        tmp.set(values[i], values[i + 1], values[i + 2], values[i + 3]);
        tmp.premultiply(qInv);
        values[i] = tmp.x;
        values[i + 1] = tmp.y;
        values[i + 2] = tmp.z;
        values[i + 3] = tmp.w;
      }
    }
    adaptedTracks.push(cloned);
  }

  return new THREE.AnimationClip(
    targetClipName ?? rawClip.name,
    rawClip.duration,
    adaptedTracks,
  );
}

/**
 * Retargets any Mixamo AnimationClip onto Avery's skeleton analytically using
 * world-space rest delta quaternion alignment (`qRes = inv(tgtParentWorldQ) * srcParentWorldQ * qSrc * inv(srcWorldQ) * tgtWorldQ`).
 * When `keepHipsY` is true (dives, tackles, trips), transforms Mixamo vertical Hips motion
 * along Avery's pelvis parent local up-axis (`pelvis.position.z`) so dives & slides hit the turf naturally!
 */
export function retargetMixamoClipToAvery(
  rawClip: THREE.AnimationClip,
  sourceRoot: THREE.Object3D,
  targetRoot: THREE.Object3D,
  targetClipName?: string,
  keepHipsY = false,
): THREE.AnimationClip {
  sourceRoot.updateMatrixWorld(true);
  targetRoot.updateMatrixWorld(true);

  const srcRest = new Map<
    string,
    { worldQ: THREE.Quaternion; parentWorldQ: THREE.Quaternion; worldY: number }
  >();
  sourceRoot.traverse((obj) => {
    const b = obj as THREE.Bone;
    if (!b.isBone || !b.name) return;
    const norm = stripMixamoPrefix(b.name);
    const worldQ = new THREE.Quaternion();
    const parentWorldQ = new THREE.Quaternion();
    const wp = new THREE.Vector3();
    b.getWorldQuaternion(worldQ);
    b.getWorldPosition(wp);
    if (b.parent) b.parent.getWorldQuaternion(parentWorldQ);
    srcRest.set(norm, { worldQ, parentWorldQ, worldY: wp.y });
  });

  const tgtRest = new Map<
    string,
    {
      worldQ: THREE.Quaternion;
      parentWorldQ: THREE.Quaternion;
      parentInvQ: THREE.Quaternion;
      localPos: THREE.Vector3;
      worldY: number;
    }
  >();
  targetRoot.traverse((obj) => {
    const b = obj as THREE.Bone;
    if (!b.isBone || !b.name) return;
    const worldQ = new THREE.Quaternion();
    const parentWorldQ = new THREE.Quaternion();
    const wp = new THREE.Vector3();
    b.getWorldQuaternion(worldQ);
    b.getWorldPosition(wp);
    if (b.parent) b.parent.getWorldQuaternion(parentWorldQ);
    tgtRest.set(b.name, {
      worldQ,
      parentWorldQ,
      parentInvQ: parentWorldQ.clone().invert(),
      localPos: b.position.clone(),
      worldY: wp.y,
    });
  });

  const adaptedTracks: THREE.KeyframeTrack[] = [];
  const qSrc = new THREE.Quaternion();
  const qRes = new THREE.Quaternion();
  const qLeft = new THREE.Quaternion();
  const qRight = new THREE.Quaternion();

  for (const track of rawClip.tracks) {
    const dot = track.name.indexOf('.');
    if (dot < 0) continue;
    const normSrcBone = stripMixamoPrefix(track.name.slice(0, dot));
    const prop = track.name.slice(dot);
    const averyBone = MIXAMO_TO_AVERY_BONE[normSrcBone];
    if (!averyBone) continue;

    const srcInfo = srcRest.get(normSrcBone);
    const tgtInfo = tgtRest.get(averyBone);
    if (!srcInfo || !tgtInfo) continue;

    if (prop === '.position') {
      if (!keepHipsY || normSrcBone !== 'Hips') continue;
      const upLocal = new THREE.Vector3(0, 1, 0).applyQuaternion(tgtInfo.parentInvQ);
      const cloned = track.clone();
      cloned.name = `${averyBone}.position`;
      const values = cloned.values;
      const srcBaseY = Math.abs(values[1] ?? srcInfo.worldY) > 0.05 ? values[1] : srcInfo.worldY;
      const scaleY = tgtInfo.worldY / Math.max(0.2, Math.abs(srcBaseY));
      for (let i = 0; i < values.length; i += 3) {
        const worldDy = (values[i + 1] - srcBaseY) * scaleY;
        values[i] = tgtInfo.localPos.x + upLocal.x * worldDy;
        values[i + 1] = tgtInfo.localPos.y + upLocal.y * worldDy;
        values[i + 2] = tgtInfo.localPos.z + upLocal.z * worldDy;
      }
      adaptedTracks.push(cloned);
      continue;
    }

    if (prop !== '.quaternion') continue;

    qLeft.copy(tgtInfo.parentInvQ).multiply(srcInfo.parentWorldQ);
    qRight.copy(srcInfo.worldQ).invert().multiply(tgtInfo.worldQ);

    const cloned = track.clone();
    cloned.name = `${averyBone}.quaternion`;
    const values = cloned.values;
    for (let i = 0; i < values.length; i += 4) {
      qSrc.set(values[i], values[i + 1], values[i + 2], values[i + 3]).normalize();
      qRes.copy(qLeft).multiply(qSrc).multiply(qRight).normalize();
      values[i] = qRes.x;
      values[i + 1] = qRes.y;
      values[i + 2] = qRes.z;
      values[i + 3] = qRes.w;
    }
    adaptedTracks.push(cloned);
  }

  return new THREE.AnimationClip(
    targetClipName ?? rawClip.name,
    rawClip.duration,
    adaptedTracks,
  );
}

/**
 * Strips XZ horizontal drift on Avery's native clips while preserving vertical hip bounce.
 */
function sanitizeAveryClip(rawClip: THREE.AnimationClip): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const t of rawClip.tracks) {
    const dot = t.name.indexOf('.');
    const bone = dot >= 0 ? t.name.slice(0, dot) : t.name;
    const prop = dot >= 0 ? t.name.slice(dot) : '';
    if (prop === '.position' && /pelvis|root/i.test(bone)) {
      const cloned = t.clone();
      const v = cloned.values;
      const baseX = v[0] ?? 0;
      const baseY = v[1] ?? 0;
      for (let i = 0; i < v.length; i += 3) {
        // Note: Avery Root has -90deg X rotation, so local Z = world Y; keep Z!
        v[i] = baseX;
        v[i + 1] = baseY;
      }
      tracks.push(cloned);
    } else {
      tracks.push(t.clone());
    }
  }
  return new THREE.AnimationClip(rawClip.name, rawClip.duration, tracks);
}

interface LoadedTemplate {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  rawHeight: number;
  rawMinY: number;
}

interface LoadedHairTemplate {
  scene: THREE.Group;
  center: THREE.Vector3;
  size: THREE.Vector3;
}

const modelTemplates = new Map<string, LoadedTemplate>();
const rawAnimationClips = new Map<string, THREE.AnimationClip>();
const hairTemplates = new Map<string, LoadedHairTemplate>();
const retargetedAveryCache = new Map<string, THREE.AnimationClip>();
let preloadPromise: Promise<void> | null = null;
let assetsLoaded = false;
const readyCallbacks = new Set<() => void>();

export function areCharacterAssetsReady(): boolean {
  return assetsLoaded;
}

export function onCharacterAssetsReady(cb: () => void): () => void {
  if (assetsLoaded) {
    cb();
    return () => {};
  }
  readyCallbacks.add(cb);
  return () => {
    readyCallbacks.delete(cb);
  };
}

export function preloadCharacterAssets(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  const loader = new GLTFLoader();

  const loadModel = async (spec: PlayerModelSpec) => {
    try {
      const gltf = await loader.loadAsync(spec.url);
      gltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const size = new THREE.Vector3();
      box.getSize(size);
      const rawHeight = size.y > 0.1 ? size.y : 1.8;
      modelTemplates.set(spec.id, {
        scene: gltf.scene,
        animations: gltf.animations ?? [],
        rawHeight,
        rawMinY: Number.isFinite(box.min.y) ? box.min.y : 0,
      });
    } catch {
      // Skip any unreachable asset gracefully
    }
  };

  const loadAnim = async (spec: AnimationAssetSpec) => {
    try {
      const gltf = await loader.loadAsync(spec.url);
      if (gltf.animations && gltf.animations.length > 0) {
        rawAnimationClips.set(spec.key, gltf.animations[0]);
      }
    } catch {
      // Skip missing animation gracefully
    }
  };

  const loadHair = async (spec: HairAssetSpec) => {
    try {
      const gltf = await loader.loadAsync(spec.url);
      gltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      hairTemplates.set(spec.key, {
        scene: gltf.scene,
        center,
        size,
      });
    } catch {
      // Non-fatal fallback
    }
  };

  preloadPromise = (async () => {
    // Wait for animations, hair GLBs, and all 5 footballer models BEFORE firing ready callbacks
    await Promise.all([
      Promise.all(ANIMATION_MANIFEST.map(loadAnim)),
      Promise.all(HAIR_MANIFEST.map(loadHair)),
      Promise.all(PLAYER_MODEL_MANIFEST.map(loadModel)),
    ]);

    assetsLoaded = true;
    for (const cb of readyCallbacks) {
      cb();
    }
    readyCallbacks.clear();
  })();

  return preloadPromise;
}

export function getLoadedModelIds(): string[] {
  return Array.from(modelTemplates.keys());
}

export interface InstantiatedCharacter {
  modelId: string;
  spec: PlayerModelSpec;
  wrapper: THREE.Group;
  mixer: THREE.AnimationMixer;
  ikRig: CharacterIKRig;
  paceStat: number;
  actions: Partial<Record<AnimationStateKey, THREE.AnimationAction>>;
  uniqueActions: THREE.AnimationAction[];
  targetWeights: Map<THREE.AnimationAction, number>;
  currentWeights: Map<THREE.AnimationAction, number>;
  currentState: AnimationStateKey;
  rightForearmBone?: THREE.Object3D;
  rightArmBone?: THREE.Object3D;
  leftArmBone?: THREE.Object3D;
  disposables: { dispose: () => void }[];
}

function resolvePatternIndex(pattern?: ClubCustomization['jerseyPattern']): number {
  switch (pattern) {
    case 'stripes':
      return 1;
    case 'hoops':
      return 2;
    case 'sash':
      return 3;
    case 'halves':
      return 4;
    case 'chevron':
      return 5;
    case 'gradient':
      return 6;
    case 'solid':
    default:
      return 0;
  }
}

function resolveSockStyleIndex(sockStyle?: ClubCustomization['sockStyle']): number {
  switch (sockStyle) {
    case 'hoops':
      return 1;
    case 'stripe':
      return 2;
    case 'cuff':
      return 3;
    case 'solid':
    default:
      return 0;
  }
}

function attachKitZoneShader(
  cloned: THREE.MeshStandardMaterial,
  mode: 'solid_shirt' | 'solid_shorts' | 'socks' | 'bryce_skin_socks',
  primaryColor: string,
  secondaryColor: string,
  shortsColor: string,
  socksColor: string,
  skinColor: string,
  desiredHeight: number,
  patternIdx = 0,
  sockStyleIdx = 1,
) {
  const normDivisor = Math.max(0.5, Number(desiredHeight.toFixed(2)));
  const prim = new THREE.Color(primaryColor);
  const shrt = new THREE.Color(shortsColor);
  const scnd = new THREE.Color(secondaryColor);
  const soks = new THREE.Color(socksColor);
  const skin = new THREE.Color(skinColor);
  const cacheKey = `kit-${mode}-${primaryColor}-${secondaryColor}-${shortsColor}-${socksColor}-${skinColor}-${normDivisor.toFixed(2)}-p${patternIdx}-s${sockStyleIdx}`;

  cloned.customProgramCacheKey = () => cacheKey;
  cloned.onBeforeCompile = (shader) => {
    shader.uniforms.uNormDiv = { value: normDivisor };
    shader.uniforms.uKitPrim = { value: prim };
    shader.uniforms.uKitShrt = { value: shrt };
    shader.uniforms.uKitScnd = { value: scnd };
    shader.uniforms.uKitSoks = { value: soks };
    shader.uniforms.uKitSkin = { value: skin };
    shader.uniforms.uPatIdx = { value: patternIdx };
    shader.uniforms.uSockIdx = { value: sockStyleIdx };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uNormDiv;\nvarying float vKitH;\nvarying float vKitSide;`,
      )
      .replace(
        '#include <project_vertex>',
        `vec4 kitWorldP = modelMatrix * vec4(transformed, 1.0);\n` +
          `vKitH = clamp((kitWorldP.y - modelMatrix[3][1]) / uNormDiv, 0.0, 1.0);\n` +
          `vKitSide = clamp((kitWorldP.x - modelMatrix[3][0]) / uNormDiv, -0.5, 0.5);\n` +
          `#include <project_vertex>`,
      );

    const sockPatternExpr =
      `vec3 sockCol = uKitSoks;\n` +
      `float hSock = clamp((vKitH - 0.06) / 0.18, 0.0, 1.0);\n` +
      `if (uSockIdx > 2.5) {\n` +
      `  sockCol = mix(uKitSoks, uKitScnd, smoothstep(0.72, 0.82, hSock));\n` +
      `} else if (uSockIdx > 1.5) {\n` +
      `  sockCol = mix(uKitSoks, uKitScnd, 1.0 - smoothstep(0.02, 0.06, abs(vKitSide)));\n` +
      `} else if (uSockIdx > 0.5) {\n` +
      `  sockCol = mix(uKitSoks, uKitScnd, step(0.62, fract(hSock * 3.0)) * 0.88);\n` +
      `}\n`;

    if (mode === 'solid_shirt') {
      const shirtBodyExpr =
        `vec3 jerseyCol = uKitPrim;\n` +
        `float hShirt = clamp((vKitH - 0.51) / 0.29, 0.0, 1.0);\n` +
        `if (uPatIdx > 5.5) {\n` +
        `  jerseyCol = mix(uKitScnd, uKitPrim, smoothstep(0.08, 0.88, hShirt));\n` +
        `} else if (uPatIdx > 4.5) {\n` +
        `  float chev = 1.0 - smoothstep(0.02, 0.09, abs(hShirt - (0.58 - abs(vKitSide) * 0.75)));\n` +
        `  jerseyCol = mix(uKitPrim, uKitScnd, chev * 0.9);\n` +
        `} else if (uPatIdx > 3.5) {\n` +
        `  jerseyCol = vKitSide > 0.0 ? uKitPrim : uKitScnd;\n` +
        `} else if (uPatIdx > 2.5) {\n` +
        `  float sash = 1.0 - smoothstep(0.04, 0.11, abs(hShirt - (0.5 + vKitSide * 1.4)));\n` +
        `  jerseyCol = mix(uKitPrim, uKitScnd, sash * 0.9);\n` +
        `} else if (uPatIdx > 1.5) {\n` +
        `  float hoop = step(0.5, fract(hShirt * 3.5));\n` +
        `  jerseyCol = mix(uKitPrim, uKitScnd, hoop * 0.86);\n` +
        `} else if (uPatIdx > 0.5) {\n` +
        `  float strp = step(0.5, fract((vKitSide + 0.5) * 6.0));\n` +
        `  jerseyCol = mix(uKitPrim, uKitScnd, strp * 0.86);\n` +
        `}\n`;

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform vec3 uKitPrim;\nuniform vec3 uKitScnd;\nuniform float uPatIdx;\nvarying float vKitH;\nvarying float vKitSide;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\n${shirtBodyExpr}diffuseColor.rgb = mix(diffuseColor.rgb, jerseyCol, 0.92);\n`,
        );
    } else if (mode === 'socks') {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform vec3 uKitScnd;\nuniform vec3 uKitSoks;\nuniform float uSockIdx;\nvarying float vKitH;\nvarying float vKitSide;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\n${sockPatternExpr}diffuseColor.rgb = mix(diffuseColor.rgb, sockCol, 0.94);\n`,
        );
    } else if (mode === 'bryce_skin_socks') {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform vec3 uKitScnd;\nuniform vec3 uKitSoks;\nuniform vec3 uKitSkin;\nuniform float uSockIdx;\nvarying float vKitH;\nvarying float vKitSide;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\n` +
            `${sockPatternExpr}` +
            `float isSock = 1.0 - smoothstep(0.22, 0.255, vKitH);\n` +
            `float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));\n` +
            `vec3 skinShade = uKitSkin * (0.55 + 0.58 * clamp(lum, 0.25, 1.15));\n` +
            `diffuseColor.rgb = mix(skinShade, sockCol, isSock);\n`,
        );
    } else {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uKitShrt;`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uKitShrt, 0.92);\n`,
        );
    }
  };
}

function applyTeamPaletteToMaterial(
  mat: THREE.Material,
  meshName: string,
  primaryColor: string,
  secondaryColor: string,
  shortsColor: string,
  socksColor: string,
  skinColor: string,
  hairColor: string,
  bootHex: number,
  desiredHeight: number,
  patternIdx = 0,
  sockStyleIdx = 1,
): THREE.Material {
  let cloned: THREE.MeshStandardMaterial;
  if (mat instanceof THREE.MeshStandardMaterial) {
    cloned = mat.clone();
  } else if (mat instanceof THREE.MeshBasicMaterial) {
    cloned = new THREE.MeshStandardMaterial({
      name: mat.name,
      map: mat.map,
      color: mat.color.clone(),
      transparent: mat.transparent,
      opacity: mat.opacity,
      alphaTest: mat.alphaTest,
      alphaMap: mat.alphaMap,
      side: mat.side,
      depthWrite: mat.depthWrite,
      depthTest: mat.depthTest,
      vertexColors: mat.vertexColors,
      roughness: 0.72,
      metalness: 0.04,
    });
  } else {
    return mat;
  }

  const mName = (cloned.name || '').toLowerCase();
  const objName = (meshName || '').toLowerCase();

  // Avery meshes & materials
  if (mName === 'kit_shirt' || objName === 'ch42_shirt') {
    cloned.map = null;
    cloned.color.set('#FFFFFF');
    cloned.roughness = 0.62;
    attachKitZoneShader(
      cloned,
      'solid_shirt',
      primaryColor,
      secondaryColor,
      shortsColor,
      socksColor,
      skinColor,
      desiredHeight,
      patternIdx,
      sockStyleIdx,
    );
  } else if (mName === 'kit_shorts' || objName === 'ch42_shorts') {
    cloned.map = null;
    cloned.color.set(shortsColor);
    cloned.roughness = 0.7;
  } else if (mName === 'kit_collar' || mName === 'kit_trim') {
    cloned.map = null;
    cloned.color.set(secondaryColor);
  } else if (mName === 'socks_solid') {
    cloned.color.set('#FFFFFF');
    attachKitZoneShader(
      cloned,
      'socks',
      primaryColor,
      secondaryColor,
      shortsColor,
      socksColor,
      skinColor,
      desiredHeight,
      patternIdx,
      sockStyleIdx,
    );
  } else if (mName === 'kit_boots' || objName === 'ch42_sneakers') {
    cloned.map = null;
    cloned.color.setHex(bootHex);
    cloned.roughness = 0.48;
  } else if (mName === 'boot_sole') {
    cloned.color.set(0x0f172a);
  } else if (objName === 'ch42_body1') {
    cloned.roughness = 0.76;
    attachKitZoneShader(
      cloned,
      'bryce_skin_socks',
      primaryColor,
      secondaryColor,
      shortsColor,
      socksColor,
      skinColor,
      desiredHeight,
      patternIdx,
      sockStyleIdx,
    );
  } else if (mName === 'skin' || objName === 'player-01-body') {
    // Individualize Avery player skin tone subtly while keeping shaded facial texture detail
    cloned.color.lerp(new THREE.Color(skinColor), 0.78);
    cloned.roughness = 0.72;
  } else if (mName === 'eyebrow') {
    cloned.color.set(hairColor);
  } else if (objName.includes('hair')) {
    cloned.map = null;
    cloned.color.set(hairColor);
    cloned.roughness = 0.82;
  }

  cloned.needsUpdate = true;
  return cloned;
}

function addBoneTeamBadge(
  leftArmBone: THREE.Object3D | undefined,
  isStar: boolean,
  isOfficial: boolean,
  disposables: { dispose: () => void }[],
) {
  if (isOfficial || !leftArmBone || !isStar) return;
  let isCmScale = false;
  let cur: THREE.Object3D | null = leftArmBone;
  while (cur) {
    if (cur.scale.x < 0.05) {
      isCmScale = true;
      break;
    }
    cur = cur.parent;
  }
  const s = isCmScale ? 100 : 1;
  const bandGeo = new THREE.TorusGeometry(0.068 * s, 0.015 * s, 6, 12);
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.25,
    roughness: 0.3,
  });
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.rotation.x = Math.PI / 2;
  leftArmBone.add(band);
  disposables.push(bandGeo, bandMat);
}

function attachGoalkeeperGloves(
  root: THREE.Object3D,
  secondaryColor: string,
  disposables: { dispose: () => void }[],
) {
  let handL: THREE.Object3D | undefined;
  let handR: THREE.Object3D | undefined;
  root.traverse((obj) => {
    if (!(obj as THREE.Bone).isBone) return;
    if (/^(hand_l|LeftHand)$/i.test(obj.name) || /LeftHand$/i.test(obj.name)) handL = obj;
    if (/^(hand_r|RightHand)$/i.test(obj.name) || /RightHand$/i.test(obj.name)) handR = obj;
  });

  const gloveGeo = new THREE.BoxGeometry(0.095, 0.145, 0.055);
  const cuffGeo = new THREE.BoxGeometry(0.092, 0.05, 0.058);
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.55,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(secondaryColor),
    roughness: 0.65,
  });
  disposables.push(gloveGeo, cuffGeo, gloveMat, cuffMat);

  for (const h of [handL, handR]) {
    if (!h) continue;
    let isCmScale = false;
    let cur: THREE.Object3D | null = h;
    while (cur) {
      if (cur.scale.x < 0.05) {
        isCmScale = true;
        break;
      }
      cur = cur.parent;
    }
    const s = isCmScale ? 100 : 1;
    const g = new THREE.Mesh(gloveGeo, gloveMat);
    g.scale.setScalar(s);
    g.position.set(0, 0.07 * s, 0);
    const cuff = new THREE.Mesh(cuffGeo, cuffMat);
    cuff.scale.setScalar(s);
    cuff.position.set(0, -0.01 * s, 0);
    h.add(g, cuff);
  }
}

function attachHairToAvery(
  clonedScene: THREE.Group,
  player: SquadPlayer,
  isOfficial: boolean,
  castShadow: boolean,
  disposables: { dispose: () => void }[],
) {
  if (player.face.hairStyle === 'buzz' && !isOfficial) {
    // Paint dark buzz-cut hairline via skull cap sphere so buzzed players still look sharp
    const headBone = clonedScene.getObjectByName('head');
    if (headBone) {
      const headQ = new THREE.Quaternion();
      headBone.getWorldQuaternion(headQ);
      const holder = new THREE.Group();
      holder.quaternion.copy(headQ).invert();
      const capGeo = new THREE.SphereGeometry(0.106, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.54);
      const capMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(player.face.hairColor),
        roughness: 0.85,
      });
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(0, 0.068, -0.015);
      holder.add(cap);
      headBone.add(holder);
      disposables.push(capGeo, capMat);
    }
    return;
  }

  const styleMap: Record<SquadPlayer['face']['hairStyle'], string> = {
    fade: 'hair_2',
    parted: 'hair_1',
    curly: 'hair_3',
    ponytail: 'hair_5',
    mohawk: 'hair_5',
    afro: 'hair_3',
    buzz: 'hair_2',
  };
  const key = styleMap[player.face.hairStyle] ?? 'hair_1';
  const hTpl = hairTemplates.get(key) ?? hairTemplates.values().next().value;
  const headBone = clonedScene.getObjectByName('head');
  if (!hTpl || !headBone) return;

  clonedScene.updateMatrixWorld(true);
  const headQ = new THREE.Quaternion();
  headBone.getWorldQuaternion(headQ);

  const holder = new THREE.Group();
  holder.quaternion.copy(headQ).invert();

  const hairClone = hTpl.scene.clone(true);
  const scaleAdj = player.face.hairStyle === 'afro' ? 1.06 : 0.94;
  hairClone.scale.setScalar(scaleAdj);
  hairClone.position.set(
    -hTpl.center.x * scaleAdj,
    -hTpl.center.y * scaleAdj + 0.065,
    -hTpl.center.z * scaleAdj - 0.008,
  );

  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(player.face.hairColor),
    roughness: 0.82,
    metalness: 0.02,
  });
  disposables.push(hairMat);
  hairClone.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.material = hairMat;
      o.castShadow = castShadow;
      o.receiveShadow = false;
    }
  });

  holder.add(hairClone);
  headBone.add(holder);
}

function getAveryRetargetedClip(
  animKey: string,
  trimRange: [number, number] | null,
  keepHipsY: boolean,
  targetRoot: THREE.Object3D,
): THREE.AnimationClip | undefined {
  const cacheKey = `${animKey}_${trimRange ? trimRange.join('-') : 'full'}_${keepHipsY ? 'hy' : 'nohy'}`;
  const cached = retargetedAveryCache.get(cacheKey);
  if (cached) return cached;

  const raw = rawAnimationClips.get(animKey);
  const bryce = modelTemplates.get('bryce');
  if (!raw || !bryce) return undefined;

  const sourceClip = trimRange ? trimAnimationClip(raw, trimRange[0], trimRange[1], animKey) : raw;
  const retargeted = retargetMixamoClipToAvery(
    sourceClip,
    bryce.scene,
    targetRoot,
    `avery_${cacheKey}`,
    keepHipsY,
  );
  retargetedAveryCache.set(cacheKey, retargeted);
  return retargeted;
}

export function tryInstantiateCharacterModel(params: {
  preferredSpec: PlayerModelSpec;
  player: SquadPlayer;
  club: Club;
  isGoalkeeper: boolean;
  isOfficial?: boolean;
  castShadow: boolean;
  bootHex: number;
  customKit?: ClubCustomization;
}): InstantiatedCharacter | null {
  const {
    preferredSpec,
    player,
    club,
    isGoalkeeper,
    isOfficial = false,
    castShadow,
    bootHex,
    customKit,
  } = params;

  let activeSpec = preferredSpec;
  let template = modelTemplates.get(preferredSpec.id);
  if (!template) {
    for (const candidate of PLAYER_MODEL_MANIFEST) {
      const t = modelTemplates.get(candidate.id);
      if (t) {
        template = t;
        activeSpec = candidate;
        break;
      }
    }
  }
  if (!template) return null;

  const clonedScene = SkeletonUtils.clone(template.scene) as THREE.Group;
  const disposables: { dispose: () => void }[] = [];

  const useCustom = Boolean(customKit?.useCustomKit);
  const primaryColor = isGoalkeeper
    ? useCustom && customKit?.gkKitColor
      ? customKit.gkKitColor
      : club.gkColor
    : useCustom && customKit
      ? customKit.primaryColor
      : club.primaryColor;
  const secondaryColor =
    useCustom && customKit ? customKit.secondaryColor : club.secondaryColor;
  const shortsColor = isGoalkeeper
    ? '#111827'
    : useCustom && customKit
      ? customKit.shortsColor
      : club.shortsColor;
  const socksColor = isGoalkeeper
    ? '#111827'
    : useCustom && customKit?.socksColor
      ? customKit.socksColor
      : club.primaryColor;
  const patternIdx = isOfficial || isGoalkeeper ? 0 : resolvePatternIndex(customKit?.jerseyPattern);
  const sockStyleIdx = isOfficial || isGoalkeeper ? 0 : resolveSockStyleIndex(customKit?.sockStyle);

  const desiredHeight = computePlayerHeightScaleFactor(activeSpec, player, isGoalkeeper);
  const skinColor = player.face.skinTone;
  const hairColor = player.face.hairColor;

  const materialCache = new Map<string, THREE.Material>();
  let rightForearmBone: THREE.Object3D | undefined;
  let rightArmBone: THREE.Object3D | undefined;
  let leftArmBone: THREE.Object3D | undefined;

  clonedScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = false;
      obj.frustumCulled = false;

      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => {
          const cacheKey = `${m.uuid}::${obj.name}`;
          let replacement = materialCache.get(cacheKey);
          if (!replacement) {
            replacement = applyTeamPaletteToMaterial(
              m,
              obj.name,
              primaryColor,
              secondaryColor,
              shortsColor,
              socksColor,
              skinColor,
              hairColor,
              bootHex,
              desiredHeight,
              patternIdx,
              sockStyleIdx,
            );
            materialCache.set(cacheKey, replacement);
            if (replacement !== m) disposables.push(replacement);
          }
          return replacement;
        });
      } else if (obj.material) {
        const cacheKey = `${obj.material.uuid}::${obj.name}`;
        let replacement = materialCache.get(cacheKey);
        if (!replacement) {
          replacement = applyTeamPaletteToMaterial(
            obj.material,
            obj.name,
            primaryColor,
            secondaryColor,
            shortsColor,
            socksColor,
            skinColor,
            hairColor,
            bootHex,
            desiredHeight,
            patternIdx,
            sockStyleIdx,
          );
          materialCache.set(cacheKey, replacement);
          if (replacement !== obj.material) disposables.push(replacement);
        }
        obj.material = replacement;
      }
    }

    if ((obj as THREE.Bone).isBone) {
      const n = obj.name;
      if (/RightForeArm|lowerarm_r$/i.test(n)) rightForearmBone = obj;
      else if (/RightArm|upperarm_r$/i.test(n)) rightArmBone = obj;
      else if (/LeftArm|upperarm_l$/i.test(n)) leftArmBone = obj;
    }
  });

  if (activeSpec.rigFamily === 'avery') {
    attachHairToAvery(clonedScene, player, isOfficial, castShadow, disposables);
  }
  if (isGoalkeeper) {
    attachGoalkeeperGloves(clonedScene, secondaryColor, disposables);
  }
  addBoneTeamBadge(leftArmBone, Boolean(player.isStar), isOfficial, disposables);

  const scaleMul = desiredHeight / (template.rawHeight || 1.8);
  const buildMul = 1 + ((player.stats.physical - 78) / 22) * 0.045;

  const wrapper = new THREE.Group();
  clonedScene.scale.set(scaleMul * buildMul, scaleMul, scaleMul * buildMul);
  clonedScene.position.y = -template.rawMinY * scaleMul;
  clonedScene.rotation.y = activeSpec.facingOffset;
  wrapper.add(clonedScene);

  const mixer = new THREE.AnimationMixer(clonedScene);
  const actions: Partial<Record<AnimationStateKey, THREE.AnimationAction>> = {};

  const registerAction = (
    state: AnimationStateKey,
    clip: THREE.AnimationClip | undefined,
    loop: boolean,
  ) => {
    if (!clip || clip.tracks.length === 0) return;
    const action = mixer.clipAction(clip);
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = !loop;
    actions[state] = action;
  };

  if (activeSpec.rigFamily === 'avery') {
    const byName = new Map<string, THREE.AnimationClip>();
    for (const c of template.animations) {
      byName.set(c.name, sanitizeAveryClip(c));
    }
    const retarget = (animKey: string, trim: [number, number] | null, keepHipsY = false) =>
      getAveryRetargetedClip(animKey, trim, keepHipsY, clonedScene);

    registerAction('idle', byName.get('idle') ?? retarget('soccer_idle', null), true);
    registerAction('walk', retarget('walk', null) ?? byName.get('jog'), true);
    registerAction('jog', byName.get('jog'), true);
    registerAction('run', retarget('run', null) ?? byName.get('sprint') ?? byName.get('jog'), true);
    registerAction('sprint', byName.get('sprint') ?? retarget('sprint', null), true);
    registerAction('fast_sprint', retarget('fast_sprint', null) ?? byName.get('sprint'), true);
    registerAction('dribble', byName.get('dribble') ?? byName.get('jog'), true);
    registerAction('strafe_left', retarget('strafe_left', null) ?? retarget('strafe_left_walk', null) ?? byName.get('jog'), true);
    registerAction('strafe_right', retarget('strafe_right', null) ?? retarget('strafe_right_walk', null) ?? byName.get('jog'), true);
    registerAction('backpedal', retarget('run_backward', null) ?? retarget('jog_backward', null) ?? byName.get('jog'), true);

    registerAction('brake', retarget('run_to_stop', [0.0, 0.9]), false);
    registerAction('turn_left', retarget('turn_left', [0.04, 0.78]) ?? retarget('running_to_turn', [0.05, 0.85]), false);
    registerAction('turn_right', retarget('turn_right', [0.04, 0.78]) ?? retarget('running_to_turn', [0.05, 0.85]), false);
    registerAction('turn_180', retarget('quick_180_turn', [0.04, 0.82]) ?? retarget('running_to_turn', [0.05, 0.9]), false);
    registerAction('spin_dribble', retarget('soccer_spin', [0.08, 1.15]), false);

    registerAction('pass', retarget('penalty_kick', [0.1, 1.25]) ?? byName.get('pass'), false);
    registerAction('finesse_kick', retarget('inside_crescent_kick', [0.15, 1.25]) ?? byName.get('pass'), false);
    registerAction('kick', byName.get('shoot') ?? retarget('kick', [2.35, 3.65]), false);
    registerAction('header', byName.get('header') ?? retarget('header', [0.12, 1.15]), false);
    registerAction('throw_in', retarget('throw_in', [0.2, 1.7]) ?? byName.get('pass'), false);
    registerAction('tackle', retarget('tackle', [0.18, 1.35], true) ?? byName.get('tackle'), false);
    registerAction('trip', retarget('soccer_trip', [0.08, 1.45], true) ?? byName.get('fall'), false);

    registerAction(
      'dive_left',
      retarget('gk_diving_save', [0.92, 2.35], true) ?? byName.get('diveLeft'),
      false,
    );
    registerAction(
      'dive_right',
      retarget('gk_block', [0.25, 2.05], true) ?? byName.get('diveRight'),
      false,
    );
    registerAction('celebrate', byName.get('celebrate'), true);
    registerAction('frustration', byName.get('injured') ?? byName.get('fall'), true);
    registerAction('landing', retarget('landing', [0.0, 0.65]), false);
    registerAction('gk_idle', retarget('gk_idle', null) ?? byName.get('idle'), true);
    registerAction('gk_directing', retarget('gk_directing', null) ?? retarget('gk_idle', null), true);
    registerAction('gk_sidestep', retarget('gk_sidestep', null) ?? byName.get('jog'), true);
    registerAction(
      'gk_save',
      retarget('gk_diving_save', [0.92, 2.35], true) ?? retarget('gk_catch', [0.1, 1.6]),
      false,
    );
    registerAction('gk_throw', retarget('gk_throw', [0.55, 2.65]) ?? byName.get('pass'), false);
    registerAction('gk_kick', retarget('gk_drop_kick', [0.8, 2.75]) ?? byName.get('shoot'), false);
  } else {
    const adapt = (animKey: string, trim: [number, number] | null = null, keepHipsY = false) => {
      const raw = rawAnimationClips.get(animKey);
      if (!raw) return undefined;
      const src = trim ? trimAnimationClip(raw, trim[0], trim[1], animKey) : raw;
      return adaptMixamoClipForRig(src, clonedScene, `${activeSpec.id}_${animKey}`, keepHipsY);
    };

    const idleClip = adapt('soccer_idle') ?? adapt('happy_idle') ?? adapt('idle');
    const walkClip = adapt('walk');
    const jogClip = adapt('jog');
    const runClip = adapt('run');
    const sprintClip = adapt('sprint') ?? runClip;
    const fastSprintClip = adapt('fast_sprint') ?? sprintClip;
    const dribbleClip = adapt('dribble') ?? runClip;
    const strafeLeftClip = adapt('strafe_left') ?? adapt('strafe_left_walk') ?? jogClip;
    const strafeRightClip = adapt('strafe_right') ?? adapt('strafe_right_walk') ?? jogClip;
    const backpedalClip = adapt('run_backward') ?? adapt('jog_backward') ?? jogClip;
    const brakeClip = adapt('run_to_stop', [0.0, 0.9]);
    const turnLeftClip = adapt('turn_left', [0.04, 0.78]) ?? adapt('running_to_turn', [0.05, 0.85]);
    const turnRightClip = adapt('turn_right', [0.04, 0.78]) ?? adapt('running_to_turn', [0.05, 0.85]);
    const turn180Clip = adapt('quick_180_turn', [0.04, 0.82]) ?? adapt('running_to_turn', [0.05, 0.9]);
    const spinDribbleClip = adapt('soccer_spin', [0.08, 1.15]);
    const passClip = adapt('penalty_kick', [0.1, 1.25]) ?? adapt('kick', [2.35, 3.65]);
    const finesseClip = adapt('inside_crescent_kick', [0.15, 1.25]) ?? passClip;
    const kickClip = adapt('kick', [2.35, 3.65]) ?? adapt('drop_kick') ?? passClip;
    const headerClip = adapt('header', [0.12, 1.15]);
    const throwInClip = adapt('throw_in', [0.2, 1.7]) ?? passClip;
    const tackleClip = adapt('tackle', [0.18, 1.35], true);
    const tripClip = adapt('soccer_trip', [0.08, 1.45], true) ?? adapt('defeat');
    const gkIdleClip = adapt('gk_idle') ?? idleClip;
    const gkDirectingClip = adapt('gk_directing') ?? gkIdleClip;
    const gkSidestepClip = adapt('gk_sidestep') ?? jogClip;
    const gkDiveLeftClip = adapt('gk_diving_save', [0.92, 2.35], true) ?? adapt('gk_catch');
    const gkDiveRightClip = adapt('gk_block', [0.25, 2.05], true) ?? gkDiveLeftClip;
    const gkThrowClip = adapt('gk_throw', [0.55, 2.65]) ?? passClip;
    const gkKickClip = adapt('gk_drop_kick', [0.8, 2.75]) ?? kickClip;
    const celebrateClip = adapt('cheering') ?? adapt('victory');
    const frustrationClip = adapt('defeat');
    const landingClip = adapt('landing', [0.0, 0.65]);

    registerAction('idle', idleClip, true);
    registerAction('walk', walkClip, true);
    registerAction('jog', jogClip, true);
    registerAction('run', runClip, true);
    registerAction('sprint', sprintClip, true);
    registerAction('fast_sprint', fastSprintClip, true);
    registerAction('dribble', dribbleClip, true);
    registerAction('strafe_left', strafeLeftClip, true);
    registerAction('strafe_right', strafeRightClip, true);
    registerAction('backpedal', backpedalClip, true);
    registerAction('brake', brakeClip, false);
    registerAction('turn_left', turnLeftClip, false);
    registerAction('turn_right', turnRightClip, false);
    registerAction('turn_180', turn180Clip, false);
    registerAction('spin_dribble', spinDribbleClip, false);
    registerAction('pass', passClip, false);
    registerAction('finesse_kick', finesseClip, false);
    registerAction('kick', kickClip, false);
    registerAction('header', headerClip, false);
    registerAction('throw_in', throwInClip, false);
    registerAction('tackle', tackleClip, false);
    registerAction('trip', tripClip, false);
    registerAction('dive_left', gkDiveLeftClip, false);
    registerAction('dive_right', gkDiveRightClip, false);
    registerAction('celebrate', celebrateClip, true);
    registerAction('frustration', frustrationClip, true);
    registerAction('landing', landingClip, false);
    registerAction('gk_idle', gkIdleClip, true);
    registerAction('gk_directing', gkDirectingClip, true);
    registerAction('gk_sidestep', gkSidestepClip, true);
    registerAction('gk_save', gkDiveLeftClip, false);
    registerAction('gk_throw', gkThrowClip, false);
    registerAction('gk_kick', gkKickClip, false);
  }

  const uniqueActionSet = new Set<THREE.AnimationAction>();
  const targetWeights = new Map<THREE.AnimationAction, number>();
  const currentWeights = new Map<THREE.AnimationAction, number>();
  const phaseOffset = Math.random() * 2.5;
  const locomotionKeys: AnimationStateKey[] = [
    'idle',
    'walk',
    'jog',
    'run',
    'sprint',
    'fast_sprint',
    'dribble',
    'strafe_left',
    'strafe_right',
    'backpedal',
    'gk_idle',
    'gk_directing',
    'gk_sidestep',
  ];

  for (const act of Object.values(actions)) {
    if (!act) continue;
    uniqueActionSet.add(act);
    targetWeights.set(act, 0);
    currentWeights.set(act, 0);
  }

  for (const key of locomotionKeys) {
    const act = actions[key];
    if (!act) continue;
    act.enabled = true;
    act.setEffectiveWeight(0);
    act.play();
    act.time = phaseOffset % (act.getClip().duration || 1);
  }

  const startState: AnimationStateKey = isGoalkeeper ? 'gk_idle' : 'idle';
  const startAction = actions[startState] ?? actions.idle;
  if (startAction) {
    startAction.setEffectiveWeight(1);
    targetWeights.set(startAction, 1);
    currentWeights.set(startAction, 1);
  }

  const ikRig = extractCharacterIKRig(clonedScene, activeSpec.rigFamily);

  disposables.push({
    dispose: () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(clonedScene);
    },
  });

  return {
    modelId: activeSpec.id,
    spec: activeSpec,
    wrapper,
    mixer,
    ikRig,
    paceStat: player.stats.pace,
    actions,
    uniqueActions: Array.from(uniqueActionSet),
    targetWeights,
    currentWeights,
    currentState: startState,
    rightForearmBone,
    rightArmBone,
    leftArmBone,
    disposables,
  };
}

const ONE_SHOT_OR_OVERRIDE_STATES = new Set<AnimationStateKey>([
  'kick',
  'finesse_kick',
  'pass',
  'header',
  'throw_in',
  'tackle',
  'trip',
  'brake',
  'turn_left',
  'turn_right',
  'turn_180',
  'spin_dribble',
  'landing',
  'dive_left',
  'dive_right',
  'gk_save',
  'gk_throw',
  'gk_kick',
  'celebrate',
  'frustration',
]);

export function transitionCharacterAnimation(
  inst: InstantiatedCharacter,
  nextState: AnimationStateKey,
  dt: number,
  speed: number,
  options?: {
    hasBall?: boolean;
    isGk?: boolean;
    moveMode?: 'idle' | 'forward' | 'strafe' | 'backpedal';
    strafeSpeed?: number;
  },
) {
  const hasBall = options?.hasBall ?? nextState === 'dribble';
  const isGk = options?.isGk ?? (nextState === 'gk_idle' || nextState === 'gk_sidestep' || nextState === 'gk_directing');
  const moveMode = options?.moveMode ?? 'forward';
  const strafeSpeed = options?.strafeSpeed ?? 0;
  const clampedDt = Math.max(0, Math.min(0.12, dt));
  const strideScale = strideReferenceScale(inst.paceStat);

  const targetWeights = inst.targetWeights;
  const currentWeights = inst.currentWeights;
  for (const act of inst.uniqueActions) {
    targetWeights.set(act, 0);
  }

  const addTargetWeight = (key: AnimationStateKey, w: number) => {
    if (w <= 0.001) return;
    const act = inst.actions[key];
    if (!act) return;
    targetWeights.set(act, (targetWeights.get(act) ?? 0) + w);
  };

  const isOverride = ONE_SHOT_OR_OVERRIDE_STATES.has(nextState);
  if (isOverride) {
    const fallbackKey: AnimationStateKey =
      nextState === 'finesse_kick'
        ? 'pass'
        : nextState === 'header' || nextState === 'throw_in'
          ? 'pass'
          : nextState === 'brake' || nextState === 'landing'
            ? 'idle'
            : nextState === 'turn_left' || nextState === 'turn_right' || nextState === 'turn_180' || nextState === 'spin_dribble'
              ? 'dribble'
              : 'idle';
    const chosen = inst.actions[nextState] ?? inst.actions[fallbackKey] ?? inst.actions.idle;
    if (chosen) {
      if (inst.currentState !== nextState) {
        chosen.reset().play();
      }
      targetWeights.set(chosen, 1);
      chosen.timeScale =
        nextState === 'kick' || nextState === 'finesse_kick' || nextState === 'pass'
          ? 1.9
          : nextState === 'header'
            ? 1.75
            : nextState === 'throw_in'
              ? 1.55
              : nextState === 'tackle'
                ? 1.85
                : nextState === 'dive_left' || nextState === 'dive_right' || nextState === 'gk_save'
                  ? 1.75
                  : nextState === 'gk_throw' || nextState === 'gk_kick'
                    ? 1.6
                    : nextState === 'brake' || nextState === 'turn_180' || nextState === 'turn_left' || nextState === 'turn_right'
                      ? 1.55
                      : nextState === 'spin_dribble'
                        ? 1.65
                        : nextState === 'trip'
                          ? 1.25
                          : 1.0;
    }
    inst.currentState = nextState;
  } else {
    if (isGk) {
      const sideBlend = THREE.MathUtils.clamp((speed - 0.16) / 2.1, 0, 1);
      const idleKey: AnimationStateKey =
        nextState === 'gk_directing' && inst.actions.gk_directing ? 'gk_directing' : 'gk_idle';
      addTargetWeight(idleKey, 1 - sideBlend);
      addTargetWeight(moveMode === 'strafe' || speed < 4.5 ? 'gk_sidestep' : 'jog', sideBlend);
      if (inst.actions.gk_sidestep) {
        inst.actions.gk_sidestep.timeScale = gaitPlaybackScale('gk_sidestep', speed, strideScale, 0.72, 1.5);
      }
      if (inst.actions.jog) {
        inst.actions.jog.timeScale = gaitPlaybackScale('jog', speed, strideScale, 0.72, 1.4);
      }
    } else if (speed < 0.18) {
      addTargetWeight('idle', 1);
    } else if (moveMode === 'backpedal' && speed < 5.4 && inst.actions.backpedal) {
      addTargetWeight('backpedal', 1);
      inst.actions.backpedal.timeScale = gaitPlaybackScale('backpedal', speed, strideScale, 0.68, 1.48);
    } else if (moveMode === 'strafe' && speed < 5.1 && inst.actions.strafe_left && inst.actions.strafe_right) {
      const strKey: AnimationStateKey = strafeSpeed >= 0 ? 'strafe_right' : 'strafe_left';
      addTargetWeight(strKey, 1);
      const act = inst.actions[strKey]!;
      act.timeScale = gaitPlaybackScale(strKey, speed, strideScale, 0.7, 1.48);
    } else if (speed < 1.55) {
      const t = (speed - 0.18) / (1.55 - 0.18);
      addTargetWeight('idle', 1 - t);
      addTargetWeight('walk', t);
    } else if (speed < 3.65) {
      const t = (speed - 1.55) / (3.65 - 1.55);
      addTargetWeight('walk', 1 - t);
      addTargetWeight('jog', t);
    } else if (speed < 6.2) {
      const t = (speed - 3.65) / (6.2 - 3.65);
      addTargetWeight('jog', 1 - t);
      if (hasBall && inst.actions.dribble) {
        addTargetWeight('dribble', t);
      } else {
        addTargetWeight('run', t);
      }
    } else if (speed < 8.85) {
      const t = THREE.MathUtils.clamp((speed - 6.2) / (8.85 - 6.2), 0, 1);
      if (hasBall && inst.actions.dribble) {
        addTargetWeight('dribble', 1 - t * 0.74);
        addTargetWeight('sprint', t * 0.74);
      } else {
        addTargetWeight('run', 1 - t);
        addTargetWeight('sprint', t);
      }
    } else {
      const t = THREE.MathUtils.clamp((speed - 8.85) / 1.4, 0, 1);
      if (hasBall && inst.actions.dribble) {
        addTargetWeight('sprint', 0.8 - t * 0.25);
        addTargetWeight('fast_sprint', 0.2 + t * 0.25);
      } else {
        addTargetWeight('sprint', 1 - t);
        addTargetWeight('fast_sprint', t);
      }
    }

    if (inst.actions.walk) {
      inst.actions.walk.timeScale = gaitPlaybackScale('walk', speed, strideScale, 0.65, 1.44);
    }
    if (inst.actions.jog) {
      inst.actions.jog.timeScale = gaitPlaybackScale('jog', speed, strideScale, 0.7, 1.42);
    }
    if (inst.actions.run) {
      inst.actions.run.timeScale = gaitPlaybackScale('run', speed, strideScale, 0.76, 1.4);
    }
    if (inst.actions.dribble) {
      inst.actions.dribble.timeScale = gaitPlaybackScale('dribble', speed, strideScale, 0.78, 1.45);
    }
    if (inst.actions.sprint) {
      inst.actions.sprint.timeScale = gaitPlaybackScale('sprint', speed, strideScale, 0.84, 1.38);
    }
    if (inst.actions.fast_sprint) {
      inst.actions.fast_sprint.timeScale = gaitPlaybackScale('fast_sprint', speed, strideScale, 0.86, 1.38);
    }

    inst.currentState = nextState;
  }

  const blendRate = isOverride ? 26 : 16;
  let totalWeight = 0;
  for (const act of inst.uniqueActions) {
    const target = targetWeights.get(act) ?? 0;
    const prev = currentWeights.get(act) ?? 0;
    const nextW = clampedDt > 0 ? THREE.MathUtils.damp(prev, target, blendRate, clampedDt) : target;
    currentWeights.set(act, nextW);
    totalWeight += nextW;
  }

  if (totalWeight > 0.0001) {
    const inv = 1 / totalWeight;
    for (const act of inst.uniqueActions) {
      const w = (currentWeights.get(act) ?? 0) * inv;
      act.enabled = w > 0.004;
      act.setEffectiveWeight(w > 0.004 ? w : 0);
    }
  } else if (inst.actions.idle) {
    inst.actions.idle.enabled = true;
    inst.actions.idle.setEffectiveWeight(1);
  }

  inst.mixer.update(clampedDt);
}
