import { BAG_ITEM_IDS } from '../config/balance';
import { TILE_SIZE, WORLD_PX, WORLD_TILES } from '../config/platform';
import { REGIONAL_IDENTITIES } from '../content/regions';
import { SPELL_MAX_LEVEL } from '../content/spellLevels';
import { SPELL_MODIFIER_IDS } from '../content/spellModifiers';
import { isMasterySpell } from '../content/spellPaths';
import { AUTHORED_WORLD_AREAS } from '../content/world';
import type { AdminUpdateResult } from './admin';
import { GIVEABLE_BLUEPRINT_IDS, adminHeld, applyAdminGrant } from './adminGive';
import { enterWorldArea } from './areas';
import { MAGIC_ABILITIES } from './magicStatus';
import type { GameState } from './state';
import { ELARIS_SANCTUARY_TILE } from './survivalCycle';

/**
 * Admin → Character: one-tap presets and teleport. Like Give they land on the
 * running game at once; the panel carries the change into its staged draft.
 */
export type AdminPresetId =
  | 'refill' | 'max-everything' | 'learn-spells' | 'max-spell-levels'
  | 'learn-modifiers' | 'learn-blueprints' | 'fill-bag' | 'empty-bag';

export const ADMIN_PRESETS: readonly { id: AdminPresetId; label: string; detail: string }[] = [
  { id: 'max-everything', label: 'Max everything', detail: 'Full HP, SP and MP, 999 of every item, 999,999 coins, every blueprint, spell and modifier, spells at level 10' },
  { id: 'refill', label: 'Refill HP, SP, MP', detail: 'Health, stamina and mana to full' },
  { id: 'learn-spells', label: 'Learn all spells', detail: 'Every spell, at its current level' },
  { id: 'max-spell-levels', label: 'Spells to level 10', detail: 'Every known spell to the top level' },
  { id: 'learn-modifiers', label: 'Learn all modifiers', detail: 'Every spell modifier and glyph' },
  { id: 'learn-blueprints', label: 'Learn all blueprints', detail: 'Every building and crafting recipe' },
  { id: 'fill-bag', label: '999 of every item', detail: 'Tops every bag item up to 999; bag weight is ignored' },
  { id: 'empty-bag', label: 'Empty the bag', detail: 'Takes every bag item. Coins, tools and gear stay' },
];

const FILL_TO = 999;
const COINS_TO = 999_999;
/** Retired as a spell: its Chain and Storm are modifiers now. */
const LEARNABLE_SPELLS = MAGIC_ABILITIES.filter(spell => spell.id !== 'chain-lightning').map(spell => spell.id);

export function applyAdminPreset(state: GameState, id: AdminPresetId): AdminUpdateResult {
  switch (id) {
    case 'refill': refill(state); return { ok: true, message: 'HP, stamina and mana are full' };
    case 'learn-spells': return counted(learnSpells(state), 'Learned {n} spell(s)', 'Every spell is already known');
    case 'max-spell-levels': return counted(maxSpellLevels(state), 'Raised {n} spell(s) to level 10', 'Every known spell is already level 10');
    case 'learn-modifiers': return counted(learnModifiers(state), 'Learned {n} modifier(s)', 'Every modifier is already known');
    case 'learn-blueprints': return counted(learnBlueprints(state), 'Learned {n} blueprint(s)', 'Every blueprint is already known');
    case 'fill-bag': fillBag(state); return { ok: true, message: `Every bag item is at ${FILL_TO} or more` };
    case 'empty-bag': {
      const taken = BAG_ITEM_IDS.filter(item => state.inventory[item] > 0);
      for (const item of taken) state.inventory[item] = 0;
      return counted(taken.length, 'Took {n} kind(s) of item', 'The bag is already empty');
    }
    case 'max-everything': {
      refill(state);
      fillBag(state);
      state.coins = Math.max(state.coins, COINS_TO);
      learnBlueprints(state);
      learnSpells(state);
      learnModifiers(state);
      maxSpellLevels(state);
      return { ok: true, message: 'Everything maxed: full vitals, items, coins, blueprints, spells and modifiers' };
    }
  }
}

