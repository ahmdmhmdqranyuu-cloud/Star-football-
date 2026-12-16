import * as THREE from 'three';
import {
  BootColor,
  Club,
  ClubCustomization,
  PassAnimStyle,
  RunStyle,
  SquadPlayer,
} from './types';
import { resolvePlayerRunStyle } from './footballLogic';
import {
  AnimationStateKey,
  InstantiatedCharacter,
  onCharacterAssetsReady,
  PlayerModelSpec,
  selectModelSpecForOfficial,
  selectModelSpecForPlayer,
  transitionCharacterAnimation,
  tryInstantiateCharacterModel,
} from './characterAssets';
import { shouldAnimateAtTick, solveCharacterFootIK } from './footIK';

export type OfficialRole = 'referee' | 'linesman';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  controlRing: THREE.Mesh;
  favoriteRing: THREE.Mesh;
  teamRing: THREE.Mesh;
  flagPivot?: THREE.Group;
  cardMesh?: THREE.Mesh;
  modelId: string;
  modelSpec: PlayerModelSpec;
  character: InstantiatedCharacter | null;
  runStyle: RunStyle;
  gaitPhase: number;
  idlePhase: number;
  kickTimer: number;
  finesseKickTimer: number;
  passAnimTimer: number;
  headerTimer: number;
  throwInTimer: number;
  passStyle: PassAnimStyle;
  slideTimer: number;
  slideEvaluated: boolean;
  tripTimer: number;
  diveDir: number;
  diveTimer: number;
  gkThrowTimer: number;
  gkDirectTimer: number;
  brakeTimer: number;
  turnTimer: number;
  turnState: 'none' | 'turn_left' | 'turn_right' | 'turn_180';
  spinTimer: number;
  celebrateTimer: number;
  celebrateType: 0 | 1 | 2 | 3 | 4;
  frustrationTimer: number;
  armSignalTimer: number;
  flagRaiseTimer: number;
  cardTimer: number;
  leanForward: number;
  bankSide: number;
  moveMode: 'idle' | 'forward' | 'strafe' | 'backpedal';
  strafeSpeed: number;
  strikeBallWorldPos: THREE.Vector3 | null;
  strikeWeight: number;
  strikeUseLeftFoot: boolean;
  lodPhase: number;
  lodStride: number;
  lodPendingDt: number;
  disposables: { dispose: () => void }[];
}

interface SharedOverlayGeometries {
  shadowDisc: THREE.CircleGeometry;
  teamRing: THREE.RingGeometry;
  controlRing: THREE.RingGeometry;
  favoriteRing: THREE.RingGeometry;
  whistle: THREE.CylinderGeometry;
  flagPole: THREE.CylinderGeometry;
  flagCloth: THREE.PlaneGeometry;
  cardGeo: THREE.BoxGeometry;
}

let sharedGeo: SharedOverlayGeometries | null = null;

function getSharedOverlayGeometries(): SharedOverlayGeometries {
  if (sharedGeo) return sharedGeo;
  sharedGeo = {
    shadowDisc: new THREE.CircleGeometry(0.52, 20),
    teamRing: new THREE.RingGeometry(0.42, 0.52, 28),
    controlRing: new THREE.RingGeometry(0.55, 0.71, 30),
    favoriteRing: new THREE.RingGeometry(0.75, 0.87, 30),
    whistle: new THREE.CylinderGeometry(0.022, 0.022, 0.06, 8),
    flagPole: new THREE.CylinderGeometry(0.015, 0.015, 0.62, 8),
    flagCloth: new THREE.PlaneGeometry(0.32, 0.24),
    cardGeo: new THREE.BoxGeometry(0.09, 0.13, 0.012),
  };
  return sharedGeo;
}

