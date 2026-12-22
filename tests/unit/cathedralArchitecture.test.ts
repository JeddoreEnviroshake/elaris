import * as THREE from 'three';
import { expect, it } from 'vitest';
import { WATER_TEMPLE_LAYOUT } from '../../src/content/waterTemple';
import { createTempleShell, updateTempleShell } from '../../src/three/templePlaceholders/shell';
import { waterValvePlaceholder } from '../../src/three/templePlaceholders/waterValve';

it('cuts away the cathedral windows overhead and keeps the tiled floor in both views', () => {
  const shell = createTempleShell(WATER_TEMPLE_LAYOUT);
  const floor = shell.getObjectByName('temple.shell.floor') as THREE.InstancedMesh;
  const walls = shell.getObjectByName('temple.shell.walls') as THREE.InstancedMesh;
  const glass = shell.getObjectByName('cathedral.glass')!;
  expect(floor.geometry.getAttribute('position').count).toBe(6);
  expect(walls.geometry.getAttribute('position').count).toBeLessThanOrEqual(72);
  for (const firstPerson of [false, true]) {
    updateTempleShell(shell, firstPerson);
    const visible: THREE.Object3D[] = [];
    shell.traverseVisible(object => visible.push(object));
    expect(visible.includes(glass)).toBe(firstPerson);
    expect(visible.includes(floor)).toBe(true);
  }
});

it('moves the valve float between three distinct marks and back on refill', () => {
  const def = WATER_TEMPLE_LAYOUT.parts.find(part => part.kind === 'water-valve')!;
  const group = waterValvePlaceholder.create(def);
  const float = group.getObjectByName('tide-float')!;
  const initial = float.position.y;
  const heights = (['low', 'mid', 'high'] as const).map(level => {
    waterValvePlaceholder.update(group, def, {kind:'water-valve', level, resetAtTick:null}, 0, true);
    return float.position.y;
  });
  expect(heights[0]!).toBeLessThan(heights[1]!);
  expect(heights[1]!).toBeLessThan(heights[2]!);
  expect(float.position.y).toBe(initial);
});
