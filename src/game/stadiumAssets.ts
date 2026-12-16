import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type StadiumAssetId =
  | 'soccer_club_grounds'
  | 'stadium_kit_assembled'
  | 'polyfork_floodlight'
  | 'polyfork_match_goal'
  | 'polyfork_tunnel'
  | 'polyfork_dugout'
  | 'polyfork_sub_bench'
  | 'polyfork_bleacher'
  | 'polyfork_clubhouse'
  | 'club_stand_bay'
  | 'club_scoreboard'
  | 'stadium_kit_press_box'
  | 'stadium_kit_video_ribbon'
  | 'stadium_kit_video_cube'
  | 'stadium_kit_tunnel'
  | 'stadium_kit_padded_wall'
  | 'vinish_soccer_ball'
  | 'vinish_trophy'
  | 'club_training_corner';

export interface StadiumAssetEntry {
  id: StadiumAssetId;
  url: string;
  sourceLabel: string;
  stripPitchAndGoals?: boolean;
}

export const STADIUM_ASSET_CATALOG: StadiumAssetEntry[] = [
  {
    id: 'soccer_club_grounds',
    url: '/assets/models/stadium/soccer_club_grounds.glb',
    sourceLabel: '3dassets.dev Football/Soccer Club Grounds (19143)',
    stripPitchAndGoals: true,
  },
  {
    id: 'stadium_kit_assembled',
    url: '/assets/models/stadium/stadium_kit_assembled.glb',
    sourceLabel: '3dassets.dev Stadium Kit Assembled (22397)',
    stripPitchAndGoals: true,
  },
  {
    id: 'polyfork_floodlight',
    url: '/assets/models/stadium/polyfork_floodlight.glb',
    sourceLabel: 'polyfork.dev Floodlight Mast',
  },
  {
    id: 'polyfork_match_goal',
    url: '/assets/models/stadium/polyfork_match_goal.glb',
    sourceLabel: 'polyfork.dev Match Goal & Net',
  },
  {
    id: 'polyfork_tunnel',
    url: '/assets/models/stadium/polyfork_tunnel.glb',
    sourceLabel: 'polyfork.dev Players Tunnel',
  },
  {
    id: 'polyfork_dugout',
    url: '/assets/models/stadium/polyfork_dugout.glb',
    sourceLabel: 'polyfork.dev Team Dugout',
  },
  {
    id: 'polyfork_sub_bench',
    url: '/assets/models/stadium/polyfork_sub_bench.glb',
    sourceLabel: 'polyfork.dev Substitutes Bench',
  },
  {
    id: 'polyfork_bleacher',
    url: '/assets/models/stadium/polyfork_bleacher.glb',
    sourceLabel: 'polyfork.dev Bleacher Stand Run',
  },
  {
    id: 'polyfork_clubhouse',
    url: '/assets/models/stadium/polyfork_clubhouse.glb',
    sourceLabel: 'polyfork.dev Clubhouse',
  },
  {
    id: 'club_stand_bay',
    url: '/assets/models/stadium/club_stand_bay.glb',
    sourceLabel: '3dassets.dev Seated Stand Bay (19104)',
  },
  {
    id: 'club_scoreboard',
    url: '/assets/models/stadium/club_scoreboard.glb',
    sourceLabel: '3dassets.dev Scoreboard (19133)',
  },
  {
    id: 'stadium_kit_press_box',
    url: '/assets/models/stadium/stadium_kit_press_box.glb',
    sourceLabel: '3dassets.dev Press Box Cabin (22348)',
  },
  {
    id: 'stadium_kit_video_ribbon',
    url: '/assets/models/stadium/stadium_kit_video_ribbon.glb',
    sourceLabel: '3dassets.dev Video Ribbon (22358)',
  },
  {
    id: 'stadium_kit_video_cube',
    url: '/assets/models/stadium/stadium_kit_video_cube.glb',
    sourceLabel: '3dassets.dev Video Cube (22359)',
  },
  {
    id: 'stadium_kit_tunnel',
    url: '/assets/models/stadium/stadium_kit_tunnel.glb',
    sourceLabel: '3dassets.dev Stadium Tunnel (22353)',
  },
  {
    id: 'stadium_kit_padded_wall',
    url: '/assets/models/stadium/stadium_kit_padded_wall.glb',
    sourceLabel: '3dassets.dev Padded Perimeter Wall (22317)',
  },
  {
    id: 'vinish_soccer_ball',
    url: '/assets/models/stadium/vinish_soccer_ball.glb',
    sourceLabel: 'vinish.dev Soccer Ball',
  },
  {
    id: 'vinish_trophy',
    url: '/assets/models/stadium/vinish_trophy.glb',
    sourceLabel: 'vinish.dev Championship Trophy',
  },
  {
    id: 'club_training_corner',
    url: '/assets/models/stadium/club_training_corner.glb',
    sourceLabel: '3dassets.dev Football/Soccer Training Corner (19144)',
  },
];

