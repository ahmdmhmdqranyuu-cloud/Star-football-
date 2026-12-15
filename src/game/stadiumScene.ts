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
  checkPitchBoundary,
  computeOffBallRunTarget,
  computePlayerFormRating,
  computeShotVelocity,
  computeStoppageMinutes,
  computeVirtualMatchClock,
  createEmptyHeatmapGrid,
  detectOffside,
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
  resolvePassAnimStyle,
  solveGoalkeeperSaveAttempt,
} from './footballLogic';
import {
  createAdBoardTexture,
  createContactShadowTexture,
  createFootballTextures,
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
import { stadiumAudio } from './audio';

export type ActionButton = 'square' | 'cross' | 'circle' | 'triangle' | 'sprint';

interface SimPlayer extends PlayerSimProxy {
  data: SquadPlayer;
  rig: PlayerRig;
  homeX: number;
  homeZ: number;
  facing: number;
  stamina: number;
  tackleCooldown: number;
  stunTimer: number;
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

  private homeGoalNet!: THREE.Mesh;
  private awayGoalNet!: THREE.Mesh;
  private homeGoalNetMat!: THREE.MeshBasicMaterial;
  private awayGoalNetMat!: THREE.MeshBasicMaterial;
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
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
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
    this.buildLighting();
    this.buildStadium();
    this.buildBall();
    this.buildParticlePool();
    this.rebuildOfficials();
    this.rebuildSquads();

    const unsubAudit = onCharacterAssetsReady(() => {
      if (!this.disposed) this.publishCharacterAudit();
    });
    this.disposables.push({ dispose: unsubAudit });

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
      roughness: 0.88,
      metalness: 0.02,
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

    // 3c. Team Dugouts / Technical Benches (South Touchline) & Player Entry Tunnel (North Touchline)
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
      this.scene.add(frame, canopy, seat);
    }

    const tunnelArchGeo = new THREE.BoxGeometry(6.8, 3.8, 4.4);
    const tunnelHoleGeo = new THREE.BoxGeometry(5.2, 3.1, 4.5);
    const tunnelHoleMat = new THREE.MeshBasicMaterial({ color: 0x020617 });
    const tunnelFrame = new THREE.Mesh(tunnelArchGeo, benchFrameMat);
    tunnelFrame.position.set(0, 1.9, -40.8);
    const tunnelHole = new THREE.Mesh(tunnelHoleGeo, tunnelHoleMat);
    tunnelHole.position.set(0, 1.55, -40.8);
    this.scene.add(tunnelFrame, tunnelHole);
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
      this.scene.add(group);
    };

    buildStand(0, -45, 0, 128);
    buildStand(0, 45, Math.PI, 128);
    buildStand(-66, 0, Math.PI / 2, 86);
    buildStand(66, 0, -Math.PI / 2, 86);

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
      this.scene.add(pylon, bank);
    }

    this.scene.add(this.archFeatureGroup);
    this.rebuildStadiumArchitecture(spec);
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

  private buildGoal(lineX: number, inwardDir: 1 | -1, side: 'home' | 'away'): THREE.Mesh {
    const goalGroup = new THREE.Group();
    goalGroup.position.set(lineX, 0, 0);

    const postMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.25,
      metalness: 0.6,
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

    // Back base bar & side supports
    const backX = -inwardDir * GOAL_DEPTH;
    const backBase = new THREE.Mesh(crossbarGeo, postMat);
    backBase.rotation.x = Math.PI / 2;
    backBase.position.set(backX, 0.06, 0);

    const leftTopSupport = new THREE.Mesh(stanchionGeo, postMat);
    leftTopSupport.rotation.z = Math.PI / 2;
    leftTopSupport.position.set(backX / 2, GOAL_HEIGHT, -GOAL_HALF_WIDTH);

    const rightTopSupport = new THREE.Mesh(stanchionGeo, postMat);
    rightTopSupport.rotation.z = Math.PI / 2;
    rightTopSupport.position.set(backX / 2, GOAL_HEIGHT, GOAL_HALF_WIDTH);

    // Goal Net with live customizable net palette
    const netPalette = GOAL_NET_COLOR_HEX[this.career.customization.netColor ?? 'white'] ?? GOAL_NET_COLOR_HEX.white;
    const netGeo = new THREE.BoxGeometry(GOAL_DEPTH, GOAL_HEIGHT, GOAL_HALF_WIDTH * 2, 6, 4, 10);
    const netMat = new THREE.MeshBasicMaterial({
      color: netPalette.hex,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });
    if (side === 'home') this.homeGoalNetMat = netMat;
    else this.awayGoalNetMat = netMat;

    const netMesh = new THREE.Mesh(netGeo, netMat);
    netMesh.position.set(backX / 2, GOAL_HEIGHT / 2, 0);
    this.disposables.push(netGeo, netMat);

    goalGroup.add(
      leftPost,
      rightPost,
      crossbar,
      backBase,
      leftTopSupport,
      rightTopSupport,
      netMesh,
    );
    this.scene.add(goalGroup);
    return netMesh;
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
      nextCareer.tacticalMentality !== this.career.tacticalMentality ||
      prevOrder !== nextOrder ||
      nextCareer.favoritePlayerId !== this.career.favoritePlayerId ||
      nextCareer.contracts.filter((c) => c.signed).length !==
        this.career.contracts.filter((c) => c.signed).length ||
      (nextCareer.soldPlayerIds?.length ?? 0) !== (this.career.soldPlayerIds?.length ?? 0);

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
    }
    if (stadiumChanged) {
      this.applyStadiumTheme(nextCareer.selectedStadiumId);
    } else if (weatherChanged) {
      this.applyWeatherCondition(nextCareer.customization.weather);
    }
    if (teamsChanged || kitChanged) {
      this.rebuildSquads();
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
          tackleCooldown: 0,
          stunTimer: 0,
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
    (window as unknown as Record<string, unknown>).__STAR_FOOTBALL_AUDIT__ = {
      ready: areCharacterAssetsReady(),
      loadedModelIds: getLoadedModelIds(),
      players: this.players.map((p) => ({
        id: p.id,
        team: p.team,
        role: p.role,
        modelId: p.rig.modelId,
        bones: p.rig.modelSpec.boneCount,
        skinnedMeshes: p.rig.modelSpec.skinnedMeshCount,
        mounted: Boolean(p.rig.character),
        animState: p.rig.character?.currentState ?? 'loading',
      })),
      officials: this.officials.map((o) => ({
        id: o.id,
        role: o.role,
        modelId: o.rig.modelId,
        mounted: Boolean(o.rig.character),
        animState: o.rig.character?.currentState ?? 'loading',
      })),
    };
  }

  private resetKickoff(kickoffTeam: 'home' | 'away') {
    this.ballOwnerId = null;
    this.lastPasserId = null;
    this.lastPassTeam = null;
    this.pendingOffside = null;
    this.ballPos.set(0, this.ballRadius, 0);
    this.ballVel.set(0, 0, 0);
    this.ballCurl = 0;
    this.pickupLockTimer = 0.25;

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

  // --- Input Bridge for Virtual Stick & PlayStation Buttons ---
  public setVirtualStick(x: number, z: number) {
    this.stickVec.x = THREE.MathUtils.clamp(x, -1, 1);
    this.stickVec.z = THREE.MathUtils.clamp(z, -1, 1);
  }

  public pressActionButton(btn: ActionButton) {
    this.virtualButtonsHeld.add(btn);
    if (this.phase !== 'playing') return;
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
  }

  private getCombinedMoveInput(): { x: number; z: number; sprint: boolean } {
    let x = this.stickVec.x;
    let z = this.stickVec.z;

    if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD')) x += 1;
    if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA')) x -= 1;
    if (this.keysHeld.has('ArrowUp') || this.keysHeld.has('KeyW')) z -= 1;
    if (this.keysHeld.has('ArrowDown') || this.keysHeld.has('KeyS')) z += 1;

    // Hardware Gamepad Left Stick
    const pads = navigator.getGamepads?.() ?? [];
    for (const pad of pads) {
      if (!pad) continue;
      if (Math.abs(pad.axes[0]) > 0.16) x += pad.axes[0];
      if (Math.abs(pad.axes[1]) > 0.16) z += pad.axes[1];
    }

    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    const sprint =
      this.keysHeld.has('ShiftLeft') ||
      this.keysHeld.has('ShiftRight') ||
      this.virtualButtonsHeld.has('sprint');

    return { x, z, sprint };
  }

  private getControlledPlayer(): SimPlayer | undefined {
    return this.players.find((p) => p.id === this.controlledPlayerId);
  }

  private hasHomePossession(): boolean {
    const owner = this.players.find((p) => p.id === this.ballOwnerId);
    return owner?.team === 'home';
  }

  // □ SQUARE: Shoot (in possession) / Press (defending)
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
      // Defending: lunge press toward ball
      this.attemptStandingTackle(actor);
    }
  }

  private releaseShot() {
    this.shotCharging = false;
    const power01 = Math.min(1, 0.28 + this.shotChargeTime / 0.85);
    this.shotChargeTime = 0;

    const actor = this.getControlledPlayer();
    if (!actor || this.ballOwnerId !== actor.id) return;

    const move = this.getCombinedMoveInput();
    const aim =
      Math.hypot(move.x, move.z) > 0.15
        ? { x: move.x, z: move.z }
        : { x: Math.sin(actor.facing), z: Math.cos(actor.facing) };

    const vel = computeShotVelocity(
      { x: actor.x, z: actor.z },
      aim,
      PITCH_HALF_LENGTH,
      power01,
      false,
    );

    this.lastPasserId = null;
    this.lastPassTeam = null;
    this.pendingOffside = null;
    this.kickBall(actor, vel.vx, vel.vy, vel.vz, power01);
    actor.shots += 1;
    this.stats.homeShots += 1;
    const predictedZ = actor.z + (vel.vz / (Math.abs(vel.vx) || 1)) * Math.abs(PITCH_HALF_LENGTH - actor.x);
    if (Math.abs(predictedZ) <= GOAL_HALF_WIDTH + 0.6) {
      this.stats.homeShotsOnTarget += 1;
    }
    this.crowdExcitement = Math.max(this.crowdExcitement, 0.55);
    this.setCommentary(`تسديدة قوية من ${actor.data.nameAr} باتجاه المرمى!`, 'high');
    if (power01 > 0.72) {
      this.hitstopTimer = 0.04;
      this.trauma = Math.min(1, this.trauma + 0.32);
    }
  }

  // ✕ CROSS: Ground Pass (attack) / Standing Tackle & Player Switch (defense)
  private triggerCrossAction() {
    const actor = this.getControlledPlayer();
    if (!actor) return;

    if (this.ballOwnerId === actor.id) {
      this.executePass(actor, false);
    } else {
      const distToBall = Math.hypot(actor.x - this.ballPos.x, actor.z - this.ballPos.z);
      if (distToBall < 2.6) {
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
  }

  // ○ CIRCLE: Lofted Lob / Cross (attack) / Slide Tackle (defense)
  private triggerCircleAction() {
    const actor = this.getControlledPlayer();
    if (!actor) return;

    if (this.ballOwnerId === actor.id) {
      const move = this.getCombinedMoveInput();
      const aim =
        Math.hypot(move.x, move.z) > 0.15
          ? { x: move.x, z: move.z }
          : { x: 1, z: 0 };
      const vel = computeShotVelocity(
        { x: actor.x, z: actor.z },
        aim,
        PITCH_HALF_LENGTH,
        0.75,
        true,
      );
      this.lastPasserId = actor.id;
      this.lastPassTeam = actor.team;
      this.kickBall(actor, vel.vx, vel.vy, vel.vz, 0.75, 'chip', 0);
      actor.passesAttempted += 1;
      this.stats.homePasses += 1;
      this.setCommentary(`كرة عرضية مرفوعة من ${actor.data.nameAr} داخل المنطقة!`, 'calm');
    } else if (actor.tackleCooldown <= 0) {
      // Slide Tackle with FIFA foul / card / penalty adjudication!
      actor.rig.slideTimer = 0.45;
      actor.tackleCooldown = 0.9;
      const dx = this.ballPos.x - actor.x;
      const dz = this.ballPos.z - actor.z;
      const len = Math.hypot(dx, dz) || 1;
      actor.vx = (dx / len) * 14.5;
      actor.vz = (dz / len) * 14.5;
      actor.facing = Math.atan2(actor.vx, actor.vz);
      stadiumAudio.playTackle();
      this.spawnParticles(actor.x, 0.12, actor.z, 8, 0x4ade80, 3.8);

      this.handleSlideTackleOutcome(actor);
    }
  }

  private handleSlideTackleOutcome(tackler: SimPlayer) {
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

    if (nearestVictim && nearestVictimDist <= 2.4) {
      const fromBehind =
        Math.sin(tackler.facing) * Math.sin(nearestVictim.facing) +
          Math.cos(tackler.facing) * Math.cos(nearestVictim.facing) >
        0.38;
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
        return;
      }

      if (evalRes.outcome === 'foul_free_kick' || evalRes.outcome === 'foul_penalty') {
        if (tackler.team === 'home') this.stats.homeFouls += 1;
        else this.stats.awayFouls += 1;
        nearestVictim.rig.frustrationTimer = 1.25;
        nearestVictim.stunTimer = 0.65;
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
        return;
      }
    }

    if (distToBall < 2.9) {
      this.winBall(tackler);
      tackler.tackles += 1;
      if (tackler.team === 'home') this.stats.homeTackles += 1;
      else this.stats.awayTackles += 1;
      this.hitstopTimer = 0.045;
      this.trauma = Math.min(1, this.trauma + 0.25);
      this.setCommentary(`تدخل حاسم وقطع ممتاز للكرة من ${tackler.data.nameAr}!`, 'calm');
    }
  }

  // △ TRIANGLE: Through Ball (attack) / Rush GK (defense)
  private triggerTriangleAction() {
    const actor = this.getControlledPlayer();
    if (!actor) return;

    if (this.ballOwnerId === actor.id) {
      this.executePass(actor, true);
    } else {
      const gk = this.players.find((p) => p.team === 'home' && p.role === 'GK');
      if (gk) {
        const dx = this.ballPos.x - gk.x;
        const dz = this.ballPos.z - gk.z;
        const d = Math.hypot(dx, dz) || 1;
        gk.vx = (dx / d) * 8.5;
        gk.vz = (dz / d) * 8.5;
        gk.tackleCooldown = 0.4;
      }
    }
  }

  private executePass(passer: SimPlayer, isThroughBall: boolean) {
    const move = this.getCombinedMoveInput();
    const aim =
      Math.hypot(move.x, move.z) > 0.15
        ? { x: move.x, z: move.z }
        : { x: Math.sin(passer.facing), z: Math.cos(passer.facing) };

    const teammates = this.players.filter((p) => p.team === passer.team && !p.redCard);
    const opponents = this.players.filter((o) => o.team !== passer.team && !o.redCard);
    const found = findBestPassTarget(passer, teammates, aim, isThroughBall, opponents);

    let tx = passer.x + aim.x * (isThroughBall ? 22 : 14);
    let tz = passer.z + aim.z * (isThroughBall ? 22 : 14);

    if (found) {
      tx = found.leadPoint.x;
      tz = found.leadPoint.z;
      const offside = detectOffside(
        passer,
        found.target,
        opponents,
        passer.team === 'home',
      );
      this.pendingOffside = offside
        ? {
            team: passer.team,
            targetId: found.target.id,
            spotX: found.target.x,
            spotZ: found.target.z,
          }
        : null;

      if (passer.team === 'home' && found.target.role !== 'GK') {
        this.controlledPlayerId = found.target.id;
        this.updateControlRings();
      }
    } else {
      this.pendingOffside = null;
    }

    const dx = tx - passer.x;
    const dz = tz - passer.z;
    const dist = Math.hypot(dx, dz) || 1;
    const speed = THREE.MathUtils.clamp(dist * (isThroughBall ? 1.05 : 1.18), 13, 28);
    const animStyle = resolvePassAnimStyle(
      { x: Math.sin(passer.facing), z: Math.cos(passer.facing) },
      { x: dx, z: dz },
      isThroughBall,
      false,
    );
    const curl =
      animStyle === 'trivela'
        ? (Math.sin(passer.facing) * dz - Math.cos(passer.facing) * dx >= 0 ? 4.8 : -4.8)
        : 0;

    this.lastPasserId = passer.id;
    this.lastPassTeam = passer.team;
    this.kickBall(
      passer,
      (dx / dist) * speed,
      isThroughBall ? 1.85 : 0.7,
      (dz / dist) * speed,
      0.5,
      animStyle,
      curl,
    );
    passer.passesAttempted += 1;
    if (passer.team === 'home') this.stats.homePasses += 1;
    else this.stats.awayPasses += 1;
    if (passer.team === 'home') {
      if (animStyle === 'trivela') {
        this.setCommentary(`تمريرة خارج القدم مذهلة (تريفيلا) من ${passer.data.nameAr}!`, 'calm');
      } else if (animStyle === 'backheel') {
        this.setCommentary(`لمسة بالكعب خيالية من ${passer.data.nameAr}!`, 'calm');
      } else if (isThroughBall) {
        this.setCommentary(`تمريرة بينية ذكية من ${passer.data.nameAr}!`, 'calm');
      }
    }
  }

  private attemptStandingTackle(actor: SimPlayer) {
    if (actor.tackleCooldown > 0) return;
    actor.tackleCooldown = 0.55;
    actor.rig.kickTimer = 0.25;
    const dist = Math.hypot(actor.x - this.ballPos.x, actor.z - this.ballPos.z);
    if (dist < 2.2) {
      this.winBall(actor);
      actor.tackles += 1;
      if (actor.team === 'home') this.stats.homeTackles += 1;
      else this.stats.awayTackles += 1;
      stadiumAudio.playKick(0.35);
    }
  }

  private callOffside(offside: PendingOffside, offender?: SimPlayer) {
    this.pendingOffside = null;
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
    }
    this.ballOwnerId = newOwner.id;
    this.lastTouchTeam = newOwner.team;
    this.lastScorerId = newOwner.id;
    this.ballCurl = 0;
    this.pickupLockTimer = 0.18;
    if (newOwner.team === 'home' && newOwner.role !== 'GK') {
      this.controlledPlayerId = newOwner.id;
      this.updateControlRings();
    }
  }

  private kickBall(
    kicker: SimPlayer,
    vx: number,
    vy: number,
    vz: number,
    power01: number,
    animStyle: PassAnimStyle = 'standard',
    curl = 0,
  ) {
    this.ballOwnerId = null;
    this.lastTouchTeam = kicker.team;
    this.lastScorerId = kicker.id;
    if (this.lastPasserId !== kicker.id) {
      this.lastAssisterId = null;
    }
    this.pickupLockTimer = 0.22;
    this.ballCurl = curl;
    kicker.rig.passStyle = animStyle;
    if (animStyle === 'standard') {
      kicker.rig.kickTimer = 0.28;
      kicker.rig.passAnimTimer = 0;
    } else {
      kicker.rig.passAnimTimer = 0.34;
      kicker.rig.kickTimer = 0;
    }
    if (animStyle !== 'backheel') {
      kicker.facing = Math.atan2(vx, vz);
    }

    const forwardSign = animStyle === 'backheel' ? -0.55 : 0.65;
    this.ballPos.set(
      kicker.x + Math.sin(kicker.facing) * forwardSign,
      this.ballRadius + 0.08,
      kicker.z + Math.cos(kicker.facing) * forwardSign,
    );
    this.ballVel.set(vx, vy, vz);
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

    if (this.phase === 'title') {
      // Live world stadium flyover + warm-up simulation
      this.titleAngle += dt * 0.14;
      this.simulateAIOnlyWarmup(dt);
      this.updateOfficials(dt, true);
      this.updateBallPhysics(dt, true);
      const radius = 58;
      this.camera.position.set(
        Math.cos(this.titleAngle) * radius,
        21 + Math.sin(this.titleAngle * 2) * 3,
        Math.sin(this.titleAngle) * radius * 0.78,
      );
      this.camera.lookAt(0, 1.5, 0);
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
        animatePlayerRig(p.rig, 0, dt, this.ballOwnerId === p.id, p.role === 'GK');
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
        animatePlayerRig(p.rig, p.rig.celebrateTimer > 0 ? 3.5 : 0, dt, false, p.role === 'GK');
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

    this.updatePlayers(dt);
    this.updateOfficials(dt, false);
    this.updateBallPhysics(dt, false);
    this.updateCamera(dt);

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

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.09) {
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
      let targetX = off.x;
      let targetZ = off.z;
      let lookX = this.ballPos.x;
      let lookZ = this.ballPos.z;

      if (off.role === 'referee') {
        targetX = THREE.MathUtils.clamp(this.ballPos.x - 8, -42, 42);
        targetZ = THREE.MathUtils.clamp(this.ballPos.z * 0.45 + 7.5, -28, 28);
      } else if (off.id === 'lin-north') {
        targetX = warmupOnly
          ? Math.sin(this.titleAngle * 1.4) * 20
          : THREE.MathUtils.clamp(
              Math.max(0, Math.min(PITCH_HALF_LENGTH - 3, offsideLineRight)),
              0,
              PITCH_HALF_LENGTH - 3,
            );
        targetZ = -PITCH_HALF_WIDTH - 1.3;
        lookX = targetX;
        lookZ = 0;
      } else {
        targetX = warmupOnly
          ? -Math.sin(this.titleAngle * 1.4) * 20
          : THREE.MathUtils.clamp(
              Math.min(0, Math.max(-PITCH_HALF_LENGTH + 3, offsideLineLeft)),
              -PITCH_HALF_LENGTH + 3,
              0,
            );
        targetZ = PITCH_HALF_WIDTH + 1.3;
        lookX = targetX;
        lookZ = 0;
      }

      const dx = targetX - off.x;
      const dz = targetZ - off.z;
      const dist = Math.hypot(dx, dz);
      const maxSp = off.role === 'referee' ? 6.8 : 6.2;
      if (dist > 0.35) {
        const sp = Math.min(maxSp, dist * 2.5);
        off.vx = THREE.MathUtils.damp(off.vx, (dx / dist) * sp, 8, dt);
        off.vz = THREE.MathUtils.damp(off.vz, (dz / dist) * sp, 8, dt);
      } else {
        off.vx = THREE.MathUtils.damp(off.vx, 0, 8, dt);
        off.vz = THREE.MathUtils.damp(off.vz, 0, 8, dt);
      }

      off.x += off.vx * dt;
      off.z += off.vz * dt;
      const speed = Math.hypot(off.vx, off.vz);
      const faceTarget =
        speed > 0.5
          ? Math.atan2(off.vx, off.vz)
          : Math.atan2(lookX - off.x, lookZ - off.z);
      let diff = faceTarget - off.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      off.facing += diff * Math.min(1, dt * 10);

      off.rig.root.position.set(off.x, 0, off.z);
      off.rig.root.rotation.y = off.facing;
      animatePlayerRig(off.rig, speed, dt, false, false);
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
      animatePlayerRig(p.rig, speed, dt, false, p.role === 'GK');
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

    const turf = getTurfPhysicsModifiers(this.career.customization.weather);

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

    for (const p of this.players) {
      if (p.redCard) {
        animatePlayerRig(p.rig, 0, dt, false, false);
        continue;
      }
      if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
      if (p.stunTimer > 0) {
        p.stunTimer -= dt;
        p.vx *= 0.85;
        p.vz *= 0.85;
      } else if (p.rig.slideTimer > 0) {
        // Momentum decay during slide tackle
        p.vx *= 0.94;
        p.vz *= 0.94;
      } else if (p.id === this.controlledPlayerId && this.phase === 'playing') {
        // User-controlled player via Analog Stick / Keyboard
        const baseSpeed = (7.4 + (p.data.stats.pace - 75) * 0.085) * turf.sprintMultiplier;
        const sprinting = moveInput.sprint && p.stamina > 8;
        const maxSpeed = sprinting ? baseSpeed * 1.32 : baseSpeed;
        if (sprinting && Math.hypot(moveInput.x, moveInput.z) > 0.1) {
          p.stamina = Math.max(0, p.stamina - dt * 16);
        } else {
          p.stamina = Math.min(100, p.stamina + dt * 9);
        }
        const dribblePenalty = this.ballOwnerId === p.id ? 0.92 : 1.0;
        const targetVx = moveInput.x * maxSpeed * dribblePenalty;
        const targetVz = moveInput.z * maxSpeed * dribblePenalty;
        p.vx = THREE.MathUtils.damp(p.vx, targetVx, 14, dt);
        p.vz = THREE.MathUtils.damp(p.vz, targetVz, 14, dt);
      } else if (p.role === 'GK') {
        this.updateGoalkeeperAI(p, dt);
      } else {
        this.updateOutfieldAI(p, owner, p.id === homeChaserId || p.id === awayChaserId, dt);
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
      if (speed > 0.35 && p.rig.slideTimer <= 0) {
        const targetAngle = Math.atan2(p.vx, p.vz);
        let diff = targetAngle - p.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.facing += diff * Math.min(1, dt * 12);
      }

      p.rig.root.position.set(p.x, 0, p.z);
      p.rig.root.rotation.y = p.facing;
      animatePlayerRig(p.rig, speed, dt, this.ballOwnerId === p.id, p.role === 'GK');

      // Ball pickup, GK dive save, aerial header/trap, and tackle checks
      if (this.pickupLockTimer <= 0 && p.stunTimer <= 0) {
        const distToBall = Math.hypot(p.x - this.ballPos.x, p.z - this.ballPos.z);

        // Proactive goalkeeper shot save solver
        if (p.role === 'GK' && !this.ballOwnerId && Math.hypot(this.ballVel.x, this.ballVel.z) > 8) {
          const goalLineX = p.team === 'home' ? -PITCH_HALF_LENGTH : PITCH_HALF_LENGTH;
          const saveRes = solveGoalkeeperSaveAttempt({
            gkPos: { x: p.x, z: p.z },
            gkOvr: p.ovr,
            ballPos: { x: this.ballPos.x, y: this.ballPos.y, z: this.ballPos.z },
            ballVel: { x: this.ballVel.x, y: this.ballVel.y, z: this.ballVel.z },
            goalLineX,
          });
          if (saveRes.action !== 'none' && distToBall < 3.4) {
            p.rig.diveTimer = 0.55;
            p.rig.diveDir = saveRes.diveDir;
            p.saves += 1;
            this.crowdExcitement = Math.max(this.crowdExcitement, 0.8);
            stadiumAudio.playCrowdReaction('save');
            if (saveRes.action === 'catch') {
              this.winBall(p);
              this.setCommentary(`تصدي أسطوري والتقاط رائع من الحارس ${p.data.nameAr}!`, 'high', true);
            } else {
              this.ballVel.x = -Math.sign(this.ballVel.x || 1) * 9.5;
              this.ballVel.z += saveRes.diveDir * 7.8;
              this.ballVel.y = 3.4;
              this.pickupLockTimer = 0.28;
              this.lastTouchTeam = p.team;
              stadiumAudio.playKick(0.5);
              this.spawnParticles(this.ballPos.x, this.ballPos.y, this.ballPos.z, 8, 0x38bdf8, 4.5);
              this.setCommentary(`إبعاد بارع بأطراف الأصابع من الحارس ${p.data.nameAr}!`, 'high', true);
            }
            continue;
          }
        }

        // Aerial header / chest control when ball is chest-to-head height
        if (!this.ballOwnerId && p.role !== 'GK' && distToBall < 1.15 && this.ballPos.y >= 1.25 && this.ballPos.y <= 2.35) {
          const attackSign = p.team === 'home' ? 1 : -1;
          if (p.role === 'FWD' || (p.team === 'home' && p.x > 26) || (p.team === 'away' && p.x < -26)) {
            const targetGoalX = p.team === 'home' ? PITCH_HALF_LENGTH : -PITCH_HALF_LENGTH;
            const headVel = computeShotVelocity({ x: p.x, z: p.z }, { x: attackSign, z: (Math.random() - 0.5) * 0.45 }, targetGoalX, 0.68, false);
            this.kickBall(p, headVel.vx * 0.85, 1.4, headVel.vz * 0.85, 0.65);
            p.shots += 1;
            if (p.team === 'home') this.stats.homeShots += 1;
            else this.stats.awayShots += 1;
            this.setCommentary(`ضربة رأسية خطيرة من ${p.data.nameAr}!`, 'high');
          } else {
            // Clean chest trap down to feet
            this.ballVel.multiplyScalar(0.25);
            this.ballPos.y = this.ballRadius;
            this.winBall(p);
          }
          continue;
        }

        const reach = p.role === 'GK' ? 1.55 : 1.05;
        if (distToBall < reach && this.ballPos.y < (p.role === 'GK' ? 2.1 : 1.25)) {
          if (!this.ballOwnerId) {
            if (p.role === 'GK' && Math.hypot(this.ballVel.x, this.ballVel.z) > 10) {
              p.rig.diveTimer = 0.55;
              p.rig.diveDir = this.ballVel.z >= 0 ? 1 : -1;
              p.saves += 1;
              this.crowdExcitement = Math.max(this.crowdExcitement, 0.72);
              stadiumAudio.playCrowdReaction('save');
              this.setCommentary(`تصدي رائع من الحارس ${p.data.nameAr}!`, 'high');
            }
            this.winBall(p);
          } else if (this.ballOwnerId !== p.id) {
            const currentOwner = this.players.find((o) => o.id === this.ballOwnerId);
            if (currentOwner && currentOwner.team !== p.team && p.tackleCooldown <= 0) {
              const tackleRate =
                p.team === 'away'
                  ? this.career.difficulty === 'hard'
                    ? 0.13
                    : 0.048
                  : 0.085;
              if (p.id !== this.controlledPlayerId && Math.random() < tackleRate) {
                p.tackleCooldown = this.career.difficulty === 'hard' ? 0.85 : 1.3;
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

    // Solid player-to-player collision separation so bodies never pass through each other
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
          const push = (minSep - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
          a.rig.root.position.set(a.x, 0, a.z);
          b.rig.root.position.set(b.x, 0, b.z);
        }
      }
    }
  }

  private updateGoalkeeperAI(gk: SimPlayer, dt: number) {
    const goalX = gk.team === 'home' ? -PITCH_HALF_LENGTH + 2.2 : PITCH_HALF_LENGTH - 2.2;
    if (this.ballOwnerId === gk.id) {
      gk.tackleCooldown -= dt;
      if (gk.tackleCooldown <= 0) {
        const teammates = this.players.filter((m) => m.team === gk.team && m.role !== 'GK');
        const target = teammates[Math.floor(Math.random() * Math.min(4, teammates.length))];
        if (target) {
          const dx = target.x - gk.x;
          const dz = target.z - gk.z;
          const d = Math.hypot(dx, dz) || 1;
          this.kickBall(gk, (dx / d) * 18, 3.2, (dz / d) * 18, 0.55);
        }
      }
      return;
    }

    const gkPace =
      gk.team === 'away'
        ? this.career.difficulty === 'hard'
          ? 5.6
          : 3.4
        : 4.8;
    const desiredZ = THREE.MathUtils.clamp(this.ballPos.z * 0.48, -GOAL_HALF_WIDTH + 0.6, GOAL_HALF_WIDTH - 0.6);
    const dx = goalX - gk.x;
    const dz = desiredZ - gk.z;
    gk.vx = THREE.MathUtils.damp(gk.vx, dx * gkPace, 10, dt);
    gk.vz = THREE.MathUtils.damp(gk.vz, dz * gkPace, 10, dt);
  }

  private updateOutfieldAI(
    p: SimPlayer,
    owner: SimPlayer | null,
    isChaser: boolean,
    dt: number,
  ) {
    const attackSign = p.team === 'home' ? 1 : -1;
    const isHard = this.career.difficulty === 'hard';
    const diffPaceMul = p.team === 'away' ? (isHard ? 1.14 : 0.82) : 1.0;
    const maxSpeed = (6.2 + (p.data.stats.pace - 75) * 0.065) * diffPaceMul;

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
        return;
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
          return;
        }
      }

      // Dribble toward opponent goal
      const dx = targetGoalX - p.x;
      const dz = p.homeZ * 0.3 - p.z;
      const d = Math.hypot(dx, dz) || 1;
      p.vx = THREE.MathUtils.damp(p.vx, (dx / d) * maxSpeed * 0.88, 8, dt);
      p.vz = THREE.MathUtils.damp(p.vz, (dz / d) * maxSpeed * 0.88, 8, dt);
      return;
    }

    // Tactical off-ball movement or pressing
    const offBall = computeOffBallRunTarget({
      player: p,
      homeSlot: { x: p.homeX, z: p.homeZ },
      ballPos: { x: this.ballPos.x, z: this.ballPos.z },
      owner,
      allPlayers: this.players.filter((pl) => !pl.redCard),
      mentality: p.team === 'home' ? this.career.tacticalMentality : 'balanced',
      isChaser,
    });

    const dx = offBall.x - p.x;
    const dz = offBall.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.7) {
      p.vx = THREE.MathUtils.damp(p.vx, 0, 8, dt);
      p.vz = THREE.MathUtils.damp(p.vz, 0, 8, dt);
    } else {
      const sp = isChaser ? maxSpeed : Math.min(maxSpeed * 0.85, d * 2.4);
      p.vx = THREE.MathUtils.damp(p.vx, (dx / d) * sp, 8, dt);
      p.vz = THREE.MathUtils.damp(p.vz, (dz / d) * sp, 8, dt);
    }
  }

  private updateBallPhysics(dt: number, warmupOnly: boolean) {
    const owner = this.players.find((p) => p.id === this.ballOwnerId);
    if (owner) {
      // Ball dribbled cleanly at owner's feet
      const dribbleOffset = 0.62 + Math.sin(owner.rig.gaitPhase) * 0.12;
      this.ballPos.set(
        owner.x + Math.sin(owner.facing) * dribbleOffset,
        this.ballRadius,
        owner.z + Math.cos(owner.facing) * dribbleOffset,
      );
      this.ballVel.set(owner.vx, 0, owner.vz);
      this.ballMesh.rotation.x += (owner.vz * dt) / this.ballRadius;
      this.ballMesh.rotation.z -= (owner.vx * dt) / this.ballRadius;
    } else {
      // Free ball physics + Magnus lateral swerve (trivela / finesse)
      if (Math.abs(this.ballCurl) > 0.05) {
        const horiz = Math.hypot(this.ballVel.x, this.ballVel.z);
        if (horiz > 3) {
          const perpX = -this.ballVel.z / horiz;
          const perpZ = this.ballVel.x / horiz;
          this.ballVel.x += perpX * this.ballCurl * dt;
          this.ballVel.z += perpZ * this.ballCurl * dt;
        }
        this.ballCurl *= Math.exp(-0.9 * dt);
      }

      this.ballVel.y -= 21 * dt; // gravity
      this.ballPos.x += this.ballVel.x * dt;
      this.ballPos.y += this.ballVel.y * dt;
      this.ballPos.z += this.ballVel.z * dt;

      if (this.ballPos.y <= this.ballRadius) {
        const turf = getTurfPhysicsModifiers(this.career.customization.weather);
        this.ballPos.y = this.ballRadius;
        if (this.ballVel.y < -2.0) {
          this.ballVel.y = -this.ballVel.y * turf.bounceRestitution;
        } else {
          this.ballVel.y = 0;
        }
        this.ballCurl *= 0.6;
        // Weather-aware turf rolling friction
        const friction = Math.exp(-turf.rollingDecay * dt);
        this.ballVel.x *= friction;
        this.ballVel.z *= friction;
      } else {
        // Air drag
        const airDrag = Math.exp(-0.22 * dt);
        this.ballVel.x *= airDrag;
        this.ballVel.z *= airDrag;
      }

      // Goalpost / crossbar collision checks
      for (const gx of [-PITCH_HALF_LENGTH, PITCH_HALF_LENGTH]) {
        for (const gz of [-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH]) {
          const dx = this.ballPos.x - gx;
          const dz = this.ballPos.z - gz;
          const d = Math.hypot(dx, dz);
          if (d < 0.34 && this.ballPos.y <= GOAL_HEIGHT + 0.2) {
            this.ballVel.x = -this.ballVel.x * 0.7;
            this.ballVel.z = -this.ballVel.z * 0.7;
            this.ballPos.x += Math.sign(dx || -gx) * 0.25;
            stadiumAudio.playPostClang();
            this.setCommentary('يا إلهي! الكرة ترتطم بالقائم!', 'high', true);
            this.trauma = Math.min(1, this.trauma + 0.35);
          }
        }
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
        this.winBall(taker);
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
    let targetX = this.ballPos.x * 0.72;
    let targetY = 23.5;
    let targetZ = 37.5 + this.ballPos.z * 0.24;
    let lookX = this.ballPos.x * 0.85;
    let lookZ = this.ballPos.z * 0.55;

    if (this.cameraMode === 'dynamic') {
      targetX = this.ballPos.x * 0.84;
      targetY = 16.5;
      targetZ = 27 + this.ballPos.z * 0.35;
      lookX = this.ballPos.x * 0.92;
      lookZ = this.ballPos.z * 0.7;
    } else if (this.cameraMode === 'wide') {
      targetX = this.ballPos.x * 0.42;
      targetY = 33;
      targetZ = 52;
      lookX = this.ballPos.x * 0.6;
      lookZ = 0;
    }

    // Goal celebration zoom
    if (this.goalResetTimer > 0) {
      targetX = this.ballPos.x * 0.9;
      targetY = 11.5;
      targetZ = 18;
      lookX = this.ballPos.x;
      lookZ = this.ballPos.z;
    }

    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, targetX, 5.5, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, targetY, 5.5, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, targetZ, 5.5, dt);

    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, lookX, 7.5, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, lookZ, 7.5, dt);

    // Trauma camera shake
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