function resolveBootHex(bootColor: BootColor | undefined, isStar: boolean): number {
  if (!bootColor) return isStar ? 0xf59e0b : 0x0f172a;
  switch (bootColor) {
    case 'white':
      return 0xf8fafc;
    case 'gold':
      return 0xf59e0b;
    case 'crimson':
      return 0xdc2626;
    case 'volt':
      return 0xa3e635;
    case 'obsidian':
    default:
      return 0x0f172a;
  }
}

function attachOfficialProps(
  rig: PlayerRig,
  role: OfficialRole,
  inst: InstantiatedCharacter,
) {
  const geo = getSharedOverlayGeometries();
  if (role === 'referee') {
    if (!rig.cardMesh) {
      const cardMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xfacc15,
        emissiveIntensity: 0.25,
        roughness: 0.35,
      });
      const cardMesh = new THREE.Mesh(geo.cardGeo, cardMat);
      cardMesh.visible = false;
      rig.cardMesh = cardMesh;
      rig.disposables.push(cardMat);
    }
    const attachTarget = inst.rightForearmBone ?? rig.bodyPivot;
    rig.cardMesh.position.set(0, 0.24, 0.05);
    attachTarget.add(rig.cardMesh);
  } else {
    if (!rig.flagPivot) {
      const flagPivot = new THREE.Group();
      const poleMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.4,
        metalness: 0.6,
      });
      const pole = new THREE.Mesh(geo.flagPole, poleMat);
      pole.position.set(0, 0.26, 0);
      flagPivot.add(pole);

      const clothMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf97316,
        emissiveIntensity: 0.28,
        side: THREE.DoubleSide,
        roughness: 0.65,
      });
      const cloth = new THREE.Mesh(geo.flagCloth, clothMat);
      cloth.position.set(0.16, 0.45, 0);
      flagPivot.add(cloth);

      rig.flagPivot = flagPivot;
      rig.disposables.push(poleMat, clothMat);
    }
    const attachTarget = inst.rightForearmBone ?? rig.bodyPivot;
    rig.flagPivot.position.set(0, 0.22, 0.04);
    attachTarget.add(rig.flagPivot);
  }
}