const templateCache = new Map<StadiumAssetId, THREE.Group>();
const readyListeners = new Set<() => void>();
let preloadPromise: Promise<void> | null = null;
let assetsLoaded = false;

function stripConflictingAssemblyNodes(root: THREE.Object3D) {
  const skipPrefixes = [
    '000-full-marked-pitch',
    '000-gridiron-field',
    '001-full-size-goal',
    '002-full-size-goal',
    '003-corner-flag',
    '004-corner-flag',
    '005-corner-flag',
    '006-corner-flag',
    '001-gooseneck-goalpost',
    '002-goalpost-pad',
    '003-end-zone-pylon',
    '004-end-zone-pylon',
    '005-end-zone-pylon',
    '006-end-zone-pylon',
    '018-gooseneck-goalpost',
    '019-goalpost-pad',
    '020-end-zone-pylon',
    '021-end-zone-pylon',
    '022-end-zone-pylon',
    '023-end-zone-pylon',
    '009-play-clock',
    '026-play-clock',
    '035-chain-measuring-set',
    '036-down-marker',
  ];
  const toRemove: THREE.Object3D[] = [];
  root.traverse((obj) => {
    const name = obj.name || '';
    if (skipPrefixes.some((p) => name.startsWith(p))) {
      toRemove.push(obj);
    }
  });
  for (const obj of toRemove) {
    obj.removeFromParent();
  }
}

export function areStadiumAssetsReady(): boolean {
  return assetsLoaded;
}

export function getLoadedStadiumAssetIds(): StadiumAssetId[] {
  return Array.from(templateCache.keys());
}

export function onStadiumAssetsReady(cb: () => void): () => void {
  if (assetsLoaded) {
    cb();
    return () => {};
  }
  readyListeners.add(cb);
  return () => {
    readyListeners.delete(cb);
  };
}

export async function preloadStadiumAssets(): Promise<void> {
  if (assetsLoaded) return;
  if (preloadPromise) return preloadPromise;

  const loader = new GLTFLoader();
  preloadPromise = Promise.allSettled(
    STADIUM_ASSET_CATALOG.map(
      (entry) =>
        new Promise<void>((resolve) => {
          loader.load(
            entry.url,
            (gltf) => {
              if (entry.stripPitchAndGoals) {
                stripConflictingAssemblyNodes(gltf.scene);
              }
              gltf.scene.updateMatrixWorld(true);
              templateCache.set(entry.id, gltf.scene);
              resolve();
            },
            undefined,
            () => {
              resolve();
            },
          );
        }),
    ),
  ).then(() => {
    assetsLoaded = true;
    for (const cb of readyListeners) cb();
    readyListeners.clear();
  });

  return preloadPromise;
}

export function instantiateStadiumProp(
  id: StadiumAssetId,
  options?: {
    castShadow?: boolean;
    receiveShadow?: boolean;
    tintHex?: number;
  },
): { group: THREE.Group; disposables: { dispose: () => void }[] } | null {
  const tpl = templateCache.get(id);
  if (!tpl) return null;

  const clone = SkeletonUtils.clone(tpl) as THREE.Group;
  const disposables: { dispose: () => void }[] = [];

  clone.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.SkinnedMesh) {
      obj.frustumCulled = false;
    }
    obj.castShadow = options?.castShadow ?? false;
    obj.receiveShadow = options?.receiveShadow ?? false;
    if (options?.tintHex !== undefined && obj.material) {
      if (Array.isArray(obj.material)) {
        const cloned = obj.material.map((m) => {
          const nm = m.clone();
          if ('color' in nm && nm.color instanceof THREE.Color) {
            nm.color.setHex(options.tintHex!);
          }
          disposables.push(nm);
          return nm;
        });
        obj.material = cloned;
      } else {
        const nm = obj.material.clone();
        if ('color' in nm && nm.color instanceof THREE.Color) {
          nm.color.setHex(options.tintHex);
        }
        obj.material = nm;
        disposables.push(nm);
      }
    }
  });

  const group = new THREE.Group();
  group.add(clone);
  return { group, disposables };
}
