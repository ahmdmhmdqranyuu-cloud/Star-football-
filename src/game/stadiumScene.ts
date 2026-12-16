import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CameraMode,
  CareerState,
  Club,
  GamePhase,
  MatchHudSnapshot,
  MatchStats,
  PassAnimStyle,
  PlayerMatchTelemetry,
  RadarDot,
  SquadPlayer,
  StadiumId,
} from './types';
import { getClubById, getStadiumById, STAR_FAVORITES } from './data';
import {
  checkPassInterception,
  checkPitchBoundary,
  computeCrossDelivery,
  computeDribbleBallState,
  computeGoalkeeperPositionTarget,
  computeOffBallRunTarget,
  computeOfficialMovementTarget,
  computePlayerFormRating,
  computeShotVelocity,
  computeStanceAdjustedShotVelocity,
  computeStoppageMinutes,
  computeThroughPassTrajectory,
  computeVirtualMatchClock,
  createEmptyHeatmapGrid,
  detectLocomotionTurnOrBrake,
  detectOffside,
  evaluateSupportSpots,
  evaluateTackleIncident,
  findBestPassTarget,
  findBestSwitchPlayer,
  getFormationPositions,
  getTurfPhysicsModifiers,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  GOAL_NET_COLOR_HEX,
  PITCH_HALF_LENGTH,
  PITCH_HALF_WIDTH,
  PlayerSimProxy,
  recordHeatmapSample,
  resolveActiveHomeRoster,
  resolveEndlineRestart,
  resolveMovementFacingAndTurn,
  resolvePassAnimStyle,
  shapeAnalogStickInput,
  solveGoalkeeperSaveAttempt,
  stepBallPhysicsSubstepped,
  stepLocomotionKinematics,
  SupportSpot,
} from './footballLogic';
import {
  createAdBoardTexture,
  createContactShadowTexture,
  createFloodlightHaloTexture,
  createFootballTextures,
  createGoalNetTexture,
  createPitchTexture,
} from './textures';
import {
  animatePlayerRig,
  createOfficialRig,
  createPlayerRig,
  PlayerRig,
} from './playerMesh';
import {
  areCharacterAssetsReady,
  getLoadedModelIds,
  onCharacterAssetsReady,
  preloadCharacterAssets,
} from './characterAssets';
import {
  areStadiumAssetsReady,
  getLoadedStadiumAssetIds,
  instantiateStadiumProp,
  onStadiumAssetsReady,
  preloadStadiumAssets,
  StadiumAssetId,
} from './stadiumAssets';
import {
  animationStrideFor,
  DEFAULT_PLAYER_LOD_TUNING,
  playerDetailForScreenHeight,
  PlayerLodInput,
  projectedHeightPx,
  selectShadowCasterIds,
} from './footIK';
import { stadiumAudio } from './audio';

export type ActionButton = 'square' | 'cross' | 'circle' | 'triangle' | 'sprint';

interface SimPlayer extends PlayerSimProxy {
  data: SquadPlayer;
  rig: PlayerRig;
  homeX: number;
  homeZ: number;
  facing: number;
  stamina: number;
  isSprinting: boolean;
  tackleCooldown: number;
  standTackleWindow: number;
  standTackleEvaluated: boolean;
  stunTimer: number;
  gkRushTimer: number;
  overlapRunTimer: number;
  isFavorite: boolean;
  distanceMeters: number;
  passesAttempted: number;
  passesCompleted: number;
  shots: number;
  goals: number;
  assists: number;
  tackles: number;
  saves: number;
  yellowCards: number;
  redCard: boolean;
  heatmap: number[][];
  heatmapSampleTimer: number;
}

interface OfficialSim {
  id: 'ref' | 'lin-north' | 'lin-south';
  role: 'referee' | 'linesman';
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  rig: PlayerRig;
}

interface CrowdSlot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  sc: number;
  phase: number;
  hasScarf: boolean;
}

interface PendingOffside {
  team: 'home' | 'away';
  targetId: string;
  spotX: number;
  spotZ: number;
}

interface PendingStrike {
  playerId: string;
  kind: 'pass' | 'through' | 'cross' | 'shot' | 'finesse' | 'throw_in';
  timer: number;
  duration: number;
  vx: number;
  vy: number;
  vz: number;
  power01: number;
  animStyle: PassAnimStyle;
  curl: number;
  useLeftFoot: boolean;
  switchToPlayerId?: string;
}

interface QueuedPlayerAction {
  kind: 'pass' | 'through' | 'cross' | 'shot';
  power01: number;
  sprint: boolean;
  ttl: number;
}

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
}