export function createPlayerRig(
  player: SquadPlayer,
  club: Club,
  isGoalkeeper: boolean,
  shadowTexture: THREE.Texture,
  _anisotropy: number,
  castShadow: boolean,
  customKit?: ClubCustomization,
  team: 'home' | 'away' = 'home',
  slotIndex = 0,
): PlayerRig {
  const geo = getSharedOverlayGeometries();
  const disposables: { dispose: () => void }[] = [];

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const useCustom = Boolean(customKit?.useCustomKit);
  const teamRingHex = isGoalkeeper
    ? useCustom && customKit?.gkKitColor
      ? customKit.gkKitColor
      : club.gkColor
    : useCustom && customKit
      ? customKit.primaryColor
      : club.primaryColor;
  const bootHex = resolveBootHex(
    useCustom && customKit ? customKit.bootColor : undefined,
    Boolean(player.isStar),
  );

  // Ground Contact Shadow Disc
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(geo.shadowDisc, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);
  disposables.push(shadowMat);

  // Subtle Team Identification Base Ring (clean Home/Away/GK distinction from broadcast camera)
  const teamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(teamRingHex),
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const teamRing = new THREE.Mesh(geo.teamRing, teamMat);
  teamRing.rotation.x = -Math.PI / 2;
  teamRing.position.y = 0.032;
  root.add(teamRing);
  disposables.push(teamMat);

  // Controlled Player Ring
  const controlMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const controlRing = new THREE.Mesh(geo.controlRing, controlMat);
  controlRing.rotation.x = -Math.PI / 2;
  controlRing.position.y = 0.038;
  controlRing.visible = false;
  root.add(controlRing);
  disposables.push(controlMat);

  // Favorite Player Gold Crown Ring
  const favMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const favoriteRing = new THREE.Mesh(geo.favoriteRing, favMat);
  favoriteRing.rotation.x = -Math.PI / 2;
  favoriteRing.position.y = 0.042;
  favoriteRing.visible = false;
  root.add(favoriteRing);
  disposables.push(favMat);

  const preferredSpec = selectModelSpecForPlayer(player, team, slotIndex, isGoalkeeper);

  const rig: PlayerRig = {
    root,
    bodyPivot,
    controlRing,
    favoriteRing,
    teamRing,
    modelId: preferredSpec.id,
    modelSpec: preferredSpec,
    character: null,
    runStyle: resolvePlayerRunStyle(player),
    gaitPhase: Math.random() * Math.PI * 2,
    idlePhase: Math.random() * Math.PI * 2,
    kickTimer: 0,
    finesseKickTimer: 0,
    passAnimTimer: 0,
    headerTimer: 0,
    throwInTimer: 0,
    passStyle: 'standard',
    slideTimer: 0,
    slideEvaluated: false,
    tripTimer: 0,
    diveDir: 0,
    diveTimer: 0,
    gkThrowTimer: 0,
    gkDirectTimer: 0,
    brakeTimer: 0,
    turnTimer: 0,
    turnState: 'none',
    spinTimer: 0,
    celebrateTimer: 0,
    celebrateType: 0,
    frustrationTimer: 0,
    armSignalTimer: 0,
    flagRaiseTimer: 0,
    cardTimer: 0,
    leanForward: 0,
    bankSide: 0,
    moveMode: 'idle',
    strafeSpeed: 0,
    strikeBallWorldPos: null,
    strikeWeight: 0,
    strikeUseLeftFoot: false,
    lodPhase: slotIndex % 4,
    lodStride: 1,
    lodPendingDt: 0,
    disposables,
  };

  const mountRealCharacter = () => {
    if (rig.character) return;
    const inst = tryInstantiateCharacterModel({
      preferredSpec,
      player,
      club,
      isGoalkeeper,
      castShadow,
      bootHex,
      customKit,
    });
    if (!inst) return;
    rig.character = inst;
    rig.modelId = inst.modelId;
    rig.modelSpec = inst.spec;
    bodyPivot.add(inst.wrapper);
    disposables.push(...inst.disposables);
  };

  mountRealCharacter();
  if (!rig.character) {
    const unsub = onCharacterAssetsReady(mountRealCharacter);
    disposables.push({ dispose: unsub });
  }

  return rig;
}

