import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  adaptMixamoClipForRig,
  ANIMATION_MANIFEST,
  computePlayerHeightScaleFactor,
  HAIR_MANIFEST,
  PLAYER_MODEL_MANIFEST,
  retargetMixamoClipToAvery,
  selectModelSpecForOfficial,
  selectModelSpecForPlayer,
  trimAnimationClip,
} from './characterAssets';
import { CLUBS } from './data';

test('model manifest contains only genuine footballer GLBs and zero casual avatars', () => {
  assert.equal(PLAYER_MODEL_MANIFEST.length, 5);
  const excludedCasual = new Set([
    'remy',
    'alex',
    'lewis',
    'david',
    'joe',
    'josh',
    'michelle',
    'soldier',
    'sporty_granny',
    'ybot',
    'xbot',
    'big_vegas',
    'akai',
  ]);
  const uniqueIds = new Set(PLAYER_MODEL_MANIFEST.map((m) => m.id));
  assert.equal(uniqueIds.size, PLAYER_MODEL_MANIFEST.length);

  for (const m of PLAYER_MODEL_MANIFEST) {
    assert.equal(excludedCasual.has(m.id), false, `Casual model ${m.id} must not exist`);
    assert.ok(m.boneCount >= 53, `${m.id} must have >=53 bones`);
    assert.ok(m.skinnedMeshCount >= 6, `${m.id} must have SkinnedMeshes`);
    assert.equal(m.hasSkinWeights, true);
    assert.equal(m.hasSeparateKitMaterials, true);
    assert.ok(m.license.length > 0);
    const localPath = path.join(process.cwd(), 'public', m.url);
    assert.ok(fs.existsSync(localPath), `Missing model file on disk: ${localPath}`);
  }

  for (const hair of HAIR_MANIFEST) {
    const localHair = path.join(process.cwd(), 'public', hair.url);
    assert.ok(fs.existsSync(localHair), `Missing hair file on disk: ${localHair}`);
  }

  for (const anim of ANIMATION_MANIFEST) {
    const localAnim = path.join(process.cwd(), 'public', anim.url);
    assert.ok(fs.existsSync(localAnim), `Missing animation file on disk: ${localAnim}`);
  }
});

test('selectModelSpecForPlayer and selectModelSpecForOfficial strictly assign footballer models', () => {
  const club = CLUBS[0];
  const homeIds = new Set<string>();
  const awayIds = new Set<string>();
  for (let i = 0; i < 11; i++) {
    const p = club.roster[i] ?? club.roster[0];
    const h = selectModelSpecForPlayer(p, 'home', i, i === 0);
    const a = selectModelSpecForPlayer(p, 'away', i, i === 0);
    homeIds.add(h.id);
    awayIds.add(a.id);
    assert.equal(h.hasSeparateKitMaterials, true);
    assert.equal(a.hasSeparateKitMaterials, true);
  }
  assert.ok(homeIds.size >= 4, `Expected >=4 footballer models on home squad, got ${homeIds.size}`);
  assert.ok(awayIds.size >= 4, `Expected >=4 footballer models on away squad, got ${awayIds.size}`);

  const ref = selectModelSpecForOfficial('referee');
  const linesman = selectModelSpecForOfficial('linesman');
  assert.equal(ref.rigFamily, 'avery');
  assert.equal(linesman.rigFamily, 'avery');
});

test('computePlayerHeightScaleFactor keeps players in realistic football height range', () => {
  const club = CLUBS[0];
  for (const spec of PLAYER_MODEL_MANIFEST) {
    const h = computePlayerHeightScaleFactor(spec, club.roster[0], false);
    assert.ok(h >= 1.84 && h <= 2.14, `Unexpected height ${h} for ${spec.id}`);
  }
});