const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class StadiumEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private anisotropy: number;

  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'broadcast';
  private career: CareerState;
  private homeClub: Club;
  private awayClub: Club;

  private players: SimPlayer[] = [];
  private officials: OfficialSim[] = [];
  private controlledPlayerId = '';
  private ballOwnerId: string | null = null;
  private lastTouchTeam: 'home' | 'away' = 'home';
  private lastPasserId: string | null = null;
  private lastPassTeam: 'home' | 'away' | null = null;
  private lastScorerId: string | null = null;
  private lastAssisterId: string | null = null;
  private pendingOffside: PendingOffside | null = null;
  private offsideBannerTimer = 0;
  private pendingStrikes = new Map<string, PendingStrike>();
  private queuedAction: QueuedPlayerAction | null = null;
  private cachedSupportSpots: SupportSpot[] = [];
  private supportSpotsOwnerId: string | null = null;
  private lodEntriesScratch: PlayerLodInput[] = [];
  private lastBallSubsteps = 1;

  private pitchMat!: THREE.MeshStandardMaterial;
  private pitchTex!: THREE.CanvasTexture;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private trackMat!: THREE.MeshStandardMaterial;
  private standMat!: THREE.MeshStandardMaterial;
  private roofMat!: THREE.MeshStandardMaterial;
  private adMat!: THREE.MeshStandardMaterial;
  private adTex!: THREE.CanvasTexture;
  private archFeatureGroup = new THREE.Group();
  private archDisposables: { dispose: () => void }[] = [];
  private proceduralStandsGroup = new THREE.Group();
  private proceduralDugoutsGroup = new THREE.Group();
  private proceduralFloodlightsGroup = new THREE.Group();
  private glbStadiumArenaGroup = new THREE.Group();
  private glbPropGroup = new THREE.Group();
  private glbDisposables: { dispose: () => void }[] = [];

  private rainMesh!: THREE.InstancedMesh;
  private rainDrops: { x: number; y: number; z: number; speed: number }[] = [];

  private crowdBodyMesh!: THREE.InstancedMesh;
  private crowdHeadMesh!: THREE.InstancedMesh;
  private crowdScarfMesh!: THREE.InstancedMesh;
  private crowdSlots: CrowdSlot[] = [];
  private crowdExcitement = 0.15;
  private crowdAnimTimer = 0;

  private ballMesh!: THREE.Mesh;
  private ballShadow!: THREE.Mesh;
  private ballPos = new THREE.Vector3(0, 0.22, 0);
  private ballVel = new THREE.Vector3(0, 0, 0);
  private ballRadius = 0.22;
  private ballCurl = 0;
  private pickupLockTimer = 0;
  private kickerLockId: string | null = null;
  private kickerLockTimer = 0;
  private incomingPassTargetId: string | null = null;
  private incomingPassPoint: { x: number; z: number } | null = null;
  private incomingPassTimer = 0;

  private homeGoalNet!: THREE.Group;
  private awayGoalNet!: THREE.Group;
  private homeGoalProcFrame = new THREE.Group();
  private awayGoalProcFrame = new THREE.Group();
  private homeGoalGlbGroup = new THREE.Group();
  private awayGoalGlbGroup = new THREE.Group();
  private goalGlbNetMaterials: { home: THREE.MeshStandardMaterial[]; away: THREE.MeshStandardMaterial[] } = {
    home: [],
    away: [],
  };
  private goalGlbDisposables: { dispose: () => void }[] = [];
  private homeGoalNetMat!: THREE.MeshStandardMaterial;
  private awayGoalNetMat!: THREE.MeshStandardMaterial;
  private homeNetRipple = 0;
  private awayNetRipple = 0;

  // Match state
  private homeScore = 0;
  private awayScore = 0;
  private matchElapsedSec = 0;
  private half: 1 | 2 = 1;
  private goalResetTimer = 0;
  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerTimer = 0;
  private commentaryText: string | null = null;
  private commentaryTimer = 0;
  private hitstopTimer = 0;
  private trauma = 0;

  private stats: MatchStats = {
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homePasses: 0,
    awayPasses: 0,
    homePassesCompleted: 0,
    awayPassesCompleted: 0,
    homeTackles: 0,
    awayTackles: 0,
    homeFouls: 0,
    awayFouls: 0,
    homeYellowCards: 0,
    awayYellowCards: 0,
    homeCorners: 0,
    awayCorners: 0,
    homeOffsides: 0,
    awayOffsides: 0,
    homePossessionTicks: 0,
    awayPossessionTicks: 0,
    homeZoneTicks: [0, 0, 0],
    awayZoneTicks: [0, 0, 0],
  };

  // Input state
  private keysHeld = new Set<string>();
  private stickVec = { x: 0, z: 0 };
  private virtualButtonsHeld = new Set<ActionButton>();
  private shotCharging = false;
  private shotChargeTime = 0;
  private prevGamepadButtons = [false, false, false, false];
  private moveInputScratch = { x: 0, z: 0, sprint: false };

  // Camera state
  private camPos = new THREE.Vector3(0, 23, 36);
  private camLook = new THREE.Vector3(0, 0, 0);
  private titleAngle = 0;

  // Pooled particles
  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Loop & callbacks
  private frameId = 0;
  private lastTimeMs = 0;
  private simAccumulator = 0;
  private simTickCount = 0;
  private readonly FIXED_DT = 1 / 60;
  private hudEmitTimer = 0;
  private disposed = false;
  private shadowTex: THREE.CanvasTexture;
  private disposables: { dispose: () => void }[] = [];

  private onHudUpdate: (snapshot: MatchHudSnapshot) => void;
  private onHalftime: (snapshot: MatchHudSnapshot) => void;
  private onMatchFinish: (snapshot: MatchHudSnapshot) => void;
  private onTogglePause: () => void;

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialCareer: CareerState,
    callbacks: {
      onHudUpdate: (snapshot: MatchHudSnapshot) => void;
      onHalftime: (snapshot: MatchHudSnapshot) => void;
      onMatchFinish: (snapshot: MatchHudSnapshot) => void;
      onTogglePause: () => void;
    },
  ) {
    this.container = container;
    this.career = initialCareer;
    this.homeClub = getClubById(initialCareer.homeClubId);
    this.awayClub = getClubById(initialCareer.awayClubId);
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onHalftime = callbacks.onHalftime;
    this.onMatchFinish = callbacks.onMatchFinish;
    this.onTogglePause = callbacks.onTogglePause;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x09111f);
    this.scene.fog = new THREE.FogExp2(0x09111f, 0.0042);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 420);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposables.push(envTex);
    pmrem.dispose();

    this.shadowTex = createContactShadowTexture();
    this.disposables.push(this.shadowTex);

    void preloadCharacterAssets();
    void preloadStadiumAssets();
    this.buildLighting();
    this.buildStadium();
    this.buildBall();
    this.buildParticlePool();
    this.rebuildOfficials();
    this.rebuildSquads();

    const unsubAudit = onCharacterAssetsReady(() => {
      if (!this.disposed) this.publishCharacterAudit();
    });
    const unsubStadium = onStadiumAssetsReady(() => {
      if (!this.disposed) {
        this.mountGlbGoalsIfReady();
        this.rebuildGlbStadiumAndProps(getStadiumById(this.career.selectedStadiumId));
        this.publishCharacterAudit();
      }
    });
    this.disposables.push({ dispose: unsubAudit }, { dispose: unsubStadium });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTimeMs = performance.now();
    this.startLoop();
  }

  private buildLighting() {
    const spec = getStadiumById(this.career.selectedStadiumId);

    this.scene.background = new THREE.Color(spec.skyHex);
    this.scene.fog = new THREE.FogExp2(spec.fogHex, spec.fogDensity);

    this.hemiLight = new THREE.HemisphereLight(spec.hemiSkyHex, spec.hemiGroundHex, 0.88);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(spec.keyColorHex, spec.keyIntensity);
    this.keyLight.position.set(28, 58, 36);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 150;
    this.keyLight.shadow.camera.left = -64;
    this.keyLight.shadow.camera.right = 64;
    this.keyLight.shadow.camera.top = 46;
    this.keyLight.shadow.camera.bottom = -46;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(spec.rimColorHex, spec.rimIntensity);
    this.rimLight.position.set(-34, 42, -38);
    this.scene.add(this.rimLight);
  }

  private buildStadium() {
    const spec = getStadiumById(this.career.selectedStadiumId);

    // 1. Pitch & surrounding turf apron
    this.pitchTex = createPitchTexture(this.anisotropy, this.career.customization.grassPattern);

    const pitchGeo = new THREE.PlaneGeometry(126, 86);
    this.pitchMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.pitchTex,
      roughness: 0.92,
      metalness: 0.01,
      envMapIntensity: 0.24,
    });
    const pitchMesh = new THREE.Mesh(pitchGeo, this.pitchMat);
    pitchMesh.rotation.x = -Math.PI / 2;
    pitchMesh.receiveShadow = !this.isSoftwareGl;
    this.scene.add(pitchMesh);
    this.disposables.push(pitchGeo, this.pitchMat);

    // Outer stadium concrete track apron
    const trackGeo = new THREE.PlaneGeometry(240, 190);
    this.trackMat = new THREE.MeshStandardMaterial({
      color: spec.trackHex,
      roughness: 0.92,
      metalness: 0.05,
    });
    const track = new THREE.Mesh(trackGeo, this.trackMat);
    track.rotation.x = -Math.PI / 2;
    track.position.y = -0.04;
    this.scene.add(track);
    this.disposables.push(trackGeo, this.trackMat);

    // 2. LED Ad Boards around pitch perimeter
    const teamBanner = this.career.customization.customTeamName.trim();
    const adLabel = teamBanner ? `${teamBanner}  •  STAR FOOTBALL 2027` : 'STAR FOOTBALL 2027  •  CHAMPIONS CUP';
    this.adTex = createAdBoardTexture(
      this.anisotropy,
      spec.adAccentA,
      spec.adAccentB,
      adLabel,
    );
    this.adMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.adTex,
      emissive: new THREE.Color(spec.adAccentA),
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const longBoardGeo = new THREE.BoxGeometry(110, 1.15, 0.35);
    const shortBoardGeo = new THREE.BoxGeometry(0.35, 1.15, 74);
    this.disposables.push(this.adMat, longBoardGeo, shortBoardGeo);

    const adNorth = new THREE.Mesh(longBoardGeo, this.adMat);
    adNorth.position.set(0, 0.58, -37.5);
    const adSouth = new THREE.Mesh(longBoardGeo, this.adMat);
    adSouth.position.set(0, 0.58, 37.5);
    const adWest = new THREE.Mesh(shortBoardGeo, this.adMat);
    adWest.position.set(-57, 0.58, 0);
    const adEast = new THREE.Mesh(shortBoardGeo, this.adMat);
    adEast.position.set(57, 0.58, 0);
    this.scene.add(adNorth, adSouth, adWest, adEast);

    // 3. 3D Goals (Posts, Crossbar, Stanchions, Net)
    this.homeGoalNet = this.buildGoal(-PITCH_HALF_LENGTH, 1, 'home');
    this.awayGoalNet = this.buildGoal(PITCH_HALF_LENGTH, -1, 'away');

    // 3b. Corner Flags (4 pitch corners)
    const flagPoleGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6);
    const flagPoleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    const flagClothGeo = new THREE.PlaneGeometry(0.45, 0.32);
    const flagClothMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
    });
    this.disposables.push(flagPoleGeo, flagPoleMat, flagClothGeo, flagClothMat);
    for (const [fx, fz] of [
      [-PITCH_HALF_LENGTH, -PITCH_HALF_WIDTH],
      [PITCH_HALF_LENGTH, -PITCH_HALF_WIDTH],
      [-PITCH_HALF_LENGTH, PITCH_HALF_WIDTH],
      [PITCH_HALF_LENGTH, PITCH_HALF_WIDTH],
    ]) {
      const pole = new THREE.Mesh(flagPoleGeo, flagPoleMat);
      pole.position.set(fx, 0.75, fz);
      const cloth = new THREE.Mesh(flagClothGeo, flagClothMat);
      cloth.position.set(fx + (fx < 0 ? 0.22 : -0.22), 1.32, fz);
      this.scene.add(pole, cloth);
    }

    // 3c. Procedural Team Dugouts & Entry Tunnel (hidden once Polyfork GLBs load)
    const benchFrameGeo = new THREE.BoxGeometry(8.5, 2.2, 2.4);
    const benchFrameMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.55,
    });
    const benchCanopyGeo = new THREE.BoxGeometry(8.7, 0.14, 2.7);
    const benchCanopyMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.38,
      roughness: 0.2,
    });
    const seatGeo = new THREE.BoxGeometry(7.6, 0.45, 0.75);
    const homeSeatMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(this.homeClub.primaryColor), roughness: 0.5 });
    const awaySeatMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(this.awayClub.primaryColor), roughness: 0.5 });
    this.disposables.push(benchFrameGeo, benchFrameMat, benchCanopyGeo, benchCanopyMat, seatGeo, homeSeatMat, awaySeatMat);

    for (const [bx, seatMat] of [
      [-14, homeSeatMat],
      [14, awaySeatMat],
    ] as const) {
      const frame = new THREE.Mesh(benchFrameGeo, benchFrameMat);
      frame.position.set(bx, 1.1, 39.8);
      const canopy = new THREE.Mesh(benchCanopyGeo, benchCanopyMat);
      canopy.position.set(bx, 2.25, 39.6);
      const seat = new THREE.Mesh(seatGeo, seatMat);
      seat.position.set(bx, 0.5, 39.2);
      this.proceduralDugoutsGroup.add(frame, canopy, seat);
    }

    const tunnelArchGeo = new THREE.BoxGeometry(6.8, 3.8, 4.4);
    const tunnelHoleGeo = new THREE.BoxGeometry(5.2, 3.1, 4.5);
    const tunnelHoleMat = new THREE.MeshBasicMaterial({ color: 0x020617 });
    const tunnelFrame = new THREE.Mesh(tunnelArchGeo, benchFrameMat);
    tunnelFrame.position.set(0, 1.9, -40.8);
    const tunnelHole = new THREE.Mesh(tunnelHoleGeo, tunnelHoleMat);
    tunnelHole.position.set(0, 1.55, -40.8);
    this.proceduralDugoutsGroup.add(tunnelFrame, tunnelHole);
    this.scene.add(this.proceduralDugoutsGroup);
    this.disposables.push(tunnelArchGeo, tunnelHoleGeo, tunnelHoleMat);

    // 3d. Instanced Weather Rain Particle System
    const rainCount = 220;
    const rainGeo = new THREE.BoxGeometry(0.035, 1.1, 0.035);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    this.rainMesh.frustumCulled = false;
    this.rainDrops = [];
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 116;
      const ry = Math.random() * 24;
      const rz = (Math.random() - 0.5) * 76;
      this.rainDrops.push({ x: rx, y: ry, z: rz, speed: 22 + Math.random() * 8 });
      _dummy.position.set(rx, ry, rz);
      _dummy.rotation.set(0, 0, 0.08);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.rainMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.rainMesh.instanceMatrix.needsUpdate = true;
    this.rainMesh.visible = this.career.customization.weather === 'rain';
    this.scene.add(this.rainMesh);
    this.disposables.push(rainGeo, rainMat);
    this.applyWeatherCondition(this.career.customization.weather);

    // 4. Tiered Stadium Stands & Roof Canopies
    this.standMat = new THREE.MeshStandardMaterial({
      color: spec.standHex,
      roughness: 0.85,
      metalness: 0.08,
    });
    this.roofMat = new THREE.MeshStandardMaterial({
      color: spec.roofHex,
      roughness: 0.45,
      metalness: 0.45,
    });
    this.disposables.push(this.standMat, this.roofMat);

    const buildStand = (
      x: number,
      z: number,
      rotY: number,
      len: number,
    ) => {
      const group = new THREE.Group();
      group.position.set(x, 0, z);
      group.rotation.y = rotY;
      for (let t = 0; t < 4; t++) {
        const tierGeo = new THREE.BoxGeometry(len, 2.6, 5.2);
        const tier = new THREE.Mesh(tierGeo, this.standMat);
        tier.position.set(0, 1.3 + t * 2.5, -t * 4.8);
        group.add(tier);
        this.disposables.push(tierGeo);
      }
      const roofGeo = new THREE.BoxGeometry(len + 4, 0.8, 22);
      const roof = new THREE.Mesh(roofGeo, this.roofMat);
      roof.position.set(0, 14.5, -9);
      roof.rotation.x = 0.12;
      group.add(roof);
      this.disposables.push(roofGeo);
      this.proceduralStandsGroup.add(group);
    };

    buildStand(0, -45, 0, 128);
    buildStand(0, 45, Math.PI, 128);
    buildStand(-66, 0, Math.PI / 2, 86);
    buildStand(66, 0, -Math.PI / 2, 86);

    // Corner Bowl Stands + Upper Steel Roof Fascia closing stadium corners completely
    const cornerStandAngles: [number, number, number][] = [
      [-65, -45, Math.PI / 4],
      [65, -45, -Math.PI / 4],
      [-65, 45, (Math.PI * 3) / 4],
      [65, 45, -(Math.PI * 3) / 4],
    ];
    for (const [cx, cz, ry] of cornerStandAngles) {
      buildStand(cx, cz, ry, 28);
    }

    const fasciaMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.78,
    });
    const fasciaLongGeo = new THREE.BoxGeometry(134, 0.75, 0.9);
    const fasciaShortGeo = new THREE.BoxGeometry(0.9, 0.75, 92);
    this.disposables.push(fasciaMat, fasciaLongGeo, fasciaShortGeo);
    const fN = new THREE.Mesh(fasciaLongGeo, fasciaMat);
    fN.position.set(0, 13.4, -34.2);
    const fS = new THREE.Mesh(fasciaLongGeo, fasciaMat);
    fS.position.set(0, 13.4, 34.2);
    const fW = new THREE.Mesh(fasciaShortGeo, fasciaMat);
    fW.position.set(-55.2, 13.4, 0);
    const fE = new THREE.Mesh(fasciaShortGeo, fasciaMat);
    fE.position.set(55.2, 13.4, 0);
    this.proceduralStandsGroup.add(fN, fS, fW, fE);
    this.scene.add(this.proceduralStandsGroup);

    // 5. Upgraded Articulated Instanced Crowd (Bodies + Heads + Waving Team Pennants)
    const crowdBodyGeo = new THREE.CapsuleGeometry(0.24, 0.42, 3, 6);
    const crowdBodyMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.88,
    });
    const crowdHeadGeo = new THREE.SphereGeometry(0.15, 8, 6);
    const crowdHeadMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.78,
    });
    const crowdScarfGeo = new THREE.BoxGeometry(0.28, 0.34, 0.04);
    const crowdScarfMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.72,
    });

    const crowdCount = 1360;
    this.crowdBodyMesh = new THREE.InstancedMesh(crowdBodyGeo, crowdBodyMat, crowdCount);
    this.crowdHeadMesh = new THREE.InstancedMesh(crowdHeadGeo, crowdHeadMat, crowdCount);
    this.crowdScarfMesh = new THREE.InstancedMesh(crowdScarfGeo, crowdScarfMat, 340);
    this.crowdSlots = [];

    const palette = spec.crowdPalette;
    const skinTones = [0xd1a374, 0xc28e5c, 0xa86f3e, 0x7c4a26, 0xdfb98e];
    let idx = 0;
    let scarfIdx = 0;

    // North & South stands (dense broadcast-visible rows)
    for (let s = 0; s < 2; s++) {
      const zSign = s === 0 ? -1 : 1;
      for (let t = 0; t < 4; t++) {
        for (let k = 0; k < 104 && idx < crowdCount; k++) {
          const px = -58 + k * 1.12 + (Math.random() - 0.5) * 0.24;
          const py = 2.65 + t * 2.5;
          const pz = zSign * (44.8 + t * 4.8);
          const sc = 0.9 + Math.random() * 0.22;
          const rotY = s === 0 ? 0 : Math.PI;
          const hasScarf = idx % 6 === 0 && scarfIdx < 340;
          this.crowdSlots.push({
            x: px,
            y: py,
            z: pz,
            rotY,
            sc,
            phase: idx * 0.37,
            hasScarf,
          });
          _dummy.position.set(px, py, pz);
          _dummy.scale.setScalar(sc);
          _dummy.rotation.set(0, rotY, 0);
          _dummy.updateMatrix();
          this.crowdBodyMesh.setMatrixAt(idx, _dummy.matrix);

          _dummy.position.set(px, py + 0.50 * sc, pz);
          _dummy.updateMatrix();
          this.crowdHeadMesh.setMatrixAt(idx, _dummy.matrix);

          const rawHex = palette[(idx * 7) % palette.length];
          _color.setHex(rawHex === 0xf8fafc ? 0x64748b : rawHex).multiplyScalar(0.76);
          this.crowdBodyMesh.setColorAt(idx, _color);
          _color.setHex(skinTones[(idx * 3) % skinTones.length]);
          this.crowdHeadMesh.setColorAt(idx, _color);

          if (hasScarf) {
            _dummy.position.set(px + 0.22 * sc, py + 0.44 * sc, pz);
            _dummy.updateMatrix();
            this.crowdScarfMesh.setMatrixAt(scarfIdx, _dummy.matrix);
            const flagHex = palette[(idx * 5 + 1) % palette.length];
            _color.setHex(flagHex === 0xf8fafc ? 0x38bdf8 : flagHex).multiplyScalar(0.82);
            this.crowdScarfMesh.setColorAt(scarfIdx, _color);
            scarfIdx++;
          }
          idx++;
        }
      }
    }

    // East & West stands
    for (let s = 0; s < 2; s++) {
      const xSign = s === 0 ? -1 : 1;
      for (let t = 0; t < 4; t++) {
        for (let k = 0; k < 60 && idx < crowdCount; k++) {
          const pz = -36 + k * 1.2 + (Math.random() - 0.5) * 0.24;
          const py = 2.65 + t * 2.5;
          const px = xSign * (65.8 + t * 4.8);
          const sc = 0.9 + Math.random() * 0.22;
          const rotY = s === 0 ? Math.PI / 2 : -Math.PI / 2;
          const hasScarf = idx % 6 === 0 && scarfIdx < 340;
          this.crowdSlots.push({
            x: px,
            y: py,
            z: pz,
            rotY,
            sc,
            phase: idx * 0.41,
            hasScarf,
          });
          _dummy.position.set(px, py, pz);
          _dummy.scale.setScalar(sc);
          _dummy.rotation.set(0, rotY, 0);
          _dummy.updateMatrix();
          this.crowdBodyMesh.setMatrixAt(idx, _dummy.matrix);

          _dummy.position.set(px, py + 0.50 * sc, pz);
          _dummy.updateMatrix();
          this.crowdHeadMesh.setMatrixAt(idx, _dummy.matrix);

          const rawHex = palette[(idx * 11) % palette.length];
          _color.setHex(rawHex === 0xf8fafc ? 0x64748b : rawHex).multiplyScalar(0.76);
          this.crowdBodyMesh.setColorAt(idx, _color);
          _color.setHex(skinTones[(idx * 5) % skinTones.length]);
          this.crowdHeadMesh.setColorAt(idx, _color);

          if (hasScarf) {
            _dummy.position.set(px, py + 0.44 * sc, pz + 0.22 * sc);
            _dummy.updateMatrix();
            this.crowdScarfMesh.setMatrixAt(scarfIdx, _dummy.matrix);
            const flagHex = palette[(idx * 3 + 2) % palette.length];
            _color.setHex(flagHex === 0xf8fafc ? 0x38bdf8 : flagHex).multiplyScalar(0.82);
            this.crowdScarfMesh.setColorAt(scarfIdx, _color);
            scarfIdx++;
          }
          idx++;
        }
      }
    }

    this.crowdBodyMesh.count = idx;
    this.crowdHeadMesh.count = idx;
    this.crowdScarfMesh.count = scarfIdx;
    this.crowdBodyMesh.instanceMatrix.needsUpdate = true;
    this.crowdHeadMesh.instanceMatrix.needsUpdate = true;
    this.crowdScarfMesh.instanceMatrix.needsUpdate = true;
    if (this.crowdBodyMesh.instanceColor) this.crowdBodyMesh.instanceColor.needsUpdate = true;
    if (this.crowdHeadMesh.instanceColor) this.crowdHeadMesh.instanceColor.needsUpdate = true;
    if (this.crowdScarfMesh.instanceColor) this.crowdScarfMesh.instanceColor.needsUpdate = true;
    this.crowdBodyMesh.computeBoundingSphere();
    this.crowdHeadMesh.computeBoundingSphere();
    this.crowdScarfMesh.computeBoundingSphere();
    this.scene.add(this.crowdBodyMesh, this.crowdHeadMesh, this.crowdScarfMesh);
    this.disposables.push(
      crowdBodyGeo,
      crowdBodyMat,
      crowdHeadGeo,
      crowdHeadMat,
      crowdScarfGeo,
      crowdScarfMat,
    );

    // 6. Four Stadium Floodlight Towers + Architectural Stadium Signature Features
    const pylonGeo = new THREE.CylinderGeometry(0.65, 1.0, 34, 8);
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.4,
      metalness: 0.7,
    });
    const bankGeo = new THREE.BoxGeometry(7.5, 3.6, 0.8);
    const bankMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff7ed,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    this.disposables.push(pylonGeo, pylonMat, bankGeo, bankMat);

    const haloTex = createFloodlightHaloTexture();
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(haloTex, haloMat);

    const corners: [number, number][] = [
      [-64, -44],
      [64, -44],
      [-64, 44],
      [64, 44],
    ];
    for (const [cx, cz] of corners) {
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(cx, 17, cz);
      const bank = new THREE.Mesh(bankGeo, bankMat);
      bank.position.set(cx, 33.5, cz);
      bank.lookAt(0, 0, 0);
      const halo = new THREE.Sprite(haloMat);
      halo.position.set(cx, 33.8, cz);
      halo.scale.set(16, 16, 1);
      this.proceduralFloodlightsGroup.add(pylon, bank);
      this.scene.add(halo);
    }

    this.scene.add(
      this.proceduralFloodlightsGroup,
      this.archFeatureGroup,
      this.glbStadiumArenaGroup,
      this.glbPropGroup,
    );
    this.rebuildStadiumArchitecture(spec);
    this.rebuildGlbStadiumAndProps(spec);
  }

  private rebuildStadiumArchitecture(spec: ReturnType<typeof getStadiumById>) {
    while (this.archFeatureGroup.children.length > 0) {
      this.archFeatureGroup.remove(this.archFeatureGroup.children[0]);
    }
    for (const d of this.archDisposables) d.dispose();
    this.archDisposables = [];

    const trimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.adAccentA),
      emissive: new THREE.Color(spec.adAccentA),
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.6,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: spec.roofHex,
      roughness: 0.35,
      metalness: 0.72,
    });
    const screenMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(spec.adAccentB),
    });
    this.archDisposables.push(trimMat, steelMat, screenMat);

    if (spec.archStyle === 'uefa_arch' || spec.archStyle === 'royal_colosseum') {
      // Iconic overhead stadium arch spanning North/South roof
      const archGeo = new THREE.TorusGeometry(62, 1.35, 8, 36, Math.PI);
      const arch = new THREE.Mesh(
        archGeo,
        spec.archStyle === 'royal_colosseum' ? trimMat : steelMat,
      );
      arch.position.set(0, 14, -48);
      this.archFeatureGroup.add(arch);
      this.archDisposables.push(archGeo);
    }

    if (spec.archStyle === 'desert_tent') {
      // Iconic golden sail peaks along roof rim
      const peakGeo = new THREE.ConeGeometry(7.5, 11, 4);
      this.archDisposables.push(peakGeo);
      for (let i = -2; i <= 2; i++) {
        const peakN = new THREE.Mesh(peakGeo, trimMat);
        peakN.position.set(i * 22, 20, -49);
        const peakS = new THREE.Mesh(peakGeo, trimMat);
        peakS.position.set(i * 22, 20, 49);
        this.archFeatureGroup.add(peakN, peakS);
      }
    }

    if (spec.archStyle === 'coastal_tower' || spec.archStyle === 'open_olympic') {
      // Twin corner broadcast/cauldron towers + giant scoreboard
      const towerGeo = new THREE.CylinderGeometry(1.4, 2.2, 40, 10);
      const boardGeo = new THREE.BoxGeometry(24, 6.5, 1.2);
      this.archDisposables.push(towerGeo, boardGeo);
      const t1 = new THREE.Mesh(towerGeo, steelMat);
      t1.position.set(-72, 20, -46);
      const t2 = new THREE.Mesh(towerGeo, steelMat);
      t2.position.set(72, 20, -46);
      const board = new THREE.Mesh(boardGeo, screenMat);
      board.position.set(0, 21, -56);
      this.archFeatureGroup.add(t1, t2, board);
    }

    if (spec.archStyle === 'classic_bowl') {
      // Illuminated top canopy rim + giant jumbotron behind East & West goals
      const rimGeo = new THREE.BoxGeometry(132, 0.9, 1.4);
      const jumbotronGeo = new THREE.BoxGeometry(1.2, 6, 18);
      this.archDisposables.push(rimGeo, jumbotronGeo);
      const rimN = new THREE.Mesh(rimGeo, trimMat);
      rimN.position.set(0, 15.8, -36);
      const rimS = new THREE.Mesh(rimGeo, trimMat);
      rimS.position.set(0, 15.8, 36);
      const j1 = new THREE.Mesh(jumbotronGeo, screenMat);
      j1.position.set(-70, 20, 0);
      const j2 = new THREE.Mesh(jumbotronGeo, screenMat);
      j2.position.set(70, 20, 0);
      this.archFeatureGroup.add(rimN, rimS, j1, j2);
    }
  }

  private buildGoal(lineX: number, inwardDir: 1 | -1, side: 'home' | 'away'): THREE.Group {
    const goalGroup = new THREE.Group();
    goalGroup.position.set(lineX, 0, 0);

    const postMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.22,
      metalness: 0.65,
    });
    const postGeo = new THREE.CylinderGeometry(0.08, 0.08, GOAL_HEIGHT, 12);
    const crossbarGeo = new THREE.CylinderGeometry(0.08, 0.08, GOAL_HALF_WIDTH * 2 + 0.16, 12);
    const stanchionGeo = new THREE.CylinderGeometry(0.05, 0.05, GOAL_DEPTH, 8);
    this.disposables.push(postMat, postGeo, crossbarGeo, stanchionGeo);

    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(0, GOAL_HEIGHT / 2, -GOAL_HALF_WIDTH);
    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(0, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH);
    const crossbar = new THREE.Mesh(crossbarGeo, postMat);
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(0, GOAL_HEIGHT, 0);

    const backX = -inwardDir * GOAL_DEPTH;
    const backBase = new THREE.Mesh(crossbarGeo, postMat);
    backBase.rotation.x = Math.PI / 2;
    backBase.position.set(backX, 0.06, 0);

    const backTop = new THREE.Mesh(crossbarGeo, postMat);
    backTop.rotation.x = Math.PI / 2;
    backTop.position.set(backX, GOAL_HEIGHT * 0.94, 0);

    const leftTopSupport = new THREE.Mesh(stanchionGeo, postMat);
    leftTopSupport.rotation.z = Math.PI / 2;
    leftTopSupport.position.set(backX / 2, GOAL_HEIGHT, -GOAL_HALF_WIDTH);

    const rightTopSupport = new THREE.Mesh(stanchionGeo, postMat);
    rightTopSupport.rotation.z = Math.PI / 2;
    rightTopSupport.position.set(backX / 2, GOAL_HEIGHT, GOAL_HALF_WIDTH);

    // Real Diamond-Mesh Translucent Nylon Net (open front frame: back + roof + 2 side panels)
    const netPalette =
      GOAL_NET_COLOR_HEX[this.career.customization.netColor ?? 'white'] ?? GOAL_NET_COLOR_HEX.white;
    const netTex = createGoalNetTexture(this.anisotropy);
    const netMat = new THREE.MeshStandardMaterial({
      color: netPalette.hex,
      map: netTex,
      transparent: true,
      alphaTest: 0.12,
      opacity: 0.78,
      side: THREE.DoubleSide,
      roughness: 0.7,
      depthWrite: false,
    });
    if (side === 'home') this.homeGoalNetMat = netMat;
    else this.awayGoalNetMat = netMat;

    const netGroup = new THREE.Group();
    const backGeo = new THREE.PlaneGeometry(GOAL_HALF_WIDTH * 2, GOAL_HEIGHT);
    const topGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HALF_WIDTH * 2);
    const sideGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT);
    this.disposables.push(netTex, netMat, backGeo, topGeo, sideGeo);

    const backPanel = new THREE.Mesh(backGeo, netMat);
    backPanel.position.set(backX, GOAL_HEIGHT / 2, 0);
    backPanel.rotation.y = inwardDir > 0 ? Math.PI / 2 : -Math.PI / 2;

    const topPanel = new THREE.Mesh(topGeo, netMat);
    topPanel.position.set(backX / 2, GOAL_HEIGHT, 0);
    topPanel.rotation.x = Math.PI / 2;

    const leftPanel = new THREE.Mesh(sideGeo, netMat);
    leftPanel.position.set(backX / 2, GOAL_HEIGHT / 2, -GOAL_HALF_WIDTH);

    const rightPanel = new THREE.Mesh(sideGeo, netMat);
    rightPanel.position.set(backX / 2, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH);

    netGroup.add(backPanel, topPanel, leftPanel, rightPanel);

    const procFrameGroup = side === 'home' ? this.homeGoalProcFrame : this.awayGoalProcFrame;
    const glbGoalGroup = side === 'home' ? this.homeGoalGlbGroup : this.awayGoalGlbGroup;
    procFrameGroup.add(
      leftPost,
      rightPost,
      crossbar,
      backBase,
      backTop,
      leftTopSupport,
      rightTopSupport,
      netGroup,
    );

    goalGroup.add(procFrameGroup, glbGoalGroup);
    this.scene.add(goalGroup);
    this.mountGlbGoalsIfReady();
    return netGroup;
  }

  private mountGlbGoalsIfReady() {
    if (!areStadiumAssetsReady()) return;
    const netHex = (
      GOAL_NET_COLOR_HEX[this.career.customization.netColor ?? 'white'] ?? GOAL_NET_COLOR_HEX.white
    ).hex;

    for (const side of ['home', 'away'] as const) {
      const glbGroup = side === 'home' ? this.homeGoalGlbGroup : this.awayGoalGlbGroup;
      const procFrame = side === 'home' ? this.homeGoalProcFrame : this.awayGoalProcFrame;
      if (glbGroup.children.length > 0) continue;

      const inst = instantiateStadiumProp('polyfork_match_goal', {
        castShadow: false,
        receiveShadow: false,
      });
      if (!inst) continue;

      // polyfork_match_goal.glb has front open mouth at +Z=+1.0, back at -Z=-1.0
      // Home goal at x=-52.5 opens inward (+X): rotate +PI/2 around Y, offset -1.0 along X
      // Away goal at x=+52.5 opens inward (-X): rotate -PI/2 around Y, offset +1.0 along X
      const inwardDir = side === 'home' ? 1 : -1;
      inst.group.rotation.y = inwardDir * (Math.PI / 2);
      inst.group.position.set(-inwardDir * 1.0, 0, 0);
      inst.group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const name = (obj.name || '').toLowerCase();
        if (name.includes('net') && obj.material && !Array.isArray(obj.material)) {
          const clonedMat = obj.material.clone() as THREE.MeshStandardMaterial;
          if (clonedMat.color) clonedMat.color.setHex(netHex);
          obj.material = clonedMat;
          this.goalGlbDisposables.push(clonedMat);
          this.goalGlbNetMaterials[side].push(clonedMat);
        }
      });

      glbGroup.add(inst.group);
      this.goalGlbDisposables.push(...inst.disposables);
      procFrame.visible = false;
    }
  }

  private clearGlbStadiumObjects() {
    while (this.glbStadiumArenaGroup.children.length > 0) {
      this.glbStadiumArenaGroup.remove(this.glbStadiumArenaGroup.children[0]);
    }
    while (this.glbPropGroup.children.length > 0) {
      this.glbPropGroup.remove(this.glbPropGroup.children[0]);
    }
    for (const d of this.glbDisposables) d.dispose();
    this.glbDisposables = [];
  }

  private rebuildGlbStadiumAndProps(spec: ReturnType<typeof getStadiumById>) {
    if (!areStadiumAssetsReady()) return;
    this.clearGlbStadiumObjects();

    const mountProp = (
      id: StadiumAssetId,
      x: number,
      y: number,
      z: number,
      rotY = 0,
      scale: [number, number, number] = [1, 1, 1],
      target: THREE.Group = this.glbPropGroup,
      tintHex?: number,
    ): boolean => {
      const inst = instantiateStadiumProp(id, {
        castShadow: false,
        receiveShadow: !this.isSoftwareGl,
        tintHex,
      });
      if (!inst) return false;
      inst.group.position.set(x, y, z);
      inst.group.rotation.y = rotY;
      inst.group.scale.set(scale[0], scale[1], scale[2]);
      target.add(inst.group);
      this.glbDisposables.push(...inst.disposables);
      return true;
    };

    // 1. Mount full 3D GLB Arena when user selects Club Grounds or Grand Bowl Stadium Kit
    if (spec.archStyle === 'club_grounds_3d') {
      // soccer_club_grounds.glb has main grandstands at x=-39 -> rotY=-PI/2 places them along North far touchline (-Z) facing camera
      mountProp(
        'soccer_club_grounds',
        0,
        0,
        0,
        -Math.PI / 2,
        [1.08, 1.12, 1.06],
        this.glbStadiumArenaGroup,
      );
    } else if (spec.archStyle === 'grand_bowl_3d') {
      // stadium_kit_assembled.glb spans Z (117.11m) with 66.4m X -> scale X=1.38 before rotY=PI/2 so Z benches clear +/-34m sidelines!
      mountProp(
        'stadium_kit_assembled',
        0,
        0,
        0,
        Math.PI / 2,
        [1.38, 1.18, 1.04],
        this.glbStadiumArenaGroup,
      );
    }

    // Keep full 360-degree bowl stands & animated crowd visible behind GLB sideline architecture for zero empty horizon gaps
    this.proceduralStandsGroup.visible = true;
    if (this.crowdBodyMesh && this.crowdHeadMesh && this.crowdScarfMesh) {
      this.crowdBodyMesh.visible = true;
      this.crowdHeadMesh.visible = true;
      this.crowdScarfMesh.visible = true;
    }

    // 2. Replace boxy procedural floodlights with realistic Polyfork Floodlight Masts at 4 corners
    let mountedFloodlights = 0;
    const cornerFloodlights: [number, number, number][] = [
      [-64, -44, Math.PI * 0.25],
      [64, -44, -Math.PI * 0.25],
      [-64, 44, Math.PI * 0.75],
      [64, 44, -Math.PI * 0.75],
    ];
    for (const [fx, fz, ry] of cornerFloodlights) {
      if (mountProp('polyfork_floodlight', fx, 0, fz, ry, [1.5, 2.05, 1.5])) {
        mountedFloodlights++;
      }
    }
    this.proceduralFloodlightsGroup.visible = mountedFloodlights === 0;

    // 3. Replace procedural dugouts & tunnel with Polyfork Players Tunnel, Team Dugouts, & Sub Benches on North Far Touchline (-Z)
    // Facing +Z toward camera/pitch: polyfork_dugout has glass back at +Z, open front at -Z -> rotY = Math.PI faces +Z!
    let mountedDugouts = 0;
    if (mountProp('polyfork_tunnel', 0, 0, -40.2, 0, [1.25, 1.15, 1.25])) {
      mountedDugouts++;
    }
    if (mountProp('polyfork_dugout', -14, 0, -39.5, Math.PI, [1.25, 1.1, 1.1])) {
      mountedDugouts++;
    }
    if (mountProp('polyfork_dugout', 14, 0, -39.5, Math.PI, [1.25, 1.1, 1.1])) {
      mountedDugouts++;
    }
    mountProp('polyfork_sub_bench', -23, 0, -39.1, Math.PI, [1.1, 1.1, 1.1]);
    mountProp('polyfork_sub_bench', 23, 0, -39.1, Math.PI, [1.1, 1.1, 1.1]);
    this.proceduralDugoutsGroup.visible = mountedDugouts === 0;

    // 4. Mount 3dassets Club Scoreboard, Stadium Kit Press Box / Video Ribbons / Video Cube, & Vinish Championship Trophy
    mountProp('club_scoreboard', 0, 14.5, -56.5, 0, [2.8, 2.2, 1.5]);
    mountProp('stadium_kit_video_ribbon', -26, 13.6, -40.2, 0, [3.2, 1.35, 1.2]);
    mountProp('stadium_kit_video_ribbon', 26, 13.6, -40.2, 0, [3.2, 1.35, 1.2]);

    // Vinish Trophy placed safely on a VIP sideline plinth beside the tunnel (well outside pitch)
    mountProp('vinish_trophy', -5.4, 0.85, -39.0, 0, [0.55, 0.55, 0.55]);

    // Link #8: 3dassets.dev Football/Soccer Training Corner (19144) — warm-up zone on outer North-East apron behind ad boards
    mountProp('club_training_corner', 69, 0, -20, -Math.PI / 2, [0.82, 0.82, 0.82]);

    if (spec.archStyle === 'club_grounds_3d') {
      mountProp('polyfork_clubhouse', -78, 0, -34, Math.PI * 0.35, [1.25, 1.25, 1.25]);
      mountProp('club_stand_bay', -32, 0, -42.5, 0, [2.2, 1.4, 1.3]);
      mountProp('club_stand_bay', 32, 0, -42.5, 0, [2.2, 1.4, 1.3]);
    } else if (spec.archStyle === 'grand_bowl_3d') {
      mountProp('stadium_kit_press_box', 0, 14.2, -55, 0, [2.2, 1.5, 1.5]);
      mountProp('stadium_kit_video_cube', 0, 24.5, -56, 0, [1.6, 1.4, 1.6]);
      mountProp('stadium_kit_tunnel', 0, 0, -43.2, Math.PI / 2, [1.2, 1.1, 1.1]);
      mountProp('polyfork_bleacher', -36, 0, -43.0, Math.PI / 2, [2.2, 1.4, 2.5]);
      mountProp('polyfork_bleacher', 36, 0, -43.0, Math.PI / 2, [2.2, 1.4, 2.5]);
      mountProp('stadium_kit_padded_wall', -38, 0, -37.8, 0, [2.5, 1.0, 1.0]);
      mountProp('stadium_kit_padded_wall', 38, 0, -37.8, 0, [2.5, 1.0, 1.0]);
    }
  }

  private buildBall() {
    const { map, bumpMap } = createFootballTextures(this.anisotropy);
    const geo = new THREE.SphereGeometry(this.ballRadius, 24, 20);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map,
      bumpMap,
      bumpScale: 0.015,
      roughness: 0.35,
      metalness: 0.08,
    });
    this.ballMesh = new THREE.Mesh(geo, mat);
    this.ballMesh.castShadow = !this.isSoftwareGl;
    this.ballMesh.position.copy(this.ballPos);
    this.scene.add(this.ballMesh);

    const shadowGeo = new THREE.CircleGeometry(0.4, 16);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.ballShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.set(0, 0.02, 0);
    this.scene.add(this.ballShadow);

    this.disposables.push(map, bumpMap, geo, mat, shadowGeo, shadowMat);
  }

  private buildParticlePool() {
    const capacity = 48;
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < capacity; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 0.4,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
      });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHex(0xffffff);
      this.particleMesh.setColorAt(i, _color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);
    this.disposables.push(geo, mat);
  }

  private spawnParticles(x: number, y: number, z: number, count: number, hexColor: number, speed = 5) {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      slot.active = true;
      slot.life = 0;
      slot.maxLife = 0.35 + Math.random() * 0.35;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      const a = Math.random() * Math.PI * 2;
      const sp = (0.4 + Math.random() * 0.8) * speed;
      slot.vx = Math.cos(a) * sp;
      slot.vy = 2.2 + Math.random() * speed * 0.8;
      slot.vz = Math.sin(a) * sp;
      slot.scale = 0.7 + Math.random() * 0.9;
      _color.setHex(hexColor);
      this.particleMesh.setColorAt(
        (this.particleCursor - 1 + this.particles.length) % this.particles.length,
        _color,
      );
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private rebuildPitchTexture() {
    const nextTex = createPitchTexture(this.anisotropy, this.career.customization.grassPattern);
    const prevTex = this.pitchTex;
    this.pitchTex = nextTex;
    this.pitchMat.map = nextTex;
    this.pitchMat.needsUpdate = true;
    prevTex.dispose();
  }

  private applyStadiumTheme(stadiumId: StadiumId) {
    const spec = getStadiumById(stadiumId);
    this.scene.background = new THREE.Color(spec.skyHex);
    this.scene.fog = new THREE.FogExp2(spec.fogHex, spec.fogDensity);
    this.hemiLight.color.setHex(spec.hemiSkyHex);
    this.hemiLight.groundColor.setHex(spec.hemiGroundHex);
    this.keyLight.color.setHex(spec.keyColorHex);
    this.keyLight.intensity = spec.keyIntensity;
    this.rimLight.color.setHex(spec.rimColorHex);
    this.rimLight.intensity = spec.rimIntensity;
    this.standMat.color.setHex(spec.standHex);
    this.roofMat.color.setHex(spec.roofHex);
    this.trackMat.color.setHex(spec.trackHex);

    const teamBanner = this.career.customization.customTeamName.trim();
    const adLabel = teamBanner ? `${teamBanner}  •  STAR FOOTBALL 2027` : 'STAR FOOTBALL 2027  •  CHAMPIONS CUP';
    const nextAdTex = createAdBoardTexture(
      this.anisotropy,
      spec.adAccentA,
      spec.adAccentB,
      adLabel,
    );
    const prevAdTex = this.adTex;
    this.adTex = nextAdTex;
    this.adMat.map = nextAdTex;
    this.adMat.emissive.set(spec.adAccentA);
    this.adMat.needsUpdate = true;
    prevAdTex.dispose();

    const palette = spec.crowdPalette;
    let scarfIdx = 0;
    for (let i = 0; i < this.crowdSlots.length; i++) {
      const rawHex = palette[(i * 7) % palette.length];
      _color.setHex(rawHex === 0xf8fafc ? 0x64748b : rawHex).multiplyScalar(0.76);
      this.crowdBodyMesh.setColorAt(i, _color);
      if (this.crowdSlots[i].hasScarf && scarfIdx < this.crowdScarfMesh.count) {
        const flagHex = palette[(i * 5 + 1) % palette.length];
        _color.setHex(flagHex === 0xf8fafc ? 0x38bdf8 : flagHex).multiplyScalar(0.82);
        this.crowdScarfMesh.setColorAt(scarfIdx, _color);
        scarfIdx++;
      }
    }
    if (this.crowdBodyMesh.instanceColor) this.crowdBodyMesh.instanceColor.needsUpdate = true;
    if (this.crowdScarfMesh.instanceColor) this.crowdScarfMesh.instanceColor.needsUpdate = true;
    this.rebuildStadiumArchitecture(spec);
    this.rebuildGlbStadiumAndProps(spec);
    this.applyWeatherCondition(this.career.customization.weather);
  }

  private applyWeatherCondition(weather: CareerState['customization']['weather']) {
    const spec = getStadiumById(this.career.selectedStadiumId);
    const turf = getTurfPhysicsModifiers(weather);

    let skyHex = spec.skyHex;
    let fogHex = spec.fogHex;
    let fogDensity = spec.fogDensity;
    let hemiSky = spec.hemiSkyHex;
    let hemiGround = spec.hemiGroundHex;
    let keyColor = spec.keyColorHex;
    let keyInt = spec.keyIntensity;
    let rimColor = spec.rimColorHex;
    let rimInt = spec.rimIntensity;
    let exposure = 1.12;

    if (weather === 'clear_night') {
      skyHex = 0x050915;
      fogHex = 0x070d1f;
      fogDensity = 0.0034;
      hemiSky = 0x475569;
      hemiGround = 0x091a12;
      keyColor = 0xffffff;
      keyInt = 1.85;
      rimColor = 0x38bdf8;
      rimInt = 0.85;
    } else if (weather === 'golden_sunset') {
      skyHex = 0x472316;
      fogHex = 0x6b3520;
      fogDensity = 0.0044;
      hemiSky = 0xfba979;
      hemiGround = 0x1e2c14;
      keyColor = 0xffedd5;
      keyInt = 1.82;
      rimColor = 0xf97316;
      rimInt = 1.05;
      exposure = 1.18;
    } else if (weather === 'bright_day') {
      skyHex = 0x4a90d9;
      fogHex = 0x87c6f2;
      fogDensity = 0.0022;
      hemiSky = 0xdbeafe;
      hemiGround = 0x166534;
      keyColor = 0xfffbeb;
      keyInt = 2.15;
      rimColor = 0xe0f2fe;
      rimInt = 0.55;
      exposure = 1.15;
    } else if (weather === 'rain') {
      skyHex = 0x182334;
      fogHex = 0x1f2d42;
      fogDensity = 0.0066;
      hemiSky = 0x64748b;
      hemiGround = 0x0f1f14;
      keyColor = 0xcbd5e1;
      keyInt = 1.28;
      rimColor = 0x93c5fd;
      rimInt = 0.72;
      exposure = 1.04;
    } else if (weather === 'overcast_fog') {
      skyHex = 0x334155;
      fogHex = 0x475569;
      fogDensity = 0.0102;
      hemiSky = 0x94a3b8;
      hemiGround = 0x1e293b;
      keyColor = 0xe2e8f0;
      keyInt = 1.18;
      rimColor = 0xcbd5e1;
      rimInt = 0.52;
      exposure = 1.02;
    }

    this.scene.background = new THREE.Color(skyHex);
    this.scene.fog = new THREE.FogExp2(fogHex, fogDensity);
    this.hemiLight.color.setHex(hemiSky);
    this.hemiLight.groundColor.setHex(hemiGround);
    this.keyLight.color.setHex(keyColor);
    this.keyLight.intensity = keyInt;
    this.rimLight.color.setHex(rimColor);
    this.rimLight.intensity = rimInt;
    this.renderer.toneMappingExposure = exposure;

    if (this.pitchMat) {
      this.pitchMat.roughness = weather === 'rain' ? 0.42 : turf.wetnessIntensity > 0 ? 0.68 : 0.88;
      this.pitchMat.metalness = weather === 'rain' ? 0.14 : 0.02;
    }
    if (this.rainMesh) {
      this.rainMesh.visible = weather === 'rain';
    }
  }

  public updateCareer(nextCareer: CareerState) {
    const prevOrder = (this.career.lineupSlotOrder ?? []).join(',');
    const nextOrder = (nextCareer.lineupSlotOrder ?? []).join(',');
    const teamsChanged =
      nextCareer.homeClubId !== this.career.homeClubId ||
      nextCareer.awayClubId !== this.career.awayClubId ||
      nextCareer.formation !== this.career.formation ||
      prevOrder !== nextOrder ||
      nextCareer.favoritePlayerId !== this.career.favoritePlayerId ||
      nextCareer.contracts.filter((c) => c.signed).length !==
        this.career.contracts.filter((c) => c.signed).length ||
      (nextCareer.soldPlayerIds?.length ?? 0) !== (this.career.soldPlayerIds?.length ?? 0);

    const tacticalChanged =
      nextCareer.tacticalMentality !== this.career.tacticalMentality;

    const grassChanged =
      nextCareer.customization.grassPattern !== this.career.customization.grassPattern;

    const netColorChanged =
      nextCareer.customization.netColor !== this.career.customization.netColor;

    const weatherChanged =
      nextCareer.customization.weather !== this.career.customization.weather;

    const stadiumChanged =
      nextCareer.selectedStadiumId !== this.career.selectedStadiumId ||
      nextCareer.customization.customTeamName !== this.career.customization.customTeamName;

    const kitChanged =
      nextCareer.customization.useCustomKit !== this.career.customization.useCustomKit ||
      nextCareer.customization.primaryColor !== this.career.customization.primaryColor ||
      nextCareer.customization.secondaryColor !== this.career.customization.secondaryColor ||
      nextCareer.customization.shortsColor !== this.career.customization.shortsColor ||
      nextCareer.customization.socksColor !== this.career.customization.socksColor ||
      nextCareer.customization.sockStyle !== this.career.customization.sockStyle ||
      nextCareer.customization.jerseyPattern !== this.career.customization.jerseyPattern ||
      nextCareer.customization.collarStyle !== this.career.customization.collarStyle ||
      nextCareer.customization.sleeveStyle !== this.career.customization.sleeveStyle ||
      nextCareer.customization.bootColor !== this.career.customization.bootColor ||
      nextCareer.customization.gkKitColor !== this.career.customization.gkKitColor ||
      nextCareer.customization.sponsorText !== this.career.customization.sponsorText;

    this.career = nextCareer;
    this.homeClub = getClubById(nextCareer.homeClubId);
    this.awayClub = getClubById(nextCareer.awayClubId);

    if (grassChanged) {
      this.rebuildPitchTexture();
    }
    if (netColorChanged) {
      const hex = (GOAL_NET_COLOR_HEX[nextCareer.customization.netColor] ?? GOAL_NET_COLOR_HEX.white).hex;
      if (this.homeGoalNetMat) this.homeGoalNetMat.color.setHex(hex);
      if (this.awayGoalNetMat) this.awayGoalNetMat.color.setHex(hex);
      for (const m of this.goalGlbNetMaterials.home) {
        if (m.color) m.color.setHex(hex);
      }
      for (const m of this.goalGlbNetMaterials.away) {
        if (m.color) m.color.setHex(hex);
      }
    }
    if (stadiumChanged) {
      this.applyStadiumTheme(nextCareer.selectedStadiumId);
    } else if (weatherChanged) {
      this.applyWeatherCondition(nextCareer.customization.weather);
    }
    if (teamsChanged || kitChanged) {
      this.rebuildSquads();
    } else if (tacticalChanged) {
      const nextSlots = getFormationPositions(
        nextCareer.formation,
        'home',
        nextCareer.tacticalMentality,
      );
      for (const p of this.players) {
        if (p.team !== 'home') continue;
        const idx = Number(p.id.split('-')[1]);
        const s = nextSlots[idx];
        if (s) {
          p.homeX = s.x;
          p.homeZ = s.z;
        }
      }
      const label =
        nextCareer.tacticalMentality === 'attacking'
          ? 'تكتيك هجومي ضاغط!'
          : nextCareer.tacticalMentality === 'defensive'
            ? 'تنظيم دفاعي محكم!'
            : 'توازن تكتيكي في الملعب';
      if (this.phase === 'playing') this.setCommentary(label, 'calm');
    }
  }

  public setPhase(phase: GamePhase) {
    this.phase = phase;
    document.body.dataset.state = phase;
    if (phase !== 'playing') {
      this.clearInputs();
    }
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  private setCommentary(
    text: string,
    excitement: 'calm' | 'high' | 'goal' = 'calm',
    force = false,
  ) {
    if (!force && this.commentaryTimer > 1.8) return;
    this.commentaryText = text;
    this.commentaryTimer = excitement === 'goal' ? 4.4 : 3.2;
    stadiumAudio.speakCommentary(text, excitement, force);
  }

  private getHomeDisplayName(): string {
    return this.career.customization.customTeamName.trim() || this.homeClub.nameAr;
  }

  public startNewMatch() {
    const homeName = this.getHomeDisplayName();
    this.homeScore = 0;
    this.awayScore = 0;
    this.matchElapsedSec = 0;
    this.half = 1;
    this.goalResetTimer = 0;
    this.offsideBannerTimer = 0;
    this.pendingOffside = null;
    this.lastPasserId = null;
    this.lastPassTeam = null;
    this.lastScorerId = null;
    this.lastAssisterId = null;
    this.crowdExcitement = 0.3;
    this.bannerText = 'بداية المباراة!';
    this.bannerSubtext = `${homeName} × ${this.awayClub.nameAr}`;
    this.bannerTimer = 2.2;
    this.stats = {
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homePasses: 0,
      awayPasses: 0,
      homePassesCompleted: 0,
      awayPassesCompleted: 0,
      homeTackles: 0,
      awayTackles: 0,
      homeFouls: 0,
      awayFouls: 0,
      homeYellowCards: 0,
      awayYellowCards: 0,
      homeCorners: 0,
      awayCorners: 0,
      homeOffsides: 0,
      awayOffsides: 0,
      homePossessionTicks: 0,
      awayPossessionTicks: 0,
      homeZoneTicks: [0, 0, 0],
      awayZoneTicks: [0, 0, 0],
    };
    this.rebuildSquads();
    this.resetKickoff('home');
    this.setPhase('playing');
    stadiumAudio.startCrowdAmbience(this.homeClub.id);
    stadiumAudio.playWhistle('kickoff');
    this.setCommentary(
      `أهلاً بكم في قمة ${homeName} ضد ${this.awayClub.nameAr}، صافرة البداية تنطلق!`,
      'high',
      true,
    );
    this.emitHudSnapshot();
  }

  public startSecondHalf() {
    this.half = 2;
    this.matchElapsedSec = this.career.matchDurationSec * 0.5;
    this.pendingOffside = null;
    this.offsideBannerTimer = 0;
    this.bannerText = 'بداية الشوط الثاني';
    this.bannerSubtext = `${this.homeScore} - ${this.awayScore}`;
    this.bannerTimer = 2.0;
    this.resetKickoff('away');
    this.setPhase('playing');
    stadiumAudio.startCrowdAmbience(this.homeClub.id);
    stadiumAudio.playWhistle('kickoff');
    this.setCommentary('انطلاقة الشوط الثاني الآن وسط حماس جماهيري كبير!', 'high', true);
    this.emitHudSnapshot();
  }

  private clearOfficialMeshes() {
    for (const o of this.officials) {
      this.scene.remove(o.rig.root);
      for (const d of o.rig.disposables) d.dispose();
    }
    this.officials = [];
  }

  private rebuildOfficials() {
    this.clearOfficialMeshes();
    const specs: { id: OfficialSim['id']; role: 'referee' | 'linesman'; x: number; z: number }[] = [
      { id: 'ref', role: 'referee', x: -6, z: 10 },
      { id: 'lin-north', role: 'linesman', x: -12, z: -PITCH_HALF_WIDTH - 1.3 },
      { id: 'lin-south', role: 'linesman', x: 12, z: PITCH_HALF_WIDTH + 1.3 },
    ];
    for (const sp of specs) {
      const rig = createOfficialRig(
        sp.role,
        this.shadowTex,
        this.anisotropy,
        !this.isSoftwareGl,
      );
      rig.root.position.set(sp.x, 0, sp.z);
      this.scene.add(rig.root);
      this.officials.push({
        id: sp.id,
        role: sp.role,
        x: sp.x,
        z: sp.z,
        vx: 0,
        vz: 0,
        facing: 0,
        rig,
      });
    }
  }

  private clearSquadMeshes() {
    for (const p of this.players) {
      this.scene.remove(p.rig.root);
      for (const d of p.rig.disposables) d.dispose();
    }
    this.players = [];
  }

  private rebuildSquads() {
    this.clearSquadMeshes();

    const homePositions = getFormationPositions(
      this.career.formation,
      'home',
      this.career.tacticalMentality,
    );
    const awayPositions = getFormationPositions('4-3-3', 'away', 'balanced');
    const homeRoster = resolveActiveHomeRoster(this.homeClub.roster, this.career);
    const awayRoster = this.awayClub.roster;
    const favName = STAR_FAVORITES.find((f) => f.id === this.career.favoritePlayerId)?.nameAr;

    const addTeam = (
      team: 'home' | 'away',
      club: Club,
      roster: SquadPlayer[],
      slots: ReturnType<typeof getFormationPositions>,
    ) => {
      slots.forEach((slot, idx) => {
        const data = roster[idx] ?? roster[0];
        const isGk = slot.role === 'GK';
        const rig = createPlayerRig(
          data,
          club,
          isGk,
          this.shadowTex,
          this.anisotropy,
          !this.isSoftwareGl,
          team === 'home' ? this.career.customization : undefined,
          team,
          idx,
        );
        const isFavorite = team === 'home' && data.nameAr === favName;
        rig.favoriteRing.visible = isFavorite;
        rig.root.position.set(slot.x, 0, slot.z);
        const facing = team === 'home' ? Math.PI / 2 : -Math.PI / 2;
        rig.root.rotation.y = facing;
        this.scene.add(rig.root);

        const heatmap = createEmptyHeatmapGrid();
        recordHeatmapSample(heatmap, slot.x, slot.z);

        this.players.push({
          id: `${team}-${idx}`,
          team,
          data,
          role: slot.role,
          ovr: data.ovr,
          x: slot.x,
          z: slot.z,
          vx: 0,
          vz: 0,
          homeX: slot.x,
          homeZ: slot.z,
          facing,
          stamina: 100,
          isSprinting: false,
          tackleCooldown: 0,
          standTackleWindow: 0,
          standTackleEvaluated: false,
          stunTimer: 0,
          gkRushTimer: 0,
          overlapRunTimer: 0,
          isFavorite,
          distanceMeters: 0,
          passesAttempted: 0,
          passesCompleted: 0,
          shots: 0,
          goals: 0,
          assists: 0,
          tackles: 0,
          saves: 0,
          yellowCards: 0,
          redCard: false,
          heatmap,
          heatmapSampleTimer: 0,
          rig,
        });
      });
    };

    addTeam('home', this.homeClub, homeRoster, homePositions);
    addTeam('away', this.awayClub, awayRoster, awayPositions);

    // Control Favorite Star Player (or central striker) by default
    const starter =
      this.players.find((p) => p.team === 'home' && p.isFavorite) ??
      this.players.find((p) => p.team === 'home' && p.role === 'FWD') ??
      this.players[9];
    this.controlledPlayerId = starter ? starter.id : 'home-9';
    this.updateControlRings();
    this.publishCharacterAudit();
  }

  private publishCharacterAudit() {
    if (typeof window === 'undefined') return;
    const ctrl = this.players.find((p) => p.id === this.controlledPlayerId);
    const ctrlSpeed = ctrl ? Math.hypot(ctrl.vx, ctrl.vz) : 0;
    const owner = this.players.find((p) => p.id === this.ballOwnerId);
    const ballOffset = owner ? Math.hypot(this.ballPos.x - owner.x, this.ballPos.z - owner.z) : 0;
    (window as unknown as Record<string, unknown>).__STAR_FOOTBALL_AUDIT__ = {
      ready: areCharacterAssetsReady(),
      stadiumAssetsReady: areStadiumAssetsReady(),
      loadedStadiumAssetIds: getLoadedStadiumAssetIds(),
      selectedStadiumId: this.career.selectedStadiumId,
      tickCount: this.simTickCount,
      ballSubsteps: this.lastBallSubsteps,
      ikActive: true,
      lodActive: true,
      matchElapsedSec: Number(this.matchElapsedSec.toFixed(2)),
      loadedModelIds: getLoadedModelIds(),
      ball: {
        x: Number(this.ballPos.x.toFixed(3)),
        y: Number(this.ballPos.y.toFixed(3)),
        z: Number(this.ballPos.z.toFixed(3)),
        vx: Number(this.ballVel.x.toFixed(3)),
        vz: Number(this.ballVel.z.toFixed(3)),
        ownerId: this.ballOwnerId,
      },
      controlled: ctrl
        ? {
            id: ctrl.id,
            x: Number(ctrl.x.toFixed(3)),
            z: Number(ctrl.z.toFixed(3)),
            vx: Number(ctrl.vx.toFixed(3)),
            vz: Number(ctrl.vz.toFixed(3)),
            speed: Number(ctrlSpeed.toFixed(3)),
            facing: Number(ctrl.facing.toFixed(3)),
            isSprinting: ctrl.isSprinting,
            hasBall: this.ballOwnerId === ctrl.id,
            gaitPhase: Number(ctrl.rig.gaitPhase.toFixed(3)),
            moveMode: ctrl.rig.moveMode,
            animState: ctrl.rig.character?.currentState ?? 'loading',
            lodStride: ctrl.rig.lodStride,
            ballOffset: Number(ballOffset.toFixed(3)),
          }
        : null,
      players: this.players.map((p) => ({
        id: p.id,
        team: p.team,
        role: p.role,
        modelId: p.rig.modelId,
        bones: p.rig.modelSpec.boneCount,
        skinnedMeshes: p.rig.modelSpec.skinnedMeshCount,
        mounted: Boolean(p.rig.character),
        animState: p.rig.character?.currentState ?? 'loading',
        lodStride: p.rig.lodStride,
      })),
      officials: this.officials.map((o) => ({
        id: o.id,
        role: o.role,
        x: Number(o.x.toFixed(3)),
        z: Number(o.z.toFixed(3)),
        speed: Number(Math.hypot(o.vx, o.vz).toFixed(3)),
        facing: Number(o.facing.toFixed(3)),
        moveMode: o.rig.moveMode,
        modelId: o.rig.modelId,
        mounted: Boolean(o.rig.character),
        animState: o.rig.character?.currentState ?? 'loading',
      })),
      incomingPass: this.incomingPassTargetId
        ? {
            targetId: this.incomingPassTargetId,
            leadPoint: this.incomingPassPoint,
            timer: Number(this.incomingPassTimer.toFixed(2)),
          }
        : null,
    };
  }

  private resetKickoff(kickoffTeam: 'home' | 'away') {
    this.ballOwnerId = null;
    this.lastPasserId = null;
    this.lastPassTeam = null;
    this.kickerLockId = null;
    this.kickerLockTimer = 0;
    this.incomingPassTargetId = null;
    this.incomingPassPoint = null;
    this.incomingPassTimer = 0;
    this.pendingOffside = null;
    this.pendingStrikes.clear();
    this.queuedAction = null;
    this.ballPos.set(0, this.ballRadius, 0);
    this.ballVel.set(0, 0, 0);
    this.ballCurl = 0;
    this.pickupLockTimer = 0.05;

    const homePositions = getFormationPositions(
      this.career.formation,
      'home',
      this.career.tacticalMentality,
    );
    const awayPositions = getFormationPositions('4-3-3', 'away', 'balanced');

    for (const p of this.players) {
      const idx = Number(p.id.split('-')[1]);
      const slot = p.team === 'home' ? homePositions[idx] : awayPositions[idx];
      if (!slot) continue;
      p.x = slot.x;
      p.z = slot.z;
      p.vx = 0;
      p.vz = 0;
      p.homeX = slot.x;
      p.homeZ = slot.z;
      p.stunTimer = 0;
      p.rig.celebrateTimer = 0;
      p.rig.frustrationTimer = 0;
      p.rig.root.position.set(p.x, 0, p.z);
    }

    // Place kickoff striker (preferring favorite star) near center spot
    const kickoffStriker =
      this.players.find((p) => p.team === kickoffTeam && p.isFavorite) ??
      this.players.find((p) => p.team === kickoffTeam && p.role === 'FWD');
    if (kickoffStriker) {
      kickoffStriker.x = kickoffTeam === 'home' ? -0.9 : 0.9;
      kickoffStriker.z = 0;
      kickoffStriker.rig.root.position.set(kickoffStriker.x, 0, kickoffStriker.z);
      if (kickoffTeam === 'home') {
        this.controlledPlayerId = kickoffStriker.id;
      }
    }
    this.updateControlRings();
  }

  private updateControlRings() {
    for (const p of this.players) {
      p.rig.controlRing.visible =
        this.phase === 'playing' && p.id === this.controlledPlayerId;
    }
  }

  private triggerHaptic(pattern: number | number[]) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore haptic errors on restricted iframes/desktop
      }
    }
  }

  // --- Input Bridge for Virtual Stick & PlayStation Buttons ---
  public setVirtualStick(x: number, z: number) {
    this.stickVec.x = THREE.MathUtils.clamp(x, -1, 1);
    this.stickVec.z = THREE.MathUtils.clamp(z, -1, 1);
  }

  public pressActionButton(btn: ActionButton) {
    this.virtualButtonsHeld.add(btn);
    if (this.phase !== 'playing') return;
    this.triggerHaptic(btn === 'sprint' ? 6 : 10);
    if (btn === 'square') {
      this.beginChargeOrDefend();
    } else if (btn === 'cross') {
      this.triggerCrossAction();
    } else if (btn === 'circle') {
      this.triggerCircleAction();
    } else if (btn === 'triangle') {
      this.triggerTriangleAction();
    }
  }

  public releaseActionButton(btn: ActionButton) {
    this.virtualButtonsHeld.delete(btn);
    if (btn === 'square' && this.shotCharging) {
      this.releaseShot();
    }
  }

  private clearInputs() {
    this.keysHeld.clear();
    this.virtualButtonsHeld.clear();
    this.stickVec.x = 0;
    this.stickVec.z = 0;
    this.shotCharging = false;
    this.shotChargeTime = 0;
    this.queuedAction = null;
  }

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        e.preventDefault();
        this.onTogglePause();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    const wasHeld = this.keysHeld.has(code);
    this.keysHeld.add(code);

    if (wasHeld) return;

    if (code === 'Space' || code === 'KeyJ') {
      e.preventDefault();
      this.beginChargeOrDefend();
    } else if (code === 'KeyK' || code === 'Enter') {
      e.preventDefault();
      this.triggerCrossAction();
    } else if (code === 'KeyL' || code === 'KeyE') {
      e.preventDefault();
      this.triggerCircleAction();
    } else if (code === 'KeyI' || code === 'KeyQ') {
      e.preventDefault();
      this.triggerTriangleAction();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
    if ((e.code === 'Space' || e.code === 'KeyJ') && this.shotCharging) {
      this.releaseShot();
    }
  };

  private handleBlur = () => {
    this.clearInputs();
  };

  private handleVisibility = () => {
    if (document.hidden) {
      this.clearInputs();
    }
  };

  private handleResize() {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private getCombinedMoveInput(): { x: number; z: number; sprint: boolean } {
    let x = this.stickVec.x;
    let z = this.stickVec.z;

    if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD')) x += 1;
    if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA')) x -= 1;
    if (this.keysHeld.has('ArrowUp') || this.keysHeld.has('KeyW')) z -= 1;
    if (this.keysHeld.has('ArrowDown') || this.keysHeld.has('KeyS')) z += 1;

    let gamepadSprint = false;
    // Hardware Gamepad Left Stick & R2/R1 Sprint Triggers
    const pads = navigator.getGamepads?.();
    if (pads) {
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        if (!pad) continue;
        if (Math.abs(pad.axes[0]) > 0.08) x += pad.axes[0];
        if (Math.abs(pad.axes[1]) > 0.08) z += pad.axes[1];
        if (
          pad.buttons[7]?.pressed ||
          (pad.buttons[7]?.value ?? 0) > 0.35 ||
          pad.buttons[5]?.pressed
        ) {
          gamepadSprint = true;
        }
      }
    }

    const shaped = shapeAnalogStickInput(x, z, 0.08);
    const sprint =
      gamepadSprint ||
      this.keysHeld.has('ShiftLeft') ||
      this.keysHeld.has('ShiftRight') ||
      this.virtualButtonsHeld.has('sprint');

    this.moveInputScratch.x = shaped.x;
    this.moveInputScratch.z = shaped.z;
    this.moveInputScratch.sprint = sprint;
    return this.moveInputScratch;
  }

  private getControlledPlayer(): SimPlayer | undefined {
    return this.players.find((p) => p.id === this.controlledPlayerId);
  }

  private hasHomePossession(): boolean {
    const owner = this.players.find((p) => p.id === this.ballOwnerId);
    return owner?.team === 'home';
  }

  // □ SQUARE: Shoot (in possession or loose ball incoming) / Standing Tackle (defending)
  private beginChargeOrDefend() {
    const actor = this.getControlledPlayer();
    if (!actor) return;

    if (this.ballOwnerId === actor.id) {
      this.shotCharging = true;
      this.shotChargeTime = 0;
    } else if (this.hasHomePossession()) {
      const owner = this.players.find((p) => p.id === this.ballOwnerId);
      if (owner) {
        this.controlledPlayerId = owner.id;
        this.updateControlRings();
        this.shotCharging = true;
        this.shotChargeTime = 0;
      }
    } else {
      const distToBall = Math.hypot(actor.x - this.ballPos.x, actor.z - this.ballPos.z);
      if (!this.ballOwnerId && distToBall < 5.5 && this.ballPos.y < 1.8) {
        this.shotCharging = true;
        this.shotChargeTime = 0;
      } else {
        // Defending: forward lunge press toward ball
        this.attemptStandingTackle(actor);
      }
    }
  }

  private executeShotFor(actor: SimPlayer, power01: number, isFinesse: boolean) {
    if (this.pendingStrikes.has(actor.id)) return;
    const move = this.getCombinedMoveInput();
    const aim =
      Math.hypot(move.x, move.z) > 0.15
        ? { x: move.x, z: move.z }
        : { x: Math.sin(actor.facing), z: Math.cos(actor.facing) };

    const vel = computeStanceAdjustedShotVelocity({
      shooterPos: { x: actor.x, z: actor.z },
      shooterVel: { x: actor.vx, z: actor.vz },
      shooterFacing: actor.facing,
      aimDir: aim,
      targetGoalX: PITCH_HALF_LENGTH,
      power01,
      shootingStat: actor.data.stats.shooting,
      isFinesse,
    });

    this.lastPasserId = null;
    this.lastPassTeam = null;
    this.pendingOffside = null;
    this.scheduleStrike({
      kicker: actor,
      kind: isFinesse ? 'finesse' : 'shot',
      vx: vel.vx,
      vy: vel.vy,
      vz: vel.vz,
      power01,
      animStyle: 'standard',
      curl: vel.curl,
      windupSec: 0.032,
    });
    actor.shots += 1;
    this.stats.homeShots += 1;
    const predictedZ = actor.z + (vel.vz / (Math.abs(vel.vx) || 1)) * Math.abs(PITCH_HALF_LENGTH - actor.x);
    if (Math.abs(predictedZ) <= GOAL_HALF_WIDTH + 0.6) {
      this.stats.homeShotsOnTarget += 1;
    }
    this.crowdExcitement = Math.max(this.crowdExcitement, 0.55);
    this.setCommentary(
      isFinesse
        ? `تسديدة مقوسة رائعة (R2) من ${actor.data.nameAr} نحو الزاوية البعيدة!`
        : `تسديدة قوية من ${actor.data.nameAr} باتجاه المرمى!`,
      'high',
    );
    if (power01 > 0.72) {
      this.hitstopTimer = 0.04;
      this.trauma = Math.min(1, this.trauma + 0.32);
      this.triggerHaptic(26);
    } else {
      this.triggerHaptic(16);
    }
  }

  private releaseShot() {
    this.shotCharging = false;
    const power01 = Math.min(1, 0.28 + this.shotChargeTime / 0.85);
    this.shotChargeTime = 0;

    const actor = this.getControlledPlayer();
    if (!actor || this.pendingStrikes.has(actor.id)) return;
    const move = this.getCombinedMoveInput();
    const isFinesse = move.sprint;

    if (this.ballOwnerId === actor.id) {
      this.executeShotFor(actor, power01, isFinesse);
    } else if (!this.ballOwnerId) {
      const distToBall = Math.hypot(actor.x - this.ballPos.x, actor.z - this.ballPos.z);
      if (distToBall < 2.25 && this.ballPos.y < 1.6 && this.pickupLockTimer <= 0.16) {
        this.winBall(actor);
        this.executeShotFor(actor, power01, isFinesse);
      } else if (distToBall < 7.0) {
        this.queuedAction = { kind: 'shot', power01, sprint: isFinesse, ttl: 0.5 };
      }
    }
  }

  // ✕ CROSS: Ground Pass / One-Touch Pass / Standing Tackle & Switch (defense)
  private triggerCrossAction() {
    const actor = this.getControlledPlayer();
    if (!actor) return;

    if (this.ballOwnerId === actor.id && !this.pendingStrikes.has(actor.id)) {
      this.executePass(actor, false);
      return;
    }

    const distToBall = Math.hypot(actor.x - this.ballPos.x, actor.z - this.ballPos.z);
    if (!this.ballOwnerId) {
      if (distToBall < 2.25 && this.ballPos.y < 1.6 && this.pickupLockTimer <= 0.16) {
        this.winBall(actor);
        this.executePass(actor, false);
        return;
      }
      if (distToBall < 7.0) {
        const move = this.getCombinedMoveInput();
        this.queuedAction = { kind: 'pass', power01: 0.5, sprint: move.sprint, ttl: 0.5 };
        return;
      }
    }

    if (distToBall < 2.8) {
      this.attemptStandingTackle(actor);
    } else {
      const homePlayers = this.players.filter((p) => p.team === 'home');
      const next = findBestSwitchPlayer(
        homePlayers,
        { x: this.ballPos.x, z: this.ballPos.z },
        this.controlledPlayerId,
      );
      if (next) {
        this.controlledPlayerId = next.id;
        this.updateControlRings();
      }
    }
  }

  private executeCrossFor(actor: SimPlayer, preferLowCutback: boolean) {
    if (this.pendingStrikes.has(actor.id)) return;
    const move = this.getCombinedMoveInput();
    const aim =
      Math.hypot(move.x, move.z) > 0.15
        ? { x: move.x, z: move.z }
        : { x: 1, z: 0 };
    const mates = this.players.filter((p) => p.team === actor.team && !p.redCard);
    const cross = computeCrossDelivery({
      crosser: actor,
      teammates: mates,
      attackingRight: actor.team === 'home',
      aimDir: aim,
      preferLowCutback,
    });
    this.lastPasserId = actor.id;
    this.lastPassTeam = actor.team;
    this.pendingOffside = null;
    this.scheduleStrike({
      kicker: actor,
      kind: 'cross',
      vx: cross.vx,
      vy: cross.vy,
      vz: cross.vz,
      power01: 0.78,
      animStyle: cross.isLowCutback ? 'trivela' : 'chip',
      curl: cross.curl,
      windupSec: 0.032,
      switchToPlayerId: cross.targetId && actor.team === 'home' ? cross.targetId : undefined,
    });
    actor.passesAttempted += 1;
    this.stats.homePasses += 1;
    this.setCommentary(
      cross.isLowCutback
        ? `عرضية أرضية سريعة من ${actor.data.nameAr} إلى قلب الصندوق!`
        : `عرضية مقوسة خطيرة من ${actor.data.nameAr} على رأس المهاجمين!`,
      'high',
    );
  }

  // ○ CIRCLE: Whipped Box Cross (attack) / Multi-Frame Slide Tackle (defense)
  private triggerCircleAction() {
    const actor = this.getControlledPlayer();
    if (!actor) return;

    const move = this.getCombinedMoveInput();
    if (this.ballOwnerId === actor.id && !this.pendingStrikes.has(actor.id)) {
      this.executeCrossFor(actor, move.sprint);
      return;
    }

    const distToBall = Math.hypot(actor.x - this.ballPos.x, actor.z - this.ballPos.z);
    if (!this.ballOwnerId && distToBall < 2.25 && this.ballPos.y < 1.6 && this.pickupLockTimer <= 0.16) {
      this.winBall(actor);
      this.executeCrossFor(actor, move.sprint);
      return;
    }
    if (!this.ballOwnerId && distToBall < 7.0) {
      this.queuedAction = { kind: 'cross', power01: 0.78, sprint: move.sprint, ttl: 0.5 };
      return;
    }

    if (actor.tackleCooldown <= 0) {
      actor.rig.slideTimer = 0.52;
      actor.rig.slideEvaluated = false;
      actor.tackleCooldown = 0.92;
      const dx = this.ballPos.x - actor.x;
      const dz = this.ballPos.z - actor.z;
      const len = Math.hypot(dx, dz) || 1;
      actor.vx = (dx / len) * 14.5;
      actor.vz = (dz / len) * 14.5;
      actor.facing = Math.atan2(actor.vx, actor.vz);
      stadiumAudio.playTackle();
      this.triggerHaptic(20);
      this.spawnParticles(actor.x, 0.12, actor.z, 8, 0x4ade80, 3.8);
    }
  }

  private handleSlideTackleOutcome(tackler: SimPlayer): boolean {
    const opponents = this.players.filter((o) => o.team !== tackler.team && !o.redCard);
    let nearestVictim: SimPlayer | null = null;
    let nearestVictimDist = Infinity;
    for (const o of opponents) {
      const d = Math.hypot(o.x - tackler.x, o.z - tackler.z);
      if (d < nearestVictimDist) {
        nearestVictimDist = d;
        nearestVictim = o;
      }
    }
    const distToBall = Math.hypot(tackler.x - this.ballPos.x, tackler.z - this.ballPos.z);

    if (nearestVictim && nearestVictimDist <= 2.2) {
      const fromBehind =
        Math.sin(tackler.facing) * Math.sin(nearestVictim.facing) +
          Math.cos(tackler.facing) * Math.cos(nearestVictim.facing) >
        0.65;
      const evalRes = evaluateTackleIncident({
        tacklerTeam: tackler.team,
        victimPos: { x: nearestVictim.x, z: nearestVictim.z },
        distToBall,
        distToVictim: nearestVictimDist,
        alreadyYellowCards: tackler.yellowCards,
        fromBehind,
      });

      if (evalRes.outcome === 'clean') {
        this.winBall(tackler);
        tackler.tackles += 1;
        if (tackler.team === 'home') this.stats.homeTackles += 1;
        else this.stats.awayTackles += 1;
        this.hitstopTimer = 0.045;
        this.trauma = Math.min(1, this.trauma + 0.25);
        this.setCommentary(`تدخل حاسم وقطع ممتاز للكرة من ${tackler.data.nameAr}!`, 'calm');
        return true;
      }

      if (evalRes.outcome === 'foul_free_kick' || evalRes.outcome === 'foul_penalty') {
        if (tackler.team === 'home') this.stats.homeFouls += 1;
        else this.stats.awayFouls += 1;
        nearestVictim.rig.tripTimer = 0.9;
        nearestVictim.stunTimer = 0.85;
        this.pendingOffside = null;
        this.lastPasserId = null;
        this.lastPassTeam = null;

        const ref = this.officials.find((o) => o.role === 'referee');
        if (evalRes.card === 'yellow') {
          tackler.yellowCards += 1;
          if (tackler.team === 'home') this.stats.homeYellowCards += 1;
          else this.stats.awayYellowCards += 1;
          if (ref) {
            if (ref.rig.cardMesh) {
              (ref.rig.cardMesh.material as THREE.MeshStandardMaterial).color.setHex(0xfacc15);
              (ref.rig.cardMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0xfacc15);
            }
            ref.rig.cardTimer = 2.0;
            ref.facing = Math.atan2(tackler.x - ref.x, tackler.z - ref.z);
          }
          stadiumAudio.playWhistle(evalRes.outcome === 'foul_penalty' ? 'penalty' : 'yellow_card');
        } else if (evalRes.card === 'red') {
          tackler.redCard = true;
          tackler.x = tackler.team === 'home' ? -14 : 14;
          tackler.z = 38.2;
          tackler.vx = 0;
          tackler.vz = 0;
          tackler.rig.root.position.set(tackler.x, 0, tackler.z);
          tackler.rig.controlRing.visible = false;
          if (ref) {
            if (ref.rig.cardMesh) {
              (ref.rig.cardMesh.material as THREE.MeshStandardMaterial).color.setHex(0xef4444);
              (ref.rig.cardMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0xef4444);
            }
            ref.rig.cardTimer = 2.4;
          }
          stadiumAudio.playWhistle('red_card');
        } else {
          stadiumAudio.playWhistle(evalRes.outcome === 'foul_penalty' ? 'penalty' : 'foul');
        }

        const kickingTeam = nearestVictim.team;
        if (evalRes.outcome === 'foul_penalty') {
          const spotX = kickingTeam === 'home' ? PITCH_HALF_LENGTH - 11 : -PITCH_HALF_LENGTH + 11;
          this.ballPos.set(spotX, this.ballRadius, 0);
          this.ballVel.set(0, 0, 0);
          const taker =
            this.players.find((p) => p.team === kickingTeam && p.role === 'FWD' && !p.redCard) ??
            nearestVictim;
          taker.x = spotX;
          taker.z = 0;
          taker.rig.root.position.set(spotX, 0, 0);
          this.winBall(taker);
          this.bannerText = 'ركلة جزاء!';
          this.bannerSubtext =
            evalRes.card === 'red'
              ? `طرد ${tackler.data.nameAr} وركلة جزاء`
              : evalRes.card === 'yellow'
                ? `بطاقة صفراء على ${tackler.data.nameAr}`
                : kickingTeam === 'home'
                  ? this.getHomeDisplayName()
                  : this.awayClub.nameAr;
          this.bannerTimer = 2.0;
          stadiumAudio.playCrowdReaction('cheer');
          this.setCommentary('صافرة حاسمة من الحكم! ركلة جزاء داخل المنطقة!', 'high', true);
        } else {
          const fx = THREE.MathUtils.clamp(nearestVictim.x, -PITCH_HALF_LENGTH + 6, PITCH_HALF_LENGTH - 6);
          const fz = THREE.MathUtils.clamp(nearestVictim.z, -PITCH_HALF_WIDTH + 4, PITCH_HALF_WIDTH - 4);
          this.ballPos.set(fx, this.ballRadius, fz);
          this.ballVel.set(0, 0, 0);
          nearestVictim.x = fx;
          nearestVictim.z = fz;
          this.winBall(nearestVictim);
          this.bannerText = evalRes.card === 'yellow' ? 'بطاقة صفراء وخطأ' : evalRes.card === 'red' ? 'بطاقة حمراء!' : 'خطأ!';
          this.bannerSubtext =
            kickingTeam === 'home' ? this.getHomeDisplayName() : this.awayClub.nameAr;
          this.bannerTimer = 1.65;
          stadiumAudio.playCrowdReaction('boo');
          this.setCommentary(`خطأ على ${tackler.data.nameAr} واحتساب ركلة حرة!`, 'high');
        }
        return true;
      }
    }

    if (distToBall < 2.3) {
      this.winBall(tackler);
      tackler.tackles += 1;
      if (tackler.team === 'home') this.stats.homeTackles += 1;
      else this.stats.awayTackles += 1;
      this.hitstopTimer = 0.045;
      this.trauma = Math.min(1, this.trauma + 0.25);
      this.setCommentary(`تدخل حاسم وقطع ممتاز للكرة من ${tackler.data.nameAr}!`, 'calm');
      return true;
    }
    return false;
  }

  // △ TRIANGLE: Through Ball (attack / one-touch) / Rush GK (defense)
  private triggerTriangleAction() {
    const actor = this.getControlledPlayer();
    if (!actor) return;

    if (this.ballOwnerId === actor.id && !this.pendingStrikes.has(actor.id)) {
      this.executePass(actor, true);
      return;
    }

    const distToBall = Math.hypot(actor.x - this.ballPos.x, actor.z - this.ballPos.z);
    if (!this.ballOwnerId) {
      if (distToBall < 2.25 && this.ballPos.y < 1.6 && this.pickupLockTimer <= 0.16) {
        this.winBall(actor);
        this.executePass(actor, true);
        return;
      }
      if (distToBall < 7.0) {
        const move = this.getCombinedMoveInput();
        this.queuedAction = { kind: 'through', power01: 0.55, sprint: move.sprint, ttl: 0.5 };
        return;
      }
    }

    const gk = this.players.find((p) => p.team === 'home' && p.role === 'GK');
    if (gk) {
      gk.gkRushTimer = 1.65;
    }
  }

  private executePass(passer: SimPlayer, isThroughBall: boolean) {
    if (this.pendingStrikes.has(passer.id)) return;
    const move = this.getCombinedMoveInput();
    if (move.sprint) {
      // Give-and-Go: passer triggers an immediate forward overlapping sprint run
      passer.overlapRunTimer = 2.6;
    }
    const aim =
      Math.hypot(move.x, move.z) > 0.15
        ? { x: move.x, z: move.z }
        : { x: Math.sin(passer.facing), z: Math.cos(passer.facing) };

    const teammates = this.players.filter((p) => p.team === passer.team && !p.redCard);
    const opponents = this.players.filter((o) => o.team !== passer.team && !o.redCard);

    let targetPlayer: SimPlayer | null = null;
    let leadPoint = {
      x: passer.x + aim.x * (isThroughBall ? 21 : 14),
      z: passer.z + aim.z * (isThroughBall ? 21 : 14),
    };
    let vx: number;
    let vy: number;
    let vz: number;
    let curl = 0;

    if (isThroughBall) {
      const traj = computeThroughPassTrajectory({
        passer,
        teammates,
        opponents,
        aimDir: aim,
        weather: this.career.customization.weather,
        loftRequested: false,
      });
      targetPlayer = (traj.target as SimPlayer | null) ?? null;
      leadPoint = traj.leadPoint;
      vx = traj.vx;
      vy = traj.vy;
      vz = traj.vz;
      curl = traj.curl;
      this.incomingPassTargetId = targetPlayer?.id ?? null;
      this.incomingPassPoint = leadPoint;
      this.incomingPassTimer = Math.max(1.2, traj.flightTime + 0.45);
    } else {
      const found = findBestPassTarget(passer, teammates, aim, false, opponents);
      if (found) {
        targetPlayer = found.target as SimPlayer;
        leadPoint = found.leadPoint;
      }
      const dx = leadPoint.x - passer.x;
      const dz = leadPoint.z - passer.z;
      const dist = Math.hypot(dx, dz) || 1;
      const speed = THREE.MathUtils.clamp(dist * 1.24, 14, 27.5);
      vx = (dx / dist) * speed;
      vy = 0.56;
      vz = (dz / dist) * speed;
      this.incomingPassTargetId = targetPlayer?.id ?? null;
      this.incomingPassPoint = leadPoint;
      this.incomingPassTimer = 1.05;
    }

    if (targetPlayer) {
      const offside = detectOffside(
        passer,
        targetPlayer,
        opponents,
        passer.team === 'home',
      );
      this.pendingOffside = offside
        ? {
            team: passer.team,
            targetId: targetPlayer.id,
            spotX: targetPlayer.x,
            spotZ: targetPlayer.z,
          }
        : null;
    } else {
      this.pendingOffside = null;
    }

    const dx = leadPoint.x - passer.x;
    const dz = leadPoint.z - passer.z;
    const animStyle = resolvePassAnimStyle(
      { x: Math.sin(passer.facing), z: Math.cos(passer.facing) },
      { x: dx, z: dz },
      isThroughBall,
      false,
    );
    if (!isThroughBall && animStyle === 'trivela') {
      curl = Math.sin(passer.facing) * dz - Math.cos(passer.facing) * dx >= 0 ? 4.8 : -4.8;
    }

    this.lastPasserId = passer.id;
    this.lastPassTeam = passer.team;
    this.scheduleStrike({
      kicker: passer,
      kind: isThroughBall ? 'through' : 'pass',
      vx,
      vy,
      vz,
      power01: isThroughBall ? 0.62 : 0.5,
      animStyle,
      curl,
      windupSec: 0.032,
      switchToPlayerId:
        targetPlayer && passer.team === 'home' && targetPlayer.role !== 'GK' ? targetPlayer.id : undefined,
    });
    passer.passesAttempted += 1;
    if (passer.team === 'home') this.stats.homePasses += 1;
    else this.stats.awayPasses += 1;
    if (passer.team === 'home') {
      if (move.sprint) {
        this.setCommentary(`تمريرة وهروب سريع (وان-تو) من ${passer.data.nameAr}!`, 'calm');
      } else if (animStyle === 'trivela') {
        this.setCommentary(`تمريرة خارج القدم مذهلة (تريفيلا) من ${passer.data.nameAr}!`, 'calm');
      } else if (animStyle === 'backheel') {
        this.setCommentary(`لمسة بالكعب خيالية من ${passer.data.nameAr}!`, 'calm');
      } else if (isThroughBall) {
        this.setCommentary(`تمريرة بينية قاتلة في العمق من ${passer.data.nameAr}!`, 'calm');
      }
    }
  }

  private attemptStandingTackle(actor: SimPlayer) {
    if (actor.tackleCooldown > 0) return;
    actor.tackleCooldown = 0.55;
    actor.standTackleWindow = 0.24;
    actor.standTackleEvaluated = false;
    actor.rig.kickTimer = 0.28;

    const dx = this.ballPos.x - actor.x;
    const dz = this.ballPos.z - actor.z;
    const dist = Math.hypot(dx, dz) || 1;
    actor.facing = Math.atan2(dx, dz);
    const lungeSpeed = Math.max(Math.hypot(actor.vx, actor.vz), 5.6);
    actor.vx = (dx / dist) * lungeSpeed;
    actor.vz = (dz / dist) * lungeSpeed;

    if (dist < 2.25 && this.ballPos.y < 1.35) {
      actor.standTackleEvaluated = true;
      this.winBall(actor);
      actor.tackles += 1;
      if (actor.team === 'home') this.stats.homeTackles += 1;
      else this.stats.awayTackles += 1;
      stadiumAudio.playKick(0.35);
      this.spawnParticles(this.ballPos.x, 0.14, this.ballPos.z, 5, 0x4ade80, 3.0);
    }
  }

  private callOffside(offside: PendingOffside, offender?: SimPlayer) {
    this.pendingOffside = null;
    this.pendingStrikes.clear();
    this.queuedAction = null;
    this.ballOwnerId = null;
    this.lastPasserId = null;
    this.lastPassTeam = null;
    this.offsideBannerTimer = 1.85;
    this.pickupLockTimer = 0.6;
    this.crowdExcitement = Math.max(this.crowdExcitement, 0.55);

    if (offside.team === 'home') this.stats.homeOffsides += 1;
    else this.stats.awayOffsides += 1;

    if (offender) {
      offender.rig.frustrationTimer = 1.4;
      offender.stunTimer = 0.8;
    }

    // Center referee signals + nearest linesman snaps flag vertical!
    const ref = this.officials.find((o) => o.role === 'referee');
    if (ref) {
      ref.rig.armSignalTimer = 1.9;
      ref.facing = Math.atan2(offside.spotX - ref.x, offside.spotZ - ref.z);
    }
    const lin =
      offside.spotZ < 0
        ? this.officials.find((o) => o.id === 'lin-north')
        : this.officials.find((o) => o.id === 'lin-south');
    if (lin) {
      lin.rig.flagRaiseTimer = 2.1;
    }

    stadiumAudio.playWhistle('offside');
    this.bannerText = 'تسلل! (OFFSIDE)';
    this.bannerSubtext =
      offside.team === 'home' ? this.getHomeDisplayName() : this.awayClub.nameAr;
    this.bannerTimer = 1.8;
    this.setCommentary('راية مرفوعة من الحكم المساعد.. تسلل واضح على المهاجم!', 'high', true);

    // Award indirect free kick to defending side
    const defendingTeam = offside.team === 'home' ? 'away' : 'home';
    const restartX = THREE.MathUtils.clamp(offside.spotX, -PITCH_HALF_LENGTH + 8, PITCH_HALF_LENGTH - 8);
    const restartZ = THREE.MathUtils.clamp(offside.spotZ, -PITCH_HALF_WIDTH + 6, PITCH_HALF_WIDTH - 6);
    this.ballPos.set(restartX, this.ballRadius, restartZ);
    this.ballVel.set(0, 0, 0);

    const defender =
      this.players.find((p) => p.team === defendingTeam && p.role === 'DEF' && !p.redCard) ??
      this.players.find((p) => p.team === defendingTeam && !p.redCard);
    if (defender) {
      defender.x = restartX;
      defender.z = restartZ;
      defender.rig.root.position.set(defender.x, 0, defender.z);
      this.ballOwnerId = defender.id;
      this.lastTouchTeam = defendingTeam;
      if (defendingTeam === 'home') {
        this.controlledPlayerId = defender.id;
        this.updateControlRings();
      }
    }
  }

  private winBall(newOwner: SimPlayer) {
    if (
      this.pendingOffside &&
      newOwner.team === this.pendingOffside.team &&
      (newOwner.id === this.pendingOffside.targetId ||
        Math.hypot(newOwner.x - this.pendingOffside.spotX, newOwner.z - this.pendingOffside.spotZ) < 12)
    ) {
      this.callOffside(this.pendingOffside, newOwner);
      return;
    }
    this.pendingOffside = null;

    if (this.lastPasserId && this.lastPassTeam) {
      if (this.lastPassTeam === newOwner.team && this.lastPasserId !== newOwner.id) {
        const passer = this.players.find((p) => p.id === this.lastPasserId);
        if (passer) passer.passesCompleted += 1;
        this.lastAssisterId = this.lastPasserId;
        if (newOwner.team === 'home') this.stats.homePassesCompleted += 1;
        else this.stats.awayPassesCompleted += 1;
      } else {
        this.lastAssisterId = null;
      }
      this.lastPasserId = null;
      this.lastPassTeam = null;
    } else {
      this.lastAssisterId = null;
    }

    if (this.ballOwnerId && this.ballOwnerId !== newOwner.id) {
      const prevOwner = this.players.find((p) => p.id === this.ballOwnerId);
      if (prevOwner) prevOwner.stunTimer = 0.55;
      this.pendingStrikes.delete(this.ballOwnerId);
    }
    this.ballOwnerId = newOwner.id;
    this.lastTouchTeam = newOwner.team;
    this.lastScorerId = newOwner.id;
    this.incomingPassTargetId = null;
    this.incomingPassPoint = null;
    this.incomingPassTimer = 0;
    this.kickerLockId = null;
    this.kickerLockTimer = 0;
    this.ballCurl = 0;
    this.pickupLockTimer = 0.08;
    if (newOwner.team === 'home' && newOwner.role !== 'GK') {
      this.controlledPlayerId = newOwner.id;
      this.updateControlRings();
      if (this.queuedAction && !this.pendingStrikes.has(newOwner.id)) {
        const q = this.queuedAction;
        this.queuedAction = null;
        if (q.kind === 'pass') this.executePass(newOwner, false);
        else if (q.kind === 'through') this.executePass(newOwner, true);
        else if (q.kind === 'cross') this.executeCrossFor(newOwner, q.sprint);
        else if (q.kind === 'shot') this.executeShotFor(newOwner, q.power01, q.sprint);
      }
    }
  }

  private scheduleStrike(params: {
    kicker: SimPlayer;
    kind: PendingStrike['kind'];
    vx: number;
    vy: number;
    vz: number;
    power01: number;
    animStyle: PassAnimStyle;
    curl: number;
    windupSec: number;
    switchToPlayerId?: string;
  }) {
    const { kicker, kind, vx, vy, vz, power01, animStyle, curl, windupSec, switchToPlayerId } = params;
    if (animStyle !== 'backheel') {
      kicker.facing = Math.atan2(vx, vz);
    }
    // Determine dominant kicking leg via cross product of facing vs shot curve/target
    const fX = Math.sin(kicker.facing);
    const fZ = Math.cos(kicker.facing);
    const cross = fX * vz - fZ * vx;
    const useLeftFoot = kind === 'finesse' ? cross < 0 : cross < -0.5;

    kicker.rig.passStyle = animStyle;
    kicker.rig.strikeUseLeftFoot = useLeftFoot;
    kicker.rig.strikeBallWorldPos = this.ballPos;
    kicker.rig.strikeWeight = 0.45;

    if (kind === 'finesse') {
      kicker.rig.finesseKickTimer = 0.48;
      kicker.rig.kickTimer = 0;
      kicker.rig.passAnimTimer = 0;
    } else if (kind === 'throw_in') {
      kicker.rig.throwInTimer = 0.55;
    } else if (animStyle === 'standard') {
      kicker.rig.kickTimer = 0.32;
      kicker.rig.passAnimTimer = 0;
    } else {
      kicker.rig.passAnimTimer = 0.36;
      kicker.rig.kickTimer = 0;
    }

    if (windupSec <= 0.001) {
      this.kickBall(kicker, vx, vy, vz, power01, animStyle, curl, true, switchToPlayerId);
      return;
    }

    this.pendingStrikes.set(kicker.id, {
      playerId: kicker.id,
      kind,
      timer: windupSec,
      duration: windupSec,
      vx,
      vy,
      vz,
      power01,
      animStyle,
      curl,
      useLeftFoot,
      switchToPlayerId,
    });
  }

  private kickBall(
    kicker: SimPlayer,
    vx: number,
    vy: number,
    vz: number,
    power01: number,
    animStyle: PassAnimStyle = 'standard',
    curl = 0,
    skipAnimReset = false,
    switchToPlayerId?: string,
  ) {
    this.pendingStrikes.delete(kicker.id);
    this.ballOwnerId = null;
    this.lastTouchTeam = kicker.team;
    this.lastScorerId = kicker.id;
    if (this.lastPasserId !== kicker.id) {
      this.lastAssisterId = null;
    }
    this.kickerLockId = kicker.id;
    this.kickerLockTimer = 0.22;
    this.pickupLockTimer = 0.045;
    this.ballCurl = curl;
    const strikeFacing = animStyle === 'backheel' ? kicker.facing : Math.atan2(vx, vz);
    if (!skipAnimReset) {
      kicker.rig.passStyle = animStyle;
      if (animStyle === 'standard') {
        kicker.rig.kickTimer = 0.28;
        kicker.rig.passAnimTimer = 0;
      } else {
        kicker.rig.passAnimTimer = 0.34;
        kicker.rig.kickTimer = 0;
      }
      if (animStyle !== 'backheel') {
        kicker.facing = strikeFacing;
      }
    }
    kicker.rig.strikeBallWorldPos = this.ballPos;
    kicker.rig.strikeWeight = 1.0;

    const forwardSign = animStyle === 'backheel' ? -0.55 : 0.65;
    this.ballPos.set(
      kicker.x + Math.sin(strikeFacing) * forwardSign,
      this.ballRadius + 0.08,
      kicker.z + Math.cos(strikeFacing) * forwardSign,
    );
    this.ballVel.set(vx, vy, vz);
    if (switchToPlayerId && kicker.team === 'home') {
      this.controlledPlayerId = switchToPlayerId;
      this.updateControlRings();
    }
    stadiumAudio.playKick(power01);
    this.spawnParticles(this.ballPos.x, 0.15, this.ballPos.z, 6, 0xf8fafc, 3.2);
  }

  private pollGamepad() {
    const pads = navigator.getGamepads?.() ?? [];
    for (const pad of pads) {
      if (!pad) continue;
      const btns = [
        pad.buttons[2]?.pressed ?? false, // Square
        pad.buttons[0]?.pressed ?? false, // Cross
        pad.buttons[1]?.pressed ?? false, // Circle
        pad.buttons[3]?.pressed ?? false, // Triangle
      ];
      const names: ActionButton[] = ['square', 'cross', 'circle', 'triangle'];
      btns.forEach((pressed, i) => {
        if (pressed && !this.prevGamepadButtons[i]) {
          this.pressActionButton(names[i]);
        } else if (!pressed && this.prevGamepadButtons[i]) {
          this.releaseActionButton(names[i]);
        }
      });
      this.prevGamepadButtons = btns;
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTimeMs) / 1000;
      this.lastTimeMs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.updateFrame(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.renderer.render(this.scene, this.camera);
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateFrame(dt: number) {
    // Visual-only timers always tick
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.bannerSubtext = null;
      }
    }
    if (this.commentaryTimer > 0) {
      this.commentaryTimer -= dt;
      if (this.commentaryTimer <= 0) {
        this.commentaryText = null;
      }
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
    this.crowdExcitement = Math.max(0.14, this.crowdExcitement - dt * 0.24);
    this.updateParticles(dt);
    this.updateRain(dt);
    this.updateNetRipples(dt);
    this.updateCrowdAnimation(dt);
    if (this.adTex) {
      this.adTex.offset.x = (this.adTex.offset.x + dt * 0.08) % 1;
    }

    if (this.phase === 'title') {
      // Live world stadium flyover + warm-up simulation
      this.titleAngle += dt * 0.14;
      const radius = 58;
      this.camera.position.set(
        Math.cos(this.titleAngle) * radius,
        21 + Math.sin(this.titleAngle * 2) * 3,
        Math.sin(this.titleAngle) * radius * 0.78,
      );
      this.camera.lookAt(0, 1.5, 0);
      this.camera.updateMatrixWorld();
      this.updatePlayerLOD();
      this.simulateAIOnlyWarmup(dt);
      this.updateOfficials(dt, true);
      this.updateBallPhysics(dt, true);
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    this.pollGamepad();

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt);
      return;
    }

    if (this.offsideBannerTimer > 0) {
      this.offsideBannerTimer -= dt;
      this.updateOfficials(dt, false);
      for (const p of this.players) {
        animatePlayerRig(p.rig, 0, dt, this.ballOwnerId === p.id, p.role === 'GK', {
          simTick: this.simTickCount,
          enableIK: false,
        });
      }
      this.updateCamera(dt);
      return;
    }

    if (this.goalResetTimer > 0) {
      this.goalResetTimer -= dt;
      this.updateBallPhysics(dt, false);
      this.updateOfficials(dt, false);
      for (const p of this.players) {
        if (p.rig.celebrateTimer > 0) {
          p.x += Math.sin(p.facing) * 2.1 * dt;
          p.z += Math.cos(p.facing) * 2.1 * dt;
          p.rig.root.position.set(p.x, 0, p.z);
        }
        animatePlayerRig(p.rig, p.rig.celebrateTimer > 0 ? 3.5 : 0, dt, false, p.role === 'GK', {
          simTick: this.simTickCount,
        });
      }
      this.updateCamera(dt);
      if (this.goalResetTimer <= 0) {
        const concedingTeam = this.lastTouchTeam === 'home' ? 'away' : 'home';
        this.resetKickoff(concedingTeam);
      }
      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.08) {
        this.hudEmitTimer = 0;
        this.emitHudSnapshot();
      }
      return;
    }

    // Match Clock progression -> Halftime pause at 45:00 & Fulltime at 90:00
    this.matchElapsedSec += dt;
    const totalSec = this.career.matchDurationSec;
    if (this.half === 1 && this.matchElapsedSec >= totalSec * 0.5) {
      this.matchElapsedSec = totalSec * 0.5;
      stadiumAudio.playWhistle('halftime');
      this.setCommentary('صافرة نهاية الشوط الأول! استراحة وتكتيك ما بين الشوطين.', 'high', true);
      this.setPhase('halftime');
      const snap = this.buildHudSnapshot();
      this.onHudUpdate(snap);
      this.onHalftime(snap);
      return;
    } else if (this.matchElapsedSec >= totalSec) {
      this.matchElapsedSec = totalSec;
      stadiumAudio.playWhistle('fulltime');
      this.setCommentary('صافرة النهاية! تنتهي المواجهة المثيرة الآن!', 'high', true);
      this.setPhase('gameover');
      const snap = this.buildHudSnapshot();
      this.onHudUpdate(snap);
      this.onMatchFinish(snap);
      return;
    }

    if (this.shotCharging) {
      this.shotChargeTime = Math.min(1, this.shotChargeTime + dt);
    }
    if (this.pickupLockTimer > 0) {
      this.pickupLockTimer -= dt;
    }
    if (this.kickerLockTimer > 0) {
      this.kickerLockTimer -= dt;
      if (this.kickerLockTimer <= 0) this.kickerLockId = null;
    }
    if (this.incomingPassTimer > 0) {
      this.incomingPassTimer -= dt;
      if (this.incomingPassTimer <= 0) {
        this.incomingPassTargetId = null;
        this.incomingPassPoint = null;
      }
    }
    if (this.queuedAction) {
      this.queuedAction.ttl -= dt;
      if (this.queuedAction.ttl <= 0) {
        this.queuedAction = null;
      }
    }

    this.camera.updateMatrixWorld();
    this.updatePlayerLOD();

    // Fixed-timestep simulation loop for deterministic locomotion, inertia, and ball-foot coupling
    this.simAccumulator = Math.min(this.simAccumulator + dt, this.FIXED_DT * 4);
    while (this.simAccumulator >= this.FIXED_DT) {
      this.updatePlayers(this.FIXED_DT);
      this.updateOfficials(this.FIXED_DT, false);
      this.updateBallPhysics(this.FIXED_DT, false);
      this.simAccumulator -= this.FIXED_DT;
      this.simTickCount += 1;

      // Possession & Attack-Thirds zone tally
      const owner = this.players.find((p) => p.id === this.ballOwnerId);
      const zoneIdx = this.ballPos.x < -17.5 ? 0 : this.ballPos.x <= 17.5 ? 1 : 2;
      if (owner?.team === 'home') {
        this.stats.homePossessionTicks += 1;
        this.stats.homeZoneTicks[zoneIdx] += 1;
      } else if (owner?.team === 'away') {
        this.stats.awayPossessionTicks += 1;
        // Mirror zones for away team (x > 17.5 is away defensive third [0])
        this.stats.awayZoneTicks[2 - zoneIdx] += 1;
      }
    }

    this.updateCamera(dt);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.085) {
      this.hudEmitTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private updateCrowdAnimation(dt: number) {
    if (!this.crowdSlots.length) return;
    this.crowdAnimTimer += dt;
    const minInterval = this.isSoftwareGl ? 0.14 : 0.045;
    if (this.crowdAnimTimer < minInterval) return;
    this.crowdAnimTimer = 0;

    const nowSec = performance.now() * 0.001;
    const amp = 0.04 + this.crowdExcitement * 0.42;
    let scarfIdx = 0;

    for (let i = 0; i < this.crowdSlots.length; i++) {
      const slot = this.crowdSlots[i];
      const bounce = Math.max(0, Math.sin(nowSec * (4.2 + this.crowdExcitement * 4.5) + slot.phase)) * amp;
      const y = slot.y + bounce;
      _dummy.position.set(slot.x, y, slot.z);
      _dummy.scale.setScalar(slot.sc);
      _dummy.rotation.set(0, slot.rotY, 0);
      _dummy.updateMatrix();
      this.crowdBodyMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(slot.x, y + 0.50 * slot.sc, slot.z);
      _dummy.updateMatrix();
      this.crowdHeadMesh.setMatrixAt(i, _dummy.matrix);

      if (slot.hasScarf && scarfIdx < this.crowdScarfMesh.count) {
        const wave = Math.sin(nowSec * 6.5 + slot.phase) * (0.12 + this.crowdExcitement * 0.32);
        _dummy.position.set(slot.x + 0.22 * slot.sc, y + (0.44 + wave * 0.25) * slot.sc, slot.z);
        _dummy.rotation.set(0, slot.rotY, wave);
        _dummy.updateMatrix();
        this.crowdScarfMesh.setMatrixAt(scarfIdx, _dummy.matrix);
        scarfIdx++;
      }
    }
    this.crowdBodyMesh.instanceMatrix.needsUpdate = true;
    this.crowdHeadMesh.instanceMatrix.needsUpdate = true;
    this.crowdScarfMesh.instanceMatrix.needsUpdate = true;
  }

  private updateOfficials(dt: number, warmupOnly: boolean) {
    if (!this.officials.length) return;

    // Find 2nd-last defender X lines for North & South assistant referees
    const awaySorted = this.players
      .filter((p) => p.team === 'away')
      .map((p) => p.x)
      .sort((a, b) => b - a);
    const homeSorted = this.players
      .filter((p) => p.team === 'home')
      .map((p) => p.x)
      .sort((a, b) => a - b);
    const offsideLineRight = awaySorted[1] ?? 32;
    const offsideLineLeft = homeSorted[1] ?? -32;

    for (const off of this.officials) {
      const moved = computeOfficialMovementTarget({
        id: off.id,
        role: off.role,
        x: off.x,
        z: off.z,
        vx: off.vx,
        vz: off.vz,
        facing: off.facing,
        ballPos: { x: this.ballPos.x, z: this.ballPos.z },
        ballVel: { x: this.ballVel.x, z: this.ballVel.z },
        offsideLineRight,
        offsideLineLeft,
        warmupOnly,
        titleAngle: this.titleAngle,
        dt,
      });

      off.x = moved.x;
      off.z = moved.z;
      off.vx = moved.vx;
      off.vz = moved.vz;
      off.facing = moved.facing;

      off.rig.root.position.set(off.x, 0, off.z);
      off.rig.root.rotation.y = off.facing;
      animatePlayerRig(off.rig, moved.speed, dt, false, false, {
        moveMode: moved.moveMode,
        strafeSpeed: moved.strafeSpeed,
        facing: off.facing,
        simTick: this.simTickCount,
      });
    }
  }

  private updatePlayerLOD() {
    if (!this.players.length) return;
    const viewportHeightPx = Math.max(1, this.renderer.domElement.clientHeight || this.container.clientHeight || 900);
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    this.lodEntriesScratch.length = 0;

    for (const p of this.players) {
      _v3A.set(p.x, 1.0, p.z);
      const distM = this.camera.position.distanceTo(_v3A);
      _v3B.copy(_v3A).project(this.camera);
      const margin = DEFAULT_PLAYER_LOD_TUNING.screenMarginNdc;
      const onScreen =
        _v3B.z >= -1 &&
        _v3B.z <= 1 &&
        Math.abs(_v3B.x) <= 1 + margin &&
        Math.abs(_v3B.y) <= 1 + margin;
      const screenPx = projectedHeightPx(
        DEFAULT_PLAYER_LOD_TUNING.referenceHeightM,
        distM,
        viewportHeightPx,
        vFovRad,
      );
      const detail = playerDetailForScreenHeight(screenPx);
      const isPriority =
        p.id === this.controlledPlayerId ||
        p.id === this.ballOwnerId ||
        p.role === 'GK' ||
        this.pendingStrikes.has(p.id) ||
        p.rig.diveTimer > 0 ||
        p.rig.slideTimer > 0;
      p.rig.lodStride = isPriority ? 1 : animationStrideFor(detail, onScreen);

      this.lodEntriesScratch.push({
        id: p.id,
        distanceM: distM,
        screenHeightPx: screenPx,
        onScreen,
      });
    }

    if (!this.isSoftwareGl) {
      const shadowIds = selectShadowCasterIds(this.lodEntriesScratch);
      for (const p of this.players) {
        const wantShadow =
          shadowIds.has(p.id) ||
          p.id === this.controlledPlayerId ||
          p.id === this.ballOwnerId;
        if (p.rig.character) {
          p.rig.character.wrapper.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              obj.castShadow = wantShadow;
            }
          });
        }
      }
    }
  }

  private simulateAIOnlyWarmup(dt: number) {
    for (const p of this.players) {
      const targetX = p.homeX + Math.sin(this.titleAngle * 2 + p.homeZ) * 4;
      const targetZ = p.homeZ + Math.cos(this.titleAngle * 2 + p.homeX) * 3;
      const dx = targetX - p.x;
      const dz = targetZ - p.z;
      p.vx = dx * 1.3;
      p.vz = dz * 1.3;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      const speed = Math.hypot(p.vx, p.vz);
      if (speed > 0.2) {
        p.facing = Math.atan2(p.vx, p.vz);
      }
      p.rig.root.position.set(p.x, 0, p.z);
      p.rig.root.rotation.y = p.facing;
      animatePlayerRig(p.rig, speed, dt, false, p.role === 'GK', {
        simTick: this.simTickCount,
        facing: p.facing,
      });
    }
  }

  private updatePlayers(dt: number) {
    const moveInput = this.getCombinedMoveInput();
    const owner = this.players.find((p) => p.id === this.ballOwnerId) ?? null;

    // Auto-switch to nearest home defender if opponent has ball and controlled player is far
    if (owner && owner.team === 'away') {
      const ctrl = this.getControlledPlayer();
      if (ctrl) {
        const ctrlDist = Math.hypot(ctrl.x - this.ballPos.x, ctrl.z - this.ballPos.z);
        if (ctrlDist > 16) {
          const homePlayers = this.players.filter((p) => p.team === 'home');
          const closer = findBestSwitchPlayer(homePlayers, { x: this.ballPos.x, z: this.ballPos.z }, ctrl.id);
          if (closer && Math.hypot(closer.x - this.ballPos.x, closer.z - this.ballPos.z) < ctrlDist - 5) {
            this.controlledPlayerId = closer.id;
            this.updateControlRings();
          }
        }
      }
    }

    const weather = this.career.customization.weather;

    // Choose 1 active AI chaser per team when ball is loose or held by opponent
    let homeChaserId = '';
    let awayChaserId = '';
    let minH = Infinity;
    let minA = Infinity;
    for (const p of this.players) {
      if (p.role === 'GK' || p.redCard) continue;
      const d = Math.hypot(p.x - this.ballPos.x, p.z - this.ballPos.z);
      if (p.team === 'home' && p.id !== this.controlledPlayerId && d < minH) {
        minH = d;
        homeChaserId = p.id;
      }
      if (p.team === 'away' && d < minA) {
        minA = d;
        awayChaserId = p.id;
      }
    }

    // Compute open passing triangle support spots once per tick when an outfield player carries the ball
    if (owner && owner.role !== 'GK') {
      this.supportSpotsOwnerId = owner.id;
      const activePlayers = this.players.filter((pl) => !pl.redCard);
      const mates = activePlayers.filter((pl) => pl.team === owner.team);
      const opps = activePlayers.filter((pl) => pl.team !== owner.team);
      this.cachedSupportSpots = evaluateSupportSpots({
        carrier: owner,
        teammates: mates,
        opponents: opps,
        attackingRight: owner.team === 'home',
        mentality: owner.team === 'home' ? this.career.tacticalMentality : 'balanced',
      });
    } else {
      this.supportSpotsOwnerId = null;
      this.cachedSupportSpots = [];
    }

    for (const p of this.players) {
      if (p.redCard) {
        animatePlayerRig(p.rig, 0, dt, false, false, { simTick: this.simTickCount, enableIK: false });
        continue;
      }
      if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
      if (p.gkRushTimer > 0) p.gkRushTimer -= dt;
      if (p.overlapRunTimer > 0) p.overlapRunTimer -= dt;

      // Advance foot-contact coupled strike windups & execute impulse at exact contact tick
      const strike = this.pendingStrikes.get(p.id);
      if (strike) {
        strike.timer -= dt;
        const progress = Math.max(0, Math.min(1, 1 - strike.timer / Math.max(0.01, strike.duration)));
        p.rig.strikeBallWorldPos = this.ballPos;
        p.rig.strikeWeight = 0.4 + progress * 0.6;
        p.rig.strikeUseLeftFoot = strike.useLeftFoot;
        if (strike.timer <= 0) {
          this.kickBall(
            p,
            strike.vx,
            strike.vy,
            strike.vz,
            strike.power01,
            strike.animStyle,
            strike.curl,
            true,
            strike.switchToPlayerId,
          );
        }
      } else if (p.rig.strikeWeight > 0) {
        p.rig.strikeWeight = Math.max(0, p.rig.strikeWeight - dt * 6.5);
        if (p.rig.strikeWeight <= 0.01) {
          p.rig.strikeWeight = 0;
          p.rig.strikeBallWorldPos = null;
        }
      }

      if (p.standTackleWindow > 0) {
        p.standTackleWindow -= dt;
      }

      let leanForward = 0;
      let bankSide = 0;
      const hasBall = this.ballOwnerId === p.id;
      const teamHasBall = owner?.team === p.team;

      if (p.stunTimer > 0) {
        p.stunTimer -= dt;
        p.vx *= 0.85;
        p.vz *= 0.85;
        p.isSprinting = false;
      } else if (this.pendingStrikes.has(p.id)) {
        // Keep striker planted/flowing during short windup instead of letting AI hijack facing
        p.vx *= 0.92;
        p.vz *= 0.92;
        p.isSprinting = false;
      } else if (p.rig.slideTimer > 0) {
        // Momentum decay + continuous multi-frame evaluation during turf slide
        p.vx *= 0.945;
        p.vz *= 0.945;
        p.isSprinting = false;
        if (!p.rig.slideEvaluated && p.rig.slideTimer > 0.06) {
          const hit = this.handleSlideTackleOutcome(p);
          if (hit) p.rig.slideEvaluated = true;
        }
      } else if (p.rig.diveTimer > 0) {
        // Keep lateral dive momentum along goalmouth during save leap
        p.vx *= 0.9;
        p.vz *= 0.955;
        p.isSprinting = false;
      } else if (p.id === this.controlledPlayerId && this.phase === 'playing') {
        const prevVx = p.vx;
        const prevVz = p.vz;
        const kin = stepLocomotionKinematics({
          vx: p.vx,
          vz: p.vz,
          inputX: moveInput.x,
          inputZ: moveInput.z,
          sprint: moveInput.sprint,
          stamina: p.stamina,
          hasBall,
          stats: p.data.stats,
          weather,
          dt,
        });
        p.vx = kin.vx;
        p.vz = kin.vz;
        p.isSprinting = kin.isSprinting;
        leanForward = kin.leanForward;
        bankSide = kin.bankSide;

        const trigger = detectLocomotionTurnOrBrake({
          prevVx,
          prevVz,
          nextVx: p.vx,
          nextVz: p.vz,
          facing: p.facing,
          inputX: moveInput.x,
          inputZ: moveInput.z,
          isBraking: kin.isBraking,
        });
        if (trigger === 'brake' && p.rig.brakeTimer <= 0) {
          p.rig.brakeTimer = 0.28;
        } else if (trigger !== 'none' && trigger !== 'brake' && p.rig.turnTimer <= 0) {
          if (hasBall && moveInput.sprint && p.data.stats.dribbling >= 84 && trigger === 'turn_180') {
            p.rig.spinTimer = 0.42;
          } else {
            p.rig.turnState = trigger;
            p.rig.turnTimer = trigger === 'turn_180' ? 0.34 : 0.26;
          }
        }

        if (kin.isSprinting && Math.hypot(moveInput.x, moveInput.z) > 0.1) {
          p.stamina = Math.max(0, p.stamina - dt * 15.5);
        } else {
          p.stamina = Math.min(100, p.stamina + dt * 9.5);
        }
      } else if (p.role === 'GK') {
        if (
          p.team === 'home' &&
          (this.virtualButtonsHeld.has('triangle') ||
            this.keysHeld.has('KeyI') ||
            this.keysHeld.has('KeyQ')) &&
          this.ballOwnerId !== p.id
        ) {
          p.gkRushTimer = 0.25;
        }
        this.updateGoalkeeperAI(p, owner, dt);
        p.isSprinting = p.gkRushTimer > 0;
      } else {
        const aiKin = this.updateOutfieldAI(
          p,
          owner,
          p.id === homeChaserId || p.id === awayChaserId,
          dt,
        );
        leanForward = aiKin.leanForward;
        bankSide = aiKin.bankSide;
      }

      const prevX = p.x;
      const prevZ = p.z;
      p.x = THREE.MathUtils.clamp(p.x + p.vx * dt, -PITCH_HALF_LENGTH - 1.5, PITCH_HALF_LENGTH + 1.5);
      p.z = THREE.MathUtils.clamp(p.z + p.vz * dt, -PITCH_HALF_WIDTH - 1.5, PITCH_HALF_WIDTH + 1.5);

      const moved = Math.hypot(p.x - prevX, p.z - prevZ);
      if (moved > 0.001) {
        p.distanceMeters += moved;
      }
      p.heatmapSampleTimer += dt;
      if (p.heatmapSampleTimer >= 0.25) {
        p.heatmapSampleTimer = 0;
        recordHeatmapSample(p.heatmap, p.x, p.z);
      }

      const speed = Math.hypot(p.vx, p.vz);
      const dirRes =
        p.rig.slideTimer > 0 || p.rig.diveTimer > 0
          ? {
              facing: p.facing,
              moveMode: 'forward' as const,
              forwardSpeed: speed,
              strafeSpeed: 0,
            }
          : resolveMovementFacingAndTurn({
              currentFacing: p.facing,
              vx: p.vx,
              vz: p.vz,
              playerX: p.x,
              playerZ: p.z,
              ballX: this.ballPos.x,
              ballZ: this.ballPos.z,
              hasBall,
              teamHasBall,
              isGk: p.role === 'GK',
              isUserControlled: p.id === this.controlledPlayerId,
              dribblingStat: p.data.stats.dribbling,
              dt,
            });
      p.facing = dirRes.facing;

      p.rig.root.position.set(p.x, 0, p.z);
      p.rig.root.rotation.y = p.facing;
      animatePlayerRig(p.rig, speed, dt, hasBall, p.role === 'GK', {
        leanForward,
        bankSide,
        moveMode: dirRes.moveMode,
        strafeSpeed: dirRes.strafeSpeed,
        facing: p.facing,
        simTick: this.simTickCount,
      });

      // Standing tackle active lunge hit window across multiple ticks
      if (p.standTackleWindow > 0 && !p.standTackleEvaluated && p.stunTimer <= 0) {
        const distTackle = Math.hypot(p.x - this.ballPos.x, p.z - this.ballPos.z);
        if (distTackle < 2.25 && this.ballPos.y < 1.35) {
          p.standTackleEvaluated = true;
          this.winBall(p);
          p.tackles += 1;
          if (p.team === 'home') this.stats.homeTackles += 1;
          else this.stats.awayTackles += 1;
          stadiumAudio.playKick(0.35);
          this.spawnParticles(this.ballPos.x, 0.14, this.ballPos.z, 5, 0x4ade80, 3.0);
        }
      }

      // Ball pickup, GK dive save, aerial header/trap, pass interception, and tackle checks
      const lockedByOwnKick = p.id === this.kickerLockId && this.kickerLockTimer > 0;
      if (this.pickupLockTimer <= 0 && p.stunTimer <= 0 && !lockedByOwnKick) {
        const distToBall = Math.hypot(p.x - this.ballPos.x, p.z - this.ballPos.z);

        // Proactive goalkeeper shot save solver with height-matched saves & rebound vectors
        if (p.role === 'GK' && !this.ballOwnerId && Math.hypot(this.ballVel.x, this.ballVel.z) > 7.5) {
          const goalLineX = p.team === 'home' ? -PITCH_HALF_LENGTH : PITCH_HALF_LENGTH;
          const saveRes = solveGoalkeeperSaveAttempt({
            gkPos: { x: p.x, z: p.z },
            gkOvr: p.ovr,
            ballPos: { x: this.ballPos.x, y: this.ballPos.y, z: this.ballPos.z },
            ballVel: { x: this.ballVel.x, y: this.ballVel.y, z: this.ballVel.z },
            goalLineX,
          });
          if (saveRes.action !== 'none') {
            if (p.rig.diveTimer <= 0 && distToBall < 7.2) {
              const gapZ = saveRes.interceptZ - p.z;
              p.rig.diveTimer = saveRes.saveZone === 'foot_block' ? 0.56 : 0.88;
              p.rig.diveDir = saveRes.diveDir;
              p.vz = Math.abs(gapZ) > 0.25 ? Math.sign(gapZ) * Math.min(7.2, Math.max(3.5, Math.abs(gapZ) * 4.5)) : saveRes.diveDir * 3.8;
              p.vx = 0;
            }
            if (distToBall < 2.85) {
              p.saves += 1;
              this.crowdExcitement = Math.max(this.crowdExcitement, 0.82);
              stadiumAudio.playCrowdReaction('save');
              if (saveRes.action === 'catch') {
                this.winBall(p);
                p.tackleCooldown = 0.65;
                this.setCommentary(`تصدي أسطوري والتقاط رائع من الحارس ${p.data.nameAr}!`, 'high', true);
              } else {
                this.ballVel.set(saveRes.reboundVel.vx, saveRes.reboundVel.vy, saveRes.reboundVel.vz);
                this.pickupLockTimer = 0.32;
                p.stunTimer = 0.34;
                this.lastTouchTeam = p.team;
                stadiumAudio.playKick(0.55);
                this.spawnParticles(this.ballPos.x, this.ballPos.y, this.ballPos.z, 10, 0x38bdf8, 4.8);
                this.setCommentary(
                  saveRes.saveZone === 'foot_block'
                    ? `تصدٍّ حاسم بالقدم من الحارس ${p.data.nameAr}!`
                    : `إبعاد بارع بأطراف الأصابع من الحارس ${p.data.nameAr}!`,
                  'high',
                  true,
                );
              }
              continue;
            }
          }
        }

        // Active mid-flight pass interception when defender steps into the lane
        if (
          !this.ballOwnerId &&
          p.role !== 'GK' &&
          this.lastPassTeam &&
          this.lastPassTeam !== p.team &&
          p.tackleCooldown <= 0
        ) {
          const canCut = checkPassInterception({
            interceptorPos: { x: p.x, z: p.z },
            interceptorVel: { x: p.vx, z: p.vz },
            ballPos: { x: this.ballPos.x, y: this.ballPos.y, z: this.ballPos.z },
            ballVel: { x: this.ballVel.x, y: this.ballVel.y, z: this.ballVel.z },
            reachMeters: p.id === this.controlledPlayerId ? 1.45 : 1.15,
          });
          if (canCut) {
            p.tackles += 1;
            p.tackleCooldown = 0.6;
            if (p.team === 'home') this.stats.homeTackles += 1;
            else this.stats.awayTackles += 1;
            this.ballVel.multiplyScalar(0.2);
            this.ballPos.y = this.ballRadius;
            this.winBall(p);
            stadiumAudio.playKick(0.3);
            continue;
          }
        }

        // Aerial header / volley / chest control when crossed ball arrives in head zone
        if (!this.ballOwnerId && p.role !== 'GK' && distToBall < 1.38 && this.ballPos.y >= 1.15 && this.ballPos.y <= 2.45) {
          const attackSign = p.team === 'home' ? 1 : -1;
          if (p.role === 'FWD' || (p.team === 'home' && p.x > 25) || (p.team === 'away' && p.x < -25)) {
            const targetGoalX = p.team === 'home' ? PITCH_HALF_LENGTH : -PITCH_HALF_LENGTH;
            const headVel = computeShotVelocity({ x: p.x, z: p.z }, { x: attackSign, z: (Math.random() - 0.5) * 0.45 }, targetGoalX, 0.72, false);
            p.rig.headerTimer = 0.48;
            this.kickBall(p, headVel.vx * 0.88, 1.35, headVel.vz * 0.88, 0.72, 'standard', 0, true);
            p.shots += 1;
            if (p.team === 'home') this.stats.homeShots += 1;
            else this.stats.awayShots += 1;
            this.setCommentary(`ضربة رأسية مذهلة من ${p.data.nameAr}!`, 'high');
          } else {
            this.ballVel.multiplyScalar(0.25);
            this.ballPos.y = this.ballRadius;
            this.winBall(p);
          }
          continue;
        }

        const reach = p.role === 'GK' ? 1.65 : 1.16;
        if (distToBall < reach && this.ballPos.y < (p.role === 'GK' ? 2.15 : 1.25)) {
          if (!this.ballOwnerId) {
            if (p.role === 'GK' && Math.hypot(this.ballVel.x, this.ballVel.z) > 9.5) {
              p.rig.diveTimer = 0.85;
              p.rig.diveDir = this.ballVel.z >= 0 ? 1 : -1;
              p.saves += 1;
              this.crowdExcitement = Math.max(this.crowdExcitement, 0.75);
              stadiumAudio.playCrowdReaction('save');
              this.setCommentary(`تصدي رائع من الحارس ${p.data.nameAr}!`, 'high');
            }
            this.winBall(p);
            if (p.role === 'GK') p.tackleCooldown = 0.65;
          } else if (this.ballOwnerId !== p.id) {
            const currentOwner = this.players.find((o) => o.id === this.ballOwnerId);
            if (currentOwner && currentOwner.team !== p.team && p.tackleCooldown <= 0) {
              const userCloseSteal = p.id === this.controlledPlayerId && distToBall < 0.96;
              const tackleRate = userCloseSteal
                ? 0.24
                : p.team === 'away'
                  ? this.career.difficulty === 'hard'
                    ? 0.13
                    : 0.048
                  : 0.085;
              if ((p.id !== this.controlledPlayerId || userCloseSteal) && Math.random() < tackleRate) {
                p.tackleCooldown = userCloseSteal ? 0.65 : this.career.difficulty === 'hard' ? 0.85 : 1.3;
                this.winBall(p);
                p.tackles += 1;
                if (p.team === 'away') this.stats.awayTackles += 1;
                else this.stats.homeTackles += 1;
              }
            }
          }
        }
      }
    }

    // Physical-weighted solid player-to-player collision separation & shoulder jostle
    const minSep = 0.72;
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i];
      if (a.redCard) continue;
      for (let j = i + 1; j < this.players.length; j++) {
        const b = this.players[j];
        if (b.redCard) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.001 && dist < minSep) {
          const totalGap = minSep - dist;
          const aPhys = a.data.stats.physical;
          const bPhys = b.data.stats.physical;
          const physSum = Math.max(1, aPhys + bPhys);
          const aShare = 0.35 + (bPhys / physSum) * 0.3;
          const bShare = 1 - aShare;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x -= nx * totalGap * aShare;
          a.z -= nz * totalGap * aShare;
          b.x += nx * totalGap * bShare;
          b.z += nz * totalGap * bShare;
          a.rig.root.position.set(a.x, 0, a.z);
          b.rig.root.position.set(b.x, 0, b.z);
        }
      }
    }
  }

  private updateGoalkeeperAI(gk: SimPlayer, owner: SimPlayer | null, dt: number) {
    if (this.ballOwnerId === gk.id) {
      gk.vx = 0;
      gk.vz = 0;
      gk.tackleCooldown -= dt;
      if (gk.tackleCooldown <= 0) {
        const teammates = this.players
          .filter((m) => m.team === gk.team && m.role !== 'GK' && !m.redCard)
          .sort((a, b) => Math.hypot(a.x - gk.x, a.z - gk.z) - Math.hypot(b.x - gk.x, b.z - gk.z));
        const target = teammates[Math.floor(Math.random() * Math.min(3, teammates.length))];
        if (target) {
          const dx = target.x - gk.x;
          const dz = target.z - gk.z;
          const d = Math.hypot(dx, dz) || 1;
          const isThrow = d < 24;
          const sp = isThrow ? THREE.MathUtils.clamp(d * 1.12, 13, 21) : THREE.MathUtils.clamp(d * 0.95, 19, 28);
          this.lastPasserId = gk.id;
          this.lastPassTeam = gk.team;
          this.pendingOffside = null;
          this.kickBall(gk, (dx / d) * sp, isThrow ? 2.1 : 6.2, (dz / d) * sp, isThrow ? 0.5 : 0.78);
          if (isThrow) {
            gk.rig.gkThrowTimer = 0.75;
            gk.rig.kickTimer = 0;
          } else {
            gk.rig.kickTimer = 0.65;
          }
          if (gk.team === 'home' && target.role !== 'GK') {
            this.controlledPlayerId = target.id;
            this.updateControlRings();
          }
        }
      }
      return;
    }

    const rushActive = gk.gkRushTimer > 0;
    const posTarget = computeGoalkeeperPositionTarget({
      team: gk.team,
      ballPos: { x: this.ballPos.x, z: this.ballPos.z },
      ownerTeam: owner ? owner.team : null,
      rushActive,
    });
    const maxSpeed = rushActive
      ? 8.4
      : gk.team === 'away'
        ? this.career.difficulty === 'hard'
          ? 6.4
          : 4.5
        : 6.2;

    const dx = posTarget.x - gk.x;
    const dz = posTarget.z - gk.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.15) {
      const desiredSp = Math.min(maxSpeed, dist * 4.2);
      gk.vx = THREE.MathUtils.damp(gk.vx, (dx / dist) * desiredSp, 11, dt);
      gk.vz = THREE.MathUtils.damp(gk.vz, (dz / dist) * desiredSp, 11, dt);
      gk.rig.gkDirectTimer = 0;
    } else {
      gk.vx = THREE.MathUtils.damp(gk.vx, 0, 12, dt);
      gk.vz = THREE.MathUtils.damp(gk.vz, 0, 12, dt);
      if (Math.abs(this.ballPos.x) < 16 && gk.rig.gkDirectTimer <= 0 && Math.random() < dt * 0.35) {
        gk.rig.gkDirectTimer = 1.65;
      }
    }
  }

  private updateOutfieldAI(
    p: SimPlayer,
    owner: SimPlayer | null,
    isChaser: boolean,
    dt: number,
  ): { leanForward: number; bankSide: number } {
    const attackSign = p.team === 'home' ? 1 : -1;
    const isHard = this.career.difficulty === 'hard';
    const diffPaceMul = p.team === 'away' ? (isHard ? 1.1 : 0.82) : 1.0;
    const weather = this.career.customization.weather;
    const aiStats = {
      pace: Math.round(THREE.MathUtils.clamp(p.data.stats.pace * diffPaceMul, 62, 99)),
      dribbling: p.data.stats.dribbling,
      physical: p.data.stats.physical,
    };

    // If this AI player has the ball
    if (owner?.id === p.id) {
      const targetGoalX = p.team === 'home' ? PITCH_HALF_LENGTH : -PITCH_HALF_LENGTH;
      const distToGoal = Math.hypot(targetGoalX - p.x, 0 - p.z);
      const shootChance = p.team === 'away' ? (isHard ? 2.1 : 0.95) : 1.45;

      // Shoot if in good range!
      if (distToGoal < 26 && Math.random() < dt * shootChance) {
        const scatter = p.team === 'away' && !isHard ? 1.35 : 0.72;
        const vel = computeShotVelocity(
          { x: p.x, z: p.z },
          { x: attackSign, z: (Math.random() - 0.5) * scatter },
          targetGoalX,
          (isHard ? 0.74 : 0.52) + Math.random() * 0.25,
          false,
        );
        this.lastPasserId = null;
        this.lastPassTeam = null;
        this.pendingOffside = null;
        this.kickBall(p, vel.vx, vel.vy, vel.vz, 0.78);
        p.shots += 1;
        if (p.team === 'away') {
          this.stats.awayShots += 1;
          if (Math.abs(vel.vz) < 7) this.stats.awayShotsOnTarget += 1;
        } else {
          this.stats.homeShots += 1;
          if (Math.abs(vel.vz) < 7) this.stats.homeShotsOnTarget += 1;
        }
        this.crowdExcitement = Math.max(this.crowdExcitement, 0.6);
        this.setCommentary(`فرصة خطيرة! تسديدة من ${p.data.nameAr}`, 'high');
        return { leanForward: 0, bankSide: 0 };
      }

      // Pass if pressured by opponent
      const nearestOpp = this.players.find(
        (o) =>
          o.team !== p.team &&
          Math.hypot(o.x - p.x, o.z - p.z) < (isHard ? 5.8 : 4.2),
      );
      if (nearestOpp && Math.random() < dt * (isHard ? 2.8 : 1.8)) {
        const mates = this.players.filter((m) => m.team === p.team && !m.redCard);
        const opponents = this.players.filter((o) => o.team !== p.team && !o.redCard);
        const found = findBestPassTarget(p, mates, { x: attackSign, z: 0 }, false, opponents);
        if (found) {
          this.pendingOffside = detectOffside(
            p,
            found.target,
            opponents,
            p.team === 'home',
          )
            ? {
                team: p.team,
                targetId: found.target.id,
                spotX: found.target.x,
                spotZ: found.target.z,
              }
            : null;
          const dx = found.leadPoint.x - p.x;
          const dz = found.leadPoint.z - p.z;
          const d = Math.hypot(dx, dz) || 1;
          const sp = THREE.MathUtils.clamp(d * 1.15, 12, 24);
          this.lastPasserId = p.id;
          this.lastPassTeam = p.team;
          this.kickBall(p, (dx / d) * sp, 0.6, (dz / d) * sp, 0.5);
          p.passesAttempted += 1;
          if (p.team === 'away') this.stats.awayPasses += 1;
          else this.stats.homePasses += 1;
          return { leanForward: 0, bankSide: 0 };
        }
      }

      // Dribble toward opponent goal using real locomotion kinematics
      const dx = targetGoalX - p.x;
      const dz = p.homeZ * 0.3 - p.z;
      const d = Math.hypot(dx, dz) || 1;
      const kin = stepLocomotionKinematics({
        vx: p.vx,
        vz: p.vz,
        inputX: (dx / d) * 0.88,
        inputZ: (dz / d) * 0.88,
        sprint: distToGoal > 28 && !nearestOpp,
        stamina: p.stamina,
        hasBall: true,
        stats: aiStats,
        weather,
        dt,
      });
      p.vx = kin.vx;
      p.vz = kin.vz;
      p.isSprinting = kin.isSprinting;
      return { leanForward: kin.leanForward, bankSide: kin.bankSide };
    }

    // Tactical off-ball movement, incoming pass sprint-onto-space, SupportSpot triangles, or overlap run
    const aiTeamHasBall = owner ? owner.team === p.team : this.lastTouchTeam === p.team;
    const isIncomingTarget =
      !owner && this.incomingPassTargetId === p.id && this.incomingPassPoint && this.incomingPassTimer > 0;
    let offBall = isIncomingTarget
      ? this.incomingPassPoint!
      : p.overlapRunTimer > 0 && aiTeamHasBall
        ? {
            x: THREE.MathUtils.clamp(p.x + attackSign * 14, -47, 47),
            z: p.z,
          }
        : computeOffBallRunTarget({
            player: p,
            homeSlot: { x: p.homeX, z: p.homeZ },
            ballPos: { x: this.ballPos.x, z: this.ballPos.z },
            owner,
            allPlayers: this.players.filter((pl) => !pl.redCard),
            mentality: p.team === 'home' ? this.career.tacticalMentality : 'balanced',
            isChaser,
          });

    // Blend best open passing triangle from SupportSpotCalculator for supporting midfielders
    if (
      !isIncomingTarget &&
      aiTeamHasBall &&
      owner &&
      owner.id !== p.id &&
      this.supportSpotsOwnerId === owner.id &&
      this.cachedSupportSpots.length > 0 &&
      p.role === 'MID' &&
      p.overlapRunTimer <= 0 &&
      Math.abs(this.ballPos.x) < 28
    ) {
      const spotIdx = p.homeZ >= 0 ? 0 : Math.min(1, this.cachedSupportSpots.length - 1);
      const spot = this.cachedSupportSpots[spotIdx];
      if (spot && Math.hypot(spot.x - p.x, spot.z - p.z) < 24) {
        offBall = { x: spot.x * 0.65 + offBall.x * 0.35, z: spot.z * 0.65 + offBall.z * 0.35 };
      }
    }

    const dx = offBall.x - p.x;
    const dz = offBall.z - p.z;
    const d = Math.hypot(dx, dz);
    let inX = 0;
    let inZ = 0;
    let wantSprint = false;
    if (d >= 0.45) {
      const mag =
        isIncomingTarget || isChaser || p.overlapRunTimer > 0
          ? 0.98
          : THREE.MathUtils.clamp(d / 4.2, 0.28, 0.86);
      inX = (dx / d) * mag;
      inZ = (dz / d) * mag;
      wantSprint =
        Boolean(isIncomingTarget && d > 1.6) || (isChaser && d > 6.5) || p.overlapRunTimer > 0;
    }

    const kin = stepLocomotionKinematics({
      vx: p.vx,
      vz: p.vz,
      inputX: inX,
      inputZ: inZ,
      sprint: wantSprint,
      stamina: p.stamina,
      hasBall: false,
      stats: aiStats,
      weather,
      dt,
    });
    p.vx = kin.vx;
    p.vz = kin.vz;
    p.isSprinting = kin.isSprinting;
    return { leanForward: kin.leanForward, bankSide: kin.bankSide };
  }

  private updateBallPhysics(dt: number, warmupOnly: boolean) {
    const owner = this.players.find((p) => p.id === this.ballOwnerId);
    if (owner) {
      // Ball dribbled cleanly at owner's feet synchronized to gaitPhase & sprint vs close control
      const dribble = computeDribbleBallState({
        playerX: owner.x,
        playerZ: owner.z,
        vx: owner.vx,
        vz: owner.vz,
        facing: owner.facing,
        gaitPhase: owner.rig.gaitPhase,
        isSprinting: owner.isSprinting,
        dribblingStat: owner.data.stats.dribbling,
      });
      this.ballPos.set(dribble.ballX, this.ballRadius, dribble.ballZ);
      this.ballVel.set(owner.vx, 0, owner.vz);
      const speedSpin = 1 + dribble.knockImpulse * 0.25;
      this.ballMesh.rotation.x += ((owner.vz * speedSpin) * dt) / this.ballRadius;
      this.ballMesh.rotation.z -= ((owner.vx * speedSpin) * dt) / this.ballRadius;
    } else {
      // Sub-stepped free ball physics: Magnus swerve, weather turf decay, & goalpost/crossbar reflections
      const ballStep = stepBallPhysicsSubstepped({
        x: this.ballPos.x,
        y: this.ballPos.y,
        z: this.ballPos.z,
        vx: this.ballVel.x,
        vy: this.ballVel.y,
        vz: this.ballVel.z,
        curl: this.ballCurl,
        ballRadius: this.ballRadius,
        weather: this.career.customization.weather,
        dt,
      });
      this.ballPos.set(ballStep.x, ballStep.y, ballStep.z);
      this.ballVel.set(ballStep.vx, ballStep.vy, ballStep.vz);
      this.ballCurl = ballStep.curl;
      this.lastBallSubsteps = ballStep.substeps;

      if (ballStep.hitPost || ballStep.hitCrossbar) {
        stadiumAudio.playPostClang();
        this.setCommentary(
          ballStep.hitCrossbar
            ? 'يا إلهي! الكرة ترتطم بالعارضة العلوية!'
            : 'يا إلهي! الكرة ترتطم بالقائم!',
          'high',
          true,
        );
        this.trauma = Math.min(1, this.trauma + 0.35);
      }

      // Spin ball visually
      this.ballMesh.rotation.x += (this.ballVel.z * dt) / this.ballRadius;
      this.ballMesh.rotation.z -= (this.ballVel.x * dt) / this.ballRadius;
    }

    this.ballMesh.position.copy(this.ballPos);
    const heightScale = Math.max(0.45, 1 - this.ballPos.y * 0.1);
    this.ballShadow.position.set(this.ballPos.x, 0.02, this.ballPos.z);
    this.ballShadow.scale.setScalar(heightScale);

    if (warmupOnly || this.goalResetTimer > 0) {
      // Keep ball inside pitch during warmup
      if (Math.abs(this.ballPos.x) > PITCH_HALF_LENGTH - 2) {
        this.ballVel.x *= -0.8;
        this.ballPos.x = Math.sign(this.ballPos.x) * (PITCH_HALF_LENGTH - 2);
      }
      if (Math.abs(this.ballPos.z) > PITCH_HALF_WIDTH - 2) {
        this.ballVel.z *= -0.8;
        this.ballPos.z = Math.sign(this.ballPos.z) * (PITCH_HALF_WIDTH - 2);
      }
      return;
    }

    // Check goals & pitch boundaries
    const ev = checkPitchBoundary(this.ballPos.x, this.ballPos.y, this.ballPos.z);
    if (ev.type === 'goal') {
      this.handleGoalScored(ev.scoringTeam);
    } else if (ev.type === 'out_sideline') {
      this.ballOwnerId = null;
      this.lastPasserId = null;
      this.lastPassTeam = null;
      this.pendingStrikes.clear();
      this.ballPos.set(ev.restartX, this.ballRadius, ev.restartZ);
      this.ballVel.set(0, 0, 0);
      this.bannerText = 'رمية تماس';
      this.bannerSubtext =
        this.lastTouchTeam === 'home' ? this.awayClub.nameAr : this.getHomeDisplayName();
      this.bannerTimer = 1.4;
      stadiumAudio.playWhistle('corner');
      const takerTeam = this.lastTouchTeam === 'home' ? 'away' : 'home';
      const taker = this.players.find((p) => p.team === takerTeam && p.role !== 'GK' && !p.redCard);
      if (taker) {
        taker.x = ev.restartX;
        taker.z = ev.restartZ;
        taker.facing = Math.atan2(0 - taker.x, 0 - taker.z);
        taker.rig.throwInTimer = 0.55;
        this.winBall(taker);
        if (taker.team === 'away') {
          const mate = this.players.find(
            (m) => m.team === taker.team && m.id !== taker.id && m.role !== 'GK' && !m.redCard,
          );
          if (mate) {
            const dx = mate.x - taker.x;
            const dz = mate.z - taker.z;
            const d = Math.hypot(dx, dz) || 1;
            const sp = THREE.MathUtils.clamp(d * 0.95, 9, 15);
            this.lastPasserId = taker.id;
            this.lastPassTeam = taker.team;
            this.scheduleStrike({
              kicker: taker,
              kind: 'throw_in',
              vx: (dx / d) * sp,
              vy: 4.2,
              vz: (dz / d) * sp,
              power01: 0.45,
              animStyle: 'chip',
              curl: 0,
              windupSec: 0.22,
            });
          }
        }
      }
    } else if (ev.type === 'out_endline') {
      this.ballOwnerId = null;
      this.lastPasserId = null;
      this.lastPassTeam = null;
      this.pendingOffside = null;

      if (Math.abs(ev.z) < GOAL_HALF_WIDTH + 3.5 && Math.hypot(this.ballVel.x, this.ballVel.z) > 10) {
        stadiumAudio.playCrowdReaction('near_miss');
      }

      if (this.lastScorerId) {
        const shooter = this.players.find((p) => p.id === this.lastScorerId);
        if (shooter) shooter.rig.frustrationTimer = 1.25;
      }

      const restart = resolveEndlineRestart(ev.side, ev.z, this.lastTouchTeam);
      if (restart.type === 'corner') {
        if (restart.kickingTeam === 'home') this.stats.homeCorners += 1;
        else this.stats.awayCorners += 1;
        const taker =
          this.players.find((p) => p.team === restart.kickingTeam && p.role === 'MID' && !p.redCard) ??
          this.players.find((p) => p.team === restart.kickingTeam && p.role !== 'GK' && !p.redCard);
        if (taker) {
          taker.x = restart.spotX;
          taker.z = restart.spotZ;
          this.ballPos.set(restart.spotX, this.ballRadius, restart.spotZ);
          this.ballVel.set(0, 0, 0);
          this.winBall(taker);
          taker.facing = Math.atan2((ev.side === 'away' ? PITCH_HALF_LENGTH - 8 : -PITCH_HALF_LENGTH + 8) - taker.x, 0 - taker.z);
          stadiumAudio.playWhistle('corner');
          stadiumAudio.playCrowdReaction('cheer');
          this.bannerText = 'ضربة ركنية!';
          this.bannerSubtext =
            restart.kickingTeam === 'home' ? this.getHomeDisplayName() : this.awayClub.nameAr;
          this.bannerTimer = 1.6;
          this.setCommentary('ضربة ركنية خطيرة على مشارف منطقة الجزاء!', 'high');
        }
      } else {
        const gk = this.players.find((p) => p.team === ev.side && p.role === 'GK');
        if (gk) {
          gk.x = restart.spotX;
          gk.z = 0;
          this.ballPos.set(gk.x, this.ballRadius, 0);
          this.ballVel.set(0, 0, 0);
          this.winBall(gk);
          gk.tackleCooldown = 0.6;
          this.bannerText = 'ضربة مرمى';
          this.bannerSubtext =
            ev.side === 'home' ? this.getHomeDisplayName() : this.awayClub.nameAr;
          this.bannerTimer = 1.3;
        }
      }
    }
  }

  private handleGoalScored(scoringTeam: 'home' | 'away') {
    if (scoringTeam === 'home') {
      this.homeScore += 1;
      this.awayNetRipple = 1;
    } else {
      this.awayScore += 1;
      this.homeNetRipple = 1;
    }
    this.lastTouchTeam = scoringTeam;
    this.goalResetTimer = 2.6;
    this.hitstopTimer = 0.06;
    this.trauma = 0.68;
    this.crowdExcitement = 1.0;
    this.ballVel.multiplyScalar(0.25);

    // Player Goal Celebration Reactions & Telemetry (Goals + Assists)
    const scorer =
      this.players.find((p) => p.id === this.lastScorerId && p.team === scoringTeam) ??
      this.players.find((p) => p.team === scoringTeam && p.role === 'FWD' && !p.redCard);
    if (scorer) {
      scorer.goals += 1;
    }
    if (this.lastAssisterId && this.lastAssisterId !== scorer?.id) {
      const assister = this.players.find((p) => p.id === this.lastAssisterId && p.team === scoringTeam);
      if (assister) assister.assists += 1;
    }
    this.lastAssisterId = null;

    const celebStyle = (
      scorer?.data.nameAr === 'محمد صلاح'
        ? 3
        : (this.homeScore + this.awayScore) % 5
    ) as 0 | 1 | 2 | 3 | 4;

    for (const p of this.players) {
      if (p.team === scoringTeam) {
        if (p.id === scorer?.id) {
          p.rig.celebrateTimer = 2.6;
          p.rig.celebrateType = celebStyle;
        } else if (p.role === 'FWD' || p.role === 'MID') {
          p.rig.celebrateTimer = 2.1;
          p.rig.celebrateType = (p.data.number % 2 === 0 ? 4 : 2) as 2 | 4;
        }
      } else if (p.role === 'GK' || p.role === 'DEF') {
        p.rig.frustrationTimer = 1.8;
      }
    }

    const clubName = scoringTeam === 'home' ? this.getHomeDisplayName() : this.awayClub.nameAr;
    this.bannerText = 'هدف رائع!';
    this.bannerSubtext = `${clubName} (${this.homeScore} - ${this.awayScore})`;
    this.bannerTimer = 2.4;

    stadiumAudio.playGoalRoar(this.homeClub.id, scoringTeam === 'home');
    this.triggerHaptic([32, 40, 52]);
    this.setCommentary(`جووووول! هدف مذهل لصالح ${clubName}!`, 'goal', true);
    this.spawnParticles(this.ballPos.x, 1.4, this.ballPos.z, 26, 0xfbbf24, 9.5);
    this.emitHudSnapshot();
  }

  private updateRain(dt: number) {
    if (!this.rainMesh || !this.rainMesh.visible || !this.rainDrops.length) return;
    for (let i = 0; i < this.rainDrops.length; i++) {
      const drop = this.rainDrops[i];
      drop.y -= drop.speed * dt;
      drop.x -= 2.8 * dt;
      if (drop.y < 0.2) {
        drop.y = 22 + Math.random() * 4;
        drop.x = (Math.random() - 0.5) * 116;
        drop.z = (Math.random() - 0.5) * 76;
      }
      _dummy.position.set(drop.x, drop.y, drop.z);
      _dummy.rotation.set(0, 0, 0.11);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.rainMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.rainMesh.instanceMatrix.needsUpdate = true;
  }

  private updateNetRipples(dt: number) {
    if (this.homeNetRipple > 0) {
      this.homeNetRipple = Math.max(0, this.homeNetRipple - dt * 1.4);
      const s = 1 + Math.sin(this.homeNetRipple * 22) * 0.08 * this.homeNetRipple;
      this.homeGoalNet.scale.set(s, 1, s);
    }
    if (this.awayNetRipple > 0) {
      this.awayNetRipple = Math.max(0, this.awayNetRipple - dt * 1.4);
      const s = 1 + Math.sin(this.awayNetRipple * 22) * 0.08 * this.awayNetRipple;
      this.awayGoalNet.scale.set(s, 1, s);
    }
  }

  private updateParticles(dt: number) {
    let anyActive = false;
    for (let i = 0; i < this.particles.length; i++) {
      const s = this.particles[i];
      if (!s.active) continue;
      anyActive = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.set(0, 0, 0);
      } else {
        s.vy -= 14 * dt;
        s.x += s.vx * dt;
        s.y = Math.max(0.05, s.y + s.vy * dt);
        s.z += s.vz * dt;
        const fade = 1 - s.life / s.maxLife;
        _dummy.position.set(s.x, s.y, s.z);
        _dummy.scale.setScalar(s.scale * fade);
      }
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyActive) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateCamera(dt: number) {
    const velLeadX = THREE.MathUtils.clamp(this.ballVel.x * 0.14, -3.5, 3.5);
    const velLeadZ = THREE.MathUtils.clamp(this.ballVel.z * 0.1, -2.0, 2.0);
    const finalThird01 = THREE.MathUtils.clamp((Math.abs(this.ballPos.x) - 24) / 28, 0, 1);

    let targetX = this.ballPos.x * 0.72 + velLeadX;
    let targetY = 19.6 - finalThird01 * 1.8;
    let targetZ = 34.5 + this.ballPos.z * 0.24;
    let lookX = this.ballPos.x * 0.85 + velLeadX * 0.65;
    let lookZ = this.ballPos.z * 0.55 + velLeadZ * 0.5;
    let targetFov = 43 - finalThird01 * 4.2;

    if (this.cameraMode === 'dynamic') {
      targetX = this.ballPos.x * 0.84 + velLeadX * 0.8;
      targetY = 15.8 - finalThird01 * 1.6;
      targetZ = 26 + this.ballPos.z * 0.35;
      lookX = this.ballPos.x * 0.92 + velLeadX * 0.6;
      lookZ = this.ballPos.z * 0.7;
      targetFov = 42 - finalThird01 * 3.8;
    } else if (this.cameraMode === 'wide') {
      targetX = this.ballPos.x * 0.42;
      targetY = 33;
      targetZ = 52;
      lookX = this.ballPos.x * 0.6;
      lookZ = 0;
      targetFov = 42;
    }

    // Broadcast celebration replay camera zoom & low pitch angle
    if (this.goalResetTimer > 0) {
      const orbit = (2.6 - this.goalResetTimer) * 0.45;
      targetX = this.ballPos.x * 0.88 - Math.sign(this.ballPos.x || 1) * (10 + Math.cos(orbit) * 3.5);
      targetY = 7.5;
      targetZ = 15 + Math.sin(orbit) * 4;
      lookX = this.ballPos.x;
      lookZ = this.ballPos.z;
      targetFov = 36;
    }

    if (this.camera.aspect < 1) {
      targetFov += Math.min(18, (1 - this.camera.aspect) * 28);
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.5, dt);
      this.camera.updateProjectionMatrix();
    }

    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, targetX, 5.5, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, targetY, 5.5, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, targetZ, 5.5, dt);

    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, lookX, 7.5, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, lookZ, 7.5, dt);

    const shake = this.trauma * this.trauma;
    _v3A.set(
      this.camPos.x + (Math.random() - 0.5) * shake * 1.1,
      this.camPos.y + (Math.random() - 0.5) * shake * 0.9,
      this.camPos.z,
    );
    _v3B.set(this.camLook.x, 0.5, this.camLook.z);

    this.camera.position.copy(_v3A);
    this.camera.lookAt(_v3B);
  }

  private buildHudSnapshot(): MatchHudSnapshot {
    const active = this.getControlledPlayer();
    const totalSec = this.career.matchDurationSec;
    const clock = computeVirtualMatchClock(this.matchElapsedSec, totalSec, this.half);
    const owner = this.players.find((p) => p.id === this.ballOwnerId);

    const radarDots: RadarDot[] = this.players.map((p) => ({
      x: p.x / PITCH_HALF_LENGTH,
      z: p.z / PITCH_HALF_WIDTH,
      team: p.team,
      controlled: p.id === this.controlledPlayerId,
      isFavorite: p.isFavorite,
    }));
    const ref = this.officials.find((o) => o.role === 'referee');
    if (ref) {
      radarDots.push({
        x: ref.x / PITCH_HALF_LENGTH,
        z: ref.z / PITCH_HALF_WIDTH,
        team: 'ref',
      });
    }
    radarDots.push({
      x: this.ballPos.x / PITCH_HALF_LENGTH,
      z: this.ballPos.z / PITCH_HALF_WIDTH,
      team: 'ball',
    });

    const playerTelemetry: PlayerMatchTelemetry[] = this.players
      .filter((p) => p.team === 'home')
      .map((p) => ({
        id: p.id,
        nameAr: p.data.nameAr,
        number: p.data.number,
        role: p.role,
        ovr: p.ovr,
        isFavorite: p.isFavorite,
        attributes: { ...p.data.stats },
        distanceMeters: p.distanceMeters,
        passesAttempted: p.passesAttempted,
        passesCompleted: p.passesCompleted,
        shots: p.shots,
        goals: p.goals,
        assists: p.assists,
        tackles: p.tackles,
        saves: p.saves,
        yellowCards: p.yellowCards,
        redCard: p.redCard,
        formRating: computePlayerFormRating({
          ovr: p.ovr,
          goals: p.goals,
          assists: p.assists,
          tackles: p.tackles,
          saves: p.saves,
          passesAttempted: p.passesAttempted,
          passesCompleted: p.passesCompleted,
          yellowCards: p.yellowCards,
          redCard: p.redCard,
        }),
        heatmap: p.heatmap.map((row) => [...row]),
      }));

    const stoppageMin = computeStoppageMinutes(
      this.stats.homeFouls + this.stats.awayFouls,
      this.homeScore + this.awayScore,
      this.stats.homeCorners + this.stats.awayCorners,
    );

    return {
      homeScore: this.homeScore,
      awayScore: this.awayScore,
      matchClockMin: clock.clockMin,
      matchClockSec: clock.clockSec,
      stoppageMin,
      half: this.half,
      activePlayerId: active ? active.id : 'home-0',
      activePlayerName: active ? active.data.nameAr : this.homeClub.nameAr,
      activePlayerNumber: active ? active.data.number : 10,
      activePlayerOvr: active ? active.ovr : 85,
      activePlayerStamina: active ? Math.round(active.stamina) : 100,
      activeIsFavorite: Boolean(active?.isFavorite),
      possessionTeam: owner ? owner.team : 'none',
      shotCharge: this.shotCharging ? Math.min(1, this.shotChargeTime / 0.85) : 0,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      commentaryText: this.commentaryText,
      offsideActive: this.offsideBannerTimer > 0,
      stats: {
        ...this.stats,
        homeZoneTicks: [...this.stats.homeZoneTicks],
        awayZoneTicks: [...this.stats.awayZoneTicks],
      },
      radarDots,
      playerTelemetry,
    };
  }

  private emitHudSnapshot() {
    this.publishCharacterAudit();
    this.onHudUpdate(this.buildHudSnapshot());
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    stadiumAudio.stopAmbience();
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);

    this.clearSquadMeshes();
    this.clearOfficialMeshes();
    this.clearGlbStadiumObjects();
    for (const d of this.goalGlbDisposables) d.dispose();
    for (const d of this.archDisposables) d.dispose();
    this.pitchTex.dispose();
    this.adTex.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
