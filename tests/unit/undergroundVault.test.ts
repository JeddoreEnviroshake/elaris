import { expect, it } from 'vitest';
import { EARTH_TEMPLE_LAYOUT } from '../../src/content/earthTemple';
import { AIR_TEMPLE_LAYOUT } from '../../src/content/airTemple';
import { createTempleShell, updateTempleShell } from '../../src/three/templePlaceholders/shell';
import { undergroundVault } from '../../src/three/undergroundVault';

it('cuts away the Earth vault overhead and keeps the Air sky open', () => {
  const earth = createTempleShell(EARTH_TEMPLE_LAYOUT);
  const vault = earth.getObjectByName('underground.vault')!;
  expect(vault.getObjectByName('deep.carvings.carved')).toBeTruthy();
  updateTempleShell(earth, false);
  expect(vault.visible).toBe(false);
  updateTempleShell(earth, true);
  expect(vault.visible).toBe(true);
  expect(createTempleShell(AIR_TEMPLE_LAYOUT).getObjectByName('underground.vault')).toBeUndefined();
});

it('keeps cave canopy draw count independent of perimeter length', () => {
  const walls = Array.from({length:120}, (_, x) => ({ x, z: 17 }));
  expect(undergroundVault('cave', walls).children).toHaveLength(3);
});
