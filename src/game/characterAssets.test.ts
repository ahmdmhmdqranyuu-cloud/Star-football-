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
  PLAYER_MODEL_MANIFEST,
  selectModelSpecForOfficial,
  selectModelSpecForPlayer,
} from './characterAssets';
import { CLUBS } from './data';

test('model manifest defines >= 10 realistic athletic humanoid characters with no non-athletic placeholders', () => {
  assert.ok(PLAYER_MODEL_MANIFEST.length >= 12);
  const excluded = new Set(['soldier', 'sporty_granny', 'ybot', 'xbot', 'big_vegas', 'akai']);
  const uniqueIds = new Set(PLAYER_MODEL_MANIFEST.map((m) => m.id));
  assert.equal(uniqueIds.size, PLAYER_MODEL_MANIFEST.length);
  for (const m of PLAYER_MODEL_MANIFEST) {
    assert.equal(excluded.has(m.id), false, `Excluded model ${m.id} must not exist`);
    assert.ok(m.boneCount > 17, `${m.id} must have >17 bones`);
    assert.ok(m.skinnedMeshCount >= 1, `${m.id} must have SkinnedMesh`);
    assert.equal(m.hasSkinWeights, true);
    assert.ok(m.license.length > 0);
    const localPath = path.join(process.cwd(), 'public', m.url);
    assert.ok(fs.existsSync(localPath), `Missing model file on disk: ${localPath}`);
  }
  for (const anim of ANIMATION_MANIFEST) {
    const localAnim = path.join(process.cwd(), 'public', anim.url);
    assert.ok(fs.existsSync(localAnim), `Missing animation file on disk: ${localAnim}`);
  }
});

test('selectModelSpecForPlayer distributes >= 10 distinct 3D models across teams without repeating one model', () => {
  const club = CLUBS[0];
  const homeModels = new Set<string>();
  const awayModels = new Set<string>();
  for (let i = 0; i < 11; i++) {
    const p = club.roster[i] ?? club.roster[0];
    homeModels.add(selectModelSpecForPlayer(p, 'home', i, i === 0).id);
    awayModels.add(selectModelSpecForPlayer(p, 'away', i, i === 0).id);
  }
  assert.ok(homeModels.size >= 11, `Expected 11 unique home models, got ${homeModels.size}`);
  assert.ok(awayModels.size >= 11, `Expected 11 unique away models, got ${awayModels.size}`);
  const ref = selectModelSpecForOfficial('referee');
  assert.ok(ref.boneCount >= 49);
});

test('computePlayerHeightScaleFactor keeps players in realistic football height range', () => {
  const club = CLUBS[0];
  for (const spec of PLAYER_MODEL_MANIFEST) {
    const h = computePlayerHeightScaleFactor(spec, club.roster[0], false);
    assert.ok(h >= 1.84 && h <= 2.14, `Unexpected height ${h} for ${spec.id}`);
  }
});

test('adaptMixamoClipForRig preserves upright orientation and strips root XZ translation for all Mixamo GLBs', async () => {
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

  const runGlb = await loadGlb('/assets/animations/run.glb');
  const rawRun = runGlb.animations[0];

  for (const spec of PLAYER_MODEL_MANIFEST) {
    if (spec.rigFamily !== 'mixamo') continue;
    const g = await loadGlb(spec.url);
    const adapted = adaptMixamoClipForRig(rawRun, g.scene, `${spec.id}_run`);
    assert.ok(adapted.tracks.length >= 30, `Too few matched tracks for ${spec.id}`);
    assert.equal(
      adapted.tracks.some((t) => t.name.endsWith('.position')),
      false,
      `${spec.id} must strip Hips.position to prevent root drift`,
    );

    const mixer = new THREE.AnimationMixer(g.scene);
    mixer.clipAction(adapted).play();
    mixer.update(0.35);
    g.scene.updateMatrixWorld(true);

    let headY = 0;
    let footY = 0;
    g.scene.traverse((o) => {
      if (!(o as THREE.Bone).isBone) return;
      const p = new THREE.Vector3();
      o.getWorldPosition(p);
      if (/head$/i.test(o.name)) headY = p.y;
      if (/leftfoot$/i.test(o.name)) footY = p.y;
    });
    assert.ok(
      headY > footY + 0.8,
      `Expected ${spec.id} to stand upright (headY=${headY.toFixed(2)} > footY=${footY.toFixed(2)})`,
    );
  }
});
