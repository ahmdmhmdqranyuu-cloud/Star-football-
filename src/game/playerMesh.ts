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
  passAnimTimer: number;
  passStyle: PassAnimStyle;
  slideTimer: number;
  diveDir: number;
  diveTimer: number;
  celebrateTimer: number;
  celebrateType: 0 | 1 | 2 | 3 | 4;
  frustrationTimer: number;
  armSignalTimer: number;
  flagRaiseTimer: number;
  cardTimer: number;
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
    passAnimTimer: 0,
    passStyle: 'standard',
    slideTimer: 0,
    diveDir: 0,
    diveTimer: 0,
    celebrateTimer: 0,
    celebrateType: 0,
    frustrationTimer: 0,
    armSignalTimer: 0,
    flagRaiseTimer: 0,
    cardTimer: 0,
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
    passAnimTimer: 0,
    passStyle: 'standard',
    slideTimer: 0,
    diveDir: 0,
    diveTimer: 0,
    celebrateTimer: 0,
    celebrateType: 0,
    frustrationTimer: 0,
    armSignalTimer: 0,
    flagRaiseTimer: 0,
    cardTimer: 0,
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
  if (rig.slideTimer > 0) return 'tackle';
  if (rig.diveTimer > 0) {
    return rig.diveDir >= 0 ? 'dive_right' : 'dive_left';
  }
  if (rig.celebrateTimer > 0) return 'celebrate';
  if (rig.frustrationTimer > 0) return 'frustration';
  if (rig.passAnimTimer > 0) return 'pass';
  if (rig.kickTimer > 0) return 'kick';

  if (speed > 0.25) {
    if (isGk && speed < 3.6) return 'gk_sidestep';
    if (speed > 7.4) return 'sprint';
    if (speed > 4.2) return hasBall ? 'dribble' : 'run';
    if (speed > 1.7) return 'jog';
    return 'walk';
  }

  return isGk ? 'gk_idle' : 'idle';
}

export function animatePlayerRig(
  rig: PlayerRig,
  speed: number,
  dt: number,
  hasBall = false,
  isGk = false,
) {
  if (rig.kickTimer > 0) rig.kickTimer = Math.max(0, rig.kickTimer - dt);
  if (rig.passAnimTimer > 0) rig.passAnimTimer = Math.max(0, rig.passAnimTimer - dt);
  if (rig.slideTimer > 0) rig.slideTimer = Math.max(0, rig.slideTimer - dt);
  if (rig.diveTimer > 0) rig.diveTimer = Math.max(0, rig.diveTimer - dt);
  if (rig.celebrateTimer > 0) rig.celebrateTimer = Math.max(0, rig.celebrateTimer - dt);
  if (rig.frustrationTimer > 0) rig.frustrationTimer = Math.max(0, rig.frustrationTimer - dt);
  if (rig.armSignalTimer > 0) rig.armSignalTimer = Math.max(0, rig.armSignalTimer - dt);
  if (rig.flagRaiseTimer > 0) rig.flagRaiseTimer = Math.max(0, rig.flagRaiseTimer - dt);
  if (rig.cardTimer > 0) rig.cardTimer = Math.max(0, rig.cardTimer - dt);
  rig.idlePhase += dt * 2.4;

  if (rig.cardMesh) {
    rig.cardMesh.visible = rig.cardTimer > 0;
  }

  // Smooth whole-body kinematics (lean/dive/slide) on bodyPivot while keeping soles grounded
  if (rig.diveTimer > 0) {
    const t = Math.sin((rig.diveTimer / 0.55) * Math.PI);
    rig.bodyPivot.position.y = 0.36 * t;
    rig.bodyPivot.rotation.z = rig.diveDir * 0.95 * t;
    rig.bodyPivot.rotation.x = 0;
  } else if (rig.slideTimer > 0) {
    const t = Math.sin((rig.slideTimer / 0.45) * Math.PI);
    rig.bodyPivot.position.y = 0.04 * t;
    rig.bodyPivot.rotation.x = -0.35 * t;
    rig.bodyPivot.rotation.z = 0;
  } else {
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, 0, 12, dt);
    rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, 0, 12, dt);
    const lean = speed > 0.5 ? Math.min(0.12, speed * 0.012) : 0;
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, lean, 10, dt);
  }

  if (rig.character) {
    const nextState = resolveAnimationState(rig, speed, hasBall, isGk);
    transitionCharacterAnimation(rig.character, nextState, dt, speed);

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