export function createOfficialRig(
  role: OfficialRole,
  shadowTexture: THREE.Texture,
  _anisotropy: number,
  castShadow: boolean,
): PlayerRig {
  const geo = getSharedOverlayGeometries();
  const disposables: { dispose: () => void }[] = [];

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const officialProfile: SquadPlayer = {
    id: `official-${role}`,
    nameAr: role === 'referee' ? 'حكم الساحة' : 'حكم الراية',
    number: role === 'referee' ? 0 : 99,
    role: 'MID',
    ovr: 90,
    stats: { pace: 82, shooting: 40, passing: 50, dribbling: 40, defending: 50, physical: 82 },
    face: {
      skinTone: role === 'referee' ? '#D6A07C' : '#C9936D',
      hairStyle: role === 'referee' ? 'parted' : 'buzz',
      hairColor: '#1E1916',
      facialHair: role === 'referee' ? 'stubble' : 'none',
      eyebrowThickness: 1.1,
      eyeColor: '#241811',
    },
  };
  const officialClub: Club = {
    id: 'ref-crew',
    nameAr: 'طاقم التحكيم',
    abbr: 'REF',
    leagueId: 'champions',
    primaryColor: role === 'referee' ? '#FACC15' : '#FB923C',
    secondaryColor: '#111827',
    shortsColor: '#111827',
    gkColor: '#111827',
    att: 80,
    mid: 80,
    def: 80,
    roster: [officialProfile],
  };

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(geo.shadowDisc, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);
  disposables.push(shadowMat);

  const teamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(officialClub.primaryColor),
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const teamRing = new THREE.Mesh(geo.teamRing, teamMat);
  teamRing.rotation.x = -Math.PI / 2;
  teamRing.position.y = 0.032;
  root.add(teamRing);
  disposables.push(teamMat);

  const dummyRingMat = new THREE.MeshBasicMaterial({ visible: false });
  const controlRing = new THREE.Mesh(geo.controlRing, dummyRingMat);
  controlRing.visible = false;
  const favoriteRing = new THREE.Mesh(geo.favoriteRing, dummyRingMat);
  favoriteRing.visible = false;
  disposables.push(dummyRingMat);

  const preferredSpec = selectModelSpecForOfficial(role);
  const rig: PlayerRig = {
    root,
    bodyPivot,
    controlRing,
    favoriteRing,
    teamRing,
    modelId: preferredSpec.id,
    modelSpec: preferredSpec,
    character: null,
    runStyle: 'upright',
    gaitPhase: 0,
    idlePhase: Math.random() * Math.PI * 2,
    kickTimer: 0,
    finesseKickTimer: 0,
    passAnimTimer: 0,
    headerTimer: 0,
    throwInTimer: 0,
    passStyle: 'standard',
    slideTimer: 0,
    slideEvaluated: false,
    tripTimer: 0,
    diveDir: 0,
    diveTimer: 0,
    gkThrowTimer: 0,
    gkDirectTimer: 0,
    brakeTimer: 0,
    turnTimer: 0,
    turnState: 'none',
    spinTimer: 0,
    celebrateTimer: 0,
    celebrateType: 0,
    frustrationTimer: 0,
    armSignalTimer: 0,
    flagRaiseTimer: 0,
    cardTimer: 0,
    leanForward: 0,
    bankSide: 0,
    moveMode: 'idle',
    strafeSpeed: 0,
    strikeBallWorldPos: null,
    strikeWeight: 0,
    strikeUseLeftFoot: false,
    lodPhase: role === 'referee' ? 0 : 2,
    lodStride: 1,
    lodPendingDt: 0,
    disposables,
  };

  const mountOfficial = () => {
    if (rig.character) return;
    const inst = tryInstantiateCharacterModel({
      preferredSpec,
      player: officialProfile,
      club: officialClub,
      isGoalkeeper: false,
      isOfficial: true,
      castShadow,
      bootHex: 0x0f172a,
    });
    if (!inst) return;
    rig.character = inst;
    rig.modelId = inst.modelId;
    rig.modelSpec = inst.spec;
    bodyPivot.add(inst.wrapper);
    disposables.push(...inst.disposables);
    attachOfficialProps(rig, role, inst);
  };

  mountOfficial();
  if (!rig.character) {
    const unsub = onCharacterAssetsReady(mountOfficial);
    disposables.push({ dispose: unsub });
  }

  return rig;
}

function resolveAnimationState(
  rig: PlayerRig,
  speed: number,
  hasBall: boolean,
  isGk: boolean,
): AnimationStateKey {
  if (rig.tripTimer > 0) return 'trip';
  if (rig.slideTimer > 0) return 'tackle';
  if (rig.diveTimer > 0) {
    return rig.diveDir >= 0 ? 'dive_right' : 'dive_left';
  }
  if (rig.throwInTimer > 0) return 'throw_in';
  if (rig.headerTimer > 0) return 'header';
  if (rig.gkThrowTimer > 0) return 'gk_throw';
  if (rig.celebrateTimer > 0) return 'celebrate';
  if (rig.frustrationTimer > 0) return 'frustration';
  if (rig.finesseKickTimer > 0) return 'finesse_kick';
  if (rig.passAnimTimer > 0) return 'pass';
  if (rig.kickTimer > 0) return isGk ? 'gk_kick' : 'kick';
  if (rig.spinTimer > 0) return 'spin_dribble';
  if (rig.turnTimer > 0 && rig.turnState !== 'none') return rig.turnState;
  if (rig.brakeTimer > 0 && speed < 3.6) return 'brake';

  if (speed > 0.18) {
    if (isGk && speed < 4.5) return 'gk_sidestep';
    if (rig.moveMode === 'backpedal' && speed < 5.4) return 'backpedal';
    if (rig.moveMode === 'strafe' && speed < 5.1) {
      return rig.strafeSpeed >= 0 ? 'strafe_right' : 'strafe_left';
    }
    if (speed > 8.6) return 'fast_sprint';
    if (speed > 7.1) return 'sprint';
    if (speed > 3.85) return hasBall ? 'dribble' : 'run';
    if (speed > 1.5) return 'jog';
    return 'walk';
  }

  if (isGk) {
    return rig.gkDirectTimer > 0 ? 'gk_directing' : 'gk_idle';
  }
  return 'idle';
}

