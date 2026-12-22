import { FIRE_TEMPLE_LAYOUT } from '../content/fireTemple';
import { isCinderColossus, type TempleInstanceState, type TempleProgress } from '../content/temples';
import type { TemplePartDefinitionOf, TemplePartStateOf } from '../content/templeParts';
import { COLOSSUS } from './cinderColossus';
import type { GameState } from './state';
import { partActive, rectContainsTile } from './templeParts';

/**
 * Where the route beacon stands in the Fire Temple: the one thing the player
 * needs next (temple-signs-plan.md Phase 4). Whichever wing they walked into
 * leads; from the Forge Hall it is the first wing whose furnace is still cold.
 * When MP is too low for the next blow, the next thing needed is the well.
 * Null when nothing useful can be marked. Reads only; positions come from the layout.
 */
type Tile = { x: number; y: number };

/** Lighting a brazier with Bolt costs this much, so the refill hint leaves room for it. */
const BOLT_MP = 2;
/** The mouth of each wing, seen from the Forge Hall and walked back to when the wing is done. */
const WINGS = [
  { prefix: 'b-', furnace: 'b-furnace', mouth: { x: 67, y: 107 } },
  { prefix: 'm-', furnace: 'm-furnace', mouth: { x: 93, y: 107 } },
  { prefix: 'c-', furnace: 'c-furnace', mouth: { x: 71, y: 95 } },
] as const;

const defs = new Map(FIRE_TEMPLE_LAYOUT.parts.map(def => [def.id, def]));
function at(id: string): Tile {
  const def = defs.get(id)!;
  const rect = 'rect' in def ? def.rect : { x: def.x, y: def.y, w: def.w ?? 1, h: def.h ?? 1 };
  return { x: rect.x + Math.floor((rect.w - 1) / 2), y: rect.y + Math.floor((rect.h - 1) / 2) };
}

export function fireRouteTarget(state: GameState, instance: TempleInstanceState, progress: TempleProgress, tile: Tile): Tile | null {
  const on = (id: string) => partActive(instance.parts[id], state.tick);
  const { mana, maxMana } = state.player;
  const seal = (id: string, well: string) => mana < (defs.get(id) as TemplePartDefinitionOf<'seal-stone'>).minDamage ? at(well) : at(id);
  const room = FIRE_TEMPLE_LAYOUT.chambers.find(chamber => chamber.rooms.some(rect => rectContainsTile(rect, tile.x, tile.y)))?.id;
  if (room === 'secret') return null;

  // The way home: the Updraft, the Long Flue, then the lava moat.
  if (progress.bossDefeated) {
    if (!progress.rewardClaimed) return at('updraft');
    if (room !== 'exit') return null;
    if (tile.x < 121 && tile.y < 17) return { x: 122, y: 11 };
    return tile.y < 137 ? { x: 122, y: 138 } : { x: 86, y: 138 };
  }

  if (!room) return null;

  if (!on('ash-seal') && !on('ash-door')) return seal('ash-seal', 'ash-well');

  if (WINGS.some(wing => !on(wing.furnace)) && !on('forge-door')) {
    const inside = WINGS.find(wing => room.startsWith(wing.prefix));
    if (inside && on(inside.furnace)) return inside.mouth;
    if (!inside && tile.y >= 120) return { x: 80, y: 118 };
    const wing = inside ?? WINGS.find(entry => !on(entry.furnace))!;
    if (!inside) return wing.mouth;
    if (wing.prefix === 'b-') return braziersStep(on);
    if (wing.prefix === 'm-') return measureStep();
    return coolingStep();
  }

  // Forge door, forge floor, antechamber, arena.
  const boss = instance.boss;
  if (room === 'colossus') {
    if (!isCinderColossus(boss) || !boss.awake) return tile.y >= 45 ? { x: 89, y: 44 } : null;
    if (boss.phase === 'overheated') return mana < COLOSSUS.coreMinDamage ? at('a-well') : null;
    const cold = ['a-brazier-w', 'a-brazier-n', 'a-brazier-e'].filter(id => !on(id));
    // Enough for every brazier still cold and the blow that follows.
    if (mana < Math.min(maxMana, COLOSSUS.coreMinDamage + cold.length * BOLT_MP)) return at('a-well');
    return cold.length ? at(cold[0]!) : null;
  }
  if (room !== 'forge') return tile.y >= 120 ? { x: 80, y: 118 } : at('forge-door');
  if (tile.y >= 62) return at('f-valve');
  return on('f-seal') ? at('f-door') : seal('f-seal', 'f-well');

  function braziersStep(lit: typeof on): Tile | null {
    if (!lit('b-slit-door')) return at(['b-slit-1', 'b-slit-2', 'b-slit-3', 'b-slit-4'].find(id => !lit(id)) ?? 'b-slit-door');
    if (!lit('b-mural-door')) return at(['b-ember', 'b-ash', 'b-flame'].find(id => !lit(id)) ?? 'b-mural-door');
    const bramble = instance.parts['b-chain-9'];
    // Once it burns, the fire running along the ledge is the thing to watch.
    return bramble?.kind === 'bramble' && bramble.phase === 'intact' ? at('b-chain-9') : null;
  }
  function measureStep(): Tile {
    if (!on('m-door-1')) return seal('m-seal-1', 'm-well-1');
    // The high seal takes a full bar, and leaves the player near empty for the low one.
    if (!on('m-seal-high') && !on('m-door-2')) return seal('m-seal-high', 'm-well-2');
    if (!on('m-seal-low') && !on('m-door-2')) return seal('m-seal-low', 'm-well-2');
    return mana < BOLT_MP ? at('m-well-2') : at('m-furnace');
  }
  function coolingStep(): Tile {
    if (tile.y >= 79) return at('c-valve-a');
    if (tile.y >= 69) return at('c-valve-b');
    if (tile.y >= 56) return { x: 71, y: 54 };
    if (on('c-furnace-door')) return at('c-furnace');
    // Push the block to the lava's edge, cool the lane, then push it onto the plate.
    const block = instance.parts['c-block'] as TemplePartStateOf<'push-block'>;
    const lane = (defs.get('c-crust-c') as TemplePartDefinitionOf<'bridge'>).rect;
    if (block.tileY > lane.y + lane.h) return { x: block.tileX, y: block.tileY };
    return on('c-crust-c') || block.tileY < lane.y ? at('c-plate') : at('c-valve-c');
  }
}
