import { DEFAULT_WORLD_SEED, TILE_SIZE } from '../config/platform';
import { bell, bridgeStart, EMPTY_BASIN, FROSTMERE } from '../content/frostmere';
import { createOpeningChapter } from '../content/onboarding';
import { createInitialState, type GameState } from './state';
import { isLevitating } from './magicStatus';

export function createFrostmerePlaytest(start: string) {
  const state = createInitialState(DEFAULT_WORLD_SEED);
  state.onboarding = createOpeningChapter(state.seed, true);
  state.currentArea = { key: start === 'empty' ? EMPTY_BASIN : FROSTMERE,
    x: 1, y: 0, name: 'Frostmere Basin', theme: 'meadow', seed: state.seed };
  state.resourceNodes = [];
  state.buildings = [];
  state.wildCreatures = [];
  state.gameBalance.defense.roamersPerArea = 0;
  state.gameBalance.outlands.sitesPerArea = 0;
  state.gameBalance.camera.yawTenths = 0;
  state.unlockedMagic = ['levitation'];
  state.magicSlots = [{ spell: 'levitation', runes: [] }, null, null, null];
  state.selectedMagic = 'levitation';
  const spawn = start === 'bridge' ? bridgeStart : start === 'island' ? { x: 81, y: 85, elevation: 2400 }
    : { x: 81, y: 140, elevation: 0 };
  Object.assign(state.player, { x: spawn.x * TILE_SIZE, y: spawn.y * TILE_SIZE,
    elevation: spawn.elevation, facing: 'up', mana: 40, maxMana: 40 });
  return state;
}

export function frostmereGuidance(state: GameState) {
  const y = state.player.y / TILE_SIZE;
  const goal = state.currentArea.previewBridge ? 'Walk south across the lowered bridge.'
    : y < 94 ? 'Land and ring the bell under the tower.'
    : isLevitating(state) ? 'Float north onto the island. Cast again to land.'
    : y < 115 ? 'Cast Levitation at the broken end, then move north.'
    : 'Follow the path north to the broken bridge.';
  return { title: 'Frostmere Basin', goal, status: 'Practice · Progress resets on reload' };
}

export function nearbyBell(state: GameState) {
  if (state.currentArea.previewBridge || state.pendingRespawn || isLevitating(state)
    || state.player.elevation !== 2400 || Math.hypot(state.player.x / TILE_SIZE - bell.x, state.player.y / TILE_SIZE - bell.y) > 3.5) return null;
  return { id: 'bell' as const, label: 'Ring bell', hint: 'Lower the bridge', x: bell.x * TILE_SIZE, y: bell.y * TILE_SIZE };
}