export function animatePlayerRig(
  rig: PlayerRig,
  speed: number,
  dt: number,
  hasBall = false,
  isGk = false,
  kinematics?: {
    leanForward?: number;
    bankSide?: number;
    moveMode?: 'idle' | 'forward' | 'strafe' | 'backpedal';
    strafeSpeed?: number;
    facing?: number;
    simTick?: number;
    enableIK?: boolean;
  },
) {
  if (rig.kickTimer > 0) rig.kickTimer = Math.max(0, rig.kickTimer - dt);
  if (rig.finesseKickTimer > 0) rig.finesseKickTimer = Math.max(0, rig.finesseKickTimer - dt);
  if (rig.passAnimTimer > 0) rig.passAnimTimer = Math.max(0, rig.passAnimTimer - dt);
  if (rig.headerTimer > 0) rig.headerTimer = Math.max(0, rig.headerTimer - dt);
  if (rig.throwInTimer > 0) rig.throwInTimer = Math.max(0, rig.throwInTimer - dt);
  if (rig.slideTimer > 0) rig.slideTimer = Math.max(0, rig.slideTimer - dt);
  if (rig.tripTimer > 0) rig.tripTimer = Math.max(0, rig.tripTimer - dt);
  if (rig.diveTimer > 0) rig.diveTimer = Math.max(0, rig.diveTimer - dt);
  if (rig.gkThrowTimer > 0) rig.gkThrowTimer = Math.max(0, rig.gkThrowTimer - dt);
  if (rig.gkDirectTimer > 0) rig.gkDirectTimer = Math.max(0, rig.gkDirectTimer - dt);
  if (rig.brakeTimer > 0) rig.brakeTimer = Math.max(0, rig.brakeTimer - dt);
  if (rig.turnTimer > 0) {
    rig.turnTimer = Math.max(0, rig.turnTimer - dt);
    if (rig.turnTimer <= 0) rig.turnState = 'none';
  }
  if (rig.spinTimer > 0) rig.spinTimer = Math.max(0, rig.spinTimer - dt);
  if (rig.celebrateTimer > 0) rig.celebrateTimer = Math.max(0, rig.celebrateTimer - dt);
  if (rig.frustrationTimer > 0) rig.frustrationTimer = Math.max(0, rig.frustrationTimer - dt);
  if (rig.armSignalTimer > 0) rig.armSignalTimer = Math.max(0, rig.armSignalTimer - dt);
  if (rig.flagRaiseTimer > 0) rig.flagRaiseTimer = Math.max(0, rig.flagRaiseTimer - dt);
  if (rig.cardTimer > 0) rig.cardTimer = Math.max(0, rig.cardTimer - dt);
  rig.idlePhase += dt * 2.4;

  // Advance footstep gait phase in strict proportion to ground speed so dribbling foot-touches stay locked to stride
  if (speed > 0.18) {
    const strideFreq = 1.48;
    rig.gaitPhase = (rig.gaitPhase + speed * strideFreq * dt) % (Math.PI * 200);
  }

  const moveMode = kinematics?.moveMode ?? (speed > 0.18 ? 'forward' : 'idle');
  rig.moveMode = moveMode;
  rig.strafeSpeed = kinematics?.strafeSpeed ?? 0;
  if (kinematics?.leanForward !== undefined) rig.leanForward = kinematics.leanForward;
  if (kinematics?.bankSide !== undefined) rig.bankSide = kinematics.bankSide;

  if (rig.cardMesh) {
    rig.cardMesh.visible = rig.cardTimer > 0;
  }

  // Smooth locomotion lean/bank only — skeletal dives, slides, and trips animate true hip Y without bodyPivot hacks
  const isFullBodyOverride =
    rig.diveTimer > 0 || rig.slideTimer > 0 || rig.tripTimer > 0 || rig.headerTimer > 0;
  if (isFullBodyOverride) {
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, 0, 18, dt);
    rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, 0, 16, dt);
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 16, dt);
  } else {
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, 0, 12, dt);
    const targetBank = kinematics?.bankSide ?? 0;
    const defaultLean =
      moveMode === 'backpedal'
        ? -Math.min(0.08, speed * 0.015)
        : speed > 0.4
          ? Math.min(0.11, speed * 0.011)
          : 0;
    const targetLean = kinematics?.leanForward ?? defaultLean;
    rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, targetBank, 11, dt);
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, targetLean, 11, dt);
  }

  if (rig.character) {
    rig.lodPendingDt += dt;
    const hasActionOverride =
      rig.kickTimer > 0 ||
      rig.finesseKickTimer > 0 ||
      rig.passAnimTimer > 0 ||
      rig.headerTimer > 0 ||
      rig.throwInTimer > 0 ||
      rig.diveTimer > 0 ||
      rig.slideTimer > 0 ||
      rig.tripTimer > 0 ||
      rig.strikeWeight > 0.05;
    const stride = hasActionOverride ? 1 : rig.lodStride;
    const simTick = kinematics?.simTick ?? 0;

    if (shouldAnimateAtTick(simTick, stride, rig.lodPhase)) {
      const animDt = rig.lodPendingDt;
      rig.lodPendingDt = 0;

      const nextState = resolveAnimationState(rig, speed, hasBall, isGk);
      transitionCharacterAnimation(rig.character, nextState, animDt, speed, {
        hasBall,
        isGk,
        moveMode,
        strafeSpeed: rig.strafeSpeed,
      });

      const grounded =
        rig.diveTimer <= 0 &&
        rig.slideTimer <= 0 &&
        rig.tripTimer <= 0 &&
        rig.headerTimer <= 0 &&
        rig.celebrateTimer <= 0;
      const enableIK = kinematics?.enableIK ?? stride <= 2;
      if (enableIK) {
        solveCharacterFootIK({
          ik: rig.character.ikRig,
          wrapper: rig.character.wrapper,
          facing: kinematics?.facing ?? rig.root.rotation.y,
          speed,
          grounded,
          strikeBallWorldPos: rig.strikeBallWorldPos,
          strikeWeight: rig.strikeWeight,
          strikeUseLeftFoot: rig.strikeUseLeftFoot,
        });
      }

      // Post-mixer bone signal overrides for Match Officials (flag / whistle / yellow card)
      if (rig.flagRaiseTimer > 0 || rig.armSignalTimer > 0 || rig.cardTimer > 0) {
        if (rig.character.rightArmBone) {
          rig.character.rightArmBone.rotation.set(-2.35, 0, -0.2);
        }
        if (rig.character.rightForearmBone) {
          rig.character.rightForearmBone.rotation.set(-0.15, 0, 0);
        }
      }
      if (rig.flagPivot) {
        rig.flagPivot.rotation.x = rig.flagRaiseTimer > 0 ? -0.15 : 0.85;
      }
    }
  }
}
