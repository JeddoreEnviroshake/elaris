import * as THREE from 'three';
import { expect, it } from 'vitest';
import { AIR_TEMPLE_LAYOUT } from '../../src/content/airTemple';
import { TempleExterior } from '../../src/three/templeExteriors';
import { createTempleShell, updateTempleShell } from '../../src/three/templePlaceholders/shell';
import { stormRingPlaceholder } from '../../src/three/templePlaceholders/stormRing';

it('turns the gate wheel and respects reduced motion', () => {
  const gate = new TempleExterior('air');
  const wheel = gate.root.getObjectByName('storm-crown.vanes')!;
  gate.update(4, false);
  expect(wheel.rotation.z).not.toBe(0);
  gate.update(5, true);
  expect(wheel.rotation.z).toBe(0);
});

it('keeps the skyline out of the overhead camera without hiding the floor', () => {
  const shell = createTempleShell(AIR_TEMPLE_LAYOUT);
  const sky = shell.getObjectByName('storm-crown.skyline')!;
  const wheels = sky.children.filter(part => part.name === 'storm-crown.vanes');
  expect(wheels).toHaveLength(2);
  updateTempleShell(shell, true, 5);
  expect(sky.visible).toBe(true);
  expect(wheels.every(wheel => wheel.rotation.z !== 0)).toBe(true);
  updateTempleShell(shell, false);
  expect(sky.visible).toBe(false);
  expect(shell.getObjectByName('temple.shell.floor')!.visible).toBe(true);
});

it('marks the exact bounds of each rectangular strike and changes color on warning', () => {
  for (const def of AIR_TEMPLE_LAYOUT.parts) {
    if (def.kind !== 'storm-ring') continue;
    const group = stormRingPlaceholder.create(def);
    const mesh = group.getObjectByName('ring') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    const bounds = new THREE.Box3().setFromObject(group);
    const {x, y, w, h} = def.rect;
    expect(bounds.min.x).toBeCloseTo(x);
    expect(bounds.min.z).toBeCloseTo(y);
    expect(bounds.max.x).toBeCloseTo(x+w);
    expect(bounds.max.z).toBeCloseTo(y+h);
    const idle = mesh.material.color.getHex();
    for (const warning of [true, false]) {
      stormRingPlaceholder.update(group, def, {kind:'storm-ring', nextStrikeTick:120, warning}, 60, true);
      expect(mesh.material.color.getHex() === idle).toBe(!warning);
    }
  }
});