test('trimAnimationClip, adaptMixamoClipForRig, and retargetMixamoClipToAvery preserve upright run/strafe and ground dives/tackles', async () => {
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
    return loader.parseAsync(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      '',
    );
  };

  const [bryceGlb, averyGlb, runGlb, strafeGlb, diveGlb, tackleGlb] = await Promise.all([
    loadGlb('/assets/models/players/bryce.glb'),
    loadGlb('/assets/models/players/avery_pro.glb'),
    loadGlb('/assets/animations/run.glb'),
    loadGlb('/assets/animations/strafe_left_walk.glb'),
    loadGlb('/assets/animations/gk_diving_save.glb'),
    loadGlb('/assets/animations/tackle.glb'),
  ]);

  const rawRun = runGlb.animations[0];
  const rawStrafe = strafeGlb.animations[0];
  const rawDive = trimAnimationClip(diveGlb.animations[0], 0.92, 2.35, 'trimmed_dive');
  const rawTackle = trimAnimationClip(tackleGlb.animations[0], 0.18, 1.35, 'trimmed_tackle');
  assert.ok(rawDive.duration >= 1.2 && rawDive.duration <= 1.6);
  assert.ok(rawTackle.duration >= 1.0 && rawTackle.duration <= 1.3);

  // Mixamo Bryce run stands upright without root XZ drift
  const bryceRun = adaptMixamoClipForRig(rawRun, bryceGlb.scene, 'bryce_run', false);
  assert.ok(bryceRun.tracks.length >= 30);
  assert.equal(bryceRun.tracks.some((t) => t.name.endsWith('.position')), false);

  const bryceMixer = new THREE.AnimationMixer(bryceGlb.scene);
  bryceMixer.clipAction(bryceRun).play();
  bryceMixer.update(0.35);
  bryceGlb.scene.updateMatrixWorld(true);
  let bryceHeadY = 0;
  let bryceFootY = 0;
  bryceGlb.scene.traverse((o) => {
    if (!(o as THREE.Bone).isBone) return;
    const p = new THREE.Vector3();
    o.getWorldPosition(p);
    if (/head$/i.test(o.name)) bryceHeadY = p.y;
    if (/leftfoot$/i.test(o.name)) bryceFootY = p.y;
  });
  assert.ok(bryceHeadY > bryceFootY + 0.8, `Expected bryce upright (headY=${bryceHeadY.toFixed(2)})`);

  // Helper to measure Avery head/pelvis world Y after applying retargeted clip at sampleTime
  const measureAveryAt = (clip: THREE.AnimationClip, sampleTime: number) => {
    const mixer = new THREE.AnimationMixer(averyGlb.scene);
    const action = mixer.clipAction(clip);
    action.play();
    mixer.update(sampleTime);
    averyGlb.scene.updateMatrixWorld(true);
    let headY = 0;
    let pelvisY = 0;
    let footY = 0;
    averyGlb.scene.traverse((o) => {
      if (!(o as THREE.Bone).isBone) return;
      const p = new THREE.Vector3();
      o.getWorldPosition(p);
      if (o.name === 'head') headY = p.y;
      if (o.name === 'pelvis') pelvisY = p.y;
      if (o.name === 'foot_l') footY = p.y;
    });
    mixer.stopAllAction();
    return { headY, pelvisY, footY };
  };

  // Upright lateral strafe on Avery
  const averyStrafe = retargetMixamoClipToAvery(rawStrafe, bryceGlb.scene, averyGlb.scene, 'avery_strafe', false);
  assert.ok(averyStrafe.tracks.length >= 18);
  const strafePose = measureAveryAt(averyStrafe, 0.25);
  assert.ok(
    strafePose.headY > strafePose.footY + 0.9,
    `Expected Avery strafe upright (headY=${strafePose.headY.toFixed(2)}, footY=${strafePose.footY.toFixed(2)})`,
  );

  // Diving save & slide tackle on Avery drop pelvis/head onto turf horizontally when keepHipsY=true
  const averyDive = retargetMixamoClipToAvery(rawDive, bryceGlb.scene, averyGlb.scene, 'avery_dive', true);
  assert.ok(averyDive.tracks.some((t) => t.name === 'pelvis.position'));
  const diveMid = measureAveryAt(averyDive, 0.75);
  assert.ok(
    diveMid.pelvisY < 0.45 && diveMid.headY < 0.55,
    `Expected diving save to reach turf horizontally (diveHead=${diveMid.headY.toFixed(2)}, divePelvis=${diveMid.pelvisY.toFixed(2)})`,
  );

  const averyTackle = retargetMixamoClipToAvery(rawTackle, bryceGlb.scene, averyGlb.scene, 'avery_tackle', true);
  const tackleMid = measureAveryAt(averyTackle, 0.55);
  assert.ok(
    tackleMid.pelvisY < 0.45 && tackleMid.headY < 0.65,
    `Expected slide tackle to drop close to turf (tackleHead=${tackleMid.headY.toFixed(2)}, tacklePelvis=${tackleMid.pelvisY.toFixed(2)})`,
  );

  // Verify newly added Phase 2 Mixamo clips (stop, 180 turn, finesse crescent kick, spin, GK directing) retarget upright without NaNs
  assert.ok(ANIMATION_MANIFEST.length >= 40, `Expected >= 40 clips in ANIMATION_MANIFEST, got ${ANIMATION_MANIFEST.length}`);
  const phase2ClipFiles = [
    '/assets/animations/run_to_stop.glb',
    '/assets/animations/quick_180_turn.glb',
    '/assets/animations/turn_left.glb',
    '/assets/animations/inside_crescent_kick.glb',
    '/assets/animations/soccer_spin.glb',
    '/assets/animations/gk_directing.glb',
  ];
  for (const clipPath of phase2ClipFiles) {
    const glb = await loadGlb(clipPath);
    assert.ok(glb.animations.length > 0, `Missing animation track inside ${clipPath}`);
    const retargeted = retargetMixamoClipToAvery(glb.animations[0], bryceGlb.scene, averyGlb.scene, `test_${path.basename(clipPath)}`, false);
    assert.ok(retargeted.tracks.length >= 16, `Too few tracks for ${clipPath}`);
    const pose = measureAveryAt(retargeted, Math.min(0.25, retargeted.duration * 0.5));
    assert.ok(Number.isFinite(pose.headY) && Number.isFinite(pose.footY));
    assert.ok(
      pose.headY > pose.footY + 0.85,
      `Expected ${clipPath} upright on Avery (headY=${pose.headY.toFixed(2)}, footY=${pose.footY.toFixed(2)})`,
    );
  }
});

