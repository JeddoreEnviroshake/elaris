import * as THREE from 'three';
import { AIR_TEMPLE_LAYOUT } from '../../content/airTemple';
import type { TempleInstanceState, TempleLayout } from '../../content/temples';
import type { TempleWaterFloor } from '../../content/templeParts';
import { rectContainsTile, waterFloorState } from '../../simulation/templeParts';
import { createAirCloudMap } from '../airTempleArt';
import { createTempleWaterMap } from '../waterTempleArt';
import { box } from './shared';

/**
 * Water surfaces use the floor's authored geometry and live valve level:
 *   passage flooded: a translucent block of water to the ceiling (solid);
 *   pool flooded: a water surface over the floor;
 *   pontoon afloat: a plank deck level with the floor; sunk: down its shaft.
 * Existing chasm planes read as deep water or, in the Air Temple, clouds.
 */
export function createWaterFloorPlaceholder(layout: TempleLayout): THREE.Group {
  const root = new THREE.Group(); root.name = 'temple.water';
  const waterMap = createTempleWaterMap();
  const cloudMap = layout === AIR_TEMPLE_LAYOUT ? createAirCloudMap() : undefined;
  const mapOwners = new Set<THREE.DataTexture>();
  const createSurface: WaterSurface = (geometry, w, h, color, opacity, map = waterMap) => {
    const mesh = new THREE.Mesh(geometry,
      new THREE.MeshBasicMaterial({ map, color, opacity, transparent: true, depthWrite: false }));
    if (mapOwners.has(map)) mesh.userData.sharedModelTextures = true;
    mapOwners.add(map);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, w / 4), uv.getY(i) * Math.max(1, h / 4));
    return mesh;
  };
  const shafts = (layout.waterFloors ?? []).filter(floor => floor.kind === 'pontoon').map(floor => floor.rect);
  for (const rect of layout.chasms) {
    if (shafts.some(shaft => shaft.x === rect.x && shaft.y === rect.y && shaft.w === rect.w && shaft.h === rect.h)) continue;
    const surface = createSurface(new THREE.PlaneGeometry(rect.w, rect.h), rect.w, rect.h, cloudMap ? 0xdce5f6 : 0x769aba, .82, cloudMap);
    if (cloudMap) {
      const pos = surface.geometry.getAttribute('position'), uv = surface.geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, (rect.x + rect.w / 2 + pos.getX(i)) / 24, (rect.y + rect.h / 2 - pos.getY(i)) / 24);
      }
    }
    surface.rotation.x = -Math.PI / 2; surface.position.set(rect.x + rect.w / 2, -.03, rect.y + rect.h / 2);
    surface.name = 'temple.water.deep'; root.add(surface);
  }
  for (const floor of layout.waterFloors ?? []) root.add(createFloor(floor, createSurface));
  return root;
}

type WaterSurface = (geometry: THREE.BufferGeometry, w: number, h: number, color: number, opacity: number,
  map?: THREE.DataTexture) => THREE.Mesh;

function createFloor(floor: TempleWaterFloor, createSurface: WaterSurface): THREE.Group {
  const group = new THREE.Group(); group.name = `temple.water.${floor.id}`;
  const { x, y, w, h } = floor.rect;
  group.position.set(x + w / 2, 0, y + h / 2);
  if (floor.kind === 'pontoon') {
    const deck = box(w - .1, .14, h - .1, 0x93764d); deck.name = 'deck'; group.add(deck);
    for (let row = 0; row < h; row++) {
      const seam = box(w - .2, .02, .04, 0xb19c6d); seam.position.set(0, .08, row - h / 2 + .5); deck.add(seam);
    }
    const water = createSurface(new THREE.PlaneGeometry(w, h), w, h, 0x8fbac8, .7);
    water.rotation.x = -Math.PI / 2; water.name = 'water'; group.add(water);
  } else {
    const tall = floor.kind === 'passage';
    const water = createSurface(new THREE.BoxGeometry(w, tall ? 2.6 : .5, h), w, h, tall ? 0xb6d7e7 : 0x91bfce, tall ? .55 : .7);
    water.name = 'water'; water.receiveShadow = true; water.position.y = tall ? 1.3 : .2; group.add(water);
  }
  group.userData.floor = floor;
  return group;
}

export function updateWaterFloorPlaceholder(root: THREE.Group, instance: TempleInstanceState, tick: number, reducedMotion = false): void {
  for (const group of root.children) {
    const floor = group.userData.floor as TempleWaterFloor | undefined;
    if (!floor) continue;
    const valve = instance.parts[floor.valve];
    if (valve?.kind !== 'water-valve') continue;
    const now = waterFloorState(floor, valve.level);
    const water = group.getObjectByName('water');
    const ripple = reducedMotion ? 0 : Math.sin(tick * .05 + floor.rect.x) * .02;
    if (floor.kind === 'pontoon') {
      const deck = group.getObjectByName('deck')!;
      deck.position.y = now === 'afloat' ? .02 + ripple : -1.1;
      if (water) { water.visible = now === 'afloat'; water.position.y = -.05; }
    } else if (water) {
      water.visible = now === 'flooded';
      if (floor.kind === 'pool') water.position.y = .2 + ripple;
    }
  }
}

/** For tests and tooling: is this tile one of the layout's water floors? */
export function waterFloorCovers(layout: TempleLayout, tileX: number, tileY: number): boolean {
  return (layout.waterFloors ?? []).some(floor => rectContainsTile(floor.rect, tileX, tileY));
}
