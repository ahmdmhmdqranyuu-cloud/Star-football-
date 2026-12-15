import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Club, ClubCustomization, PlayerRole, SquadPlayer } from './types';

export type RigFamily = 'avery' | 'mixamo';

export type AnimationStateKey =
  | 'idle'
  | 'walk'
  | 'jog'
  | 'run'
  | 'sprint'
  | 'dribble'
  | 'pass'
  | 'kick'
  | 'tackle'
  | 'dive_left'
  | 'dive_right'
  | 'celebrate'
  | 'frustration'
  | 'gk_idle'
  | 'gk_sidestep'
  | 'gk_save';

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

export const PLAYER_MODEL_MANIFEST: readonly PlayerModelSpec[] = [
  {
    id: 'avery_footballer',
    displayName: 'Avery Pro Footballer',
    url: '/assets/models/players/avery_footballer.glb',
    sourceName: 'GitHub: ArjunD717/Web-Based-Football-Game (MakeHuman/MPFB)',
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
    targetHeightMeters: 2.0,
    facingOffset: 0,
    preferredRoles: ['FWD', 'MID', 'DEF', 'GK'],
    hasSeparateKitMaterials: true,
  },
  {
    id: 'ty',
    displayName: 'Ty Striker',
    url: '/assets/models/players/ty.glb',
    sourceName: 'three.ws / Adobe Mixamo',
    sourcePageUrl: 'https://huggingface.co/datasets/Linzhan/Mixamo-Animations-Characters',
    downloadUrl: 'https://pub-2534e921bf9c4314addcd4d8a6e98b7b.r2.dev/avatars/mixamo/glb/ty.glb',
    license: 'Adobe Mixamo Royalty-Free',
    boneCount: 69,
    skinnedMeshCount: 7,
    hasSkinWeights: true,
    materialCount: 7,
    textureCount: 7,
    triangleCount: 5638,
    rigFamily: 'mixamo',
    targetHeightMeters: 1.98,
    facingOffset: 0,
    preferredRoles: ['FWD', 'MID'],
    hasSeparateKitMaterials: true,
  },
  {
    id: 'aj',
    displayName: 'AJ Winger',
    url: '/assets/models/players/aj.glb',
    sourceName: 'three.ws / Adobe Mixamo',
    sourcePageUrl: 'https://huggingface.co/datasets/Linzhan/Mixamo-Animations-Characters',
    downloadUrl: 'https://pub-2534e921bf9c4314addcd4d8a6e98b7b.r2.dev/avatars/mixamo/glb/aj.glb',
    license: 'Adobe Mixamo Royalty-Free',
    boneCount: 82,
    skinnedMeshCount: 4,
    hasSkinWeights: true,
    materialCount: 4,
    textureCount: 5,
    triangleCount: 8052,
    rigFamily: 'mixamo',
    targetHeightMeters: 1.92,
    facingOffset: 0,
    preferredRoles: ['FWD', 'MID'],
    hasSeparateKitMaterials: false,
  },
  {
    id: 'big_vegas',
    displayName: 'Vegas Center-Back',
    url: '/assets/models/players/big_vegas.glb',
    sourceName: 'three.ws / Adobe Mixamo',
    sourcePageUrl: 'https://huggingface.co/datasets/Linzhan/Mixamo-Animations-Characters',
    downloadUrl: 'https://pub-2534e921bf9c4314addcd4d8a6e98b7b.r2.dev/avatars/mixamo/glb/big-vegas.glb',
    license: 'Adobe Mixamo Royalty-Free',
    boneCount: 86,
    skinnedMeshCount: 4,
    hasSkinWeights: true,
    materialCount: 4,
    textureCount: 5,
    triangleCount: 7196,
    rigFamily: 'mixamo',
    targetHeightMeters: 2.08,
    facingOffset: 0,
    preferredRoles: ['DEF', 'GK'],
    hasSeparateKitMaterials: false,
  },
  {
    id: 'claire',
    displayName: 'Claire Playmaker',
    url: '/assets/models/players/claire.glb',
    sourceName: 'three.ws / Adobe Mixamo',
    sourcePageUrl: 'https://huggingface.co/datasets/Linzhan/Mixamo-Animations-Characters',
    downloadUrl: 'https://pub-2534e921bf9c4314addcd4d8a6e98b7b.r2.dev/avatars/mixamo/glb/claire.glb',
    license: 'Adobe Mixamo Royalty-Free',
    boneCount: 87,
    skinnedMeshCount: 4,
    hasSkinWeights: true,
    materialCount: 4,
    textureCount: 5,
    triangleCount: 8181,
    rigFamily: 'mixamo',
    targetHeightMeters: 1.92,
    facingOffset: 0,
    preferredRoles: ['MID', 'FWD'],
    hasSeparateKitMaterials: false,
  },
  {
    id: 'lola',
    displayName: 'Lola Midfielder',
    url: '/assets/models/players/lola.glb',
    sourceName: 'three.ws / Adobe Mixamo',
    sourcePageUrl: 'https://huggingface.co/datasets/Linzhan/Mixamo-Animations-Characters',
    downloadUrl: 'https://pub-2534e921bf9c4314addcd4d8a6e98b7b.r2.dev/avatars/mixamo/glb/lola-b-styperek.glb',
    license: 'Adobe Mixamo Royalty-Free',
    boneCount: 67,
    skinnedMeshCount: 1,
    hasSkinWeights: true,
    materialCount: 1,
    textureCount: 2,
    triangleCount: 9813,
    rigFamily: 'mixamo',
    targetHeightMeters: 1.9,
    facingOffset: 0,
    preferredRoles: ['MID', 'DEF'],
    hasSeparateKitMaterials: false,
  },
  {
    id: 'michelle',
    displayName: 'Michelle Forward',
    url: '/assets/models/players/michelle.glb',
    sourceName: 'GitHub: mrdoob/three.js',
    sourcePageUrl: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf',
    downloadUrl: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Michelle.glb',
    license: 'MIT',
    boneCount: 65,
    skinnedMeshCount: 1,
    hasSkinWeights: true,
    materialCount: 1,
    textureCount: 4,
    triangleCount: 28106,
    rigFamily: 'mixamo',
    targetHeightMeters: 1.91,
    facingOffset: 0,
    preferredRoles: ['MID', 'FWD'],
    hasSeparateKitMaterials: false,
  },
  {
    id: 'sporty_granny',
    displayName: 'Tracksuit Veteran',
    url: '/assets/models/players/sporty_granny.glb',
    sourceName: 'three.ws / Adobe Mixamo',
    sourcePageUrl: 'https://huggingface.co/datasets/Linzhan/Mixamo-Animations-Characters',
    downloadUrl: 'https://pub-2534e921bf9c4314addcd4d8a6e98b7b.r2.dev/avatars/mixamo/glb/sporty-granny.glb',
    license: 'Adobe Mixamo Royalty-Free',
    boneCount: 97,
    skinnedMeshCount: 4,
    hasSkinWeights: true,
    materialCount: 5,
    textureCount: 5,
    triangleCount: 10728,
    rigFamily: 'mixamo',
    targetHeightMeters: 1.88,
    facingOffset: 0,
    preferredRoles: ['DEF', 'MID'],
    hasSeparateKitMaterials: false,
  },
  {
    id: 'the_boss',
    displayName: 'The Boss (Captain / Official)',
    url: '/assets/models/players/the_boss.glb',
    sourceName: 'three.ws / Adobe Mixamo',
    sourcePageUrl: 'https://huggingface.co/datasets/Linzhan/Mixamo-Animations-Characters',
    downloadUrl: 'https://pub-2534e921bf9c4314addcd4d8a6e98b7b.r2.dev/avatars/mixamo/glb/the-boss.glb',
    license: 'Adobe Mixamo Royalty-Free',
    boneCount: 68,
    skinnedMeshCount: 11,
    hasSkinWeights: true,
    materialCount: 4,
    textureCount: 8,
    triangleCount: 10216,
    rigFamily: 'mixamo',
    targetHeightMeters: 2.02,
    facingOffset: 0,
    preferredRoles: ['DEF', 'MID'],
    hasSeparateKitMaterials: true,
  },
  {
    id: 'soldier',
    displayName: 'Vanguard Guardian',
    url: '/assets/models/players/soldier.glb',
    sourceName: 'GitHub: mrdoob/three.js',
    sourcePageUrl: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf',
    downloadUrl: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Soldier.glb',
    license: 'MIT',
    boneCount: 49,
    skinnedMeshCount: 2,
    hasSkinWeights: true,
    materialCount: 2,
    textureCount: 2,
    triangleCount: 11376,
    rigFamily: 'mixamo',
    targetHeightMeters: 2.04,
    facingOffset: 0,
    preferredRoles: ['GK', 'DEF'],
    hasSeparateKitMaterials: true,
  },
  {
    id: 'ybot',
    displayName: 'Y-Bot Pro Athlete',
    url: '/assets/models/players/ybot.glb',
    sourceName: 'three.ws / Adobe Mixamo',
    sourcePageUrl: 'https://huggingface.co/datasets/Linzhan/Mixamo-Animations-Characters',
    downloadUrl: 'https://pub-2534e921bf9c4314addcd4d8a6e98b7b.r2.dev/avatars/mixamo/glb/y-bot.glb',
    license: 'Adobe Mixamo Royalty-Free',
    boneCount: 52,
    skinnedMeshCount: 2,
    hasSkinWeights: true,
    materialCount: 2,
    textureCount: 0,
    triangleCount: 55320,
    rigFamily: 'mixamo',
    targetHeightMeters: 1.96,
    facingOffset: 0,
    preferredRoles: ['FWD', 'DEF'],
    hasSeparateKitMaterials: true,
  },
  {
    id: 'akai',
    displayName: 'Akai Sweeper',
    url: '/assets/models/players/akai.glb',
    sourceName: 'three.ws / Adobe Mixamo',
    sourcePageUrl: 'https://huggingface.co/datasets/Linzhan/Mixamo-Animations-Characters',
    downloadUrl: 'https://pub-2534e921bf9c4314addcd4d8a6e98b7b.r2.dev/avatars/mixamo/glb/akai-e-espiritu.glb',
    license: 'Adobe Mixamo Royalty-Free',
    boneCount: 65,
    skinnedMeshCount: 1,
    hasSkinWeights: true,
    materialCount: 1,
    textureCount: 2,
    triangleCount: 10383,
    rigFamily: 'mixamo',
    targetHeightMeters: 2.0,
    facingOffset: 0,
    preferredRoles: ['DEF', 'MID'],
    hasSeparateKitMaterials: false,
  },
  {
    id: 'xbot',
    displayName: 'X-Bot Athlete',
    url: '/assets/models/players/xbot.glb',
    sourceName: 'three.ws / Adobe Mixamo',
    sourcePageUrl: 'https://huggingface.co/datasets/Linzhan/Mixamo-Animations-Characters',
    downloadUrl: 'https://pub-2534e921bf9c4314addcd4d8a6e98b7b.r2.dev/avatars/mixamo/glb/x-bot.glb',
    license: 'Adobe Mixamo Royalty-Free',
    boneCount: 65,
    skinnedMeshCount: 2,
    hasSkinWeights: true,
    materialCount: 2,
    textureCount: 0,
    triangleCount: 49112,
    rigFamily: 'mixamo',
    targetHeightMeters: 1.98,
    facingOffset: 0,
    preferredRoles: ['MID', 'GK'],
    hasSeparateKitMaterials: true,
  },
];