function counted(count: number, done: string, none: string): AdminUpdateResult {
  if (count === 0) return { ok: false, message: none };
  return { ok: true, message: done.replace('{n}', String(count)).replace(/\(s\)/g, count === 1 ? '' : 's') };
}

function refill(state: GameState): void {
  state.player.hp = state.player.maxHp;
  state.player.stamina = state.player.maxStamina;
  state.player.mana = state.player.maxMana;
}

function fillBag(state: GameState): void {
  for (const item of BAG_ITEM_IDS) state.inventory[item] = Math.max(state.inventory[item], FILL_TO);
}

function learnSpells(state: GameState): number {
  return LEARNABLE_SPELLS.filter(id => applyAdminGrant(state, { kind: 'spell', id }).ok).length;
}

function maxSpellLevels(state: GameState): number {
  return LEARNABLE_SPELLS.filter(id => isMasterySpell(id) && state.unlockedMagic.includes(id)
    && adminHeld(state, { kind: 'spell-level', id }) < SPELL_MAX_LEVEL
    && applyAdminGrant(state, { kind: 'spell-level', id }, SPELL_MAX_LEVEL).ok).length;
}

function learnModifiers(state: GameState): number {
  return SPELL_MODIFIER_IDS.filter(id => applyAdminGrant(state, { kind: 'modifier', id }).ok).length;
}

function learnBlueprints(state: GameState): number {
  return GIVEABLE_BLUEPRINT_IDS.filter(id => applyAdminGrant(state, { kind: 'blueprint', id }).ok).length;
}

export interface AdminTeleportDestination { id: string; label: string; detail: string }

const ELARIS_AREA_KEY = '0,0';

/** Elaris, then every authored area, named as the map names them. */
export const ADMIN_TELEPORTS: readonly AdminTeleportDestination[] = [
  { id: ELARIS_AREA_KEY, label: 'Elaris', detail: 'The sanctuary waystone' },
  ...AUTHORED_WORLD_AREAS.filter(area => area.key !== ELARIS_AREA_KEY).map(area => {
    const landmark = REGIONAL_IDENTITIES.find(region => region.areaKey === area.key)?.landmark;
    return { id: area.key, label: area.name, detail: landmark ? `Beside ${landmark.name}` : 'The middle of the area' };
  }),
];

/**
 * Move the character to the arrival spot of an authored area: the sanctuary in
 * Elaris, beside a region's landmark, otherwise the middle of the area.
 */
export function adminTeleport(state: GameState, id: string): AdminUpdateResult {
  const destination = ADMIN_TELEPORTS.find(candidate => candidate.id === id);
  const area = id === ELARIS_AREA_KEY ? { x: 0, y: 0 } : AUTHORED_WORLD_AREAS.find(candidate => candidate.key === id);
  if (!destination || !area) return { ok: false, message: 'Unknown destination' };
  if (state.pendingRespawn) return { ok: false, message: 'Choose where to wake up first' };
  if (!enterWorldArea(state, area.x, area.y)) return { ok: false, message: `${destination.label} could not be reached` };
  const landmark = REGIONAL_IDENTITIES.find(region => region.areaKey === id)?.landmark;
  if (id === ELARIS_AREA_KEY) {
    state.player.x = (ELARIS_SANCTUARY_TILE.x + 0.5) * TILE_SIZE;
    state.player.y = (ELARIS_SANCTUARY_TILE.y + 0.5) * TILE_SIZE;
  } else if (landmark) {
    state.player.x = Math.min(WORLD_TILES - 0.5, landmark.tileX + 3.5) * TILE_SIZE;
    state.player.y = (landmark.tileY + 0.5) * TILE_SIZE;
  } else {
    state.player.x = WORLD_PX / 2;
    state.player.y = WORLD_PX / 2;
  }
  // Whole pixels only: the save holds integers.
  state.player.x = Math.round(state.player.x);
  state.player.y = Math.round(state.player.y);
  delete state.player.elevation; delete state.player.verticalVelocity; delete state.player.hoverElevation;
  state.player.traversalMode = 'foot';
  state.player.facing = 'down';
  state.dangerExposureStartedAtTick = null;
  return { ok: true, message: `Teleported to ${destination.label}` };
}
