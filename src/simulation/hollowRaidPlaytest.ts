import { TICKS_PER_SECOND, gameToolDefinition } from '../config/balance';
import { DEFAULT_WORLD_SEED, TILE_SIZE, WORLD_TILES } from '../config/platform';
import { createOpeningChapter } from '../content/onboarding';
import { enterWorldArea } from './areas';
import { markRaidBundlePaid } from './hollowHunts';
import { canRaidEmergeAt, RAID_EMERGENCE_WARNING_TICKS } from './raids';
import { createInitialState, type GameState, type RaiderKindId } from './state';
import { dangerPhaseTicks, startDangerPhaseNow, survivalSchedule } from './survivalCycle';

const roster = [
  { kindId: 'scavenger', dx: -1, dy: -5 },
  { kindId: 'breaker', dx: 0, dy: -8 },
  { kindId: 'stalker', dx: 2, dy: -7 },
  { kindId: 'spitter', dx: -2, dy: -7 },
] as const satisfies readonly { kindId: RaiderKindId; dx: number; dy: number }[];
const cover = [{ dx: -5, dy: -2 }, { dx: -4, dy: -2 }, { dx: -3, dy: -2 }];

/** A repeatable head-to-head encounter using the normal night and emergence rules. */
export function createHollowRaidPlaytest(): GameState {
  const state = createInitialState(DEFAULT_WORLD_SEED);
  state.onboarding = createOpeningChapter(state.seed, true);
  enterWorldArea(state, 1, 0);
  state.wildCreatures = [];
  state.gameBalance.defense.roamersPerArea = 0;
  state.gameBalance.camera.yawTenths = 0;
  state.gameBalance.raid.dangerPhaseSecondsByThreat.raid = 75;
  state.gameBalance.raid.targetPriority = 'player-first';
  state.player.maxHp = state.player.hp = 180;
  state.player.facing = 'up';

  const position = (tile: number) => (tile + .5) * TILE_SIZE;
  // Search the bundled world for dry, unobstructed ground for both the roster
  // and its cover, so the normal emergence checks still apply in the preview.
  const offsets = [...roster, ...cover, { dx: 0, dy: 0 }, { dx: -4, dy: 0 }, { dx: 2, dy: 0 }];
  let site: { x: number; y: number } | undefined;
  for (let y = 66; y < WORLD_TILES - 12 && !site; y += 3) {
    for (let x = 51; x < WORLD_TILES - 12; x += 3) {
      if (offsets.every(({ dx, dy }) => canRaidEmergeAt(state, position(x + dx), position(y + dy), 0))) {
        site = { x, y };
        break;
      }
    }
  }
  if (!site) throw new Error('The Hollow playtest could not find clear ground.');
  state.player.x = position(site.x);
  state.player.y = position(site.y);
  for (const { dx, dy } of cover) {
    state.buildings.push({ id: `building-${state.nextEntityId++}`, definitionId: 'stone-wall',
      tileX: site.x + dx, tileY: site.y + dy, boundaryEdge: 'north' });
  }

  const bow = gameToolDefinition(state, 'bow');
  state.equippedToolId = `tool-${state.nextEntityId++}`;
  state.tools.push({ instanceId: state.equippedToolId, definitionId: 'bow', durability: bow.maxDurability,
    maxDurability: bow.maxDurability, powerRank: 0, speedRank: 0, durabilityRank: 0 });
  state.inventory.arrow = 36;
  state.inventoryStacks.arrow = [36];

  const raid = state.gameBalance.raid;
  state.tick = raid.safePhaseSeconds * TICKS_PER_SECOND + dangerPhaseTicks(raid, 0);
  startDangerPhaseNow(state);
  const { cycleIndex } = survivalSchedule(state);
  state.raidCycleIndex = cycleIndex;
  // Practice pays nothing: every kind's share of this night is already spent.
  for (const { kindId } of roster) markRaidBundlePaid(state, kindId);
  state.raidSettledAreaKeys = [state.currentArea.key];
  state.raidEmergences = roster.map(({ kindId, dx, dy }, index) => {
    const warningAtTick = state.tick + 4 * TICKS_PER_SECOND + index * 14;
    return { id: `raider-${state.nextEntityId++}`, areaKey: state.currentArea.key, cycleIndex, kindId,
      x: position(site.x + dx), y: position(site.y + dy), level: 1, warningAtTick,
      emergesAtTick: warningAtTick + RAID_EMERGENCE_WARNING_TICKS };
  });
  return state;
}