export const ANIMATION_MANIFEST: readonly AnimationAssetSpec[] = [
  { key: 'idle', url: '/assets/animations/idle.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Idle.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'happy_idle', url: '/assets/animations/happy_idle.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Happy_Idle.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'walk', url: '/assets/animations/walk.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Walking.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'jog', url: '/assets/animations/jog.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Jogging.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'run', url: '/assets/animations/run.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Running.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'sprint', url: '/assets/animations/sprint.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Standard_Run.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'fast_sprint', url: '/assets/animations/fast_sprint.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Sprint.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'dribble', url: '/assets/animations/dribble.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Dribble.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'penalty_kick', url: '/assets/animations/penalty_kick.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Soccer_Penalty_Kick.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'kick', url: '/assets/animations/kick.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Kicking.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'drop_kick', url: '/assets/animations/drop_kick.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Drop_Kick.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'header', url: '/assets/animations/header.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Soccer_Header.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'tackle', url: '/assets/animations/tackle.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Soccer_Tackle.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'gk_idle', url: '/assets/animations/gk_idle.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Idle.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'gk_sidestep', url: '/assets/animations/gk_sidestep.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Sidestep.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'gk_catch', url: '/assets/animations/gk_catch.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Catch.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'gk_block', url: '/assets/animations/gk_block.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Body_Block.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'gk_drop_kick', url: '/assets/animations/gk_drop_kick.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Goalkeeper_Drop_Kick.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
  { key: 'cheering', url: '/assets/animations/cheering.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Cheering.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'victory', url: '/assets/animations/victory.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Victory_Idle.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'defeat', url: '/assets/animations/defeat.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Defeat.glb', license: 'Adobe Mixamo Royalty-Free', loop: true },
  { key: 'jumping', url: '/assets/animations/jumping.glb', sourceName: 'MisterYI/deevid-mixamo-assets', downloadUrl: 'https://cdn.jsdelivr.net/gh/MisterYI/deevid-mixamo-assets@main/anim/Jumping.glb', license: 'Adobe Mixamo Royalty-Free', loop: false },
];

const HOME_OUTFIELD_POOL = [
  'ty',
  'big_vegas',
  'claire',
  'aj',
  'lola',
  'michelle',
  'akai',
  'ybot',
  'soldier',
  'avery_footballer',
  'xbot',
];

const AWAY_OUTFIELD_POOL = [
  'avery_footballer',
  'claire',
  'akai',
  'big_vegas',
  'michelle',
  'lola',
  'aj',
  'xbot',
  'ty',
  'ybot',
  'soldier',
];

const GK_POOL_HOME = 'avery_footballer';
const GK_POOL_AWAY = 'soldier';

export function getModelSpecById(id: string): PlayerModelSpec {
  return (
    PLAYER_MODEL_MANIFEST.find((m) => m.id === id) ?? PLAYER_MODEL_MANIFEST[0]
  );
}

/**
 * Deterministically assigns distinct 3D models across both 11-player squads
 * so each team features 11 distinct rigged 3D characters (diverse builds,
 * faces, hair, and silhouettes — never repeating one model for the whole squad).
 */
export function selectModelSpecForPlayer(
  player: SquadPlayer,
  team: 'home' | 'away',
  slotIndex: number,
  isGoalkeeper: boolean,
): PlayerModelSpec {
  if (isGoalkeeper) {
    return getModelSpecById(team === 'home' ? GK_POOL_HOME : GK_POOL_AWAY);
  }
  const pool = team === 'home' ? HOME_OUTFIELD_POOL : AWAY_OUTFIELD_POOL;
  const outfieldIdx = Math.max(0, slotIndex - 1);
  const offset = player.isStar ? 0 : 0;
  const chosenId = pool[(outfieldIdx + offset) % pool.length];
  return getModelSpecById(chosenId);
}

export function selectModelSpecForOfficial(role: 'referee' | 'linesman'): PlayerModelSpec {
  return getModelSpecById(role === 'referee' ? 'the_boss' : 'ty');
}

/**
 * Computes realistic athlete stature variation per player & model physique.
 */
export function computePlayerHeightScaleFactor(
  spec: PlayerModelSpec,
  player: SquadPlayer,
  isGoalkeeper: boolean,
): number {
  const physicalOffset = ((player.stats.physical - 78) / 22) * 0.045;
  const roleBoost = isGoalkeeper ? 0.04 : player.role === 'DEF' ? 0.02 : 0;
  return THREE.MathUtils.clamp(
    spec.targetHeightMeters * (1 + physicalOffset + roleBoost),
    1.84,
    2.14,
  );
}

/**
 * Pure helper: adapts a Mixamo animation clip to any Mixamo-skeleton target root,
 * normalizing bone prefixes (`mixamorig:`, `mixamorig`, `Alexis:`), fixing
 * Z-up Armature parent rotations on `Hips.quaternion`, and stripping XZ root
 * drift so characters never teleport outside their pitch position.
 */
export function adaptMixamoClipForRig(
  rawClip: THREE.AnimationClip,
  targetRoot: THREE.Object3D,
  targetClipName?: string,
): THREE.AnimationClip {
  const bonesByNorm = new Map<string, string>();
  const hipsParentQ = new THREE.Quaternion();
  let foundHipsParent = false;

  targetRoot.updateMatrixWorld(true);
  targetRoot.traverse((obj) => {
    const bone = obj as THREE.Bone;
    if (!bone.isBone || !bone.name) return;
    const normalized = bone.name.replace(/^(mixamorig|Alexis):?/i, '');
    bonesByNorm.set(normalized, bone.name);
    bonesByNorm.set(bone.name, bone.name);
    if (normalized === 'Hips' && bone.parent && !foundHipsParent) {
      bone.parent.getWorldQuaternion(hipsParentQ);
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
    const rawBone = track.name.slice(0, dot).replace(/^mixamorig:?/, '');
    const prop = track.name.slice(dot);
    // Strip Hips.position so Mixamo root translation never drifts out of the player's collider/ring
    // and cm/m armature differences never collapse or float the rig.
    if (prop === '.position') continue;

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
 * Strips Hips/Pelvis XZ translation on Avery's native embedded clips so actions
 * stay anchored to the simulation entity without drifting off the contact ring.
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
      const baseZ = v[2] ?? 0;
      for (let i = 0; i < v.length; i += 3) {
        v[i] = baseX;
        v[i + 2] = baseZ;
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

const modelTemplates = new Map<string, LoadedTemplate>();
const rawAnimationClips = new Map<string, THREE.AnimationClip>();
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
      // Skip any unreachable model cleanly without halting the remaining pool
    }
  };

  const loadAnim = async (spec: AnimationAssetSpec) => {
    try {
      const gltf = await loader.loadAsync(spec.url);
      if (gltf.animations && gltf.animations.length > 0) {
        rawAnimationClips.set(spec.key, gltf.animations[0]);
      }
    } catch {
      // Non-fatal fallback to closest available clip
    }
  };

  preloadPromise = (async () => {
    // Load animation clips first (~1.58 MB total) so every character starts animating immediately
    await Promise.all(ANIMATION_MANIFEST.map(loadAnim));

    // Load models in prioritized batches (fastest core roster first)
    const batchSize = 4;
    for (let i = 0; i < PLAYER_MODEL_MANIFEST.length; i += batchSize) {
      const batch = PLAYER_MODEL_MANIFEST.slice(i, i + batchSize);
      await Promise.all(batch.map(loadModel));
    }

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
  actions: Partial<Record<AnimationStateKey, THREE.AnimationAction>>;
  currentState: AnimationStateKey;
  rightForearmBone?: THREE.Object3D;
  rightArmBone?: THREE.Object3D;
  spineBone?: THREE.Object3D;
  leftArmBone?: THREE.Object3D;
  disposables: { dispose: () => void }[];
}

function attachKitZoneShader(
  cloned: THREE.MeshStandardMaterial,
  mode: 'zone' | 'solid_shirt' | 'solid_shorts',
  primaryColor: string,
  secondaryColor: string,
  shortsColor: string,
  socksColor: string,
  desiredHeight: number,
) {
  const normDivisor = Math.max(0.5, Number(desiredHeight.toFixed(2)));
  const prim = new THREE.Color(primaryColor);
  const shrt = new THREE.Color(shortsColor);
  const scnd = new THREE.Color(secondaryColor);
  const soks = new THREE.Color(socksColor);
  const cacheKey = `kit-${mode}-${primaryColor}-${secondaryColor}-${shortsColor}-${socksColor}-${normDivisor.toFixed(2)}`;

  cloned.customProgramCacheKey = () => cacheKey;
  cloned.onBeforeCompile = (shader) => {
    shader.uniforms.uNormDiv = { value: normDivisor };
    shader.uniforms.uKitPrim = { value: prim };
    shader.uniforms.uKitShrt = { value: shrt };
    shader.uniforms.uKitScnd = { value: scnd };
    shader.uniforms.uKitSoks = { value: soks };

    if (mode === 'zone') {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform float uNormDiv;\nvarying float vKitH;\nvarying float vKitAbsX;`,
        )
        .replace(
          '#include <project_vertex>',
          `vec4 kitWorldP = modelMatrix * vec4(transformed, 1.0);\n` +
            `vKitH = clamp((kitWorldP.y - modelMatrix[3][1]) / uNormDiv, 0.0, 1.0);\n` +
            `vKitAbsX = clamp(length(kitWorldP.xz - modelMatrix[3].xz) / uNormDiv, 0.0, 1.0);\n` +
            `#include <project_vertex>`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform vec3 uKitPrim;\nuniform vec3 uKitShrt;\nuniform vec3 uKitScnd;\nuniform vec3 uKitSoks;\nvarying float vKitH;\nvarying float vKitAbsX;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\n` +
            `float armReach = mix(0.18, 0.36, smoothstep(0.60, 0.68, vKitH));\n` +
            `float armMask = 1.0 - smoothstep(armReach, armReach + 0.09, vKitAbsX);\n` +
            `float torsoBand = smoothstep(0.50, 0.535, vKitH) * (1.0 - smoothstep(0.79, 0.818, vKitH)) * armMask;\n` +
            `float trimBand = smoothstep(0.755, 0.775, vKitH) * (1.0 - smoothstep(0.795, 0.812, vKitH)) * (1.0 - smoothstep(0.15, 0.22, vKitAbsX));\n` +
            `float shortsBand = smoothstep(0.31, 0.34, vKitH) * (1.0 - smoothstep(0.498, 0.525, vKitH)) * (1.0 - smoothstep(0.18, 0.26, vKitAbsX));\n` +
            `float socksBand = smoothstep(0.06, 0.09, vKitH) * (1.0 - smoothstep(0.22, 0.25, vKitH)) * (1.0 - smoothstep(0.17, 0.25, vKitAbsX));\n` +
            `diffuseColor.rgb = mix(diffuseColor.rgb, uKitPrim, torsoBand * 0.90);\n` +
            `diffuseColor.rgb = mix(diffuseColor.rgb, uKitScnd, trimBand * 0.80);\n` +
            `diffuseColor.rgb = mix(diffuseColor.rgb, uKitShrt, shortsBand * 0.88);\n` +
            `diffuseColor.rgb = mix(diffuseColor.rgb, uKitSoks, socksBand * 0.82);\n`,
        );
    } else {
      const targetUniform = mode === 'solid_shirt' ? 'uKitPrim' : 'uKitShrt';
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform vec3 uKitPrim;\nuniform vec3 uKitShrt;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\n` +
            `diffuseColor.rgb = mix(diffuseColor.rgb, ${targetUniform}, 0.84);\n`,
        );
    }
  };
}

function applyTeamPaletteToMaterial(
  mat: THREE.Material,
  spec: PlayerModelSpec,
  primaryColor: string,
  secondaryColor: string,
  shortsColor: string,
  socksColor: string,
  bootHex: number,
  desiredHeight: number,
): THREE.Material {
  let cloned: THREE.MeshStandardMaterial;
  if (mat instanceof THREE.MeshStandardMaterial) {
    cloned = mat.clone();
  } else if (mat instanceof THREE.MeshBasicMaterial) {
    // Mixamo GLBs often export with KHR_materials_unlit (MeshBasicMaterial);
    // upgrade to MeshStandardMaterial so stadium floodlights + team kits render cleanly.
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

  const name = (cloned.name || '').toLowerCase();

  // Dedicated Avery kit materials
  if (name === 'kit_shirt') {
    cloned.map = null;
    cloned.color.set(primaryColor);
    cloned.roughness = 0.58;
  } else if (name === 'kit_shorts') {
    cloned.map = null;
    cloned.color.set(shortsColor);
    cloned.roughness = 0.7;
  } else if (name === 'kit_collar') {
    cloned.color.set(secondaryColor);
  } else if (name === 'socks_solid') {
    cloned.color.set(socksColor);
  } else if (name === 'kit_boots') {
    cloned.color.setHex(bootHex);
  } else if (name === 'boy01_upperbody_mat' || name === 'clothes_mat') {
    attachKitZoneShader(
      cloned,
      'solid_shirt',
      primaryColor,
      secondaryColor,
      shortsColor,
      socksColor,
      desiredHeight,
    );
  } else if (name === 'boy01_lowerbody_mat') {
    attachKitZoneShader(
      cloned,
      'solid_shorts',
      primaryColor,
      secondaryColor,
      shortsColor,
      socksColor,
      desiredHeight,
    );
  } else if (name === 'alpha_body_mat' || name.includes('beta_highlimbs')) {
    cloned.color.set('#CBD5E1');
    attachKitZoneShader(
      cloned,
      'zone',
      primaryColor,
      secondaryColor,
      shortsColor,
      socksColor,
      desiredHeight,
    );
  } else if (name === 'vanguardbodymat') {
    attachKitZoneShader(
      cloned,
      'zone',
      primaryColor,
      secondaryColor,
      shortsColor,
      socksColor,
      desiredHeight,
    );
  } else if (name === 'alpha_joints_mat' || name.includes('beta_joints')) {
    cloned.color.set('#1E293B').lerp(new THREE.Color(secondaryColor), 0.28);
  } else if (name === 'boy01_scarf_mat' || name === 'vanguard_visormat') {
    cloned.color.lerp(new THREE.Color(secondaryColor), 0.85);
  } else if (name === 'boy01_shoes_mat') {
    cloned.color.lerp(new THREE.Color(bootHex), 0.7);
  } else if (
    !spec.hasSeparateKitMaterials &&
    !name.includes('eye') &&
    !name.includes('brow') &&
    !name.includes('mouth') &&
    !name.includes('lens') &&
    !name.includes('skin') &&
    !name.includes('head') &&
    !name.includes('hair') &&
    !name.includes('hands')
  ) {
    attachKitZoneShader(
      cloned,
      'zone',
      primaryColor,
      secondaryColor,
      shortsColor,
      socksColor,
      desiredHeight,
    );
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

  // Prefer the assigned model, or fall back ONLY to another already-loaded real GLB model (never procedural!)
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

  const desiredHeight = computePlayerHeightScaleFactor(activeSpec, player, isGoalkeeper);

  const materialCache = new Map<THREE.Material, THREE.Material>();
  let rightForearmBone: THREE.Object3D | undefined;
  let rightArmBone: THREE.Object3D | undefined;
  let leftArmBone: THREE.Object3D | undefined;

  clonedScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = false;
      obj.frustumCulled = false;

      // Hide referee cigar mesh cleanly on the_boss
      const matNames = Array.isArray(obj.material)
        ? obj.material.map((m) => (m?.name || '').toLowerCase())
        : [(obj.material?.name || '').toLowerCase()];
      if (matNames.some((n) => n.includes('cigar'))) {
        obj.visible = false;
      }

      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => {
          let replacement = materialCache.get(m);
          if (!replacement) {
            replacement = applyTeamPaletteToMaterial(
              m,
              activeSpec,
              primaryColor,
              secondaryColor,
              shortsColor,
              socksColor,
              bootHex,
              desiredHeight,
            );
            materialCache.set(m, replacement);
            if (replacement !== m) disposables.push(replacement);
          }
          return replacement;
        });
      } else if (obj.material) {
        let replacement = materialCache.get(obj.material);
        if (!replacement) {
          replacement = applyTeamPaletteToMaterial(
            obj.material,
            activeSpec,
            primaryColor,
            secondaryColor,
            shortsColor,
            socksColor,
            bootHex,
            desiredHeight,
          );
          materialCache.set(obj.material, replacement);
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

  addBoneTeamBadge(leftArmBone, Boolean(player.isStar), isOfficial, disposables);

  // Calibrate exact real-world player height (1.84m..2.14m) and seat soles flush at y = 0
  const scaleMul = desiredHeight / (template.rawHeight || 1.8);

  const wrapper = new THREE.Group();
  clonedScene.scale.multiplyScalar(scaleMul);
  clonedScene.position.y = -template.rawMinY * scaleMul;
  clonedScene.rotation.y = activeSpec.facingOffset;
  wrapper.add(clonedScene);

  // Bind AnimationMixer & Actions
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
    registerAction('idle', byName.get('idle'), true);
    registerAction('walk', byName.get('jog'), true);
    registerAction('jog', byName.get('jog'), true);
    registerAction('run', byName.get('sprint') ?? byName.get('jog'), true);
    registerAction('sprint', byName.get('sprint'), true);
    registerAction('dribble', byName.get('dribble') ?? byName.get('jog'), true);
    registerAction('pass', byName.get('pass') ?? byName.get('shoot'), false);
    registerAction('kick', byName.get('shoot') ?? byName.get('volley'), false);
    registerAction('tackle', byName.get('slide') ?? byName.get('tackle'), false);
    registerAction('dive_left', byName.get('diveLeft'), false);
    registerAction('dive_right', byName.get('diveRight'), false);
    registerAction('celebrate', byName.get('celebrate'), true);
    registerAction('frustration', byName.get('injured') ?? byName.get('fall'), true);
    registerAction('gk_idle', byName.get('idle'), true);
    registerAction('gk_sidestep', byName.get('jog'), true);
    registerAction('gk_save', byName.get('diveLeft'), false);
  } else {
    const adapt = (animKey: string): THREE.AnimationClip | undefined => {
      const raw = rawAnimationClips.get(animKey);
      if (!raw) return undefined;
      return adaptMixamoClipForRig(raw, clonedScene, `${activeSpec.id}_${animKey}`);
    };

    const idleClip = adapt('happy_idle') ?? adapt('idle');
    const walkClip = adapt('walk');
    const jogClip = adapt('jog');
    const runClip = adapt('run');
    const sprintClip = adapt('sprint') ?? adapt('fast_sprint') ?? runClip;
    const dribbleClip = adapt('dribble') ?? runClip;
    const passClip = adapt('penalty_kick') ?? adapt('kick');
    const kickClip = adapt('kick') ?? adapt('drop_kick') ?? passClip;
    const tackleClip = adapt('tackle');
    const gkIdleClip = adapt('gk_idle') ?? idleClip;
    const gkSidestepClip = adapt('gk_sidestep') ?? jogClip;
    const gkSaveClip = adapt('gk_block') ?? adapt('gk_catch') ?? adapt('jumping');
    const celebrateClip = adapt('cheering') ?? adapt('victory');
    const frustrationClip = adapt('defeat');

    registerAction('idle', idleClip, true);
    registerAction('walk', walkClip, true);
    registerAction('jog', jogClip, true);
    registerAction('run', runClip, true);
    registerAction('sprint', sprintClip, true);
    registerAction('dribble', dribbleClip, true);
    registerAction('pass', passClip, false);
    registerAction('kick', kickClip, false);
    registerAction('tackle', tackleClip, false);
    registerAction('dive_left', gkSaveClip, false);
    registerAction('dive_right', gkSaveClip, false);
    registerAction('celebrate', celebrateClip, true);
    registerAction('frustration', frustrationClip, true);
    registerAction('gk_idle', gkIdleClip, true);
    registerAction('gk_sidestep', gkSidestepClip, true);
    registerAction('gk_save', gkSaveClip, false);
  }

  const startState: AnimationStateKey = isGoalkeeper ? 'gk_idle' : 'idle';
  const startAction = actions[startState] ?? actions.idle;
  if (startAction) {
    startAction.reset().play();
    startAction.time = Math.random() * (startAction.getClip().duration || 1);
  }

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
    actions,
    currentState: startState,
    rightForearmBone,
    rightArmBone,
    leftArmBone,
    disposables,
  };
}

export function transitionCharacterAnimation(
  inst: InstantiatedCharacter,
  nextState: AnimationStateKey,
  dt: number,
  speed: number,
) {
  const chosen = inst.actions[nextState] ?? inst.actions.idle ?? inst.actions.run;
  if (chosen && nextState !== inst.currentState) {
    const prev = inst.actions[inst.currentState];
    const fadeSec =
      nextState === 'kick' ||
      nextState === 'pass' ||
      nextState === 'tackle' ||
      nextState === 'dive_left' ||
      nextState === 'dive_right' ||
      nextState === 'gk_save'
        ? 0.08
        : 0.18;
    chosen.reset().setEffectiveWeight(1);
    if (prev && prev !== chosen) {
      chosen.play();
      prev.crossFadeTo(chosen, fadeSec, false);
    } else {
      chosen.play();
    }
    inst.currentState = nextState;
  }

  if (chosen) {
    if (nextState === 'run') {
      chosen.timeScale = THREE.MathUtils.clamp(speed / 5.4, 0.85, 1.55);
    } else if (nextState === 'sprint') {
      chosen.timeScale = THREE.MathUtils.clamp(speed / 7.2, 0.95, 1.45);
    } else if (nextState === 'jog' || nextState === 'dribble') {
      chosen.timeScale = THREE.MathUtils.clamp(speed / 3.8, 0.75, 1.35);
    } else if (nextState === 'walk') {
      chosen.timeScale = THREE.MathUtils.clamp(speed / 1.8, 0.65, 1.3);
    } else if (nextState === 'kick' || nextState === 'pass') {
      chosen.timeScale = 1.65;
    } else if (nextState === 'tackle') {
      chosen.timeScale = 1.45;
    } else {
      chosen.timeScale = 1.0;
    }
  }

  inst.mixer.update(dt);
}
