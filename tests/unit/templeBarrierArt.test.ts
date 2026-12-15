import { expect, it } from 'vitest';
import { EARTH_TEMPLE_LAYOUT } from '../../src/content/earthTemple';
import { initialPartState, strikeBarrier } from '../../src/simulation/templeParts';
import { EarthTemplePartArt } from '../../src/three/earthTempleArt';

it.each([
  ['r-root', 'axe'], ['r-crack', 'pick'], ['r-bramble-1b', 'sickle'],
])('%s visibly loses geometry on each strike, including on reload', (id, tool) => {
  const def = EARTH_TEMPLE_LAYOUT.parts.find(part => part.id === id)!;
  if (def.kind !== 'cracked-wall' && def.kind !== 'root-barrier' && def.kind !== 'bramble') throw Error(id);
  const state = initialPartState(def, false, 0);
  const art = new EarthTemplePartArt(def.kind);
  function visiblePieces(model: EarthTemplePartArt) {
    model.setPartState(state, 0, def);
    let count = 0;
    model.root.traverseVisible(child => { if (child.type === 'Mesh') count++; });
    return count;
  }
  let before = visiblePieces(art);
  for (let i = 0; i < def.hits; i++) {
    expect(strikeBarrier(def, state, tool).ok).toBe(true);
    const after = visiblePieces(art);
    expect(after).toBeLessThan(before);
    expect(visiblePieces(new EarthTemplePartArt(def.kind))).toBe(after);
    before = after;
  }
  expect(before).toBe(0);
});
