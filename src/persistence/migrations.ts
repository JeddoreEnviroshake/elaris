import { SUPPLY_BANDS } from '../content/supplyRuns';
import { createSupplyRuns, isSupplyRunCart } from '../simulation/supplyRuns';
import { WARDEN_PILLARS } from '../content/earthTemple';
import { EQUIPMENT, EQUIPMENT_BONUS_KEYS, EQUIPMENT_CRAFT_RESOURCES, EQUIPMENT_RECIPES, EQUIPMENT_SLOTS, type EquipmentSlot } from '../content/equipment';
import { createResidentChapters, RESIDENT_CHAPTERS } from '../content/residentRestoration';
import { createElementalTempleState, TEMPLE_IDS, templeDefinition } from '../content/temples';
import { initialPartState } from '../simulation/templeParts';
import { LYRA_TEMPLE_STEPS } from '../content/lyraTempleChapter';
import { createArcaneStormState, createCartDockState, createInitialState, createLogisticsHubState, createNpcMemoryState, createQuestProgressState, createRegionalProgressState, createWorkerHousingState, createWorkerProducerState, createWoodlotPlanterState, type Facing } from '../simulation/state';
import { AREA_TIERS } from '../config/areaGates';
import { BUILDING_DEFINITION_IDS, buildableById } from '../content/buildingParts';
import { QUEST_IDS } from '../content/quests';
import { authoredWorldAreaAt } from '../content/world';
import { REGIONAL_IDENTITIES } from '../content/regions';
import { CREATURE_DEFINITIONS, MAX_ACTIVE_FOLLOWERS, MAX_CREATURE_ROSTER, creatureDefinition, isSpeciesId } from '../content/creatures';
import { RAIDER_KIND_IDS, isRaiderKindId, raiderDefinition } from '../content/raiders';
import { companionAbility, isCompanionAbilityId, signatureCompanionAbility } from '../content/companionAbilities';
import { BOW_DRAW_MAX_RANK } from '../content/economy';
import type { PortableSave } from './types';
import { SAVE_VERSION } from './types';
import {
  BAG_ITEM_IDS, createDefaultGameBalance, DANGER_PHASE_SECONDS, HEALTH_TRICKLE_HUNDREDTHS, RESOURCE_BALANCE, RESOURCE_NODE_KINDS, RESOURCE_STACK_SIZE,
  RAIDER_TARGET_PRIORITIES, STRIKE_TARGETS, STRUCTURE_FACILITY_IDS, TOOL_DEFINITIONS, WALL_MATERIAL_IDS, fillAttackWindups, separateBowDamage, toolDefinition, upgradeDrifterTiming, upgradeSpellDamage,
} from '../config/balance';
import { DANGER_THREAT_IDS } from '../content/dangerThreats';
import {
  PLAYER_SPEED_PX_PER_S, SPRINT_SPEED_TENTHS, SPRINT_STAMINA_PER_SECOND, TILE_SIZE, WORLD_TILES,
} from '../config/platform';
import { ELARIS_CAMERA_DEFAULT_TENTHS } from '../three/cameraControls';
import { generateAreaContainers, generateAreaResourceNodes, generateWildCreatures } from '../simulation/worldGeneration';
import { townBuildingsInArea } from '../content/townBuildings';
import { isWithinTownSafeZoneWorldPosition } from '../content/townDefences';
import { isExpeditionRouteId } from '../content/expeditions';
import { TUTORIAL_BEAT_COUNT } from '../content/tutorial';
import { createElarisPublicStorage, ELARIS_PUBLIC_STORAGE_ID } from '../simulation/elarisStorage';
import { createOpeningChapter, createOpeningThreat, createOpeningProduction, createOpeningSupplyRun, createOpeningGarden, OPENING_NEXT_GOALS, OPENING_CHAPTER_VERSION, OPENING_MILESTONES, starterTuftleId } from '../content/onboarding';
import { ATTRIBUTE_GAIN_FIELDS, ATTRIBUTE_IDS } from '../simulation/characterProgression';
import { CONSUMABLE_BLUEPRINT_IDS, isBlueprintItemId } from '../simulation/blueprintKnowledge';
import { blueprintsGrantedUpToLevel } from '../content/blueprintGates';
import { predicateSatisfied } from '../simulation/unlocks';
import { hollowHuntInArea, isHollowHuntKind, SPITTERS_PER_ELARIUM } from '../content/hollowHunts';
import { survivalCycleIndex } from '../simulation/survivalCycle';
import { createHollowHuntState, type AreaThemeId, type GameState, type HollowHuntState, type ToolDefinitionId } from '../simulation/state';
import { isNpcId } from '../content/npcs';
import { FURNACE_QUEUE_BY_LEVEL, MAX_FACILITY_LEVEL, isLeveledFacilityId } from '../content/facilityLevels';
import { furnaceQueueCapacity, storageSlotsForLevel } from '../simulation/facilityLevels';
import { createRestorationState, MARA_STAGES } from '../content/restoration';
import { ELARIS_LAST_SAFE_LEVEL } from '../simulation/elarisFall';
import { RUINS_ARRIVAL_DONE } from '../content/ruinsArrival';
import { KEEPER_DONE } from '../content/keeperChapter';
import type { BuildingState } from '../simulation/state';
import { protectSilverfallProperty, reconcileSilverfall } from '../simulation/silverfall';
import { validMillSite } from '../content/verdantMill';
import { reconcileWildernessGeography } from '../simulation/wildernessMigration';
import { createNpcConsequencesState } from '../simulation/state';
import { NPC_VITALS } from '../simulation/npcCombat';
import { FISH_DEFINITIONS, FISH_IDS } from '../content/fish';
import { QUEST_CHALLENGE_IDS } from '../content/questChallenges';
import { TOWN_SUPPLY_IDS } from '../content/townSupplies';
import {
  CHARTER_DISTRICT_IDS, CHARTER_PLEDGE_TARGET, CIVIC_BUILDINGS, CIVIC_BUILDING_IDS, civicBuildingTotalLays, createCivicProgressState,
  CORNERSTONE_RAIDER_KILLS,
} from '../content/civicBuild';
import { createTownServicesState, KAEL_TRIALS } from '../content/townServices';
import { legacyCharterOrder, reconcileDistrictGround } from '../simulation/civicBuild';
import { PROTECTION_CHAPTERS, createProtectionChapters } from '../content/elarisProtections';

const PROTECTION_CIVIC_IDS = PROTECTION_CHAPTERS.map(chapter => chapter.civicId);
import { MAGIC_ABILITY_IDS } from '../simulation/magicStatus';
import { AREA_SPELL_IDS, SPELL_SCROLL_FOR, isAreaSpell } from '../content/spells';
import { SPELL_STATUS_KINDS } from '../simulation/spellStatus';
import { SPELL_MASTERY, isMasterySpell } from '../content/spellPaths';
import { GLYPHS, GLYPH_IDS, GLYPH_STASH_CAP, REATTUNE_COINS_PER_PATH, isGlyphId } from '../content/glyphs';
import { MASTERWORK_IDS, isMasterworkId, parseCombo } from '../content/masterworks';
import { MAX_WANDS, MAX_WAND_CHARGES, WAND_BALANCE_KEYS, WAND_CHARGE_KEYS, WAND_MODIFIER_COUNT, WAND_SPELLS, wandModifiers } from '../content/wands';
import { GRIMOIRE_MAX_COMBOS, GRIMOIRE_MAX_COUNT } from '../simulation/grimoire';
import {
  CORE_MODIFIER_IDS, ELEMENT_MODIFIERS, MAX_LINGER_ZONES, MAX_SPELL_MINES, MODIFIER_NUMBERS, MODIFIER_POSITIVE_KEYS, PATH_TO_MODIFIER, SPELL_MODIFIER_IDS, isSpellModifierId, modifierDefinition, type SpellModifierId,
} from '../content/spellModifiers';
import {
  MAGIC_BAR_MAX_XP, MAGIC_SLOTS, MODIFIER_TO_RUNE, RUNES_PER_SLOT, RUNE_CHOICE_XP, RUNE_IDS, RUNE_LEVEL_XP, RUNE_MAX_LEVEL, RUNE_MAX_XP, RUNE_NUMBERS,
  createDefaultRuneBalance, isRuneId, runeFits, type RuneId,
} from '../content/runes';
import { SPELL_ELEMENTS } from '../simulation/spellPacket';
import {
  SPELL_LEVEL_BALANCE_KEYS, createDefaultSpellLevelBalance, levelForXp, slotsAtLevel, xpFromRankUses,
} from '../content/spellLevels';
import { HIGHLAND_TRIAL_AREA } from '../content/highlandFormations';
import { isStillwaterCausewayArea, STILLWATER_CAUSEWAY } from '../content/stillwaterCauseway';
import { SOUTHWATCH_BREAKER, SOUTHWATCH_VAULT } from '../content/dungeons';
import { globeRimTiles, isBeyondGlobeRim } from '../content/snowGlobe';
import { createSouthwatchBreaker } from '../simulation/areas';
import { areaGiantObject, giantObjectClearingKey, giantObjectCovers, type GiantObjectPlacement } from '../simulation/giantObjects';

/**
 * Save migrations. Each entry upgrades a save from version N to N+1. The chain
 * runs until the save reaches SAVE_VERSION. A save newer than SAVE_VERSION, or
 * one missing a migration step, is rejected rather than silently loaded.
 *
 * v0 → v1: `state.rngState` was introduced in v1; seed it from the world seed.
 * v1 → v2: deterministic resource nodes, inventory, tools, and action state.
 */
type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;

/**
 * Blueprints that became free earlier in save 170 (docs/building-materials-and-hollow-hunts.md),
 * with the level each is now due at. Frozen here so a later retune never
 * changes what an old save was owed.
 */
const GRANTS_DUE_SINCE_170: ReadonlyArray<readonly [level: number, ids: readonly string[]]> = [
  [6, ['wood-floor', 'wood-wall', 'wood-door', 'wood-ceiling', 'wood-ground', 'wood-fence', 'wood-gate']],
  [7, ['stone-pick']],
  [8, ['furnace']],
  [12, ['stone-floor', 'stone-wall', 'stone-door', 'stone-ceiling', 'stone-ground', 'stone-fence', 'stone-gate', 'stone-pillar']],
  [18, ['metal-floor', 'metal-wall', 'metal-door', 'metal-ceiling', 'metal-ground', 'metal-fence', 'metal-gate']],
];

/**
 * Hunt records for a save from before the regional Hollow. Every hostile it
 * holds stays exactly as it was. A ruin that still has guards, or lost some
 * this refill, keeps that roster until the next one.
 */
function hollowHuntsForOlderSave(state: Record<string, unknown>): HollowHuntState {
  const balance = state['gameBalance'] as GameState['gameBalance'];
  const cycles = Math.max(1, balance.outlands.restockCycles);
  const restockIndex = Math.floor(survivalCycleIndex(state['tick'] as number, balance.raid) / cycles);
  const huntSite = (id: unknown): id is string => typeof id === 'string'
    && /:site-\d+$/.test(id) && hollowHuntInArea(id.slice(0, id.indexOf(':'))) !== null;
  const siteIds = new Set<string>();
  const areas = Object.values(asRecord(state['visitedAreas'])).map((area) => asRecord(area)['raiders']);
  for (const roster of [state['raiders'], ...areas]) {
    if (!Array.isArray(roster)) continue;
    for (const raider of roster) if (huntSite(asRecord(raider)['siteId'])) siteIds.add(asRecord(raider)['siteId'] as string);
  }
  for (const [id, record] of Object.entries(asRecord(state['siteProgress']))) {
    const progress = asRecord(record);
    if (huntSite(id) && progress['restockIndex'] === restockIndex && Number(progress['guardsDefeated']) > 0) siteIds.add(id);
  }
  return { ...createHollowHuntState(), ...(siteIds.size ? { legacySites: { restockIndex, siteIds: [...siteIds].sort() } } : {}) };
}

const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // Earlier free building sets, Workbench lessons and regional Hollow hunts.
  169: raw => {
    const state = asRecord(raw['state']);
    const known = Array.isArray(state['unlockedItemIds']) ? state['unlockedItemIds'] as string[] : [];
    const pending = Array.isArray(state['pendingBlueprintGrantIds']) ? [...state['pendingBlueprintGrantIds'] as string[]] : [];
    const level = Number(asRecord(state['player'])['level']) || 1;
    for (const [due, ids] of GRANTS_DUE_SINCE_170) for (const id of ids) {
      if (level >= due && !known.includes(id) && !pending.includes(id)) pending.push(id);
    }
    // A raid under way keeps its wave: each Hollow already up can still pay the
    // night's first bundle, except the crowned boss.
    const boss = asRecord(asRecord(state['homesteadDefense'])['active'])['bossId'];
    const raiders = Array.isArray(state['raiders']) ? state['raiders'].map((entry: unknown) => {
      const raider = asRecord(entry);
      return raider['roaming'] === true || raider['id'] === boss ? entry : { ...raider, encounter: 'wave' };
    }) : state['raiders'];
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 170, contentVersion: 132 },
      state: { ...state, raiders, pendingBlueprintGrantIds: pending, hollowHunts: hollowHuntsForOlderSave(state) } };
  },
  // Wild creatures, Breakers and Poachers warn before they hit (enemyWindup).
  168: raw => {
    const state = asRecord(raw['state']), balance = structuredClone(asRecord(state['gameBalance']));
    fillAttackWindups(balance as unknown as GameState['gameBalance']);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 169 }, state: { ...state, gameBalance: balance } };
  },
  // Each bow has its own shot damage and multipliers, starting from the ones they shared.
  167: raw => {
    const state = asRecord(raw['state']), balance = asRecord(state['gameBalance']);
    const { playerShotDamage, ...defense } = asRecord(balance['defense']);
    const tools = structuredClone(asRecord(balance['tools']));
    separateBowDamage(tools as unknown as GameState['gameBalance']['tools'], playerShotDamage);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 168 }, state: { ...state, gameBalance: { ...balance, defense, tools } } };
  },
  // Spell colours, their small effects and custom spell names are gone; runes took their place.
  166: raw => {
    const state = asRecord(raw['state']), balance = asRecord(state['gameBalance']);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 167 }, state: { ...state,
      spellMastery: Object.fromEntries(Object.entries(asRecord(state['spellMastery'])).map(([spell, entry]) => {
        const { tint: _tint, name: _name, ...kept } = asRecord(entry);
        return [spell, kept];
      })),
      gameBalance: { ...balance, glyphs: Object.fromEntries(Object.entries(asRecord(balance['glyphs'])).map(([glyph, tuning]) =>
        [glyph, Object.fromEntries(Object.entries(asRecord(tuning)).filter(([key]) => !key.startsWith('echo')))])) } } };
  },
  // Double Shot fires again a moment later instead of side by side, so its numbers changed.
  165: raw => {
    const state = asRecord(raw['state']), balance = asRecord(state['gameBalance']);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 166 },
      state: { ...state, gameBalance: { ...balance, runes: { ...asRecord(balance['runes']), 'double-shot': createDefaultRuneBalance()['double-shot'] } } } };
  },
  // Runes (runes-plan.md): modifiers move from the spell to the hotbar slot.
  164: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 165, contentVersion: 131 }, state: migrateRunes(asRecord(raw['state'])) }),
  // The Teleporter (simulation/teleporter.ts) joins the bag, empty.
  163: raw => {
    const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const bagWeight = asRecord(balance['bagWeight']);
    const weight = createDefaultGameBalance().bagWeight.itemHundredths.teleporter;
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 164, contentVersion: 130 }, state: { ...state,
      inventory: { teleporter: 0, ...asRecord(state['inventory']) },
      inventoryStacks: { teleporter: [], ...asRecord(state['inventoryStacks']) },
      gameBalance: { ...balance, bagWeight: { ...bagWeight,
        itemHundredths: { teleporter: weight, ...asRecord(bagWeight['itemHundredths']) } } },
    } };
  },
  // Repeatable supply runs (simulation/supplyRuns.ts).
  162: raw => ({ ...raw, state: { ...asRecord(raw['state']), supplyRuns: createSupplyRuns() },
    meta: { ...asRecord(raw['meta']), saveVersion: 163, contentVersion: 129 } }),
  // Journal starter quests (content/journal.ts) add quest ids an older build
  // would refuse; nothing in the save itself changes.
  161: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 162, contentVersion: 128 } }),
  // Pillars hold up ceilings and the span drops to 3 tiles. Existing characters
  // are past the level-up that grants them, so the Wood Pillar (level 1) and,
  // from level 15, the Stone Pillar wait in the blueprint banner. Ceilings
  // already longer than 3 stay up while still linked to a support.
  160: raw => {
    const state = asRecord(raw['state']);
    const player = asRecord(state['player']);
    const known = Array.isArray(state['unlockedItemIds']) ? state['unlockedItemIds'] as string[] : [];
    const pending = Array.isArray(state['pendingBlueprintGrantIds']) ? [...state['pendingBlueprintGrantIds'] as string[]] : [];
    const level = typeof player['level'] === 'number' ? player['level'] : 1;
    for (const id of level >= 15 ? ['wood-pillar', 'stone-pillar'] : ['wood-pillar']) {
      if (!known.includes(id) && !pending.includes(id)) pending.push(id);
    }
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 161, contentVersion: 127 },
      state: { ...state, pendingBlueprintGrantIds: pending } };
  },
  // The public Storage Box in front of the Elaris Market (tutorial-plan.md
  // Phase 4): every character gets their own empty one.
  159: raw => {
    const state = asRecord(raw['state']);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 160 },
      state: { ...state, publicStorage: createElarisPublicStorage() } };
  },
  // The opening tutorial (tutorial-plan.md Phase 1). Existing characters
  // are past the start, so they never run it.
  158: raw => {
    const state = asRecord(raw['state']);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 159 },
      state: { ...state, onboarding: { ...asRecord(state['onboarding']), tutorial: null } } };
  },
  // Selene's "Letters on the Pane" (snow-globe-plan.md Phase 6): the questline
  // starts unstarted and the Globe Key joins the civic ledger unbuilt.
  157: raw => {
    const state = asRecord(raw['state']);
    const civic = asRecord(state['civic']);
    const withKey = (record: unknown, value: number | null) => ({ ...asRecord(record), 'globe-key': value });
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 158, contentVersion: 126 },
      state: { ...state, keeper: { step: 0 },
        civic: { ...civic, lays: withKey(civic['lays'], 0), yourLays: withKey(civic['yourLays'], 0),
          filledOnDay: withKey(civic['filledOnDay'], null) } } };
  },
  // Giant fallen objects (snow-globe-plan.md Phase 5) lie solid in about one
  // wilderness area in three. Where a save's building, or the player, already
  // stands in or beside one, the giant's anchor joins the area's clearings and
  // that giant never appears; elsewhere the resource nodes and caches under it
  // are dropped.
  156: raw => {
    const state = asRecord(raw['state']);
    const player = asRecord(state['player']);
    const seed = state['seed'];
    if (typeof seed !== 'number') return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 157, worldGenVersion: 25 } };
    const tileOf = (px: unknown, py: unknown) => typeof px === 'number' && typeof py === 'number'
      ? { x: Math.floor(px / TILE_SIZE), y: Math.floor(py / TILE_SIZE) } : null;
    const near = (placement: GiantObjectPlacement, x: number, y: number, margin: number) => {
      for (let dy = -margin; dy <= margin; dy += 1) {
        for (let dx = -margin; dx <= margin; dx += 1) if (giantObjectCovers(placement, x + dx, y + dy)) return true;
      }
      return false;
    };
    const keepsLand = (placement: GiantObjectPlacement, rawBuildings: unknown, playerHere: boolean): boolean => {
      const at = playerHere ? tileOf(player['x'], player['y']) : null;
      if (at && near(placement, at.x, at.y, 1)) return true;
      for (const rawBuilding of Array.isArray(rawBuildings) ? rawBuildings : []) {
        const building = asRecord(rawBuilding);
        const id = building['definitionId']; const tileX = building['tileX']; const tileY = building['tileY'];
        if (typeof id !== 'string' || !BUILDING_DEFINITION_IDS.has(id) || typeof tileX !== 'number' || typeof tileY !== 'number') continue;
        const definition = buildableById(id as Parameters<typeof buildableById>[0]);
        const width = building['rotated'] === true ? definition.tilesHigh : definition.tilesWide;
        const height = building['rotated'] === true ? definition.tilesWide : definition.tilesHigh;
        for (let y = tileY - 1; y <= tileY + height; y += 1) {
          for (let x = tileX - 1; x <= tileX + width; x += 1) if (giantObjectCovers(placement, x, y)) return true;
        }
      }
      return false;
    };
    const settle = (area: Record<string, unknown>, holder: Record<string, unknown>, playerHere: boolean) => {
      const ax = area['x'], ay = area['y'];
      if (typeof ax !== 'number' || typeof ay !== 'number') return { area, holder };
      const placement = areaGiantObject(seed, ax, ay);
      if (!placement) return { area, holder };
      if (keepsLand(placement, holder['buildings'], playerHere)) {
        const existing = Array.isArray(area['landClearingTiles']) ? area['landClearingTiles'] as string[] : [];
        const tiles = [...new Set([...existing, giantObjectClearingKey(placement)])]
          .sort((left, right) => left.localeCompare(right, 'en', { numeric: true }));
        return { area: { ...area, landClearingTiles: tiles }, holder };
      }
      const keep = (list: unknown) => (Array.isArray(list) ? list : []).filter(entry => {
        const record = asRecord(entry);
        const at = tileOf(record['x'], record['y']);
        return !at || !near(placement, at.x, at.y, 1);
      });
      return { area, holder: { ...holder, resourceNodes: keep(holder['resourceNodes']), containers: keep(holder['containers']) } };
    };
    const current = settle(asRecord(state['currentArea']), state, true);
    const visitedAreas = Object.fromEntries(Object.entries(asRecord(current.holder['visitedAreas'])).map(([key, value]) => {
      const snapshot = asRecord(value);
      const settled = settle(snapshot, snapshot, false);
      return [key, settled.holder === snapshot ? settled.area : settled.holder];
    }));
    return { ...raw, state: { ...current.holder, currentArea: current.area, visitedAreas },
      meta: { ...asRecord(raw['meta']), saveVersion: 157, worldGenVersion: 25 } };
  },
  // The snow globe's rounded corners (snow-globe-plan.md Phase 2). Tiles past
  // the curve become rim rock. A corner tip that already holds a building, or
  // the player, stays land through saved clearings; elsewhere the resource
  // nodes and caches left stranded in a tip are dropped.
  155: raw => {
    const state = asRecord(raw['state']);
    const player = asRecord(state['player']);
    const inRim = (ax: number, ay: number, px: unknown, py: unknown) => typeof px === 'number' && typeof py === 'number'
      && isBeyondGlobeRim(ax, ay, Math.floor(px / TILE_SIZE), Math.floor(py / TILE_SIZE));
    const keepsTip = (ax: number, ay: number, rawBuildings: unknown, playerHere: boolean): boolean => {
      if (playerHere && inRim(ax, ay, player['x'], player['y'])) return true;
      for (const rawBuilding of Array.isArray(rawBuildings) ? rawBuildings : []) {
        const building = asRecord(rawBuilding);
        const id = building['definitionId']; const tileX = building['tileX']; const tileY = building['tileY'];
        if (typeof id !== 'string' || !BUILDING_DEFINITION_IDS.has(id) || typeof tileX !== 'number' || typeof tileY !== 'number') continue;
        const definition = buildableById(id as Parameters<typeof buildableById>[0]);
        const width = building['rotated'] === true ? definition.tilesHigh : definition.tilesWide;
        const height = building['rotated'] === true ? definition.tilesWide : definition.tilesHigh;
        for (let y = tileY - 1; y <= tileY + height; y += 1) {
          for (let x = tileX - 1; x <= tileX + width; x += 1) if (isBeyondGlobeRim(ax, ay, x, y)) return true;
        }
      }
      return false;
    };
    const settle = (area: Record<string, unknown>, holder: Record<string, unknown>, playerHere: boolean) => {
      const ax = area['x'], ay = area['y'];
      if (typeof ax !== 'number' || typeof ay !== 'number') return { area, holder };
      const rim = globeRimTiles(ax, ay);
      if (rim.length === 0) return { area, holder };
      if (keepsTip(ax, ay, holder['buildings'], playerHere)) {
        const existing = Array.isArray(area['landClearingTiles']) ? area['landClearingTiles'] as string[] : [];
        const tiles = [...new Set([...existing, ...rim])].sort((left, right) => left.localeCompare(right, 'en', { numeric: true }));
        return { area: { ...area, landClearingTiles: tiles }, holder };
      }
      const keep = (list: unknown) => (Array.isArray(list) ? list : []).filter(entry => {
        const record = asRecord(entry);
        return !inRim(ax, ay, record['x'], record['y']);
      });
      return { area, holder: { ...holder, resourceNodes: keep(holder['resourceNodes']), containers: keep(holder['containers']) } };
    };
    const current = settle(asRecord(state['currentArea']), state, true);
    const visitedAreas = Object.fromEntries(Object.entries(asRecord(current.holder['visitedAreas'])).map(([key, value]) => {
      const snapshot = asRecord(value);
      const settled = settle(snapshot, snapshot, false);
      // A snapshot is both: only one of the two changed.
      return [key, settled.holder === snapshot ? settled.area : settled.holder];
    }));
    return { ...raw, state: { ...current.holder, currentArea: current.area, visitedAreas },
      meta: { ...asRecord(raw['meta']), saveVersion: 156, worldGenVersion: 24 } };
  },
  // The Warden's constructs (Sentinel, Watcher) gain balance rows. Standing
  // vault guards keep their old kinds until the site refills.
  154: raw => {
    const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();
    const raiders: Record<string, unknown> = { ...asRecord(balance['raiders']) };
    for (const kindId of ['sentinel', 'watcher'] as const) {
      if (raiders[kindId] === undefined) raiders[kindId] = structuredClone(defaults.raiders[kindId]);
    }
    return { ...raw, state: { ...state, gameBalance: { ...balance, raiders } },
      meta: { ...asRecord(raw['meta']), saveVersion: 155, contentVersion: 125 } };
  },
  // Hollow Heat, Warden Vaults and the Recall Flare (heat-and-vaults-plan.md):
  // every area starts Quiet, no flare is lit, and the new field values come
  // from the defaults. Vaults are derived, so nothing in the world moves.
  153: raw => {
    const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();
    return { ...raw, state: { ...state, regionHeat: {}, activeRecall: null,
      gameBalance: { ...balance, outlands: { ...defaults.outlands, ...asRecord(balance['outlands']) } } },
    meta: { ...asRecord(raw['meta']), saveVersion: 154, contentVersion: 124 } };
  },
  // The Buried Kingdom replaces the three Earth wings. Keep the old progress
  // record and credit the miners’ crossing for any completed wing.
  152: raw => {
    const state = structuredClone(asRecord(raw['state']));
    const earth = asRecord(asRecord(asRecord(state['elementalTemples'])['temples'])['earth']);
    const solved = earth['solvedChambers'];
    const instance = asRecord(state['templeInstance']);
    if (Array.isArray(solved)) {
      if ((earth['bossDefeated'] || solved.some(id => ['far-sight-chasm', 'far-sight-weight', 'held-breath', 'roots', 'shaft'].includes(id))) && !solved.includes('street')) solved.push('street');
      if (earth['bossDefeated'] && !solved.includes('hub')) solved.push('hub');
      if (earth['lastShrine'] === 'shrine-entry' || earth['lastShrine'] === 'shrine-roots') earth['lastShrine'] = 'shrine-hub';
      if (earth['lastShrine'] === 'shrine-warden' && !earth['bossDefeated']) earth['lastShrine'] = 'shrine-hub';
      if (instance['templeId'] === 'earth' && 'entry-fog' in asRecord(instance['parts'])) {
        const temple = templeDefinition('earth');
        const layout = temple.layout!;
        const parts: Record<string, unknown> = {};
        for (const def of layout.parts) {
          const part = initialPartState(def, solved.includes(def.chamber), Number(state['tick']));
          if (part.kind === 'attunement-shrine') part.attuned = earth['lastShrine'] === def.id;
          if (part.kind === 'reward-altar') part.claimed = !!earth['rewardClaimed'];
          if (part.kind === 'secret-relic') part.claimed = !!earth['secretClaimed'];
          parts[def.id] = part;
        }
        Object.assign(instance, { parts, companionPlateId: null, companionHolderId: null, fogExposureTicks: 0, fogDamageDealt: 0 });
        const area = asRecord(state['currentArea']);
        if (area['key'] === '64,64') {
          area['name'] = temple.name + ' · ' + temple.title;
          const player = asRecord(state['player']);
          // The arena and sanctum retain their coordinates, including live fights.
          const x = Math.floor(Number(player['x']) / TILE_SIZE), y = Math.floor(Number(player['y']) / TILE_SIZE);
          if (!(x >= 62 && x <= 98 && y >= 26 && y <= 52) && !(earth['bossDefeated'] && x >= 74 && x <= 86 && y >= 12 && y <= 24)) {
            player['x'] = (layout.spawn.x + .5) * TILE_SIZE;
            player['y'] = (layout.spawn.y + .5) * TILE_SIZE;
            delete player['elevation']; delete player['verticalVelocity']; delete player['hoverElevation'];
            state['playerArrowFlight'] = null;
          }
        }
      }
    }
    return { ...raw, state, meta: { ...asRecord(raw['meta']), saveVersion: 153, contentVersion: 123 } };
  },
  // Spell levels: uses toward three ranks become XP toward ten levels, keeping every slot
  // and the share of progress made. The level numbers join Admin → Global Values.
  151: raw => {
    const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const spellMastery = Object.fromEntries(Object.entries(asRecord(state['spellMastery'])).map(([spell, entry]) => {
      const { uses, ...rest } = asRecord(entry);
      return [spell, isMasterySpell(spell) ? { ...rest, xp: xpFromRankUses(Number(uses ?? 0), SPELL_MASTERY[spell].rankUses) } : entry];
    }));
    return { ...raw, state: { ...state, spellMastery, gameBalance: { ...balance, spellLevels: createDefaultSpellLevelBalance() } },
      meta: { ...asRecord(raw['meta']), saveVersion: 152, contentVersion: 122 } };
  },
  // Magic damage pass: Bolt, Flame Nova and Meteor hit harder, Fireball gains its enemy
  // multiplier, and modifiers stop adding MP. Only the old shipped figures move.
  // Save 150 grew while it was live, so whatever an early one lacks is filled here first.
  150: raw => {
    const completed = completeSave150(raw);
    const state = asRecord(completed['state']);
    const balance = structuredClone(asRecord(state['gameBalance']));
    const spells = asRecord(balance['spells']);
    const fireball = asRecord(spells['fireball']);
    if (fireball['enemyDamageBps'] === undefined) fireball['enemyDamageBps'] = createDefaultGameBalance().spells.fireball.enemyDamageBps;
    if (isRecord(asRecord(balance['lightning'])['damageByTarget']) && AREA_SPELL_IDS.every(id => isRecord(asRecord(spells['area'])[id]))) {
      upgradeSpellDamage(balance as unknown as GameState['gameBalance']);
    }
    for (const tuning of Object.values(asRecord(balance['modifiers']))) if (isRecord(tuning)) delete tuning['manaBps'];
    return { ...completed, state: { ...state, gameBalance: balance },
      meta: { ...asRecord(completed['meta']), saveVersion: 151, contentVersion: 121 } };
  },
  // Spell modifiers (spell-modifiers-plan.md, Phase 3): paths, glyphs and Chain Lightning become modifiers.
  // Their numbers join Admin → Global Values as `gameBalance.modifiers`, at the shipped values.
  // Phase 6 adds an empty Grimoire and wand belt, with the Masterwork and wand numbers.
  149: raw => {
    const state = migrateSpellModifiers(asRecord(raw['state']));
    const balance = asRecord(state['gameBalance']);
    return { ...raw, state: { ...state, gameBalance: { ...balance,
      modifiers: isRecord(balance['modifiers']) ? balance['modifiers'] : createDefaultGameBalance().modifiers,
      masterworks: isRecord(balance['masterworks']) ? balance['masterworks'] : createDefaultGameBalance().masterworks,
      wands: isRecord(balance['wands']) ? balance['wands'] : createDefaultGameBalance().wands,
    } }, meta: { ...asRecord(raw['meta']), saveVersion: 150, contentVersion: 120 } };
  },
  // Equipment bonuses and glyph numbers became tunable Global Values: the save's
  // balance gains the shipped tables, so nothing plays differently.
  148: raw => {
    const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();
    return { ...raw, state: { ...state, gameBalance: { ...balance,
      equipment: isRecord(balance['equipment']) ? balance['equipment'] : defaults.equipment,
      glyphs: isRecord(balance['glyphs']) ? balance['glyphs'] : defaults.glyphs,
    } }, meta: { ...asRecord(raw['meta']), saveVersion: 149, contentVersion: 119 } };
  },
  // The first return to the Ruins of Elaris (content/ruinsArrival.ts): saves that
  // already began rebuilding skip the walk-through; everyone else starts at Nell.
  147: raw => {
    const state = asRecord(raw['state']);
    const restoration = asRecord(state['restoration']);
    const begun = restoration['maraStage'] !== 'unmet'
      || Object.values(asRecord(restoration['residents'])).some(progress => Number(asRecord(progress)['step']) > 0)
      || Object.values(asRecord(restoration['protections'])).some(progress => Number(asRecord(progress)['step']) > 0);
    return { ...raw, state: { ...state, ruinsArrival: { step: begun ? RUINS_ARRIVAL_DONE : 0 } },
      meta: { ...asRecord(raw['meta']), saveVersion: 148, contentVersion: 118 } };
  },
  // Crafted cloth equipment: six new definition ids; nothing in a save changes.
  146: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 147, contentVersion: 117 } }),
  // Ark-style stats: the regeneration attributes retired, so health gains a
  // small out-of-combat base trickle where it had none. Spent points stay put.
  145: raw => {
    const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const defaults = asRecord(balance['characterDefaults']);
    return { ...raw, state: { ...state, gameBalance: { ...balance, characterDefaults: {
      ...defaults, hpRegenBaseHundredths: defaults['hpRegenBaseHundredths'] === 0 ? HEALTH_TRICKLE_HUNDREDTHS : defaults['hpRegenBaseHundredths'],
    } } }, meta: { ...asRecord(raw['meta']), saveVersion: 146, contentVersion: 116 } };
  },
  // Timed quest challenges (quest-clarity-plan.md, Phase 5): none running, none won.
  144: raw => ({ ...raw, state: { ...asRecord(raw['state']), questChallenges: { active: null, won: [], lastResult: null } },
    meta: { ...asRecord(raw['meta']), saveVersion: 145, contentVersion: 115 } }),
  // Lyra's finale appends two steps; the previous ending is now the worksite step.
  143: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 144, contentVersion: 114 } }),
  // The backtrack secrets (elemental-temples-plan.md, step 8b): Earth, Fire and
  // Water each gain a secret room. A save standing inside one of those temples
  // gets the new parts in their starting state; nothing else changes.
  142: raw => {
    const state = asRecord(raw['state']);
    const instance = state['templeInstance'];
    let templeInstance = instance;
    if (isRecord(instance) && TEMPLE_ID_SET.has(String(instance['templeId'])) && isRecord(instance['parts'])) {
      const layout = templeDefinition(instance['templeId'] as typeof TEMPLE_IDS[number]).layout;
      const parts: Record<string, unknown> = { ...instance['parts'] };
      const tick = Number.isSafeInteger(state['tick']) ? state['tick'] as number : 0;
      for (const def of layout?.parts ?? []) if (!(def.id in parts)) parts[def.id] = initialPartState(def, false, tick);
      templeInstance = { ...instance, parts };
    }
    return { ...raw, state: { ...state, templeInstance },
      meta: { ...asRecord(raw['meta']), saveVersion: 143, contentVersion: 113 } };
  },
  // The Air Temple's grey version and Gale (elemental-temples-plan.md, step 8):
  // a stamp. No save can hold an Air instance or a Gale dash yet.
  141: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 142, contentVersion: 112 } }),
  // The Water Temple's grey version (elemental-temples-plan.md, step 7): a stamp.
  // No save can hold a Water instance yet, since its layout did not exist.
  140: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 141, contentVersion: 111 } }),
  // Magic Phase 3b (magic-and-tools-plan.md): an empty glyph stash. Socketed
  // glyphs, tints and names are optional on each spell's mastery entry.
  139: raw => ({ ...raw, state: { ...asRecord(raw['state']), glyphStash: {} },
    meta: { ...asRecord(raw['meta']), saveVersion: 140, contentVersion: 110 } }),
  // Magic Phase 3 (magic-and-tools-plan.md): no spell has mastery yet, and a
  // spell already earned marks its scroll known so no pool hands it over again.
  138: raw => {
    const state = asRecord(raw['state']);
    const unlockedMagic = Array.isArray(state['unlockedMagic']) ? state['unlockedMagic'] as string[] : [];
    const unlockedItemIds = Array.isArray(state['unlockedItemIds']) ? [...state['unlockedItemIds'] as string[]] : [];
    for (const spell of unlockedMagic) {
      const scroll = SPELL_SCROLL_FOR[spell];
      if (scroll && !unlockedItemIds.includes(scroll)) unlockedItemIds.push(scroll);
    }
    return { ...raw, state: { ...state, spellMastery: {}, unlockedItemIds },
      meta: { ...asRecord(raw['meta']), saveVersion: 139, contentVersion: 109 } };
  },
  137: raw => {
    const state = asRecord(raw['state']);
    const gameBalance = asRecord(state['gameBalance']);
    const raiders = asRecord(gameBalance['raiders']);
    return { ...raw,
      state: { ...state, gameBalance: { ...gameBalance, raiders: { ...raiders, spitter: createDefaultGameBalance().raiders.spitter } } },
      meta: { ...asRecord(raw['meta']), saveVersion: 138, contentVersion: 108 },
    };
  },
  // Update old default Drifter timing and add the optional east archive fight.
  136: raw => {
    const state = structuredClone(asRecord(raw['state'])) as unknown as GameState;
    upgradeDrifterTiming(state.gameBalance.raiders.drifter);
    const vaultKey = SOUTHWATCH_VAULT.instance.key;
    const addBreaker = (raiders: GameState['raiders']) => {
      if (!raiders.some(raider => raider.id === SOUTHWATCH_BREAKER.id)) raiders.push(createSouthwatchBreaker(state));
    };
    if (state.currentArea.key === vaultKey) addBreaker(state.raiders);
    if (state.visitedAreas[vaultKey]) addBreaker(state.visitedAreas[vaultKey].raiders);
    return { ...raw, state, meta: { ...asRecord(raw['meta']), saveVersion: 137, contentVersion: 107 } };
  },
  // Shape Stillwater's crossing around existing structures and ground salvage.
  135: raw => {
    const state = structuredClone(asRecord(raw['state'])) as unknown as GameState;
    reconcileWildernessGeography(state, STILLWATER_CAUSEWAY.areaKey, isStillwaterCausewayArea);
    return { ...raw, state, meta: { ...asRecord(raw['meta']), saveVersion: 136, contentVersion: 106, worldGenVersion: 23 } };
  },
  // Keep each wounded resident at the same proportion of their expanded health.
  134: raw => {
    const state = asRecord(raw['state']);
    const consequences = state['npcConsequences'];
    if (isRecord(consequences) && isRecord(consequences['lives'])) {
      const lives = Object.fromEntries(Object.entries(consequences['lives']).map(([id, life]) => [
        id, isRecord(life) && Number.isSafeInteger(life['hp']) ? { ...life, hp: (life['hp'] as number) * 5 } : life,
      ]));
      return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 135, contentVersion: 105 },
        state: { ...state, npcConsequences: { ...consequences, lives } } };
    }
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 135, contentVersion: 105 } };
  },
  // Hollow evidence uses the existing journal completion ledger.
  133: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 134, contentVersion: 104 } }),
  // Rimegate Bastion is generated on entry. Existing warnings are unchanged.
  132: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 133, contentVersion: 103 } }),
  // Moonglass Crypt is generated when first entered.
  131: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 132, contentVersion: 102 } }),
  // Briarhold starts fresh on entry. Older creatures have no pending boss slam.
  130: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 131, contentVersion: 101 } }),
  // Southwatch is generated on first entry. Existing area snapshots need no changes.
  129: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 130, contentVersion: 100 } }),
  // Fire Temple grey version (elemental-temples-plan.md step 6). Nothing to move:
  // no Fire instance could be saved before its layout existed, and Lyra's chapter
  // simply carries on past its old end into the Fire steps.
  128: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 129, contentVersion: 99 } }),
  // Reunion quests (elaris-protections-plan.md): the three protection projects
  // join the civic ledger unbuilt, and each quest starts unstarted.
  127: raw => {
    const state = asRecord(raw['state']);
    const civic = asRecord(state['civic']);
    const withProjects = (record: unknown, value: number | null) => {
      const next = { ...asRecord(record) };
      for (const id of PROTECTION_CIVIC_IDS) if (!(id in next)) next[id] = value;
      return next;
    };
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 128, contentVersion: 98 },
      state: { ...state,
        restoration: { ...asRecord(state['restoration']), protections: createProtectionChapters() },
        civic: { ...civic, lays: withProjects(civic['lays'], 0), yourLays: withProjects(civic['yourLays'], 0),
          filledOnDay: withProjects(civic['filledOnDay'], null) } } };
  },
  // Old Cinder Quarry preserves existing Cinderpost builds and ground salvage.
  126: raw => {
    const state = structuredClone(asRecord(raw['state'])) as unknown as GameState;
    reconcileWildernessGeography(state, '-3,0');
    return { ...raw, state, meta: { ...asRecord(raw['meta']), saveVersion: 127, contentVersion: 97, worldGenVersion: 22 } };
  },
  // Extend the approved terrain language to other wilderness highlands only.
  125: raw => {
    const state = structuredClone(asRecord(raw['state'])) as unknown as GameState;
    reconcileWildernessGeography(state, area => area.theme === 'mountain' && area.key !== HIGHLAND_TRIAL_AREA);
    return { ...raw, state, meta: { ...asRecord(raw['meta']), saveVersion: 126, contentVersion: 96, worldGenVersion: 21 } };
  },
  // Natural mesa and crags retain old Ironwatch construction and salvage.
  124: raw => {
    const state = structuredClone(asRecord(raw['state'])) as unknown as GameState;
    reconcileWildernessGeography(state, HIGHLAND_TRIAL_AREA);
    return { ...raw, state, meta: { ...asRecord(raw['meta']), saveVersion: 125, contentVersion: 95, worldGenVersion: 20 } };
  },
  // Splitback's sloping facets and switchback trail replace its terrace stack.
  123: raw => {
    const state = structuredClone(asRecord(raw['state'])) as unknown as GameState;
    reconcileWildernessGeography(state, HIGHLAND_TRIAL_AREA);
    return { ...raw, state, meta: { ...asRecord(raw['meta']), saveVersion: 124, contentVersion: 94, worldGenVersion: 19 } };
  },
  // Three distinct Ironwatch formations. Protect existing property and salvage,
  // and move scattered objects off the new faces without resetting their state.
  122: raw => {
    const state = structuredClone(asRecord(raw['state'])) as unknown as GameState;
    reconcileWildernessGeography(state, HIGHLAND_TRIAL_AREA);
    return { ...raw, state, meta: { ...asRecord(raw['meta']), saveVersion: 123, contentVersion: 93, worldGenVersion: 18 } };
  },
  // Spell values join Global Values (Admin → Global Values → Spells) at their
  // shipped numbers, so nothing plays differently until someone retunes them.
  121: raw => {
    const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 122 },
      state: { ...state, gameBalance: { ...balance, spells: isRecord(balance['spells']) ? balance['spells'] : createDefaultGameBalance().spells } } };
  },
  // Charter vote (shared-elaris-plan.md, Phase 6): districts after Ironwatch
  // open in the order their charters fill. Districts the old fixed order had
  // already opened, or that hold laid pieces, start chartered in that order.
  120: raw => {
    const state = asRecord(raw['state']);
    const civic = { ...asRecord(state['civic']) };
    if (!Array.isArray(civic['charterOrder']) || !isRecord(civic['charterPledges'])) {
      const order = legacyCharterOrder({ ...state, civic } as unknown as GameState);
      civic['charterOrder'] = order;
      civic['charterPledges'] = Object.fromEntries(CHARTER_DISTRICT_IDS.map(id => [id, order.includes(id) ? CHARTER_PLEDGE_TARGET : 0]));
    }
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 121 }, state: { ...state, civic } };
  },
  // Civic rebuild (shared-elaris-plan.md, single player first): Elarium and
  // potions join the bag empty, and the civic ledger starts. A building whose
  // resident already came home, or whose chapter already paid the old one-step
  // repair, starts complete so no restored shop turns back into a ruin.
  119: raw => {
    const state = asRecord(raw['state']);
    const inventory = { ...asRecord(state['inventory']) };
    const inventoryStacks = { ...asRecord(state['inventoryStacks']) };
    const balance = asRecord(state['gameBalance']);
    const bagWeight = asRecord(balance['bagWeight']);
    const itemHundredths = { ...asRecord(bagWeight['itemHundredths']) };
    const defaults = createDefaultGameBalance();
    for (const id of TOWN_SUPPLY_IDS) {
      if (typeof inventory[id] !== 'number') inventory[id] = 0;
      if (!Array.isArray(inventoryStacks[id])) inventoryStacks[id] = [];
      if (typeof itemHundredths[id] !== 'number') itemHundredths[id] = defaults.bagWeight.itemHundredths[id];
    }
    const restoration = asRecord(state['restoration']);
    const residents = asRecord(restoration['residents']);
    const civic = createCivicProgressState();
    for (const building of CIVIC_BUILDINGS) {
      let repaired = false;
      if (building.chapter === 'mara') repaired = restoration['maraStage'] === 'hearth' || restoration['maraStage'] === 'returned';
      else if (building.chapter) {
        const chapter = RESIDENT_CHAPTERS.find(candidate => candidate.id === building.chapter)!;
        repaired = Number(asRecord(residents[building.chapter])['step'] ?? 0) >= chapter.steps.length - 1;
      }
      if (repaired) civic.lays[building.id] = civic.yourLays[building.id] = civicBuildingTotalLays(building);
    }
    const next = { ...state, inventory, inventoryStacks, civic, townServices: createTownServicesState(),
      gameBalance: { ...balance, bagWeight: { ...bagWeight, itemHundredths } } } as unknown as GameState;
    // District buildings now stand in Cinderpost and Ironwatch: clear their ground.
    reconcileDistrictGround(next);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 120, contentVersion: 92, worldGenVersion: 17 },
      state: next as unknown as Record<string, unknown> };
  },
  // Commissions (outlands-and-bases-plan.md, Phase 3): no standing, nothing
  // accepted. Offers are derived, so nothing else needs seeding.
  118: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 119, contentVersion: 91 },
    state: { ...asRecord(raw['state']),
      commissions: { standing: 0, rotationIndex: 0, resolvedOfferKeys: [], active: [], completed: 0 } } }),
  // Spellbook (magic-and-tools-plan.md, Phase 1): every earned rune starts on
  // the four-slot bar in its old order, and no area spell is in flight yet.
  117: raw => {
    const state = asRecord(raw['state']);
    const unlocked = Array.isArray(state['unlockedMagic']) ? state['unlockedMagic'] as string[] : [];
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 118, contentVersion: 90 },
      state: { ...state, equippedMagic: unlocked.slice(0, 4), spellField: null } };
  },
  // Fishing Phase 1: empty fish inventory, stacks and weights, the Willow Rod's
  // tool balance, and a fresh journal. Nothing already in the save changes.
  116: raw => {
    const state = asRecord(raw['state']);
    const inventory = { ...asRecord(state['inventory']) };
    const inventoryStacks = { ...asRecord(state['inventoryStacks']) };
    const balance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();
    const bagWeight = asRecord(balance['bagWeight']);
    const itemHundredths = { ...asRecord(bagWeight['itemHundredths']) };
    for (const fish of FISH_IDS) {
      if (typeof inventory[fish] !== 'number') inventory[fish] = 0;
      if (!Array.isArray(inventoryStacks[fish])) inventoryStacks[fish] = [];
      if (typeof itemHundredths[fish] !== 'number') itemHundredths[fish] = defaults.bagWeight.itemHundredths[fish];
    }
    const tools = { ...asRecord(balance['tools']) };
    if (tools['willow-rod'] === undefined) tools['willow-rod'] = structuredClone(defaults.tools['willow-rod']);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 117, contentVersion: 89 },
      state: { ...state, inventory, inventoryStacks, fishing: { castIndex: 0, session: null, journal: {} },
        gameBalance: { ...balance, tools, bagWeight: { ...bagWeight, itemHundredths } } } };
  },
  // Ghosts resume the original chapters. All deaths, quest stages, costs and rewards remain intact.
  115: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 116, contentVersion: 88 },
    state: { ...asRecord(raw['state']), equipment: [], equippedEquipment: {}, equipmentDrops: [] } }),
  114: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 115, contentVersion: 87 } }),
  113: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 114, contentVersion: 86 },
    state: { ...asRecord(raw['state']), npcConsequences: createNpcConsequencesState() } }),
  112: raw => {
    const state = structuredClone(asRecord(raw['state'])) as unknown as GameState;
    reconcileWildernessGeography(state);
    return { ...raw, state, meta: { ...asRecord(raw['meta']), saveVersion: 113, contentVersion: 85, worldGenVersion: 16 } };
  },
  111: raw => {
    const state = structuredClone(asRecord(raw['state'])) as unknown as GameState;
    protectSilverfallProperty(state);
    return { ...raw, state, meta: { ...asRecord(raw['meta']), saveVersion: 112, contentVersion: 84, worldGenVersion: 15 } };
  },
  110: raw => {
    const state = structuredClone(asRecord(raw['state'])) as unknown as GameState;
    reconcileSilverfall(state);
    return { ...raw, state, meta: { ...asRecord(raw['meta']), saveVersion: 111, contentVersion: 83, worldGenVersion: 14 } };
  },
  // Authored Earth elevation and optional projectile launch height; progress is unchanged.
  109: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 110, contentVersion: 82 } }),
  // Roof stairs: an optional stairLevel; existing stairs stay on the ground.
  108: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 109, contentVersion: 81 } }),
  // Jumping and stairs: everyone knows Wood Stairs; heights are optional and default to the ground.
  107: raw => {
    const state = asRecord(raw['state']);
    const unlocked = Array.isArray(state['unlockedItemIds']) ? state['unlockedItemIds'] as string[] : [];
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 108, contentVersion: 80 },
      state: { ...state, unlockedItemIds: unlocked.includes('wood-stairs') ? unlocked : [...unlocked, 'wood-stairs'] } };
  },
  // Bolt is taught on meeting Lyra. Preserve temple rewards and prior meetings.
  // Night Raid queues are additive; preserve live enemies and every rebuilding flag.
  106: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 107, contentVersion: 79 },
    state: { ...asRecord(raw['state']), raidEmergences: [] } }),
  105: raw => {
    const state = asRecord(raw['state']);
    const temples = asRecord(state['elementalTemples']);
    const visits = asRecord(asRecord(state['npcMemory'])['visits']);
    const metLyra = Number(visits['lyra-apprentice'] ?? 0) > 0 || Number(temples['lyraStep'] ?? 0) > 0
      || ((asRecord(state['restoration'])['fallenAtTick'] != null || Number(asRecord(state['player'])['level']) > ELARIS_LAST_SAFE_LEVEL) && Number(visits['selene-arcanist'] ?? 0) > 0);
    const unlocked = Array.isArray(state['unlockedMagic']) ? state['unlockedMagic'] as string[] : [];
    const unlockedMagic = metLyra ? [...new Set(['lightning', ...unlocked])] : unlocked.filter(id => id !== 'lightning');
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 106, contentVersion: 78 },
      state: { ...state, unlockedMagic } };
  },
  // Elemental temples: Fireball, Levitation and Shield move behind the temples.
  // Every existing save resets to Lightning only, with nothing timed still
  // running (no levitation, no shield, no fireball in flight) and a one-time
  // notice that points the player to Lyra.
  104: raw => {
    const state = asRecord(raw['state']);
    const flight = state['playerArrowFlight'];
    const arrows = isRecord(flight) && Array.isArray(flight['arrows']) ? flight['arrows'] : null;
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 105, contentVersion: 77 },
      state: { ...state, selectedMagic: 'lightning', unlockedMagic: ['lightning'],
        levitationPaidUntilTick: 0, magicShieldUntilTick: 0,
        playerArrowFlight: arrows ? { ...flight as Record<string, unknown>, arrows: arrows.filter(arrow => !isRecord(arrow) || arrow['kind'] !== 'fireball') } : flight ?? null,
        elementalTemples: { ...createElementalTempleState(), fadeNoticePending: true },
        templeInstance: null } };
  },
  103: raw => {
    const state = asRecord(raw['state']);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 104, contentVersion: 76 },
      state: { ...state, restoration: { ...asRecord(state['restoration']), residents: createResidentChapters() } } };
  },
  // Absent magic fields resolve to Lightning with no active effects.
  102: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 103 } }),
  // Existing ability IDs remain valid; absent overworld cooldowns mean ready.
  101: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 102, contentVersion: 75 } }),
  100: raw => {
    const state = asRecord(raw['state']);
    const known = Array.isArray(state['unlockedItemIds']) ? state['unlockedItemIds'] as string[] : [];
    const ceilings = ['thatch', 'wood', 'stone', 'metal'].filter(material => material === 'thatch' || known.includes(`${material}-wall`))
      .map(material => `${material}-ceiling`);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 101, contentVersion: 74 },
      state: { ...state, unlockedItemIds: [...new Set([...known, ...ceilings])] } };
  },
  // Existing walls remain at ground level; stacked blocks carry an optional height.
  99: raw => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 100 } }),
  0: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 1 },
      state: { ...state, rngState: typeof state['seed'] === 'number' ? state['seed'] : 0 },
    };
  },
  1: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const seed = state['seed'];
    if (typeof seed !== 'number') {
      return { ...raw, meta: { ...meta, saveVersion: 2 } };
    }
    const initial = createInitialState(seed);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 2, worldGenVersion: 2, contentVersion: 2 },
      state: { ...initial, ...state },
    };
  },
  2: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 3, contentVersion: 3 },
      state: { ...state, groundDrops: Array.isArray(state['groundDrops']) ? state['groundDrops'] : [] },
    };
  },
  3: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 4, contentVersion: 4 },
      state: {
        ...state,
        highestAreaTierEver: typeof state['highestAreaTierEver'] === 'number' ? state['highestAreaTierEver'] : 0,
      },
    };
  },
  4: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 5 },
      state: { ...state, buildings: Array.isArray(state['buildings']) ? state['buildings'] : [] },
    };
  },
  5: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const seed = state['seed'];
    const initial = typeof seed === 'number' ? createInitialState(seed) : null;
    const existingNodes = Array.isArray(state['resourceNodes']) ? state['resourceNodes'] : [];
    const existingIds = new Set(existingNodes.map((node) => isRecord(node) ? node['id'] : undefined));
    const plants = initial?.resourceNodes.filter((node) => node.kind === 'plant' && !existingIds.has(node.id)) ?? [];
    const inventory = asRecord(state['inventory']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 6, worldGenVersion: 3, contentVersion: 5 },
      state: {
        ...state,
        inventory: { ...inventory, fiber: typeof inventory['fiber'] === 'number' ? inventory['fiber'] : 0 },
        resourceNodes: [...existingNodes, ...plants],
      },
    };
  },
  6: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const inventory = asRecord(state['inventory']);
    const collected = asRecord(state['resourcesCollected']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 7, contentVersion: 6 },
      state: {
        ...state,
        resourcesCollected: {
          wood: nonNegativeIntegerOr(collected['wood'], inventory['wood']),
          stone: nonNegativeIntegerOr(collected['stone'], inventory['stone']),
          fiber: nonNegativeIntegerOr(collected['fiber'], inventory['fiber']),
        },
        repairsMade: nonNegativeIntegerOr(state['repairsMade'], 0),
      },
    };
  },
  7: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const seed = state['seed'];
    const initial = typeof seed === 'number' ? createInitialState(seed) : null;
    return {
      ...raw,
      meta: { ...meta, saveVersion: 8, worldGenVersion: 4, contentVersion: 7 },
      state: {
        ...state,
        wildCreatures: Array.isArray(state['wildCreatures']) ? state['wildCreatures'] : (initial?.wildCreatures ?? []),
        ownedCreatures: Array.isArray(state['ownedCreatures']) ? state['ownedCreatures'] : [],
      },
    };
  },
  8: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const creatures = Array.isArray(state['ownedCreatures']) ? state['ownedCreatures'] : [];
    const buildings = Array.isArray(state['buildings']) ? state['buildings'] : [];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 9, contentVersion: 8 },
      state: {
        ...state,
        ownedCreatures: creatures.map((creature) => ({
          ...asRecord(creature), assignment: null, nextWorkTick: 0,
        })),
        buildings: buildings.map((building) => {
          const item = asRecord(building);
          return item['definitionId'] === 'field-cache'
            ? { ...item, storage: { wood: 0, stone: 0, fiber: 0 } }
            : item;
        }),
      },
    };
  },
  9: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const creatures = Array.isArray(state['ownedCreatures']) ? state['ownedCreatures'] : [];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 10, contentVersion: 9 },
      state: {
        ...state,
        ownedCreatures: creatures.map((rawCreature) => {
          const creature = asRecord(rawCreature);
          return { ...creature, role: 'rest', assignment: null, worksiteId: null };
        }),
      },
    };
  },
  10: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 11, contentVersion: 10 },
      state: {
        ...state,
        completedQuestIds: stringArrayOrEmpty(state['completedQuestIds']),
        claimedQuestRewardIds: stringArrayOrEmpty(state['claimedQuestRewardIds']),
        workerResourcesProduced: nonNegativeIntegerOr(state['workerResourcesProduced'], 0),
      },
    };
  },
  11: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const nodes = Array.isArray(state['resourceNodes']) ? state['resourceNodes'] : [];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 12, worldGenVersion: 5, contentVersion: 11 },
      state: {
        ...state,
        resourceNodes: nodes.map((rawNode) => {
          const node = asRecord(rawNode);
          const kind = node['kind'];
          const tick = nonNegativeIntegerOr(state['tick'], 0);
          const respawnTicks = kind === 'tree' || kind === 'stone' || kind === 'plant'
            ? RESOURCE_BALANCE[kind].respawnTicks
            : 0;
          return {
            ...node,
            respawnAtTick: node['hp'] === 0 ? tick + respawnTicks : null,
          };
        }),
      },
    };
  },
  12: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']); const player = asRecord(state['player']);
    const wild = Array.isArray(state['wildCreatures']) ? state['wildCreatures'] : [];
    return { ...raw, meta: { ...meta, saveVersion: 13, contentVersion: 12 }, state: {
      ...state,
      player: { ...player, hp: nonNegativeIntegerOr(player['hp'], 100), maxHp: nonNegativeIntegerOr(player['maxHp'], 100) },
      consumables: { berries: 2, tamingSnares: 0 },
      activeEncounter: null,
      wildCreatures: wild.map((item) => ({ ...asRecord(item), encounterCooldownUntilTick: 0 })),
    } };
  },
  13: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']); const player = asRecord(state['player']);
    return { ...raw, meta: { ...meta, saveVersion: 14, contentVersion: 13 }, state: {
      ...state,
      player: {
        ...player,
        stamina: 100,
        maxStamina: 100,
        level: 1,
        xp: 0,
        attributePoints: 0,
        attributes: { vitality: 0, strength: 0, endurance: 0, agility: 0, dexterity: 0, defense: 0, capacity: 0, handling: 0 },
      },
    } };
  },
  // v14 → v15: battle-screen encounters — mana pool, craftable arrows, and the
  // capture meter. Any in-flight encounter is safely reset to null.
  14: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']); const player = asRecord(state['player']);
    const consumables = asRecord(state['consumables']);
    return { ...raw, meta: { ...meta, saveVersion: 15, contentVersion: 14 }, state: {
      ...state,
      player: { ...player, mana: 30, maxMana: 30 },
      consumables: { ...consumables, arrows: nonNegativeIntegerOr(consumables['arrows'], 5) },
      activeEncounter: null,
    } };
  },
  // v15 → v16: register the remaining original species in existing worlds.
  // A species already present in the wild or roster is never duplicated.
  15: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const wild = Array.isArray(state['wildCreatures']) ? state['wildCreatures'] : [];
    const owned = Array.isArray(state['ownedCreatures']) ? state['ownedCreatures'] : [];
    const representedSpecies = new Set<string>();
    for (const creature of [...wild, ...owned]) {
      const speciesId = asRecord(creature)['speciesId'];
      if (typeof speciesId === 'string') representedSpecies.add(speciesId);
    }
    const seed = typeof state['seed'] === 'number' ? state['seed'] : 0;
    const missing = generateWildCreatures(seed).filter((creature) => !representedSpecies.has(creature.speciesId));
    return { ...raw, meta: { ...meta, saveVersion: 16, worldGenVersion: 6, contentVersion: 15 }, state: {
      ...state,
      wildCreatures: [...wild, ...missing],
    } };
  },
  // v16 → v17: persist deterministic Woodlot Planter growth/output state.
  16: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const buildings = Array.isArray(state['buildings']) ? state['buildings'] : [];
    const tick = nonNegativeIntegerOr(state['tick'], 0);
    return { ...raw, meta: { ...meta, saveVersion: 17, contentVersion: 16 }, state: {
      ...state,
      buildings: buildings.map((rawBuilding) => {
        const building = asRecord(rawBuilding);
        return building['definitionId'] === 'woodlot-planter' && building['woodlot'] === undefined
          ? { ...building, woodlot: createWoodlotPlanterState(tick) }
          : building;
      }),
    } };
  },
  // v17 → v18: persistent coin economy, tame discoveries, and tool ranks.
  17: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const tools = Array.isArray(state['tools']) ? state['tools'] : [];
    const owned = Array.isArray(state['ownedCreatures']) ? state['ownedCreatures'] : [];
    const firstTamedSpeciesIds = [...new Set(owned
      .map((item) => asRecord(item)['speciesId'])
      .filter((id): id is string => typeof id === 'string' && isSpeciesId(id)))];
    return { ...raw, meta: { ...meta, saveVersion: 18, contentVersion: 17 }, state: {
      ...state,
      coins: nonNegativeIntegerOr(state['coins'], 0),
      resourcesSold: nonNegativeIntegerOr(state['resourcesSold'], 0),
      firstTamedSpeciesIds,
      tools: tools.map((rawTool) => ({
        ...asRecord(rawTool), powerRank: 0, speedRank: 0, durabilityRank: 0,
      })),
    } };
  },
  // v18 → v19: name the starter region Elaris and add persistent neighboring areas.
  18: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const seed = typeof state['seed'] === 'number' ? state['seed'] : 0;
    return { ...raw, meta: { ...meta, saveVersion: 19, worldGenVersion: 7, contentVersion: 18 }, state: {
      ...state,
      currentArea: { key: '0,0', x: 0, y: 0, name: 'Elaris', theme: 'elaris', seed },
      visitedAreas: {},
    } };
  },
  // v19 → v20: marker-anchored environments, material building parts, and
  // Homestead Rating. Legacy palisade walls become wood walls in place; any
  // capture-meter encounter is safely reset before the snare-chance model.
  19: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const buildings = Array.isArray(state['buildings']) ? state['buildings'] : [];
    return { ...raw, meta: { ...meta, saveVersion: 20, contentVersion: 19 }, state: {
      ...state,
      buildings: buildings.map((rawBuilding) => {
        const building = asRecord(rawBuilding);
        return building['definitionId'] === 'palisade-wall'
          ? { ...building, definitionId: 'wood-wall' }
          : building;
      }),
      highestRatingEverTenths: nonNegativeIntegerOr(state['highestRatingEverTenths'], 0),
      activeEncounter: null,
    } };
  },
  // v20 -> v21: boundaries moved from occupied cells to canonical shared
  // edges, and Environment Markers persist their declared region kind.
  20: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const buildings = Array.isArray(state['buildings']) ? state['buildings'].map(asRecord) : [];
    const surfaceAt = new Set(buildings
      .filter((building) => building['definitionId'] === 'thatch-floor' || building['definitionId'] === 'wood-floor')
      .map((building) => `${building['tileX']},${building['tileY']}`));
    return { ...raw, meta: { ...meta, saveVersion: 21, contentVersion: 20 }, state: {
      ...state,
      buildings: buildings.map((building) => {
        const id = building['definitionId'];
        if (typeof id !== 'string' || !BUILDING_DEFINITION_IDS.has(id)) return building;
        const definition = buildableById(id as Parameters<typeof buildableById>[0]);
        if (definition.layer === 'boundary') return { ...building, boundaryEdge: building['boundaryEdge'] ?? 'north' };
        if (definition.footprintKind === 'marker') {
          const key = `${building['tileX']},${building['tileY']}`;
          return { ...building, environmentKind: building['environmentKind'] ?? (surfaceAt.has(key) ? 'indoor' : 'workYard') };
        }
        return building;
      }),
    } };
  },
  // v21 -> v22: replace discovery/enclosure recipe gates with permanent,
  // level-funded unlock ownership and persist two-orientation buildings.
  21: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const buildings = Array.isArray(state['buildings']) ? state['buildings'].map(asRecord) : [];
    const visitedAreas = asRecord(state['visitedAreas']);
    const allBuildings = [
      ...buildings,
      ...Object.values(visitedAreas).flatMap((rawArea) => {
        const area = asRecord(rawArea);
        return Array.isArray(area['buildings']) ? area['buildings'].map(asRecord) : [];
      }),
    ];
    const inventory = asRecord(state['inventory']);
    const collected = asRecord(state['resourcesCollected']);
    const discovered = (resource: 'wood' | 'stone' | 'fiber') =>
      nonNegativeIntegerOr(collected[resource], inventory[resource]) > 0 || nonNegativeIntegerOr(inventory[resource], 0) > 0;
    const unlocked = new Set<string>();
    const unlockMaterial = (material: 'thatch' | 'wood') => {
      for (const definitionId of BUILDING_DEFINITION_IDS) {
        const definition = buildableById(definitionId as Parameters<typeof buildableById>[0]);
        if (definition.material === material && isBlueprintItemId(definitionId)) unlocked.add(definitionId);
      }
    };
    if (discovered('fiber')) unlockMaterial('thatch');
    if (discovered('wood')) {
      unlockMaterial('wood');
      unlocked.add('wooden-axe'); unlocked.add('wooden-pick'); unlocked.add('wooden-sickle');
    }
    const highestAreaTierEver = nonNegativeIntegerOr(state['highestAreaTierEver'], 0);
    if (highestAreaTierEver >= 4) unlocked.add('field-cache');
    if (highestAreaTierEver >= 8) {
      unlocked.add('workbench'); unlocked.add('garden-bed');
    }
    if (highestAreaTierEver >= 16) unlocked.add('woodlot-planter');
    const typedState = state as unknown as GameState;
    if (discovered('stone') && predicateSatisfied(typedState, { kind: 'workstationAvailable', workstationId: 'workbench' })) {
      unlocked.add('stone-axe'); unlocked.add('stone-pick'); unlocked.add('stone-sickle');
    }
    for (const building of allBuildings) {
      const id = building['definitionId'];
      if (typeof id === 'string' && isBlueprintItemId(id)) unlocked.add(id);
    }
    const tools = Array.isArray(state['tools']) ? state['tools'].map(asRecord) : [];
    for (const tool of tools) {
      const id = tool['definitionId'];
      if (typeof id === 'string' && isBlueprintItemId(id)) unlocked.add(id);
    }
    const migrateBuildings = (items: Record<string, unknown>[]) => items.map((building) => ({
      ...building,
      rotated: building['rotated'] === true,
    }));
    const migratedAreas = Object.fromEntries(Object.entries(visitedAreas).map(([key, rawArea]) => {
      const area = asRecord(rawArea);
      const areaBuildings = Array.isArray(area['buildings']) ? area['buildings'].map(asRecord) : [];
      return [key, { ...area, buildings: migrateBuildings(areaBuildings) }];
    }));
    return { ...raw, meta: { ...meta, saveVersion: 22 }, state: {
      ...state,
      unlockPoints: 0,
      unlockedItemIds: [...unlocked].sort(),
      buildings: migrateBuildings(buildings),
      visitedAreas: migratedAreas,
    } };
  },
  // v22 -> v23: iron resources, deterministic-yield carry, mountain veins,
  // Furnace queue state, and the tier-2 Iron tool definition IDs.
  22: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const inventory = asRecord(state['inventory']);
    const collected = asRecord(state['resourcesCollected']);
    const remainder = asRecord(state['yieldRemainderByResource']);
    const withMountainMetal = (area: Record<string, unknown>, nodes: unknown[]) => {
      if (area['theme'] !== 'mountain' || typeof area['seed'] !== 'number') return nodes;
      const existingIds = new Set(nodes.map((node) => asRecord(node)['id']));
      const generated = generateAreaResourceNodes(area['seed'], {
        tree: 18, stone: 92, metal: 24, plant: 25, 'berry-bush': 6,
      }).filter((node) => node.kind === 'metal' && !existingIds.has(node.id));
      return [...nodes, ...generated];
    };
    const currentArea = asRecord(state['currentArea']);
    const currentNodes = Array.isArray(state['resourceNodes']) ? state['resourceNodes'] : [];
    const withFurnaceState = (rawBuilding: unknown) => {
      const building = asRecord(rawBuilding);
      return building['definitionId'] === 'furnace' && !isRecord(building['furnace'])
        ? { ...building, furnace: { queue: [] } }
        : building;
    };
    const buildings = Array.isArray(state['buildings']) ? state['buildings'].map(withFurnaceState) : [];
    const visited = asRecord(state['visitedAreas']);
    const migratedAreas = Object.fromEntries(Object.entries(visited).map(([key, rawArea]) => {
      const area = asRecord(rawArea);
      const nodes = Array.isArray(area['resourceNodes']) ? area['resourceNodes'] : [];
      const areaBuildings = Array.isArray(area['buildings']) ? area['buildings'].map(withFurnaceState) : [];
      return [key, { ...area, resourceNodes: withMountainMetal(area, nodes), buildings: areaBuildings }];
    }));
    return { ...raw, meta: { ...meta, saveVersion: 23, worldGenVersion: 8, contentVersion: 21 }, state: {
      ...state,
      inventory: { ...inventory, 'iron-ore': nonNegativeIntegerOr(inventory['iron-ore'], 0), 'iron-ingot': nonNegativeIntegerOr(inventory['iron-ingot'], 0) },
      resourcesCollected: { ...collected, 'iron-ore': nonNegativeIntegerOr(collected['iron-ore'], 0), 'iron-ingot': nonNegativeIntegerOr(collected['iron-ingot'], 0) },
      yieldRemainderByResource: {
        wood: nonNegativeIntegerOr(remainder['wood'], 0), stone: nonNegativeIntegerOr(remainder['stone'], 0),
        fiber: nonNegativeIntegerOr(remainder['fiber'], 0), 'iron-ore': nonNegativeIntegerOr(remainder['iron-ore'], 0),
        'iron-ingot': nonNegativeIntegerOr(remainder['iron-ingot'], 0),
      },
      resourceNodes: withMountainMetal(currentArea, currentNodes),
      buildings,
      visitedAreas: migratedAreas,
    } };
  },
  // v23 → v24: move Admin-editable equipment/target tuning into the save.
  23: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 24, contentVersion: 22 },
      state: { ...state, gameBalance: createDefaultGameBalance() },
    };
  },
  // v24 → v25: persist the Admin-editable base walking speed on the player.
  24: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']); const player = asRecord(state['player']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 25, contentVersion: 23 },
      state: { ...state, player: { ...player, walkSpeed: PLAYER_SPEED_PX_PER_S } },
    };
  },
  // v25 → v26: split global character defaults from this save's local player.
  25: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']); const player = asRecord(state['player']);
    const existingBalance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();
    const walkSpeed = typeof player['walkSpeed'] === 'number' && Number.isInteger(player['walkSpeed']) && player['walkSpeed'] > 0
      ? player['walkSpeed'] : PLAYER_SPEED_PX_PER_S;
    const migratedPlayer = { ...player };
    delete migratedPlayer['walkSpeed'];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 26, contentVersion: 24 },
      state: {
        ...state,
        player: migratedPlayer,
        gameBalance: {
          ...defaults,
          ...existingBalance,
          characterDefaults: { ...defaults.characterDefaults, walkSpeed },
        },
      },
    };
  },
  // v26 → v27: move every resource-object value into global game balance.
  26: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const existingBalance = asRecord(state['gameBalance']);
    const oldMinimumTiers = asRecord(existingBalance['minimumToolTierByTarget']);
    const defaults = createDefaultGameBalance();
    const objects = structuredClone(defaults.objects) as unknown as Record<string, Record<string, unknown>>;
    for (const kind of RESOURCE_NODE_KINDS) {
      const oldTier = oldMinimumTiers[kind];
      if (typeof oldTier === 'number' && Number.isInteger(oldTier) && oldTier >= 0 && oldTier <= 3) {
        objects[kind]!['minimumToolTier'] = oldTier;
      }
    }
    const migratedBalance: Record<string, unknown> = { ...defaults, ...existingBalance, objects };
    delete migratedBalance['minimumToolTierByTarget'];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 27, contentVersion: 25 },
      state: { ...state, gameBalance: migratedBalance },
    };
  },
  // v27 → v28: positional battles and dedicated HP/SP/MP recovery attributes.
  27: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const player = asRecord(state['player']); const attributes = asRecord(player['attributes']);
    const encounter = state['activeEncounter'] === null ? null : asRecord(state['activeEncounter']);
    const existingBalance = asRecord(state['gameBalance']);
    const characterDefaults = asRecord(existingBalance['characterDefaults']);
    // The v28 shape's own defaults, spelled out: recovery was a whole number
    // per pulse back here, and v75 is where it becomes hundredths per second.
    const defaults = { hpRegenBase: 0, staminaRegenBase: 5, manaRegenBase: 2 };
    return {
      ...raw,
      meta: { ...meta, saveVersion: 28, contentVersion: 26 },
      state: {
        ...state,
        player: { ...player, attributes: { ...attributes, health: 0, stamina: 0, magic: 0 } },
        activeEncounter: encounter === null ? null : {
          ...encounter,
          playerPos: nonNegativeIntegerOr(encounter['playerPos'], 30),
          creaturePos: nonNegativeIntegerOr(encounter['creaturePos'], 70),
        },
        gameBalance: {
          ...existingBalance,
          characterDefaults: {
            ...characterDefaults,
            hpRegenBase: nonNegativeIntegerOr(characterDefaults['hpRegenBase'], defaults.hpRegenBase),
            staminaRegenBase: nonNegativeIntegerOr(characterDefaults['staminaRegenBase'], defaults.staminaRegenBase),
            manaRegenBase: nonNegativeIntegerOr(characterDefaults['manaRegenBase'], defaults.manaRegenBase),
          },
        },
      },
    };
  },
  // v28 → v29: consolidate the character sheet into eight battle/exploration
  // attributes. Removed Defense and Capacity investments are refunded.
  28: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const player = asRecord(state['player']); const old = asRecord(player['attributes']);
    const oldHealth = nonNegativeIntegerOr(old['health'], 0);
    const oldStamina = nonNegativeIntegerOr(old['stamina'], 0);
    const oldMagic = nonNegativeIntegerOr(old['magic'], 0);
    const hpIncrease = oldHealth * 10;
    const staminaIncrease = oldStamina * 10;
    const manaIncrease = oldMagic * 10;
    const maxHp = nonNegativeIntegerOr(player['maxHp'], 100) + hpIncrease;
    const maxStamina = nonNegativeIntegerOr(player['maxStamina'], 100) + staminaIncrease;
    const maxMana = nonNegativeIntegerOr(player['maxMana'], 30) + manaIncrease;
    return {
      ...raw,
      meta: { ...meta, saveVersion: 29, contentVersion: 27 },
      state: {
        ...state,
        player: {
          ...player,
          hp: Math.min(maxHp, nonNegativeIntegerOr(player['hp'], maxHp) + hpIncrease),
          maxHp,
          stamina: Math.min(maxStamina, nonNegativeIntegerOr(player['stamina'], maxStamina) + staminaIncrease),
          maxStamina,
          mana: Math.min(maxMana, nonNegativeIntegerOr(player['mana'], maxMana) + manaIncrease),
          maxMana,
          attributePoints: nonNegativeIntegerOr(player['attributePoints'], 0)
            + nonNegativeIntegerOr(old['defense'], 0)
            + nonNegativeIntegerOr(old['capacity'], 0),
          attributes: {
            strength: nonNegativeIntegerOr(old['strength'], 0),
            dexterity: nonNegativeIntegerOr(old['dexterity'], 0),
            magic: 0,
            luck: nonNegativeIntegerOr(old['handling'], 0),
            speed: nonNegativeIntegerOr(old['agility'], 0),
            vitality: nonNegativeIntegerOr(old['vitality'], 0) + oldHealth,
            endurance: nonNegativeIntegerOr(old['endurance'], 0) + oldStamina,
            intelligence: oldMagic,
          },
        },
      },
    };
  },
  // v29 → v30: exact bag capacity and per-item weights in global balance.
  29: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const existingBalance = asRecord(state['gameBalance']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 30, contentVersion: 28 },
      state: {
        ...state,
        gameBalance: {
          ...existingBalance,
          bagWeight: structuredClone(createDefaultGameBalance().bagWeight),
        },
      },
    };
  },
  // v30 -> v31: persisted resource stack boundaries and timed player drops.
  30: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const inventory = asRecord(state['inventory']);
    const makeStacks = (value: unknown): number[] => {
      let remaining = nonNegativeIntegerOr(value, 0);
      const stacks: number[] = [];
      while (remaining > 0) {
        const amount = Math.min(remaining, RESOURCE_STACK_SIZE);
        stacks.push(amount); remaining -= amount;
      }
      return stacks;
    };
    const migrateDrops = (value: unknown): unknown[] => Array.isArray(value)
      ? value.map((drop) => isRecord(drop) ? { ...drop, expiresAtTick: null } : drop)
      : [];
    const visited = asRecord(state['visitedAreas']);
    const visitedAreas = Object.fromEntries(Object.entries(visited).map(([key, value]) => {
      const area = asRecord(value);
      return [key, { ...area, groundDrops: migrateDrops(area['groundDrops']) }];
    }));
    return {
      ...raw,
      meta: { ...meta, saveVersion: 31, contentVersion: 29 },
      state: {
        ...state,
        inventoryStacks: {
          wood: makeStacks(inventory['wood']), stone: makeStacks(inventory['stone']),
          fiber: makeStacks(inventory['fiber']), 'iron-ore': makeStacks(inventory['iron-ore']),
          'iron-ingot': makeStacks(inventory['iron-ingot']),
        },
        groundDrops: migrateDrops(state['groundDrops']),
        visitedAreas,
      },
    };
  },
  // v31 -> v32: Storage Box (small) becomes a six-space stack/tool inventory.
  31: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const makeStacks = (value: unknown): number[] => {
      let remaining = nonNegativeIntegerOr(value, 0); const stacks: number[] = [];
      while (remaining > 0) { const amount = Math.min(remaining, RESOURCE_STACK_SIZE); stacks.push(amount); remaining -= amount; }
      return stacks;
    };
    const migrateBuildings = (value: unknown): unknown[] => Array.isArray(value) ? value.map((rawBuilding) => {
      if (!isRecord(rawBuilding) || rawBuilding['definitionId'] !== 'field-cache') return rawBuilding;
      const storage = asRecord(rawBuilding['storage']);
      const inventory = {
        wood: nonNegativeIntegerOr(storage['wood'], 0), stone: nonNegativeIntegerOr(storage['stone'], 0),
        fiber: nonNegativeIntegerOr(storage['fiber'], 0), 'iron-ore': nonNegativeIntegerOr(storage['iron-ore'], 0),
        'iron-ingot': nonNegativeIntegerOr(storage['iron-ingot'], 0),
      };
      return {
        ...rawBuilding,
        storage: inventory,
        storageStacks: {
          wood: makeStacks(inventory.wood), stone: makeStacks(inventory.stone), fiber: makeStacks(inventory.fiber),
          'iron-ore': makeStacks(inventory['iron-ore']), 'iron-ingot': makeStacks(inventory['iron-ingot']),
        },
        storedTools: [],
      };
    }) : [];
    const visited = asRecord(state['visitedAreas']);
    const visitedAreas = Object.fromEntries(Object.entries(visited).map(([key, value]) => {
      const area = asRecord(value);
      return [key, { ...area, buildings: migrateBuildings(area['buildings']) }];
    }));
    return {
      ...raw,
      meta: { ...meta, saveVersion: 32, contentVersion: 30 },
      state: { ...state, buildings: migrateBuildings(state['buildings']), visitedAreas },
    };
  },
  // v32 -> v33: battle companions, Bond abilities, cooldowns, and enemy intent.
  32: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const ownedCreatures = Array.isArray(state['ownedCreatures']) ? state['ownedCreatures'].map((value) => {
      if (!isRecord(value) || !isSpeciesId(value['speciesId'])) return value;
      return {
        ...value,
        bondXp: nonNegativeIntegerOr(value['bondXp'], 0),
        selectedBattleAbilityId: isCompanionAbilityId(value['selectedBattleAbilityId'])
          && companionAbility(value['speciesId'], value['selectedBattleAbilityId'])
          ? value['selectedBattleAbilityId']
          : signatureCompanionAbility(value['speciesId']),
      };
    }) : [];
    const encounter = state['activeEncounter'] === null ? null : asRecord(state['activeEncounter']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 33, contentVersion: 32 },
      state: {
        ...state,
        ownedCreatures,
        battleCompanionId: null,
        activeEncounter: encounter === null ? null : {
          ...encounter,
          companionCreatureId: null,
          selectedCompanionAbilityId: null,
          companionAbilityReadyRounds: {},
          enemyIntent: 'watch',
        },
      },
    };
  },
  // v33 -> v34: persist the start of an active danger-exposure grace period.
  33: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 34 },
      state: { ...state, dangerExposureStartedAtTick: null },
    };
  },
  // v34 -> v35: durable lifetime counters for the expanded parallel quest log.
  34: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const progress = createQuestProgressState();
    const currentArea = asRecord(state['currentArea']);
    const visited = asRecord(state['visitedAreas']);
    const buildingRecords = [
      ...(Array.isArray(state['buildings']) ? state['buildings'] : []),
      ...Object.values(visited).flatMap((value) => {
        const area = asRecord(value);
        return Array.isArray(area['buildings']) ? area['buildings'] : [];
      }),
    ].map(asRecord);
    for (const building of buildingRecords) {
      if (typeof building['definitionId'] === 'string') {
        progress.buildingsPlaced[building['definitionId']] = (progress.buildingsPlaced[building['definitionId']] ?? 0) + 1;
      }
      const storedTools = Array.isArray(building['storedTools']) ? building['storedTools'].map(asRecord) : [];
      for (const tool of storedTools) if (typeof tool['definitionId'] === 'string') progress.crafted[tool['definitionId']] = 1;
    }
    const tools = Array.isArray(state['tools']) ? state['tools'].map(asRecord) : [];
    for (const tool of tools) if (typeof tool['definitionId'] === 'string') progress.crafted[tool['definitionId']] = 1;
    const collected = asRecord(state['resourcesCollected']);
    progress.crafted['iron-ingot'] = nonNegativeIntegerOr(collected['iron-ingot'], 0);
    const areaRecords = [currentArea, ...Object.values(visited).map(asRecord)];
    progress.areaKeysVisited = [...new Set(areaRecords.map((area) => area['key']).filter((key): key is string => typeof key === 'string'))];
    progress.areaThemesVisited = [...new Set(areaRecords.map((area) => area['theme']).filter((theme): theme is typeof progress.areaThemesVisited[number] =>
      theme === 'elaris' || theme === 'forest' || theme === 'mountain' || theme === 'meadow' || theme === 'thicket' || theme === 'marsh'))];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 35, contentVersion: 33 },
      state: { ...state, questProgress: progress },
    };
  },
  // v35 -> v36: persist shelter pauses for the danger-phase grace countdown.
  35: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 36 },
      state: { ...state, dangerExposurePausedAtTick: null },
    };
  },
  // v36 -> v37: authoritative landscape traversal and unique rowboat ownership.
  36: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']); const player = asRecord(state['player']);
    const clearingTiles = (rawBuildings: unknown, includePlayer: boolean): string[] => {
      const tiles = new Set<string>();
      const add = (x: number, y: number) => {
        if (x >= 0 && y >= 0 && x < WORLD_TILES && y < WORLD_TILES) tiles.add(`${x},${y}`);
      };
      for (const rawBuilding of Array.isArray(rawBuildings) ? rawBuildings : []) {
        const building = asRecord(rawBuilding);
        const id = building['definitionId'];
        const tileX = building['tileX']; const tileY = building['tileY'];
        if (typeof id !== 'string' || !BUILDING_DEFINITION_IDS.has(id) || typeof tileX !== 'number' || typeof tileY !== 'number') continue;
        const definition = buildableById(id as Parameters<typeof buildableById>[0]);
        const rotated = building['rotated'] === true;
        const width = rotated ? definition.tilesHigh : definition.tilesWide;
        const height = rotated ? definition.tilesWide : definition.tilesHigh;
        for (let y = tileY - 1; y <= tileY + height; y += 1) {
          for (let x = tileX - 1; x <= tileX + width; x += 1) add(x, y);
        }
      }
      if (includePlayer && typeof player['x'] === 'number' && typeof player['y'] === 'number') {
        add(Math.floor(player['x'] / TILE_SIZE), Math.floor(player['y'] / TILE_SIZE));
      }
      return [...tiles].sort((left, right) => left.localeCompare(right, 'en', { numeric: true }));
    };
    const currentArea = asRecord(state['currentArea']);
    const currentClearings = clearingTiles(state['buildings'], true);
    const visitedAreas = Object.fromEntries(Object.entries(asRecord(state['visitedAreas'])).map(([key, value]) => {
      const area = asRecord(value);
      const clearings = clearingTiles(area['buildings'], false);
      return [key, { ...area, ...(clearings.length > 0 ? { landClearingTiles: clearings } : {}) }];
    }));
    return {
      ...raw,
      meta: { ...meta, saveVersion: 37, worldGenVersion: 9, contentVersion: 34 },
      state: {
        ...state,
        rowboatOwned: false,
        player: { ...player, traversalMode: 'foot' },
        currentArea: { ...currentArea, ...(currentClearings.length > 0 ? { landClearingTiles: currentClearings } : {}) },
        visitedAreas,
      },
    };
  },
  // The danger minute became a raid. Every new field is additive, so a v37 save
  // only needs its empty raider lists seeded; existing buildings keep their
  // absent-means-undamaged `hp` representation untouched.
  37: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const visitedAreas = Object.fromEntries(Object.entries(asRecord(state['visitedAreas'])).map(([key, value]) => (
      [key, { ...asRecord(value), raiders: [] }]
    )));
    return {
      ...raw,
      meta: { ...meta, saveVersion: 38, contentVersion: 35 },
      state: {
        ...state,
        raiders: [],
        raidCycleIndex: null,
        raidSettledAreaKeys: [],
        visitedAreas,
      },
    };
  },
  // v38 -> v39: raid, raider, defence, structure, and creature tuning move into
  // global balance, and shelter clears exposure outright instead of pausing it.
  38: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const existingBalance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();
    const migratedState = { ...state };
    delete migratedState['dangerExposurePausedAtTick'];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 39, contentVersion: 36 },
      state: {
        ...migratedState,
        gameBalance: {
          ...existingBalance,
          raiders: structuredClone(defaults.raiders),
          raid: structuredClone(defaults.raid),
          defense: structuredClone(defaults.defense),
          structures: structuredClone(defaults.structures),
          creatures: structuredClone(defaults.creatures),
        },
      },
    };
  },
  // v39 -> v40: poison fog and raiders stop overlapping and take alternate
  // cycles, raiders gain a separate player-damage number, and kills pay coins.
  //
  // Raider and defence tuning is reset to the shipped defaults rather than
  // patched field by field: the structure-damage numbers were rebalanced
  // downward against the new bounties, so carrying a v39 save's old values
  // forward would leave a base facing raiders tuned for a game where hiding was
  // the only option. The rest of the player's balance edits are untouched.
  39: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const existingBalance = asRecord(state['gameBalance']);
    const existingRaid = asRecord(existingBalance['raid']);
    const defaults = createDefaultGameBalance();
    return {
      ...raw,
      meta: { ...meta, saveVersion: 40, contentVersion: 37 },
      state: {
        ...state,
        // Live raiders are dropped: a save reloaded mid-raid may land on what is
        // now a fog cycle, and advanceRaid would clear them on the first tick
        // anyway. Doing it here keeps the loaded state self-consistent.
        raiders: [],
        visitedAreas: Object.fromEntries(Object.entries(asRecord(state['visitedAreas'])).map(([key, value]) => (
          [key, { ...asRecord(value), raiders: [] }]
        ))),
        gameBalance: {
          ...existingBalance,
          raiders: structuredClone(defaults.raiders),
          defense: structuredClone(defaults.defense),
          raid: {
            ...existingRaid,
            // Wave growth is counted per raid now rather than per cycle, so the
            // old per-cycle number would describe half the intended curve.
            waveGrowthTenths: defaults.raid.waveGrowthTenths,
          },
        },
      },
    };
  },
  // v40 -> v41: the Bow gates every shot, and Cloth Masks are a stackable fog
  // filter. Both are additive: an existing save starts with neither, and the
  // new bag-weight entry is merged in rather than resetting the player's edits.
  40: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const consumables = asRecord(state['consumables']);
    const balance = asRecord(state['gameBalance']);
    const bagWeight = asRecord(balance['bagWeight']);
    const defaults = createDefaultGameBalance();
    return {
      ...raw,
      meta: { ...meta, saveVersion: 41, contentVersion: 38 },
      state: {
        ...state,
        bowOwned: false,
        clothMaskActiveUntilTick: null,
        consumables: { ...consumables, clothMasks: nonNegativeIntegerOr(consumables['clothMasks'], 0) },
        gameBalance: {
          ...balance,
          bagWeight: {
            ...bagWeight,
            itemHundredths: {
              ...defaults.bagWeight.itemHundredths,
              ...asRecord(bagWeight['itemHundredths']),
              'cloth-mask': defaults.bagWeight.itemHundredths['cloth-mask'],
            },
          },
        },
      },
    };
  },
  // v41 -> v42: persist configurable automatic and spendable level-up rewards.
  41: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 42 },
      state: {
        ...state,
        gameBalance: {
          ...balance,
          levelUp: structuredClone(createDefaultGameBalance().levelUp),
        },
      },
    };
  },
  // v42 → v43: snares, berries, arrows, and masks become ordinary Bag items.
  42: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const consumables = asRecord(state['consumables']);
    const inventory = asRecord(state['inventory']);
    const stacks = asRecord(state['inventoryStacks']);
    const moved: Array<[string, string]> = [
      ['taming-snare', 'tamingSnares'], ['berry', 'berries'], ['arrow', 'arrows'], ['cloth-mask', 'clothMasks'],
    ];
    const nextInventory: Record<string, unknown> = { ...inventory };
    const nextStacks: Record<string, unknown> = { ...stacks };
    for (const [item, legacyKey] of moved) {
      const amount = nonNegativeIntegerOr(consumables[legacyKey], 0);
      nextInventory[item] = amount;
      const boundaries: number[] = [];
      for (let left = amount; left > 0; left -= RESOURCE_STACK_SIZE) boundaries.push(Math.min(left, RESOURCE_STACK_SIZE));
      nextStacks[item] = boundaries;
    }
    const { consumables: _dropped, ...rest } = state;
    return {
      ...raw,
      meta: { ...meta, saveVersion: 43, contentVersion: 39 },
      state: { ...rest, inventory: nextInventory, inventoryStacks: nextStacks },
    };
  },
  // v43 → v44: unlock points and gold granted per level become configurable.
  43: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const levelUp = asRecord(balance['levelUp']);
    const defaults = createDefaultGameBalance().levelUp;
    return {
      ...raw,
      meta: { ...meta, saveVersion: 44 },
      state: {
        ...state,
        gameBalance: {
          ...balance,
          levelUp: { ...defaults, ...levelUp, coins: defaults.coins },
        },
      },
    };
  },
  // v44 → v45: the damage table widens past resource nodes. Raiders and
  // structures become ordinary strike targets so one row describes a tool's
  // whole relationship with the world, which means every persisted
  // damage/wear record gains two keys.
  44: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();

    // Shipped values win for the new keys: nothing in an old save ever
    // expressed them, so there is no player intent here to preserve.
    const widen = (
      existing: Record<string, unknown>,
      fallback: Readonly<Record<string, number>>,
    ): Record<string, number> => {
      const next: Record<string, number> = {};
      for (const target of STRIKE_TARGETS) {
        const carried = existing[target];
        next[target] = typeof carried === 'number' && Number.isSafeInteger(carried) && carried >= 0
          ? carried
          : fallback[target] ?? 0;
      }
      return next;
    };

    const hands = asRecord(balance['hands']);
    const tools = asRecord(balance['tools']);
    const nextTools: Record<string, unknown> = {};
    for (const [id, value] of Object.entries(tools)) {
      const tool = asRecord(value);
      const shipped = defaults.tools[id as keyof typeof defaults.tools];
      if (!shipped) continue;
      nextTools[id] = {
        ...tool,
        damageByTarget: widen(asRecord(tool['damageByTarget']), shipped.damageByTarget),
        wearMultiplierByTarget: widen(asRecord(tool['wearMultiplierByTarget']), shipped.wearMultiplierByTarget),
      };
    }

    return {
      ...raw,
      meta: { ...meta, saveVersion: 45, contentVersion: 40 },
      state: {
        ...state,
        gameBalance: {
          ...balance,
          hands: {
            ...hands,
            damageByTarget: widen(asRecord(hands['damageByTarget']), defaults.hands.damageByTarget),
          },
          tools: nextTools,
        },
      },
    };
  },
  // v45 → v46: swords. A new tool definition means a new persisted balance row,
  // so every save needs the shipped defaults filled in or the Admin panel and
  // save validation would both trip over a missing key.
  45: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const tools = asRecord(balance['tools']);
    const defaults = createDefaultGameBalance().tools;
    const nextTools: Record<string, unknown> = { ...tools };
    for (const [id, shipped] of Object.entries(defaults)) {
      if (nextTools[id] === undefined) nextTools[id] = structuredClone(shipped);
    }
    return {
      ...raw,
      meta: { ...meta, saveVersion: 46, contentVersion: 41 },
      state: { ...state, gameBalance: { ...balance, tools: nextTools } },
    };
  },
  // v46 → v47: the Bow stops being a durable ownership flag and becomes an
  // ordinary tool, so it takes a bag slot, wears out, and has to be equipped.
  // Anyone who owned one keeps it, at full durability, as a carried instance.
  46: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const tools = Array.isArray(state['tools']) ? [...state['tools']] : [];
    let nextEntityId = nonNegativeIntegerOr(state['nextEntityId'], 1);

    if (state['bowOwned'] === true && !tools.some((tool) => isRecord(tool) && tool['definitionId'] === 'bow')) {
      const shipped = createDefaultGameBalance().tools.bow;
      const editable = asRecord(asRecord(balance['tools'])['bow']);
      // Admin-tuned durability wins where a save carries it, matching how every
      // other tool reads its ceiling back out of save-backed balance.
      const maxDurability = nonNegativeIntegerOr(editable['maxDurability'], shipped.maxDurability);
      tools.push({
        instanceId: `tool-${nextEntityId}`,
        definitionId: 'bow',
        durability: maxDurability,
        maxDurability,
        powerRank: 0,
        speedRank: 0,
        durabilityRank: 0,
      });
      nextEntityId += 1;
    }

    const { bowOwned: _dropped, ...rest } = state;
    return {
      ...raw,
      meta: { ...meta, saveVersion: 47, contentVersion: 42 },
      state: { ...rest, tools, nextEntityId },
    };
  },
  // v47 → v48: roaming hostiles. Two new raider kinds need balance rows, and
  // the defense block gains the roamer dials the Admin panel edits.
  47: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();
    const raiders = asRecord(balance['raiders']);
    const nextRaiders: Record<string, unknown> = { ...raiders };
    for (const [kindId, shipped] of Object.entries(defaults.raiders)) {
      if (nextRaiders[kindId] === undefined) nextRaiders[kindId] = structuredClone(shipped);
    }
    return {
      ...raw,
      meta: { ...meta, saveVersion: 48, contentVersion: 43 },
      state: {
        ...state,
        gameBalance: {
          ...balance,
          raiders: nextRaiders,
          defense: { ...defaults.defense, ...asRecord(balance['defense']) },
        },
      },
    };
  },
  // v48 → v49: persisted defeat selection and brief post-respawn protection.
  // Existing saves begin alive (or retain an admin-set 0 HP) without inventing
  // a defeat event or charging their inventory a second time.
  48: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 49, contentVersion: 44 },
      state: { ...state, pendingRespawn: null, respawnProtectionUntilTick: null },
    };
  },
  // v49 → v50: named expedition destinations replace the procedural identity
  // previously assigned to their coordinates. Preserve every persisted entity
  // while canonicalizing area names and themes in active and inactive snapshots.
  49: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const visitedAreas = asRecord(state['visitedAreas']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 50, contentVersion: 45 },
      state: {
        ...state,
        currentArea: canonicalizeAuthoredArea(state['currentArea']),
        visitedAreas: Object.fromEntries(
          Object.entries(visitedAreas).map(([key, area]) => [key, canonicalizeAuthoredArea(area)]),
        ),
      },
    };
  },
  // v50 → v51: landmark discovery and repeatable regional contracts. Existing
  // characters begin with the landmarks unclaimed so every reward is earned.
  50: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 51, worldGenVersion: 10, contentVersion: 46 },
      state: { ...state, regionalProgress: createRegionalProgressState() },
    };
  },
  // v51 → v52: lifetime regional contract completions power mastery. Existing
  // cycle progress is preserved, and a completed live contract proves at least
  // one historical completion so the character does not lose earned credit.
  51: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const regionalProgress = asRecord(state['regionalProgress']);
    const contracts = asRecord(regionalProgress['contracts']);
    const completionCounts = Object.fromEntries(
      Object.entries(contracts)
        .filter(([, contract]) => isRecord(contract) && contract['completed'] === true)
        .map(([contractId]) => [contractId, 1]),
    );
    return {
      ...raw,
      meta: { ...meta, saveVersion: 52, contentVersion: 47 },
      state: {
        ...state,
        regionalProgress: { ...regionalProgress, contractCompletionCounts: completionCounts },
      },
    };
  },
  // v52 → v53: the shop-exclusive Magic Staff adds one save-backed tool
  // balance row. Existing tool tuning stays untouched.
  52: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const tools = asRecord(balance['tools']);
    const nextTools: Record<string, unknown> = { ...tools };
    if (nextTools['magic-staff'] === undefined) {
      nextTools['magic-staff'] = structuredClone(createDefaultGameBalance().tools['magic-staff']);
    }
    return {
      ...raw,
      meta: { ...meta, saveVersion: 53, contentVersion: 48 },
      state: { ...state, gameBalance: { ...balance, tools: nextTools } },
    };
  },
  // v53 → v54: worker housing reserves stable Pen/Barn slots and persists the
  // finite collection bin plus cycle remainder. Legacy workers rest safely;
  // no creature or previously gathered resource is guessed or discarded.
  53: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const buildings = Array.isArray(state['buildings']) ? state['buildings'].map((value) => {
      if (!isRecord(value) || (value['definitionId'] !== 'small-pen' && value['definitionId'] !== 'barn')) return value;
      return { ...value, housing: isRecord(value['housing']) ? value['housing'] : createWorkerHousingState() };
    }) : [];
    const ownedCreatures = Array.isArray(state['ownedCreatures']) ? state['ownedCreatures'].map((value) => {
      if (!isRecord(value)) return value;
      return {
        ...value,
        housingId: typeof value['housingId'] === 'string' ? value['housingId'] : null,
        workRemainderMs: nonNegativeIntegerOr(value['workRemainderMs'], 0),
        ...(value['role'] === 'work' ? { role: 'rest', assignment: null, worksiteId: null } : {}),
      };
    }) : [];
    const balance = asRecord(state['gameBalance']);
    const structures = asRecord(balance['structures']);
    const facilityHp = asRecord(structures['facilityHp']);
    const defaults = createDefaultGameBalance().structures.facilityHp;
    return {
      ...raw,
      meta: { ...meta, saveVersion: 54, contentVersion: 49 },
      state: {
        ...state,
        buildings,
        ownedCreatures,
        gameBalance: {
          ...balance,
          structures: {
            ...structures,
            facilityHp: {
              ...facilityHp,
              'farm-counter': nonNegativeIntegerOr(facilityHp['farm-counter'], defaults['farm-counter']),
              'small-pen': nonNegativeIntegerOr(facilityHp['small-pen'], defaults['small-pen']),
              barn: nonNegativeIntegerOr(facilityHp['barn'], defaults.barn),
            },
          },
        },
      },
    };
  },
  // v54 → v55: species worksites add Stone Yard output and Cart Dock links.
  // New facilities get explicit finite/edge-trigger state; all prior entities
  // are retained verbatim because these definitions did not exist in v54.
  54: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const buildings = Array.isArray(state['buildings']) ? state['buildings'].map((value) => {
      if (!isRecord(value)) return value;
      if (value['definitionId'] === 'stone-yard') {
        return { ...value, producer: isRecord(value['producer']) ? value['producer'] : createWorkerProducerState() };
      }
      if (value['definitionId'] === 'cart-dock') {
        return { ...value, cartDock: isRecord(value['cartDock']) ? value['cartDock'] : createCartDockState() };
      }
      return value;
    }) : [];
    const balance = asRecord(state['gameBalance']);
    const structures = asRecord(balance['structures']);
    const facilityHp = asRecord(structures['facilityHp']);
    const defaults = createDefaultGameBalance().structures.facilityHp;
    return {
      ...raw,
      meta: { ...meta, saveVersion: 55, contentVersion: 50 },
      state: {
        ...state,
        buildings,
        gameBalance: {
          ...balance,
          structures: {
            ...structures,
            facilityHp: {
              ...facilityHp,
              'stone-yard': nonNegativeIntegerOr(facilityHp['stone-yard'], defaults['stone-yard']),
              'cart-dock': nonNegativeIntegerOr(facilityHp['cart-dock'], defaults['cart-dock']),
            },
          },
        },
      },
    };
  },
  // v55 → v56: four construction materials, bulk storage, and stable Logistics
  // Hub routes. Existing storage is normalized without changing any totals.
  55: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const buildings = Array.isArray(state['buildings']) ? state['buildings'].map((value) => {
      if (!isRecord(value)) return value;
      let next = value;
      if (isRecord(value['storage'])) {
        next = {
          ...next,
          storage: {
            ...value['storage'] as Record<string, unknown>,
            'taming-snare': 0, berry: 0, arrow: 0, 'cloth-mask': 0,
          },
          storageStacks: {
            ...asRecord(value['storageStacks']),
            'taming-snare': [], berry: [], arrow: [], 'cloth-mask': [],
          },
        };
      }
      if (value['definitionId'] === 'logistics-hub') {
        next = { ...next, logistics: isRecord(value['logistics']) ? value['logistics'] : createLogisticsHubState() };
      }
      return next;
    }) : [];
    const balance = asRecord(state['gameBalance']);
    const structures = asRecord(balance['structures']);
    const defaults = createDefaultGameBalance().structures;
    return {
      ...raw,
      meta: { ...meta, saveVersion: 56, contentVersion: 51 },
      state: {
        ...state,
        buildings,
        gameBalance: {
          ...balance,
          structures: {
            ...structures,
            wallHp: { ...defaults.wallHp, ...asRecord(structures['wallHp']) },
            facilityHp: {
              ...asRecord(structures['facilityHp']),
              warehouse: defaults.facilityHp.warehouse,
              'logistics-hub': defaults.facilityHp['logistics-hub'],
            },
          },
        },
      },
    };
  },
  // v56 → v57: minimal NPC conversation memory. Service outcomes remain
  // derivable or transient and are deliberately not copied into this record.
  56: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 57, contentVersion: 52 },
      state: { ...state, npcMemory: createNpcMemoryState() },
    };
  },
  // Creature trophies, the Reinforced Snare, and findable world containers.
  // Containers are generated rather than defaulted to empty so a save that has
  // already explored half the map still finds caches in those regions.
  57: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const worldSeed = typeof state['seed'] === 'number' ? state['seed'] : 0;
    const inventory = asRecord(state['inventory']);
    const inventoryStacks = asRecord(state['inventoryStacks']);
    for (const item of NEW_V58_BAG_ITEMS) {
      if (typeof inventory[item] !== 'number') inventory[item] = 0;
      if (!Array.isArray(inventoryStacks[item])) inventoryStacks[item] = [];
    }
    const visitedAreas = asRecord(state['visitedAreas']);
    const migratedAreas = Object.fromEntries(Object.entries(visitedAreas).map(([key, rawArea]) => {
      const area = asRecord(rawArea);
      return [key, Array.isArray(area['containers'])
        ? area
        : { ...area, containers: containersForRawArea(area, worldSeed) }];
    }));
    return {
      ...raw,
      meta: { ...meta, saveVersion: 58, contentVersion: 53 },
      state: {
        ...state,
        inventory,
        inventoryStacks,
        visitedAreas: migratedAreas,
        containers: Array.isArray(state['containers'])
          ? state['containers']
          : containersForRawArea(asRecord(state['currentArea']), worldSeed),
      },
    };
  },
  // Per-NPC stock: Elowen's Safeguard Charm plus the two durable purchase
  // counters behind Garrick's Reinforced Pack and Selene's Arcane Study.
  58: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const inventory = asRecord(state['inventory']);
    const inventoryStacks = asRecord(state['inventoryStacks']);
    if (typeof inventory['safeguard-charm'] !== 'number') inventory['safeguard-charm'] = 0;
    if (!Array.isArray(inventoryStacks['safeguard-charm'])) inventoryStacks['safeguard-charm'] = [];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 59, contentVersion: 54 },
      state: {
        ...state,
        inventory,
        inventoryStacks,
        packRanks: typeof state['packRanks'] === 'number' ? state['packRanks'] : 0,
        arcaneStudyPurchases: typeof state['arcaneStudyPurchases'] === 'number' ? state['arcaneStudyPurchases'] : 0,
      },
    };
  },
  // Creature expeditions. Nothing to reconstruct: a save from before this
  // simply has no party out, so both fields start empty.
  59: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 60, contentVersion: 55 },
      state: {
        ...state,
        expeditions: Array.isArray(state['expeditions']) ? state['expeditions'] : [],
        expeditionsDispatched: typeof state['expeditionsDispatched'] === 'number' ? state['expeditionsDispatched'] : 0,
      },
    };
  },
  // Wild creatures become live world entities: health, a leash anchor, and
  // hostility all move out of the encounter and into the creature itself.
  //
  // Every creature is restored at full health where it stands, and that spot
  // becomes its home. Reconstructing the original spawn point is not possible
  // from an old save and not worth it — a creature that leashes back to where
  // the player last saw it is indistinguishable from one that leashes to where
  // it was generated. Any encounter in progress is ended, because the battle
  // screen it belonged to is being retired.
  60: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const creatureBalance = asRecord(balance['creatures']);
    for (const definition of CREATURE_DEFINITIONS) {
      const editable = asRecord(creatureBalance[definition.speciesId]);
      for (const field of NEW_V61_CREATURE_BALANCE_FIELDS) {
        if (typeof editable[field] !== 'number') editable[field] = definition.encounter[field];
      }
      creatureBalance[definition.speciesId] = editable;
    }
    return {
      ...raw,
      meta: { ...meta, saveVersion: 61, contentVersion: 56 },
      state: {
        ...state,
        activeEncounter: null,
        gameBalance: { ...balance, creatures: creatureBalance },
        wildCreatures: migrateWildCreatures(state['wildCreatures']),
        visitedAreas: Array.isArray(state['visitedAreas'])
          ? state['visitedAreas'].map((area) => {
            const record = asRecord(area);
            return { ...record, wildCreatures: migrateWildCreatures(record['wildCreatures']) };
          })
          : state['visitedAreas'],
      },
    };
  },
  // The camera angle becomes a published global value instead of a per-device
  // preference, so it joins the balance document at the shipped default tilt.
  61: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 62, contentVersion: 57 },
      state: {
        ...state,
        gameBalance: { ...balance, camera: { ...ELARIS_CAMERA_DEFAULT_TENTHS } },
      },
    };
  },
  // The danger phase splits into one length per danger element. Every element
  // inherits the single length the save was tuned to, so a retuned save keeps
  // the cycle it had and only diverges once an admin edits one of them.
  62: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const raid = asRecord(balance['raid']);
    const shared = typeof raid['dangerPhaseSeconds'] === 'number' && Number.isInteger(raid['dangerPhaseSeconds'])
      && (raid['dangerPhaseSeconds'] as number) > 0
      ? raid['dangerPhaseSeconds'] as number
      : DANGER_PHASE_SECONDS;
    const { dangerPhaseSeconds: _removed, ...rest } = raid;
    return {
      ...raw,
      meta: { ...meta, saveVersion: 63, contentVersion: 57 },
      state: {
        ...state,
        gameBalance: {
          ...balance,
          raid: {
            ...rest,
            // The two elements that existed at v62, spelled out rather than
            // read from DANGER_THREAT_IDS: a migration describes the shape of
            // its own version, and later elements are added by later steps.
            dangerPhaseSecondsByThreat: { fog: shared, raid: shared },
          },
        },
      },
    };
  },
  // Sprinting arrives as a global value: an existing save inherits the shipped
  // 1.5x speed and 2 SP per second until an admin retunes them.
  63: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const characterDefaults = asRecord(balance['characterDefaults']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 64, contentVersion: 57 },
      state: {
        ...state,
        gameBalance: {
          ...balance,
          characterDefaults: {
            ...characterDefaults,
            sprintSpeedTenths: SPRINT_SPEED_TENTHS,
            sprintStaminaPerSecond: SPRINT_STAMINA_PER_SECOND,
          },
        },
      },
    };
  },
  // v64 → v65: what one attribute point is worth becomes a Global Value. An
  // existing save inherits exactly the curve it was already running, so nothing
  // about a character in flight changes until an admin retunes it.
  64: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 65 },
      state: {
        ...state,
        gameBalance: {
          ...balance,
          attributeGains: structuredClone(createDefaultGameBalance().attributeGains),
        },
      },
    };
  },
  // v65 → v66: the Arcane Storm joins the danger rotation. An existing save
  // gains an empty schedule and the shipped storm tuning, and keeps every fog
  // and raid value it had — the storm has no state to inherit, because a save
  // written before this version was never in one.
  65: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const raid = asRecord(balance['raid']);
    const phases = asRecord(raid['dangerPhaseSecondsByThreat']);
    const defaults = createDefaultGameBalance();
    return {
      ...raw,
      meta: { ...meta, saveVersion: 66 },
      state: {
        ...state,
        arcaneStorm: createArcaneStormState(),
        gameBalance: {
          ...balance,
          raid: {
            ...raid,
            dangerPhaseSecondsByThreat: {
              ...phases,
              // The storm inherits the fog night's length, which is the length
              // this save was actually tuned to rather than the shipped default.
              storm: typeof phases['fog'] === 'number' && Number.isInteger(phases['fog']) && (phases['fog'] as number) > 0
                ? phases['fog'] as number
                : defaults.raid.dangerPhaseSecondsByThreat.storm,
            },
          },
          storm: { ...defaults.storm },
        },
      },
    };
  },
  // Creatures and raiders gain a level, and the world gains the bands that hand
  // levels out. Everything already standing becomes level 1 rather than being
  // re-ranked from where it happens to be: an animal the player walked past
  // yesterday must not be twice as strong when they load the save, and level 1
  // is exactly the enemy this save has been balanced against all along.
  //
  // The per-kind aggro zone and Level Multiplier come from the shipped
  // definitions, so a save keeps behaving as it did until an admin edits them.
  66: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();
    const raiderBalance = asRecord(balance['raiders']);
    for (const kindId of RAIDER_KIND_IDS) {
      const editable = asRecord(raiderBalance[kindId]);
      const shipped = raiderDefinition(kindId);
      if (typeof editable['aggroRangePx'] !== 'number') editable['aggroRangePx'] = shipped.aggroRangePx;
      if (typeof editable['levelMultiplierBps'] !== 'number') {
        editable['levelMultiplierBps'] = shipped.levelMultiplierBps;
      }
      raiderBalance[kindId] = editable;
    }
    const creatureBalance = asRecord(balance['creatures']);
    for (const definition of CREATURE_DEFINITIONS) {
      const editable = asRecord(creatureBalance[definition.speciesId]);
      if (typeof editable['levelMultiplierBps'] !== 'number') {
        editable['levelMultiplierBps'] = definition.encounter.levelMultiplierBps;
      }
      creatureBalance[definition.speciesId] = editable;
    }
    // The single global roamer aggro range is replaced by the per-kind zones
    // above, so it is dropped rather than carried forward as a dead field.
    const defense = asRecord(balance['defense']);
    delete defense['roamerAggroRangeTiles'];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 67, worldGenVersion: 11, contentVersion: 58 },
      state: {
        ...state,
        gameBalance: {
          ...balance,
          defense,
          raiders: raiderBalance,
          creatures: creatureBalance,
          world: { ...defaults.world },
        },
        wildCreatures: withDefaultLevel(state['wildCreatures']),
        raiders: withDefaultLevel(state['raiders']),
        ownedCreatures: withDefaultLevel(state['ownedCreatures']),
        visitedAreas: mapAreaSnapshots(state['visitedAreas'], (area) => ({
          ...area,
          wildCreatures: withDefaultLevel(area['wildCreatures']),
          raiders: withDefaultLevel(area['raiders']),
        })),
      },
    };
  },
  /**
   * v67 → v68: `'creature'` joins StrikeTarget, so every persisted per-target
   * damage and wear record gains a row. Wild creatures were previously only
   * reachable through the Encounter screen; making them an ordinary strike
   * target is what lets one tool describe its whole relationship with the
   * world.
   *
   * Shipped values win for the new key, exactly as the v44 widening did: no old
   * save ever expressed a creature row, so there is no player intent to
   * preserve. Anything iterating these records must use STRIKE_TARGETS — a loop
   * over RESOURCE_NODE_KINDS here is what silently zeroed the combat rows last
   * time.
   */
  67: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();

    const widen = (
      existing: Record<string, unknown>,
      fallback: Readonly<Record<string, number>>,
    ): Record<string, number> => {
      const next: Record<string, number> = {};
      for (const target of STRIKE_TARGETS) {
        const carried = existing[target];
        next[target] = typeof carried === 'number' && Number.isSafeInteger(carried) && carried >= 0
          ? carried
          : fallback[target] ?? 0;
      }
      return next;
    };

    const hands = asRecord(balance['hands']);
    const tools = asRecord(balance['tools']);
    const nextTools: Record<string, unknown> = {};
    for (const [id, value] of Object.entries(tools)) {
      const tool = asRecord(value);
      const shipped = defaults.tools[id as keyof typeof defaults.tools];
      if (!shipped) continue;
      nextTools[id] = {
        ...tool,
        damageByTarget: widen(asRecord(tool['damageByTarget']), shipped.damageByTarget),
        wearMultiplierByTarget: widen(
          asRecord(tool['wearMultiplierByTarget']),
          shipped.wearMultiplierByTarget,
        ),
      };
    }

    return {
      ...raw,
      meta: { ...meta, saveVersion: 68, worldGenVersion: 11, contentVersion: 58 },
      state: {
        ...state,
        gameBalance: {
          ...balance,
          hands: {
            ...hands,
            damageByTarget: widen(
              asRecord(hands['damageByTarget']),
              defaults.hands.damageByTarget,
            ),
          },
          tools: nextTools,
        },
      },
    };
  },
  /**
   * v68 → v69: reach becomes a Global Value. Every tool and the bare hands gain
   * a `rangePx`, and `defense.playerShotRangeTiles` — the one range dial that
   * existed — moves onto the Bow as its Range.
   *
   * The bow deliberately inherits the save's own tiles value rather than the
   * shipped default: an admin who widened the shot range meant it, and dropping
   * that on load would silently re-nerf a world that has been played at the
   * wider range. Everything else takes the shipped reach, which is the distance
   * these saves have always struck and gathered at, so no save changes behaviour
   * for having been migrated.
   */
  68: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();
    const defense = asRecord(balance['defense']);
    const carriedTiles = defense['playerShotRangeTiles'];
    const bowRangePx = typeof carriedTiles === 'number' && Number.isSafeInteger(carriedTiles) && carriedTiles > 0
      ? carriedTiles * TILE_SIZE
      : defaults.tools.bow.rangePx;
    delete defense['playerShotRangeTiles'];

    const tools = asRecord(balance['tools']);
    const nextTools: Record<string, unknown> = {};
    for (const [id, value] of Object.entries(tools)) {
      const shipped = defaults.tools[id as keyof typeof defaults.tools];
      if (!shipped) continue;
      nextTools[id] = {
        ...asRecord(value),
        rangePx: id === 'bow' ? bowRangePx : shipped.rangePx,
      };
    }

    return {
      ...raw,
      meta: { ...meta, saveVersion: 69 },
      state: {
        ...state,
        gameBalance: {
          ...balance,
          defense,
          hands: { ...asRecord(balance['hands']), rangePx: defaults.hands.rangePx },
          tools: nextTools,
        },
      },
    };
  },
  /**
   * The homestead-defence roster: five species, their trophies, and the Work
   * passives they run.
   *
   * Everything here is additive and keyed off CREATURE_DEFINITIONS rather than
   * a hard-coded list, so the next species to ship needs no second copy of this
   * step. A save arriving with none of these keys is not corrupt — it simply
   * predates the roster — and every counter it gains starts at zero, which is
   * the truth: it has never met one.
   */
  69: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const inventory = asRecord(state['inventory']);
    const inventoryStacks = asRecord(state['inventoryStacks']);
    for (const trophy of CREATURE_TROPHY_IDS) {
      if (typeof inventory[trophy] !== 'number') inventory[trophy] = 0;
      if (!Array.isArray(inventoryStacks[trophy])) inventoryStacks[trophy] = [];
    }

    const progress = asRecord(state['questProgress']);
    const counters = ['creatureEncounters', 'creatureDefeats', 'companionWins', 'farmOrders'] as const;
    for (const counter of counters) {
      const record = asRecord(progress[counter]);
      for (const definition of CREATURE_DEFINITIONS) {
        if (typeof record[definition.speciesId] !== 'number') record[definition.speciesId] = 0;
      }
      progress[counter] = record;
    }
    const gathered = asRecord(progress['gatheredWithFollower']);
    const areaKeys = asRecord(progress['areaKeysVisitedWithFollower']);
    for (const definition of CREATURE_DEFINITIONS) {
      if (!isRecord(gathered[definition.speciesId])) {
        gathered[definition.speciesId] = { wood: 0, stone: 0, fiber: 0, 'iron-ore': 0, 'iron-ingot': 0 };
      }
      if (!Array.isArray(areaKeys[definition.speciesId])) areaKeys[definition.speciesId] = [];
    }
    progress['gatheredWithFollower'] = gathered;
    progress['areaKeysVisitedWithFollower'] = areaKeys;

    // Admin edits to the founding four are preserved; the new species take the
    // shipped rows, because there is no earlier tuning of them to respect.
    const balance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();
    const creatureBalance = asRecord(balance['creatures']);
    for (const definition of CREATURE_DEFINITIONS) {
      if (!isRecord(creatureBalance[definition.speciesId])) {
        creatureBalance[definition.speciesId] = structuredClone(defaults.creatures[definition.speciesId]);
      }
    }

    return {
      ...raw,
      meta: { ...meta, saveVersion: 70, contentVersion: 59 },
      state: {
        ...state,
        inventory,
        inventoryStacks,
        questProgress: progress,
        gameBalance: { ...balance, creatures: creatureBalance },
      },
    };
  },
  // v70 → v71: blueprints stop being bought. The unlock-point currency is gone
  // from both the player and the level-up balance row; `unlockedItemIds` is
  // untouched because it has always held exactly the set of blueprints the
  // player knows, so every purchase already made survives as knowledge.
  70: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const levelUp = asRecord(balance['levelUp']);
    const { unlockPoints: _droppedPoints, ...remainingState } = state;
    const { unlockPoints: _droppedGrant, ...remainingLevelUp } = levelUp;
    // Every gate at or below the character's level is granted outright rather
    // than queued: these are levels they earned long before the gates existed,
    // and a returning player should not face a banner backlog for them.
    const player = asRecord(state['player']);
    const level = typeof player['level'] === 'number' ? player['level'] : 1;
    const known = Array.isArray(state['unlockedItemIds'])
      ? state['unlockedItemIds'].filter((id): id is string => typeof id === 'string')
      : [];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 71 },
      state: {
        ...remainingState,
        unlockedItemIds: [...new Set([...known, ...blueprintsGrantedUpToLevel(level)])].sort(),
        pendingBlueprintGrantIds: [],
        gameBalance: { ...balance, levelUp: remainingLevelUp },
      },
    };
  },
  // v71 → v72: the handcraft consumables and the Rowboat become real
  // blueprints. They were always known for want of an id, so every existing
  // character keeps them outright — a returning player must never find that a
  // recipe they have been using for hours now needs discovering.
  71: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const known = Array.isArray(state['unlockedItemIds'])
      ? state['unlockedItemIds'].filter((id): id is string => typeof id === 'string')
      : [];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 72 },
      state: {
        ...state,
        unlockedItemIds: [...new Set([...known, ...PREVIOUSLY_ALWAYS_KNOWN])].sort(),
      },
    };
  },
  // v72 -> v73: blueprints become things you carry. Existing saves start with
  // an empty satchel. The Elaris public workbench needs no migration: it is
  // town content derived from the area, never a row in the player's buildings.
  72: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 73 },
      state: { ...state, carriedBlueprints: [], blueprintDrops: [] },
    };
  },
  // v73 -> v74: scrapping a blueprint yields Draft Parchment, a new bag item.
  // Backfilled at zero the way every other new supply has been.
  73: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const inventory = asRecord(state['inventory']);
    const inventoryStacks = asRecord(state['inventoryStacks']);
    if (typeof inventory['draft-parchment'] !== 'number') inventory['draft-parchment'] = 0;
    if (!Array.isArray(inventoryStacks['draft-parchment'])) inventoryStacks['draft-parchment'] = [];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 74 },
      state: { ...state, inventory, inventoryStacks },
    };
  },
  // v74 -> v75: Vitality, Endurance, and Intelligence split into one attribute
  // per promise, and regeneration becomes a per-second rate stored in
  // hundredths so it can be tuned in decimals.
  //
  // Points are copied, not divided: a character who bought Endurance was
  // promised stamina, its recovery, and carry weight, and taking two thirds of
  // that back would be a nerf wearing a migration's clothes. The maximums those
  // points bought are already banked in maxHp/maxStamina/maxMana, so copying
  // the points grants nothing twice.
  74: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const player = asRecord(state['player']);
    const old = asRecord(player['attributes']);
    const vitality = nonNegativeIntegerOr(old['vitality'], 0);
    const endurance = nonNegativeIntegerOr(old['endurance'], 0);
    const intelligence = nonNegativeIntegerOr(old['intelligence'], 0);
    const defaults = createDefaultGameBalance();
    const balance = asRecord(state['gameBalance']);
    const characterDefaults = asRecord(balance['characterDefaults']);
    const gains = asRecord(balance['attributeGains']);
    // A rate that used to be "per recovery pulse" is the same number per
    // second, so multiplying by the scale preserves the old base recovery
    // exactly. The per-point rates are the ones being retuned.
    const perSecond = (value: unknown, fallback: number): number => (
      nonNegativeIntegerOr(value, fallback) * 100
    );
    const nextDefaults: Record<string, unknown> = {
      ...characterDefaults,
      hpRegenBaseHundredths: perSecond(characterDefaults['hpRegenBase'], 0),
      staminaRegenBaseHundredths: perSecond(characterDefaults['staminaRegenBase'], 5),
      manaRegenBaseHundredths: perSecond(characterDefaults['manaRegenBase'], 2),
    };
    for (const retired of ['hpRegenBase', 'staminaRegenBase', 'manaRegenBase']) delete nextDefaults[retired];
    const nextGains: Record<string, unknown> = {
      ...defaults.attributeGains,
      ...gains,
      healthMaxHp: nonNegativeIntegerOr(gains['vitalityMaxHp'], defaults.attributeGains.healthMaxHp),
      staminaMaxStamina: nonNegativeIntegerOr(gains['enduranceMaxStamina'], defaults.attributeGains.staminaMaxStamina),
      manaMaxMana: nonNegativeIntegerOr(gains['intelligenceMaxMana'], defaults.attributeGains.manaMaxMana),
      carryWeightHundredths: nonNegativeIntegerOr(
        gains['enduranceCarryWeightHundredths'],
        defaults.attributeGains.carryWeightHundredths,
      ),
      // Deliberately the shipped rate rather than the old one: a point of
      // regeneration a pulse is what made the stat the only buy worth making,
      // and this migration is where that ends.
      healthRegenHundredths: defaults.attributeGains.healthRegenHundredths,
      staminaRegenHundredths: defaults.attributeGains.staminaRegenHundredths,
      manaRegenHundredths: defaults.attributeGains.manaRegenHundredths,
    };
    for (const retired of [
      'vitalityMaxHp', 'vitalityHpRegen', 'enduranceMaxStamina', 'enduranceStaminaRegen',
      'enduranceCarryWeightHundredths', 'intelligenceMaxMana', 'intelligenceManaRegen',
    ]) delete nextGains[retired];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 75 },
      state: {
        ...state,
        player: {
          ...player,
          attributes: {
            strength: nonNegativeIntegerOr(old['strength'], 0),
            dexterity: nonNegativeIntegerOr(old['dexterity'], 0),
            magic: nonNegativeIntegerOr(old['magic'], 0),
            luck: nonNegativeIntegerOr(old['luck'], 0),
            speed: nonNegativeIntegerOr(old['speed'], 0),
            health: vitality,
            healthRegen: vitality,
            stamina: endurance,
            staminaRegen: endurance,
            carryWeight: endurance,
            mana: intelligence,
            manaRegen: intelligence,
          },
        },
        gameBalance: { ...balance, characterDefaults: nextDefaults, attributeGains: nextGains },
      },
    };
  },
  // v75 -> v76: nothing generates inside the Elaris walls any more. Worlds made
  // under the old rule still hold whatever grew there, so the perimeter is swept
  // once — resource nodes and findable containers alike — in the live area and
  // in the stored Elaris snapshot.
  //
  // Only Elaris is swept, and only inside its walls: a node the player is
  // part-way through gathering outside the town is theirs, and the sweep has no
  // business anywhere else on the map.
  75: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const sweep = (area: Record<string, unknown>): Record<string, unknown> => {
      const next = { ...area };
      for (const key of ['resourceNodes', 'containers'] as const) {
        const list = next[key];
        if (!Array.isArray(list)) continue;
        next[key] = list.filter((entry) => {
          if (!isRecord(entry)) return true;
          const { x, y } = entry;
          if (typeof x !== 'number' || typeof y !== 'number') return true;
          return !isWithinTownSafeZoneWorldPosition(x, y);
        });
      }
      return next;
    };
    const swept = asRecord(state['currentArea'])['key'] === '0,0' ? sweep(state) : { ...state };
    const visited = asRecord(state['visitedAreas']);
    const elaris = visited['0,0'];
    if (isRecord(elaris)) swept['visitedAreas'] = { ...visited, '0,0': sweep(elaris) };
    return {
      ...raw,
      meta: { ...meta, saveVersion: 76, worldGenVersion: 12 },
      state: swept,
    };
  },
  // v76 -> v77: the Thatch Door joins the level-1 gate, so a starting character
  // can close the room they just built. Granted to everyone rather than only to
  // characters below the old level-3 thatch sweep: every existing save is at
  // least level 1, and adding an id already known is a no-op.
  76: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const known = Array.isArray(state['unlockedItemIds'])
      ? state['unlockedItemIds'].filter((id): id is string => typeof id === 'string')
      : [];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 77 },
      state: {
        ...state,
        unlockedItemIds: [...new Set([...known, 'thatch-door'])].sort(),
      },
    };
  },
  // v77 -> v78: blueprint finds move from a per-node percentage roll to counters
  // per source, and the counters are Admin-tunable.
  //
  // Everyone starts at zero. There is no honest way to convert the old system's
  // history into progress — a percentage keeps no record of the two hundred
  // trees that did not pay — and starting at zero is the generous reading
  // anyway: the first counter is the shortest wait these saves have ever had.
  //
  // Storm caches are transient, so nothing is added to the world here. The
  // first storm after loading scatters its own.
  77: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 78 },
      state: {
        ...state,
        blueprintProgress: {},
        gameBalance: {
          ...balance,
          blueprints: structuredClone(createDefaultGameBalance().blueprints),
        },
      },
    };
  },
  // v78 -> v79: the Rowboat must be found. It was grandfathered into every save
  // at v72 along with the handcraft consumables, on the reasoning that a recipe
  // in use for hours should not suddenly need discovering. The Rowboat is the
  // one of the five that opens the map rather than filling the bag, so it is
  // taken back and returned to the marsh and storm-cache pools it already sits
  // in — the crossing is a discovery, not a starting condition.
  //
  // A boat already built stays built: `rowboatOwned` is the object, not the
  // knowledge, and the recipe is refused for an owner anyway.
  78: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const known = Array.isArray(state['unlockedItemIds'])
      ? state['unlockedItemIds'].filter((id): id is string => typeof id === 'string')
      : [];
    return {
      ...raw,
      meta: { ...meta, saveVersion: 79 },
      state: {
        ...state,
        unlockedItemIds: known.filter((id) => id !== 'rowboat'),
      },
    };
  },
  // v79 -> v80: defeat no longer destroys the bag. What the Safeguard Charms do
  // not cover is stacked where the player fell, beaconed on the map, and given
  // ten minutes to be recovered.
  //
  // Loading saves start with no cache. There is nothing to reconstruct — a
  // past death deleted its items outright and left no record of what they were
  // — and inventing one would light a beacon over a patch of ground that has
  // been empty for hours.
  79: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 80 },
      state: { ...state, deathCache: null },
    };
  },
  // v80 -> v81: tools can be put down from the Bag, so the world gains a list
  // of tools lying in it. Nothing existed to convert; every save starts empty.
  80: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    return {
      ...raw,
      meta: { ...meta, saveVersion: 81 },
      state: { ...state, toolDrops: [] },
    };
  },
  // Existing worlds never opt into new-game onboarding, even if they are still at tick zero.
  81: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const seed = typeof state['seed'] === 'number' ? state['seed'] : 0;
    const removeFixture = (value: unknown) => Array.isArray(value)
      ? value.filter((wild) => asRecord(wild)['id'] !== starterTuftleId(seed)) : value;
    return {
      ...raw, meta: { ...meta, saveVersion: 82, contentVersion: 60 },
      state: {
        ...state, onboarding: createOpeningChapter(seed, true),
        wildCreatures: removeFixture(state['wildCreatures']),
        visitedAreas: mapAreaSnapshots(state['visitedAreas'], (area) => ({ ...area, wildCreatures: removeFixture(area['wildCreatures']) })),
      },
    };
  },
  // Continue the first release's partnership into cooperative gathering; older worlds stay opted out.
  82: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const chapter = asRecord(state['onboarding']);
    return {
      ...raw, meta: { ...meta, saveVersion: 83, contentVersion: 61 },
      state: {
        ...state,
        onboarding: chapter['version'] === 1 ? {
          ...chapter, version: OPENING_CHAPTER_VERSION,
          status: chapter['status'] === 'complete' ? 'active' : chapter['status'],
        } : chapter,
      },
    };
  },
  83: (raw) => {
    const meta = asRecord(raw['meta']);
    const state = asRecord(raw['state']);
    const chapter = asRecord(state['onboarding']);
    return {
      ...raw, meta: { ...meta, saveVersion: 84, contentVersion: 62 },
      state: { ...state, onboarding: {
        ...chapter,
        version: chapter['version'] === 2 || chapter['version'] === 3 ? OPENING_CHAPTER_VERSION : chapter['version'],
        status: chapter['status'] === 'complete' && !(Array.isArray(chapter['completedMilestoneIds']) && chapter['completedMilestoneIds'].includes('build-shelter')) ? 'active' : chapter['status'],
        shelterPlan: chapter['shelterPlan'] ?? null, shelterHome: chapter['shelterHome'] ?? null,
      } },
    };
  },
  // Existing worlds retain their exact threat clock, including chapters between phases.
  84: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']); const chapter = asRecord(state['onboarding']);
    return { ...raw, meta: { ...meta, saveVersion: 85, contentVersion: 63 }, state: { ...state, onboarding: {
      ...chapter, version: OPENING_CHAPTER_VERSION,
      status: chapter['status'] === 'complete' ? 'active' : chapter['status'],
      firstThreat: chapter['status'] === 'legacy' ? null : createOpeningThreat('ordinary'),
    } } };
  },
  85: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']); const chapter = asRecord(state['onboarding']);
    return { ...raw, meta: { ...meta, saveVersion: 86, contentVersion: 64 }, state: { ...state, onboarding: {
      ...chapter, version: OPENING_CHAPTER_VERSION, status: chapter['status'] === 'complete' ? 'active' : chapter['status'],
      production: chapter['status'] === 'legacy' ? null : createOpeningProduction(),
    } } };
  },
  86: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']); const chapter = asRecord(state['onboarding']);
    return { ...raw, meta: { ...meta, saveVersion: 87, contentVersion: 65 }, state: { ...state, onboarding: {
      ...chapter, version: OPENING_CHAPTER_VERSION, status: chapter['status'] === 'complete' ? 'active' : chapter['status'],
      supplyRun: chapter['status'] === 'legacy' ? null : createOpeningSupplyRun(),
    } } };
  },
  87: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']); const chapter = asRecord(state['onboarding']);
    return { ...raw, meta: { ...meta, saveVersion: 88, contentVersion: 66 }, state: { ...state, onboarding: {
      ...chapter, version: OPENING_CHAPTER_VERSION, status: chapter['status'] === 'complete' ? 'active' : chapter['status'],
      garden: chapter['status'] === 'legacy' ? null : createOpeningGarden(),
    } } };
  },
  // Road masks now own crossings and scenery clearance. Saved entities and
  // property are retained; the normal load/area reconciliation clears scenery.
  88: (raw) => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 89, contentVersion: 67, worldGenVersion: 13 } }),
  // v89 -> v90: salvage and field sites. All nine salvage items arrive at once
  // (three stay unused until later phases) so the bag, the boxes and the
  // weights are widened in one step. Sites are derived from the world seed, so
  // nothing about the world changes; every save simply starts with no site
  // records and no search under way, and the areas it has already visited
  // gain their ruins the next time they are drawn.
  89: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const inventory = asRecord(state['inventory']);
    const inventoryStacks = asRecord(state['inventoryStacks']);
    for (const salvage of SALVAGE_IDS) {
      if (typeof inventory[salvage] !== 'number') inventory[salvage] = 0;
      if (!Array.isArray(inventoryStacks[salvage])) inventoryStacks[salvage] = [];
    }
    const balance = asRecord(state['gameBalance']);
    const defaults = createDefaultGameBalance();
    const bagWeight = asRecord(balance['bagWeight']);
    const itemHundredths = asRecord(bagWeight['itemHundredths']);
    for (const salvage of SALVAGE_IDS) {
      if (typeof itemHundredths[salvage] !== 'number') itemHundredths[salvage] = defaults.bagWeight.itemHundredths[salvage];
    }
    return {
      ...raw,
      meta: { ...meta, saveVersion: 90, contentVersion: 68 },
      state: {
        ...state,
        inventory,
        inventoryStacks,
        siteProgress: isRecord(state['siteProgress']) ? state['siteProgress'] : {},
        activeSearch: null,
        gameBalance: {
          ...balance,
          bagWeight: { ...bagWeight, itemHundredths },
          outlands: { ...defaults.outlands, ...asRecord(balance['outlands']) },
        },
      },
    };
  },
  // v90 -> v91: facility levels and in-place part upgrades. `level` is
  // optional on a building and absent means level 1, so nothing in a save
  // needs rewriting; the step exists so the version records that saves from
  // here on may carry levelled facilities, and so the validator below (which
  // sizes storage by level) only ever sees saves that know about levels.
  90: (raw) => ({ ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 91, contentVersion: 69 } }),
  // v91 -> v92: taming moves into the world (taming-chance-plan.md). The battle
  // arena, the tutorial's Calm/Fear session and the Shell Guard practice are
  // gone. An arena that was open at save time hands its creature's health back
  // to the world creature and closes; the practice Craghopper is removed.
  // The new per-creature tame fields are optional and start absent.
  91: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const guardianId = `opening-guardian-${state['seed'] as number}`;
    const encounter = isRecord(state['activeEncounter']) ? state['activeEncounter'] : null;
    const withoutGuardian = (list: unknown): unknown => Array.isArray(list)
      ? list.filter((wild) => !(isRecord(wild) && wild['id'] === guardianId))
      : list;
    let wildCreatures = withoutGuardian(state['wildCreatures']);
    if (encounter && Array.isArray(wildCreatures)) {
      wildCreatures = wildCreatures.map((wild) => isRecord(wild) && wild['id'] === encounter['wildCreatureId']
        && typeof encounter['creatureHp'] === 'number' && encounter['creatureHp'] > 0
        ? { ...wild, hp: Math.min(wild['maxHp'] as number, encounter['creatureHp']) }
        : wild);
    }
    const { activeEncounter: _encounter, ...rest } = state;
    const onboarding = asRecord(state['onboarding']);
    const { trustSession: _trust, ...chapter } = onboarding;
    const run = isRecord(chapter['supplyRun']) ? chapter['supplyRun'] : null;
    let supplyRun: unknown = chapter['supplyRun'];
    if (run) {
      const { guardianStarted: _started, guardianDefeated: _defeated, guardedDamage: _damage, ...kept } = run;
      supplyRun = kept;
    }
    return {
      ...raw,
      meta: { ...meta, saveVersion: 92, contentVersion: 70 },
      state: {
        ...rest,
        wildCreatures,
        visitedAreas: mapAreaSnapshots(state['visitedAreas'], (area) => ({ ...area, wildCreatures: withoutGuardian(area['wildCreatures']) })),
        onboarding: { ...chapter, supplyRun },
      },
    };
  },
  // v92 -> v93: the opening chapter starts with foraging and crafting (pick
  // berries, craft a Wooden Axe, craft a Taming Snare) before the Tuftle.
  // Anyone already past the Tuftle introduction, or finished with the chapter,
  // is credited the new steps so their progress reads as it did.
  92: (raw) => {
    const meta = asRecord(raw['meta']); const state = asRecord(raw['state']);
    const chapter = asRecord(state['onboarding']);
    const milestones = Array.isArray(chapter['completedMilestoneIds']) ? chapter['completedMilestoneIds'] as string[] : [];
    const credit = chapter['status'] === 'complete' || milestones.includes('meet-tuftle');
    const completedMilestoneIds = credit
      ? [...['pick-berries', 'craft-axe', 'craft-snare'].filter((id) => !milestones.includes(id)), ...milestones]
      : milestones;
    return {
      ...raw,
      meta: { ...meta, saveVersion: 93, contentVersion: 71 },
      state: { ...state, onboarding: { ...chapter, completedMilestoneIds } },
    };
  },
  93: (raw) => {
    const state = asRecord(raw['state']);
    const restoration = createRestorationState();
    if (Number(asRecord(state['player'])['level']) > ELARIS_LAST_SAFE_LEVEL) restoration.fallenAtTick = Number(state['tick']);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 94, contentVersion: 72 }, state: { ...state, restoration } };
  },
  94: (raw) => ({
    ...raw,
    meta: { ...asRecord(raw['meta']), saveVersion: 95 },
    state: { ...asRecord(raw['state']), playerArrowFlight: null },
  }),
  95: (raw) => {
    const state = asRecord(raw['state']), inventory = asRecord(state['inventory']);
    const collected = asRecord(state['resourcesCollected']);
    const history = asRecord(asRecord(state['questProgress'])['creatureEncounters']);
    const owned = Array.isArray(state['ownedCreatures']) ? state['ownedCreatures'] : [];
    const tamed = Array.isArray(state['firstTamedSpeciesIds']) ? state['firstTamedSpeciesIds'] : [];
    const buildings = Array.isArray(state['buildings']) ? [...state['buildings']] : [];
    for (const area of Object.values(asRecord(state['visitedAreas']))) {
      const previous = asRecord(area)['buildings']; if (Array.isArray(previous)) buildings.push(...previous);
    }
    const stored = buildings.map(building => asRecord(asRecord(building)['storage']));
    const resources = BAG_ITEM_IDS.filter(id => Number(inventory[id]) > 0 || Number(collected[id]) > 0 || stored.some(storage => Number(storage[id]) > 0));
    const creatures = CREATURE_DEFINITIONS.filter(def => tamed.includes(def.speciesId)
      || Number(history[def.speciesId]) > 0 || owned.some(creature => asRecord(creature)['speciesId'] === def.speciesId)).map(def => def.speciesId);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 96 },
      state: { ...state, codex: { resources: resources.sort(), creatures: creatures.sort() } } };
  },
  // Elaris gains a magic-shop branch and a distinct apprentice NPC reference.
  // Buildings are authored content; preserve every saved entity and property.
  96: (raw) => ({
    ...raw,
    meta: { ...asRecord(raw['meta']), saveVersion: 97, contentVersion: 73 },
  }),
  98: raw => {
    const state = asRecord(raw['state']);
    const balance = asRecord(state['gameBalance']);
    const addMultipliers = (value: unknown): Record<string, unknown> => ({
      ...asRecord(value),
      damageMultiplierBpsByTarget: Object.fromEntries(STRIKE_TARGETS.map(target => [target, 10_000])),
    });
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 99 }, state: { ...state,
      gameBalance: { ...balance, hands: addMultipliers(balance['hands']), lightning: addMultipliers(balance['lightning']),
        tools: Object.fromEntries(Object.entries(asRecord(balance['tools'])).map(([id, tool]) => [id, addMultipliers(tool)])) },
    } };
  },
  97: raw => {
    const state = asRecord(raw['state']);
    return { ...raw, meta: { ...asRecord(raw['meta']), saveVersion: 98 },
      state: { ...state, gameBalance: { ...asRecord(state['gameBalance']), lightning: createDefaultGameBalance().lightning } } };
  },
};

/**
 * The recipes that had no blueprint id before v72. Grandfathered wholesale
 * rather than replayed through the gates: a level-3 character had Arrows and
 * the Snare under the old rules, and taking them back would be a regression
 * dressed up as a migration. The Rowboat was grandfathered here too and is
 * taken back again at v79 — this list is history and stays as it was.
 */
const PREVIOUSLY_ALWAYS_KNOWN: readonly string[] = CONSUMABLE_BLUEPRINT_IDS;

/**
 * Apply a change to every stored area snapshot.
 *
 * Handles both shapes deliberately: `visitedAreas` is a record keyed by area
 * today, but old saves carried an array, and a migration that only understood
 * one of them would silently skip half the world.
 */
function mapAreaSnapshots(
  value: unknown,
  change: (area: Record<string, unknown>) => Record<string, unknown>,
): unknown {
  if (Array.isArray(value)) return value.map((area) => change(asRecord(area)));
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, area]) => [key, change(asRecord(area))]),
  );
}

/** Stamp level 1 on every stored entity that predates levelling. */
function withDefaultLevel(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((entry) => {
    const record = asRecord(entry);
    return typeof record['level'] === 'number' ? record : { ...record, level: 1 };
  });
}

const NEW_V61_CREATURE_BALANCE_FIELDS = [
  'speedPxPerTick', 'attackRangePx', 'attackIntervalTicks', 'aggroRangePx', 'leashPx', 'preferredRangePx',
] as const;

/** Give every stored creature world health and a leash anchor where it stands. */
function migrateWildCreatures(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((entry) => {
    const creature = asRecord(entry);
    const speciesId = creature['speciesId'];
    const maxHp = isSpeciesId(speciesId) ? creatureDefinition(speciesId).encounter.maxHp : 1;
    const x = typeof creature['x'] === 'number' ? Math.round(creature['x']) : 0;
    const y = typeof creature['y'] === 'number' ? Math.round(creature['y']) : 0;
    return {
      ...creature,
      x,
      y,
      hp: maxHp,
      maxHp,
      homeX: x,
      homeY: y,
      aggroUntilTick: 0,
      nextAttackTick: 0,
      fleeUntilTick: 0,
      captureBonusBps: 0,
    };
  });
}

const NEW_V58_BAG_ITEMS = [
  'reinforced-snare', 'tuftle-down', 'craghopper-shell', 'stag-antler', 'snarlfox-pelt',
] as const;

/** Rebuild one area's containers from the descriptor fields a save already holds. */
function containersForRawArea(area: Record<string, unknown>, worldSeed: number): unknown[] {
  const key = typeof area['key'] === 'string' ? area['key'] : '0,0';
  const seed = typeof area['seed'] === 'number' ? area['seed'] : worldSeed;
  const x = typeof area['x'] === 'number' ? area['x'] : 0;
  const y = typeof area['y'] === 'number' ? area['y'] : 0;
  const theme = typeof area['theme'] === 'string' ? area['theme'] as AreaThemeId : 'elaris';
  return generateAreaContainers(
    seed, key, townBuildingsInArea(key).length > 0, { x, y, theme }, worldSeed, key,
  );
}

export interface MigrationResult {
  save: PortableSave;
  migrated: boolean;
}

export function migrateToCurrent(raw: unknown): MigrationResult {
  if (!isRecord(raw)) throw new SaveValidationError('save is not an object');
  const meta = asRecord(raw['meta']);
  let version = typeof meta['saveVersion'] === 'number' ? meta['saveVersion'] : 0;

  if (version > SAVE_VERSION) {
    throw new SaveValidationError(`save version ${version} is newer than supported ${SAVE_VERSION}`);
  }

  let current: Record<string, unknown> = raw;
  let migrated = false;
  while (version < SAVE_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) throw new SaveValidationError(`no migration from save version ${version}`);
    current = step(current);
    version += 1;
    migrated = true;
  }

  return { save: assertValidPortableSave(current), migrated };
}

/**
 * Save 150 grew while it was in development: Phases 4-6 of the spell modifiers
 * added fields after worlds had already been stamped 150, so step 149 never runs
 * for them. Fills only what is absent, with the values that step gives, and
 * returns the same object when nothing is. Present but invalid data is left for
 * the validator to reject.
 */
function completeSave150(raw: Record<string, unknown>): Record<string, unknown> {
  const state = raw['state'];
  if (!isRecord(state) || !isRecord(state['gameBalance'])) return raw;
  const balance = state['gameBalance'];
  const missingState = absentFields(state, {
    learnedModifiers: [], grimoire: { combos: {}, masterworks: [] }, wands: [], drawnWandId: null, wandsFound: 0,
  });
  const defaults = createDefaultGameBalance();
  const missingBalance: Record<string, unknown> = {};
  for (const key of ['modifiers', 'masterworks', 'wands'] as const) {
    const saved = balance[key];
    if (saved === undefined) { missingBalance[key] = defaults[key]; continue; }
    if (!isRecord(saved)) continue;
    const missing = absentFields(saved, { ...defaults[key] });
    if (key === 'modifiers') {
      for (const [id, numbers] of Object.entries(defaults.modifiers)) {
        const tuning = saved[id];
        if (!isRecord(tuning)) continue;
        const absent = absentFields(tuning, numbers);
        if (Object.keys(absent).length) missing[id] = { ...tuning, ...absent };
      }
    }
    if (Object.keys(missing).length) missingBalance[key] = { ...saved, ...missing };
  }
  if (!Object.keys(missingState).length && !Object.keys(missingBalance).length) return raw;
  return { ...raw, state: { ...state, ...missingState, gameBalance: { ...balance, ...missingBalance } } };
}

function absentFields(record: Record<string, unknown>, defaults: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(defaults).filter(([key]) => record[key] === undefined));
}

const FACINGS: ReadonlySet<string> = new Set<Facing>(['up', 'down', 'left', 'right']);
const AREA_TIER_VALUES = new Set<number>([0, ...AREA_TIERS.map((tier) => tier.area)]);
/** Ids validated field-by-field; kept beside the validator they gate. */
const GATHERABLE_RESOURCE_IDS = ['wood', 'stone', 'fiber', 'iron-ore', 'iron-ingot'] as const;
// Draft Parchment arrived at v73 (inventory and stacks backfilled there) but
// was never listed here, so a ground drop or death cache holding it failed
// validation and the save would not load.
const CRAFTED_SUPPLY_IDS = [
  'taming-snare', 'reinforced-snare', 'berry', 'arrow', 'cloth-mask', 'safeguard-charm', 'draft-parchment',
] as const;
const CREATURE_TROPHY_IDS = [
  'tuftle-down', 'craghopper-shell', 'stag-antler', 'snarlfox-pelt',
  'masonmole-claw', 'boar-tusk', 'quillfinch-quill', 'mistmoth-scale', 'slingtail-stone',
] as const;
const SALVAGE_IDS = [
  'scrap-iron', 'clockwork', 'lens', 'arcane-dust', 'construct-core', 'ancient-alloy',
  'sealed-satchel', 'vault-key', 'recall-flare',
] as const;
const BAG_ITEM_ID_SET: ReadonlySet<string> = new Set<string>([
  ...GATHERABLE_RESOURCE_IDS, ...CRAFTED_SUPPLY_IDS, ...CREATURE_TROPHY_IDS, ...SALVAGE_IDS, ...FISH_IDS, ...TOWN_SUPPLY_IDS,
]);
const OUTLANDS_POSITIVE_FIELDS = [
  'restockCycles', 'searchTicks', 'strongboxSearchTicks', 'guardLeashTiles',
  'heatDecayTicksPerPoint', 'vaultDoorSearchTicks', 'recallChannelTicks', 'recallRadiusTiles',
] as const;
const OUTLANDS_NON_NEGATIVE_FIELDS = [
  'sitesPerArea', 'guardsPerSite', 'strongboxBlueprintBps', 'dangerBonusRolls',
  'heatPerCrate', 'heatPerStrongbox', 'heatPerVaultDoor', 'heatPerGuardKill', 'heatPerRoamerKill', 'heatPerRecall',
  'heatLieutenantCooling', 'vaultGuards', 'strongboxesPerVaultKey', 'recallAlertTiles',
] as const;
const WORLD_CONTAINER_KINDS: ReadonlySet<string> = new Set([
  'hollow-log', 'supply-cache', 'collapsed-cellar',
  // Transient: only ever present in a save written mid-storm.
  'storm-cache', 'dungeon-treasure', 'boss-treasure', 'crypt-treasure', 'bastion-treasure',
]);
const TOOL_DEFINITION_IDS = new Set([
  'wooden-axe', 'wooden-pick', 'wooden-sickle',
  'stone-axe', 'stone-pick', 'stone-sickle',
  'iron-axe', 'iron-pick', 'iron-sickle',
  'wooden-sword', 'stone-sword', 'iron-sword',
  'bow', 'magic-staff', 'willow-rod',
]);

/** Structural validation — the gate that keeps corrupt/foreign data out. */
export function assertValidPortableSave(raw: unknown): PortableSave {
  if (!isRecord(raw)) throw new SaveValidationError('save is not an object');
  const meta = raw['meta'];
  const state = raw['state'];
  if (!isRecord(meta)) throw new SaveValidationError('missing meta');
  if (!isRecord(state)) throw new SaveValidationError('missing state');

  requireNumber(meta, 'saveVersion');
  requireNumber(meta, 'savedAt');
  requireNumber(state, 'seed');
  requireNumber(state, 'rngState');
  requireNumber(state, 'tick');
  const codex = asRecord(state['codex']);
  for (const [key, valid] of [['resources', (id: unknown) => typeof id === 'string' && BAG_ITEM_ID_SET.has(id)],
    ['creatures', isSpeciesId]] as const) {
    const ids = codex[key];
    if (!Array.isArray(ids) || ids.some(id => !valid(id)) || new Set(ids).size !== ids.length) throw new SaveValidationError('invalid codex discoveries');
  }
  validateOpeningChapter(state);
  validateFishing(state['fishing']);
  validateQuestChallenges(state['questChallenges']);
  validateRuinsArrival(state['ruinsArrival']);
  validateKeeper(state['keeper']);
  if (state['dangerExposureStartedAtTick'] !== null) {
    requireNonNegativeInteger(state, 'dangerExposureStartedAtTick');
    if ((state['dangerExposureStartedAtTick'] as number) > (state['tick'] as number)) {
      throw new SaveValidationError('danger exposure starts after current tick');
    }
  }
  const pendingRespawn = state['pendingRespawn'];
  if (pendingRespawn !== null) {
    if (!isRecord(pendingRespawn)) throw new SaveValidationError('invalid pendingRespawn');
    if (!['exposure', 'raider', 'creature', 'arcane-storm', 'npc'].includes(String(pendingRespawn['cause']))) {
      throw new SaveValidationError('invalid pending respawn cause');
    }
    requireNonNegativeInteger(pendingRespawn, 'lostItemCount');
    requireString(pendingRespawn, 'defeatedAreaKey');
    requireString(pendingRespawn, 'defeatedAreaName');
    requireNumber(pendingRespawn, 'defeatedAreaX');
    requireNumber(pendingRespawn, 'defeatedAreaY');
    requireNumber(pendingRespawn, 'defeatedX');
    requireNumber(pendingRespawn, 'defeatedY');
    requireNonNegativeInteger(pendingRespawn, 'defeatedAtTick');
  }
  if (state['respawnProtectionUntilTick'] !== null) {
    requireNonNegativeInteger(state, 'respawnProtectionUntilTick');
  }
  validateDeathCache(state['deathCache']);

  const currentArea = state['currentArea'];
  if (!isRecord(currentArea)) throw new SaveValidationError('missing currentArea');
  validateAreaDescriptor(currentArea, 'currentArea');
  const visitedAreas = state['visitedAreas'];
  if (!isRecord(visitedAreas)) throw new SaveValidationError('missing visitedAreas');
  for (const [key, rawArea] of Object.entries(visitedAreas)) {
    if (!isRecord(rawArea) || rawArea['key'] !== key) throw new SaveValidationError('invalid visited area');
    validateAreaDescriptor(rawArea, 'visited area');
    if (!Array.isArray(rawArea['resourceNodes']) || !Array.isArray(rawArea['wildCreatures'])
      || !Array.isArray(rawArea['groundDrops']) || !Array.isArray(rawArea['buildings'])
      || !Array.isArray(rawArea['raiders']) || !Array.isArray(rawArea['containers'])) {
      throw new SaveValidationError('invalid visited area entities');
    }
    for (const b of rawArea['buildings']) if (isRecord(b)) validateFitting(b);
    for (const container of rawArea['containers']) validateWorldContainer(container);
    for (const raider of rawArea['raiders']) validateRaider(raider);
    for (const creature of rawArea['wildCreatures']) {
      if (isRecord(creature)) validateBossSlam(creature['bossSlam']);
    }
  }

  const player = state['player'];
  if (!isRecord(player)) throw new SaveValidationError('missing player');
  requireNumber(player, 'x');
  requireNumber(player, 'y');
  if (typeof player['facing'] !== 'string' || !FACINGS.has(player['facing'])) {
    throw new SaveValidationError('invalid player.facing');
  }
  if (player['traversalMode'] !== 'foot' && player['traversalMode'] !== 'boat') {
    throw new SaveValidationError('invalid player.traversalMode');
  }
  if (player['elevation'] !== undefined) requireNonNegativeInteger(player, 'elevation');
  if (player['hoverElevation'] !== undefined) requireNonNegativeInteger(player, 'hoverElevation');
  if (player['verticalVelocity'] !== undefined && !Number.isSafeInteger(player['verticalVelocity'])) {
    throw new SaveValidationError('invalid player.verticalVelocity');
  }
  if (typeof state['rowboatOwned'] !== 'boolean') throw new SaveValidationError('invalid rowboatOwned');
  if (state['clothMaskActiveUntilTick'] !== null) requirePositiveInteger(state, 'clothMaskActiveUntilTick');
  if (player['traversalMode'] === 'boat' && state['rowboatOwned'] !== true) {
    throw new SaveValidationError('boat traversal requires rowboat ownership');
  }
  requirePositiveInteger(player, 'maxHp'); requireNonNegativeInteger(player, 'hp');
  if ((player['hp'] as number) > (player['maxHp'] as number)) throw new SaveValidationError('player hp exceeds maxHp');
  if (pendingRespawn !== null && player['hp'] !== 0) {
    throw new SaveValidationError('pending respawn requires 0 HP');
  }
  requirePositiveInteger(player, 'maxStamina'); requireNonNegativeInteger(player, 'stamina');
  if ((player['stamina'] as number) > (player['maxStamina'] as number)) throw new SaveValidationError('player stamina exceeds maxStamina');
  requirePositiveInteger(player, 'maxMana'); requireNonNegativeInteger(player, 'mana');
  if ((player['mana'] as number) > (player['maxMana'] as number)) throw new SaveValidationError('player mana exceeds maxMana');
  requirePositiveInteger(player, 'level'); requireNonNegativeInteger(player, 'xp'); requireNonNegativeInteger(player, 'attributePoints');
  const attributes = player['attributes'];
  if (!isRecord(attributes)) throw new SaveValidationError('missing player attributes');
  for (const attribute of ATTRIBUTE_IDS) {
    requireNonNegativeInteger(attributes, attribute);
  }

  validateGameBalance(state['gameBalance']);

  const inventory = state['inventory'];
  if (!isRecord(inventory)) throw new SaveValidationError('missing inventory');
  requireNonNegativeInteger(inventory, 'wood');
  requireNonNegativeInteger(inventory, 'stone');
  requireNonNegativeInteger(inventory, 'fiber');
  requireNonNegativeInteger(inventory, 'iron-ore');
  requireNonNegativeInteger(inventory, 'iron-ingot');
  for (const item of CRAFTED_SUPPLY_IDS) requireNonNegativeInteger(inventory, item);
  for (const item of SALVAGE_IDS) requireNonNegativeInteger(inventory, item);
  for (const item of FISH_IDS) requireNonNegativeInteger(inventory, item);
  for (const item of TOWN_SUPPLY_IDS) requireNonNegativeInteger(inventory, item);
  const inventoryStacks = state['inventoryStacks'];
  if (!isRecord(inventoryStacks)) throw new SaveValidationError('missing inventoryStacks');
  for (const resource of [...GATHERABLE_RESOURCE_IDS, ...CRAFTED_SUPPLY_IDS, ...SALVAGE_IDS, ...FISH_IDS, ...TOWN_SUPPLY_IDS]) {
    const stacks = inventoryStacks[resource];
    if (!Array.isArray(stacks) || stacks.some((amount) => !Number.isInteger(amount) || amount <= 0 || amount > RESOURCE_STACK_SIZE)) {
      throw new SaveValidationError('invalid inventory stack');
    }
  }
  requireNonNegativeInteger(state, 'coins');
  requireNonNegativeInteger(state, 'packRanks');
  requireNonNegativeInteger(state, 'arcaneStudyPurchases');
  requireNonNegativeInteger(state, 'expeditionsDispatched');
  const expeditions = state['expeditions'];
  if (!Array.isArray(expeditions)) throw new SaveValidationError('missing expeditions');
  for (const expedition of expeditions) {
    if (!isRecord(expedition) || typeof expedition['id'] !== 'string') {
      throw new SaveValidationError('invalid expedition id');
    }
    if (!isExpeditionRouteId(expedition['routeId'])) throw new SaveValidationError('invalid expedition route');
    requireString(expedition, 'creatureId');
    requireNonNegativeInteger(expedition, 'remainingMs');
    requireNonNegativeInteger(expedition, 'rollIndex');
  }
  const unlockedItemIds = state['unlockedItemIds'];
  if (!Array.isArray(unlockedItemIds) || unlockedItemIds.some((id) => typeof id !== 'string' || !isBlueprintItemId(id)) || new Set(unlockedItemIds).size !== unlockedItemIds.length) {
    throw new SaveValidationError('invalid unlockedItemIds');
  }
  const carried = state['carriedBlueprints'];
  if (!Array.isArray(carried) || carried.some((entry) => {
    if (!isRecord(entry)) return true;
    return typeof entry['instanceId'] !== 'string' || typeof entry['blueprintId'] !== 'string'
      || !isBlueprintItemId(entry['blueprintId']);
  })) {
    throw new SaveValidationError('invalid carriedBlueprints');
  }
  const carriedIds = carried.map((entry) => (entry as Record<string, unknown>)['instanceId']);
  if (new Set(carriedIds).size !== carriedIds.length) {
    throw new SaveValidationError('duplicate carriedBlueprints instance id');
  }
  const blueprintDrops = state['blueprintDrops'];
  if (!Array.isArray(blueprintDrops) || blueprintDrops.some((entry) => {
    if (!isRecord(entry)) return true;
    return typeof entry['id'] !== 'string'
      || typeof entry['blueprintId'] !== 'string' || !isBlueprintItemId(entry['blueprintId'])
      || !Number.isInteger(entry['x']) || !Number.isInteger(entry['y'])
      || !Number.isInteger(entry['expiresAtTick']);
  })) {
    throw new SaveValidationError('invalid blueprintDrops');
  }
  // Counters are sparse by design, so an absent key is a source never worked
  // rather than a corrupt save. What must hold is that every entry present is
  // two whole non-negative numbers: a fractional `struck` would fail the
  // determinism canonicaliser long after the save that introduced it.
  const blueprintProgress = state['blueprintProgress'];
  if (!isRecord(blueprintProgress) || Object.values(blueprintProgress).some((entry) => {
    if (!isRecord(entry)) return true;
    return !Number.isSafeInteger(entry['struck']) || (entry['struck'] as number) < 0
      || !Number.isSafeInteger(entry['cycle']) || (entry['cycle'] as number) < 0;
  })) {
    throw new SaveValidationError('invalid blueprintProgress');
  }
  const pendingGrants = state['pendingBlueprintGrantIds'];
  if (!Array.isArray(pendingGrants)
    || pendingGrants.some((id) => typeof id !== 'string' || !isBlueprintItemId(id))
    || new Set(pendingGrants).size !== pendingGrants.length
    // A blueprint cannot be both waiting to be collected and already known.
    || pendingGrants.some((id) => unlockedItemIds.includes(id))) {
    throw new SaveValidationError('invalid pendingBlueprintGrantIds');
  }
  validateSiteState(state);
  validateHollowHunts(state['hollowHunts']);
  validateCommissions(state['commissions']);
  validateSupplyRuns(state['supplyRuns']);
  validateCivic(state['civic']);
  validateTownServices(state['townServices']);
  requireNonNegativeInteger(state, 'resourcesSold');
  const firstTamedSpeciesIds = state['firstTamedSpeciesIds'];
  if (!Array.isArray(firstTamedSpeciesIds) || firstTamedSpeciesIds.some((id) => !isSpeciesId(id)) || new Set(firstTamedSpeciesIds).size !== firstTamedSpeciesIds.length) {
    throw new SaveValidationError('invalid firstTamedSpeciesIds');
  }
  const resourcesCollected = state['resourcesCollected'];
  if (!isRecord(resourcesCollected)) throw new SaveValidationError('missing resourcesCollected');
  requireNonNegativeInteger(resourcesCollected, 'wood');
  requireNonNegativeInteger(resourcesCollected, 'stone');
  requireNonNegativeInteger(resourcesCollected, 'fiber');
  requireNonNegativeInteger(resourcesCollected, 'iron-ore');
  requireNonNegativeInteger(resourcesCollected, 'iron-ingot');
  const yieldRemainder = state['yieldRemainderByResource'];
  if (!isRecord(yieldRemainder)) throw new SaveValidationError('missing yieldRemainderByResource');
  for (const resource of ['wood', 'stone', 'fiber', 'iron-ore', 'iron-ingot']) {
    requireNonNegativeInteger(yieldRemainder, resource);
    if ((yieldRemainder[resource] as number) >= 10_000) throw new SaveValidationError('invalid yield remainder');
  }
  requireNonNegativeInteger(state, 'repairsMade');
  validateQuestIds(state, 'completedQuestIds');
  validateQuestIds(state, 'claimedQuestRewardIds');
  validateNpcMemory(state['npcMemory']);
  validateNpcConsequences(state['npcConsequences']);
  const restoration = state['restoration'];
  if (!isRecord(restoration) || !MARA_STAGES.includes(restoration['maraStage'] as typeof MARA_STAGES[number])) throw new SaveValidationError('invalid restoration stage');
  const residents = restoration['residents'];
  if (!isRecord(residents)) throw new SaveValidationError('invalid resident restoration records');
  for (const chapter of RESIDENT_CHAPTERS) {
    const progress = residents[chapter.id];
    if (!isRecord(progress)) throw new SaveValidationError('missing resident restoration chapter');
    requireNonNegativeInteger(progress, 'step');
    if (Number(progress['step']) > chapter.steps.length) throw new SaveValidationError('invalid resident restoration step');
    if (progress['challengeWinsAtStart'] !== null) requireNonNegativeInteger(progress, 'challengeWinsAtStart');
    const challengeIndex = chapter.steps.findIndex(step => step.challenge);
    if (challengeIndex >= 0 && Number(progress['step']) >= challengeIndex && progress['challengeWinsAtStart'] === null)
      throw new SaveValidationError('missing restoration challenge baseline');
    if (restoration['fallenAtTick'] === null && progress['step'] !== 0) throw new SaveValidationError('restoration requires the fall of Elaris');
  }
  const protections = restoration['protections'];
  if (!isRecord(protections)) throw new SaveValidationError('invalid protection quest records');
  for (const chapter of PROTECTION_CHAPTERS) {
    const progress = protections[chapter.id];
    if (!isRecord(progress)) throw new SaveValidationError('missing protection quest');
    requireNonNegativeInteger(progress, 'step');
    if (Number(progress['step']) > chapter.steps.length) throw new SaveValidationError('invalid protection quest step');
    if (restoration['fallenAtTick'] === null && progress['step'] !== 0) throw new SaveValidationError('restoration requires the fall of Elaris');
  }
  if (restoration['fallenAtTick'] !== null) {
    requireNonNegativeInteger(restoration, 'fallenAtTick');
    if (Number(restoration['fallenAtTick']) > Number(state['tick'])) throw new SaveValidationError('invalid restoration fall tick');
  } else if (restoration['maraStage'] !== 'unmet') throw new SaveValidationError('restoration requires the fall of Elaris');
  validateQuestProgress(state['questProgress']);
  validateRegionalProgress(state['regionalProgress']);
  if (state['silverfall'] !== undefined) {
    const adventure = state['silverfall'];
    if (!isRecord(adventure) || typeof adventure['surveyed'] !== 'boolean' || typeof adventure['shortcutOpen'] !== 'boolean') {
      throw new SaveValidationError('invalid Silverfall adventure progress');
    }
  }
  requireNonNegativeInteger(state, 'workerResourcesProduced');

  const groundDrops = state['groundDrops'];
  if (!Array.isArray(groundDrops)) throw new SaveValidationError('missing groundDrops');
  const entityIds = new Set<string>();
  for (const drop of groundDrops) {
    if (!isRecord(drop) || typeof drop['id'] !== 'string' || !entityIds.add(drop['id'])) {
      throw new SaveValidationError('invalid ground drop id');
    }
    if (!BAG_ITEM_ID_SET.has(String(drop['resource']))) {
      throw new SaveValidationError('invalid ground drop resource');
    }
    requirePositiveInteger(drop, 'amount');
    requireNumber(drop, 'x');
    requireNumber(drop, 'y');
    if (drop['expiresAtTick'] !== null) requireNonNegativeInteger(drop, 'expiresAtTick');
  }

  const containers = state['containers'];
  if (!Array.isArray(containers)) throw new SaveValidationError('missing containers');
  for (const container of containers) {
    validateWorldContainer(container);
    if (!entityIds.add((container as Record<string, unknown>)['id'] as string)) {
      throw new SaveValidationError('invalid container id');
    }
  }

  const buildings = state['buildings'];
  if (!Array.isArray(buildings)) throw new SaveValidationError('missing buildings');
  const publicStorage = state['publicStorage'];
  if (!isRecord(publicStorage) || publicStorage['id'] !== ELARIS_PUBLIC_STORAGE_ID || publicStorage['definitionId'] !== 'field-cache'
    || publicStorage['level'] !== undefined || (Array.isArray(publicStorage['storedBlueprints']) && publicStorage['storedBlueprints'].length > 0)) {
    throw new SaveValidationError('invalid public storage');
  }
  const buildingDefinitionIds = BUILDING_DEFINITION_IDS;
  // The public box is validated like any Storage Box, contents included.
  for (const building of [...buildings, publicStorage]) {
    if (!isRecord(building) || typeof building['id'] !== 'string' || !entityIds.add(building['id'])) {
      throw new SaveValidationError('invalid building id');
    }
    if (typeof building['definitionId'] !== 'string' || !buildingDefinitionIds.has(building['definitionId'])) {
      throw new SaveValidationError('invalid building definition');
    }
    requireNonNegativeInteger(building, 'tileX');
    requireNonNegativeInteger(building, 'tileY');
    if (building['rotated'] !== undefined && typeof building['rotated'] !== 'boolean') {
      throw new SaveValidationError('invalid building rotation');
    }
    if (building['level'] !== undefined) {
      const level = building['level'];
      if (!Number.isSafeInteger(level) || (level as number) < 1 || (level as number) > MAX_FACILITY_LEVEL
        || !isLeveledFacilityId(String(building['definitionId']))) {
        throw new SaveValidationError('invalid building level');
      }
    }
    const definition = buildableById(building['definitionId'] as Parameters<typeof buildableById>[0]);
    validateFitting(building);
    if (building['wallLevel'] !== undefined
      && (definition.boundaryClass !== 'wall' || !Number.isSafeInteger(building['wallLevel']) || (building['wallLevel'] as number) < 0)) {
      throw new SaveValidationError('invalid wall height');
    }
    if (building['span'] !== undefined && (definition.boundaryClass !== 'fence' || building['span'] !== 1)) {
      throw new SaveValidationError('invalid boundary span');
    }
    if (definition.layer === 'ceiling') {
      requirePositiveInteger(building, 'ceilingLevel');
    } else if (building['ceilingLevel'] !== undefined) {
      throw new SaveValidationError('invalid ceiling height');
    }
    if (building['stairFacing'] !== undefined
      && (building['definitionId'] !== 'wood-stairs' || !['north', 'east', 'south', 'west'].includes(building['stairFacing'] as string))) {
      throw new SaveValidationError('invalid stair facing');
    }
    if (building['stairLevel'] !== undefined && (building['definitionId'] !== 'wood-stairs'
      || !Number.isSafeInteger(building['stairLevel']) || (building['stairLevel'] as number) < 1)) {
      throw new SaveValidationError('invalid stair level');
    }
    if (definition.layer === 'boundary' && !['north', 'east', 'south', 'west'].includes(building['boundaryEdge'] as string)) {
      throw new SaveValidationError('invalid building boundary edge');
    }
    if (definition.footprintKind === 'marker' && !['indoor', 'paddock', 'workYard'].includes(building['environmentKind'] as string)) {
      throw new SaveValidationError('invalid marker environment kind');
    }
    if (building['storage'] !== undefined) {
      const storage = building['storage'];
      if (!isRecord(storage)) throw new SaveValidationError('invalid building storage');
      requireNonNegativeInteger(storage, 'wood');
      requireNonNegativeInteger(storage, 'stone');
      requireNonNegativeInteger(storage, 'fiber');
      requireNonNegativeInteger(storage, 'iron-ore');
      requireNonNegativeInteger(storage, 'iron-ingot');
      const storageStacks = building['storageStacks'];
      const storedTools = building['storedTools'];
      if (!isRecord(storageStacks) || !Array.isArray(storedTools)) throw new SaveValidationError('invalid storage box slots');
      let usedStorageSlots = storedTools.length + (Array.isArray(building['storedEquipment']) ? building['storedEquipment'].length : 0);
      for (const resource of ['wood', 'stone', 'fiber', 'iron-ore', 'iron-ingot', 'taming-snare', 'berry', 'arrow', 'cloth-mask']) {
        requireNonNegativeInteger(storage, resource);
        const stacks = storageStacks[resource];
        if (!Array.isArray(stacks) || stacks.some((amount) => !Number.isInteger(amount) || amount <= 0 || amount > RESOURCE_STACK_SIZE)) {
          throw new SaveValidationError('invalid storage box stack');
        }
        if (stacks.reduce((sum, amount) => sum + (amount as number), 0) !== storage[resource]) {
          throw new SaveValidationError('storage box stack total mismatch');
        }
        usedStorageSlots += stacks.length;
      }
      // Sized by level: an upgraded box legitimately holds more than the base.
      const capacity = storageSlotsForLevel(building as unknown as Pick<BuildingState, 'definitionId' | 'level'>);
      if (usedStorageSlots > capacity) throw new SaveValidationError('storage container exceeds capacity');
      for (const tool of storedTools) {
        if (!isRecord(tool) || typeof tool['instanceId'] !== 'string' || !entityIds.add(tool['instanceId'])
          || typeof tool['definitionId'] !== 'string' || !TOOL_DEFINITION_IDS.has(tool['definitionId'])) {
          throw new SaveValidationError('invalid stored tool identity');
        }
        requireNonNegativeInteger(tool, 'durability'); requireNonNegativeInteger(tool, 'maxDurability');
        requireNonNegativeInteger(tool, 'powerRank'); requireNonNegativeInteger(tool, 'speedRank'); requireNonNegativeInteger(tool, 'durabilityRank');
        if ((tool['durability'] as number) > (tool['maxDurability'] as number)) throw new SaveValidationError('stored tool durability exceeds maxDurability');
      }
    }
    if (building['garden'] !== undefined) {
      const garden = building['garden'];
      if (!isRecord(garden) || building['definitionId'] !== 'garden-bed') {
        throw new SaveValidationError('invalid building garden state');
      }
      requireNonNegativeInteger(garden, 'progressTicks');
      requireNonNegativeInteger(garden, 'readyFiber');
      requireNonNegativeInteger(garden, 'nextGrowthTick');
    }
    if (building['woodlot'] !== undefined) {
      const woodlot = building['woodlot'];
      if (!isRecord(woodlot) || building['definitionId'] !== 'woodlot-planter') {
        throw new SaveValidationError('invalid building woodlot state');
      }
      requireNonNegativeInteger(woodlot, 'progressTicks');
      requireNonNegativeInteger(woodlot, 'readyWood');
      requireNonNegativeInteger(woodlot, 'nextGrowthTick');
    }
    if (building['furnace'] !== undefined) {
      const furnace = building['furnace'];
      if (!isRecord(furnace) || building['definitionId'] !== 'furnace' || !Array.isArray(furnace['queue'])) {
        throw new SaveValidationError('invalid building furnace state');
      }
      // Sized by level, like storage: an upgraded Furnace holds 6 or 8 ingots.
      const queueCapacity = furnaceQueueCapacity(building as unknown as Pick<BuildingState, 'level'>);
      if (furnace['queue'].length > queueCapacity) throw new SaveValidationError('furnace queue exceeds capacity');
      for (const rawItem of furnace['queue']) {
        const item = asRecord(rawItem); const inputs = asRecord(item['reservedInputs']);
        if (item['recipe'] !== 'iron-ingot' || typeof item['blocked'] !== 'boolean') throw new SaveValidationError('invalid furnace queue item');
        requireNonNegativeInteger(item, 'remainingWorkMs'); requireNonNegativeInteger(item, 'completedOutput');
        if ((item['completedOutput'] as number) > 1) throw new SaveValidationError('invalid furnace completed output');
        requireNonNegativeInteger(inputs, 'iron-ore'); requireNonNegativeInteger(inputs, 'wood');
      }
    }
    if (building['housing'] !== undefined) {
      const housing = building['housing'];
      if (!isRecord(housing) || (building['definitionId'] !== 'small-pen' && building['definitionId'] !== 'barn')) {
        throw new SaveValidationError('invalid worker housing state');
      }
      const bin = asRecord(housing['bin']);
      requireNonNegativeInteger(bin, 'fiber');
      requireNonNegativeInteger(bin, 'berry');
      const capacity = building['definitionId'] === 'small-pen' ? 12 : 36;
      if ((bin['fiber'] as number) + (bin['berry'] as number) > capacity) {
        throw new SaveValidationError('worker housing bin exceeds capacity');
      }
    }
    if (building['producer'] !== undefined) {
      const producer = building['producer'];
      if (!isRecord(producer) || building['definitionId'] !== 'stone-yard') {
        throw new SaveValidationError('invalid worker producer state');
      }
      const bin = asRecord(producer['bin']);
      requireNonNegativeInteger(bin, 'stone');
      if ((bin['stone'] as number) > 18) throw new SaveValidationError('worker producer bin exceeds capacity');
    }
    if (building['cartDock'] !== undefined) {
      const cartDock = building['cartDock'];
      if (!isRecord(cartDock) || building['definitionId'] !== 'cart-dock') {
        throw new SaveValidationError('invalid cart dock state');
      }
      if (cartDock['linkedStorageId'] !== null && typeof cartDock['linkedStorageId'] !== 'string') {
        throw new SaveValidationError('invalid cart dock storage link');
      }
      if (typeof cartDock['playerInside'] !== 'boolean') throw new SaveValidationError('invalid cart dock entry state');
      if (cartDock['lastTransferMessage'] !== null && typeof cartDock['lastTransferMessage'] !== 'string') {
        throw new SaveValidationError('invalid cart dock transfer message');
      }
    }
    if (building['logistics'] !== undefined) {
      const logistics = building['logistics'];
      if (!isRecord(logistics) || building['definitionId'] !== 'logistics-hub' || !Array.isArray(logistics['routes'])) {
        throw new SaveValidationError('invalid logistics hub state');
      }
      if (logistics['lastRoutingMessage'] !== null && typeof logistics['lastRoutingMessage'] !== 'string') {
        throw new SaveValidationError('invalid logistics message');
      }
      const sourceIds = new Set<string>();
      for (const value of logistics['routes']) {
        if (!isRecord(value) || typeof value['sourceWorkerId'] !== 'string' || sourceIds.has(value['sourceWorkerId'])
          || !Array.isArray(value['destinationContainerIds'])
          || value['destinationContainerIds'].length === 0
          || value['destinationContainerIds'].some((id) => typeof id !== 'string')
          || new Set(value['destinationContainerIds']).size !== value['destinationContainerIds'].length) {
          throw new SaveValidationError('invalid logistics route');
        }
        sourceIds.add(value['sourceWorkerId']);
      }
    }
  }

  requireNonNegativeInteger(state, 'highestAreaTierEver');
  if (!AREA_TIER_VALUES.has(state['highestAreaTierEver'] as number)) {
    throw new SaveValidationError('invalid highestAreaTierEver');
  }
  requireNonNegativeInteger(state, 'highestRatingEverTenths');

  const nodes = state['resourceNodes'];
  if (!Array.isArray(nodes)) throw new SaveValidationError('missing resourceNodes');
  for (const node of nodes) {
    if (!isRecord(node)) throw new SaveValidationError('invalid resource node');
    if (typeof node['id'] !== 'string') throw new SaveValidationError('invalid resource node id');
    if (node['kind'] !== 'tree' && node['kind'] !== 'stone' && node['kind'] !== 'metal' && node['kind'] !== 'plant' && node['kind'] !== 'berry-bush') {
      throw new SaveValidationError('invalid resource node kind');
    }
    requireNumber(node, 'x');
    requireNumber(node, 'y');
    requireNonNegativeInteger(node, 'hp');
    requireNonNegativeInteger(node, 'maxHp');
    if (node['respawnAtTick'] !== null) requireNonNegativeInteger(node, 'respawnAtTick');
    if ((node['hp'] as number) > (node['maxHp'] as number)) {
      throw new SaveValidationError('resource hp exceeds maxHp');
    }
  }

  const wildCreatures = state['wildCreatures'];
  if (!Array.isArray(wildCreatures)) throw new SaveValidationError('missing wildCreatures');
  for (const creature of wildCreatures) {
    if (!isRecord(creature) || typeof creature['id'] !== 'string' || !entityIds.add(creature['id']) || !isSpeciesId(creature['speciesId'])) {
      throw new SaveValidationError('invalid wild creature');
    }
    requireNumber(creature, 'x'); requireNumber(creature, 'y');
    requireNonNegativeInteger(creature, 'encounterCooldownUntilTick');
    validateBossSlam(creature['bossSlam']);
    requirePositiveInteger(creature, 'level');
    for (const field of [
      'hp', 'maxHp', 'homeX', 'homeY',
      'aggroUntilTick', 'nextAttackTick', 'fleeUntilTick', 'captureBonusBps',
    ]) requireNonNegativeInteger(creature, field);
    for (const field of ['staggerUntilTick', 'staggerSpent', 'eatingUntilTick', 'snareMisses', 'provokedUntilTick',
      'windupStartTick', 'impactTick', 'strikeX', 'strikeY', 'openUntilTick']) {
      if (creature[field] !== undefined) requireNonNegativeInteger(creature, field);
    }
    if ((creature['hp'] as number) > (creature['maxHp'] as number)) {
      throw new SaveValidationError('creature hp exceeds maxHp');
    }
  }
  if (state['selectedMagic'] !== undefined && !MAGIC_IDS.has(state['selectedMagic'] as string)) {
    throw new SaveValidationError('invalid selected magic');
  }
  for (const field of ['levitationPaidUntilTick', 'magicShieldUntilTick']) {
    if (state[field] !== undefined) requireNonNegativeInteger(state, field);
  }
  const gale = state['galeDash'];
  if (gale !== undefined) {
    if (!isRecord(gale)) throw new SaveValidationError('invalid Gale dash');
    for (const field of ['originX', 'originY', 'startTick', 'untilTick']) requireNonNegativeInteger(gale, field);
    for (const field of ['dx', 'dy']) {
      if (!Number.isInteger(gale[field]) || Math.abs(gale[field] as number) > 1000) throw new SaveValidationError('invalid Gale dash');
    }
  }
  validateElementalTemples(state);
  const flight = state['playerArrowFlight'];
  if (flight !== null) {
    if (!isRecord(flight) || typeof flight['area'] !== 'string' || !Array.isArray(flight['arrows']) || flight['arrows'].length > 256) {
      throw new SaveValidationError('invalid player arrow flight');
    }
    requireNonNegativeInteger(flight, 'tick');
    requireNonNegativeInteger(flight, 'nextId');
    const arrowIds = new Set<number>();
    for (const arrow of flight['arrows']) {
      if (!isRecord(arrow)) throw new SaveValidationError('invalid player arrow');
      if (arrow['kind'] !== undefined && arrow['kind'] !== 'lightning' && arrow['kind'] !== 'fireball') throw new SaveValidationError('invalid projectile kind');
      if (arrow['bow'] !== undefined && !TOOL_DEFINITIONS.some(tool => tool.definitionId === arrow['bow'] && tool.kind === 'bow')) throw new SaveValidationError('invalid player arrow bow');
      // A locked projectile re-anchors its launch height as it steers, which can dip below zero.
      if (arrow['originHeight'] !== undefined && !Number.isSafeInteger(arrow['originHeight'])) throw new SaveValidationError('invalid player arrow originHeight');
      const homing = arrow['homing'];
      if (homing !== undefined && (!isRecord(homing) || typeof homing['id'] !== 'string'
        || !['raider', 'creature', 'resource', 'npc', 'dummy'].includes(homing['kind'] as string)
        || (homing['kind'] === 'npc' && !isNpcId(homing['id'])))) throw new SaveValidationError('invalid player arrow homing');
      for (const field of ['id', 'originX', 'originY', 'x', 'y', 'height', 'dx', 'dy', 'slope', 'distance', 'range', 'damage']) {
        if (!Number.isSafeInteger(arrow[field])) throw new SaveValidationError('invalid player arrow ' + field);
      }
      if ((arrow['id'] as number) <= 0 || (arrow['id'] as number) > (flight['nextId'] as number)
        || arrowIds.has(arrow['id'] as number) || (arrow['range'] as number) <= 0
        || (arrow['distance'] as number) < 0 || (arrow['damage'] as number) < 0
        || Math.abs(arrow['dx'] as number) > 1000 || Math.abs(arrow['dy'] as number) > 1000
        || Math.abs(arrow['slope'] as number) > 1733) throw new SaveValidationError('invalid player arrow bounds');
      if (arrow['payload'] !== undefined) {
        if (arrow['kind'] === undefined) throw new SaveValidationError('invalid player arrow payload');
        validatePacketPayload(arrow['payload']);
      }
      const hitIds = arrow['hitIds'];
      if (hitIds !== undefined && (!Array.isArray(hitIds) || hitIds.length > 32 || hitIds.some(id => typeof id !== 'string'))) {
        throw new SaveValidationError('invalid player arrow hitIds');
      }
      arrowIds.add(arrow['id'] as number);
    }
  }
  const raiders = state['raiders'];
  if (!Array.isArray(raiders)) throw new SaveValidationError('missing raiders');
  for (const raider of raiders) {
    validateRaider(raider);
    entityIds.add((raider as Record<string, unknown>)['id'] as string);
  }
  validateArcaneStorm(state, entityIds);
  if (state['raidEmergences'] !== undefined) {
    if (!Array.isArray(state['raidEmergences'])) throw new SaveValidationError('invalid raid emergences');
    for (const entry of state['raidEmergences']) {
      if (!isRecord(entry) || typeof entry['id'] !== 'string' || !entityIds.add(entry['id'])
        || typeof entry['areaKey'] !== 'string' || !isRaiderKindId(entry['kindId'])
        || raiderDefinition(entry['kindId']).roaming) throw new SaveValidationError('invalid raid emergence');
      for (const key of ['x', 'y', 'cycleIndex', 'warningAtTick', 'emergesAtTick']) requireNonNegativeInteger(entry, key);
      requirePositiveInteger(entry, 'level');
      if ((entry['warningAtTick'] as number) >= (entry['emergesAtTick'] as number)) throw new SaveValidationError('invalid raid emergence timing');
    }
  }
  if (state['homesteadDefense'] !== undefined) validateDefense(state['homesteadDefense'], state['raidCycleIndex']);
  if (state['raidCycleIndex'] !== null) requireNonNegativeInteger(state, 'raidCycleIndex');
  if (state['hollowShards'] !== undefined) {
    if (!Array.isArray(state['hollowShards'])) throw new SaveValidationError('invalid Hollow shards');
    const ids = new Set<unknown>();
    for (const shard of state['hollowShards']) {
      if (!isRecord(shard) || ids.has(shard['id'])) throw new SaveValidationError('invalid Hollow shard');
      requirePositiveInteger(shard, 'id');
      requireNonNegativeInteger(shard, 'damage');
      requireNonNegativeInteger(shard, 'firedAtTick');
      if (!['fromX', 'fromY', 'toX', 'toY'].every(key => Number.isSafeInteger(shard[key]))
        || (shard['fromX'] === shard['toX'] && shard['fromY'] === shard['toY'])) throw new SaveValidationError('invalid Hollow shard path');
      if (shard['field'] !== undefined && shard['field'] !== true) throw new SaveValidationError('invalid Hollow shard source');
      ids.add(shard['id']);
    }
  }
  if (!Array.isArray(state['raidSettledAreaKeys']) || state['raidSettledAreaKeys'].some((key) => typeof key !== 'string')) {
    throw new SaveValidationError('invalid raidSettledAreaKeys');
  }

  const ownedCreatures = state['ownedCreatures'];
  if (!Array.isArray(ownedCreatures)) throw new SaveValidationError('missing ownedCreatures');
  if (ownedCreatures.length > MAX_CREATURE_ROSTER) throw new SaveValidationError('creature roster exceeds capacity');
  let activeFollowers = 0;
  for (const creature of ownedCreatures) {
    if (!isRecord(creature) || typeof creature['id'] !== 'string' || !entityIds.add(creature['id']) || !isSpeciesId(creature['speciesId']) || typeof creature['name'] !== 'string') {
      throw new SaveValidationError('invalid owned creature');
    }
    if (creature['assignment'] !== null && creature['assignment'] !== 'wood' && creature['assignment'] !== 'stone' && creature['assignment'] !== 'fiber') {
      throw new SaveValidationError('invalid owned creature assignment');
    }
    requireNonNegativeInteger(creature, 'nextWorkTick');
    if (creature['workRemainderMs'] !== undefined) requireNonNegativeInteger(creature, 'workRemainderMs');
    if (creature['housingId'] !== undefined && creature['housingId'] !== null && typeof creature['housingId'] !== 'string') {
      throw new SaveValidationError('invalid creature housing');
    }
    requireNonNegativeInteger(creature, 'bondXp');
    if (creature['nextBattleAbilityTick'] !== undefined) requireNonNegativeInteger(creature, 'nextBattleAbilityTick');
    if (!isCompanionAbilityId(creature['selectedBattleAbilityId'])
      || !companionAbility(creature['speciesId'], creature['selectedBattleAbilityId'])) {
      throw new SaveValidationError('invalid owned creature battle ability');
    }
    if (creature['role'] !== 'rest' && creature['role'] !== 'follow' && creature['role'] !== 'work') {
      throw new SaveValidationError('invalid owned creature role');
    }
    const guard = creature['guard'];
    if (guard !== undefined) {
      if (!isRecord(guard) || creature['role'] !== 'rest' || typeof guard['area'] !== 'string'
        || typeof guard['post'] !== 'string' || !['patrol','intercept','guard','heal','repair'].includes(guard['duty'] as string))
        throw new SaveValidationError('invalid defender assignment');
      for (const field of ['stamina','bond','next','actions']) requireNonNegativeInteger(guard,field);
      if (Number(guard['stamina']) > 12 || Number(guard['bond']) > 3 || !Number.isSafeInteger(guard['x']) || !Number.isSafeInteger(guard['y']))
        throw new SaveValidationError('invalid defender condition');
    }
    if (creature['role'] === 'follow') activeFollowers += 1;
    if (creature['worksiteId'] !== null && typeof creature['worksiteId'] !== 'string') {
      throw new SaveValidationError('invalid creature worksite');
    }
    // Legacy v9 work assignments migrate safely to rest until the player picks
    // a real persisted worksite; never guess an ID or delete the creature.
    if (creature['role'] === 'work' && typeof creature['worksiteId'] !== 'string') {
      throw new SaveValidationError('working creature missing worksite');
    }
    if (creature['role'] === 'work' && isSpeciesId(creature['speciesId']) && !creatureDefinition(creature['speciesId']).work) {
      throw new SaveValidationError('creature species has no unlocked work role');
    }
  }
  if (activeFollowers > MAX_ACTIVE_FOLLOWERS) throw new SaveValidationError('too many active creature followers');
  if (state['battleCompanionId'] !== null && typeof state['battleCompanionId'] !== 'string') throw new SaveValidationError('invalid battle companion');
  if (typeof state['battleCompanionId'] === 'string' && !ownedCreatures.some((item) => isRecord(item)
    && item['id'] === state['battleCompanionId'] && item['role'] === 'follow')) throw new SaveValidationError('battle companion must be a follower');

  validateEquipment(state);
  const tools = state['tools'];
  if (!Array.isArray(tools)) throw new SaveValidationError('missing tools');
  for (const tool of tools) {
    if (!isRecord(tool)) throw new SaveValidationError('invalid tool');
    if (
      typeof tool['instanceId'] !== 'string' ||
      !entityIds.add(tool['instanceId']) ||
      typeof tool['definitionId'] !== 'string' || !TOOL_DEFINITION_IDS.has(tool['definitionId'])
    ) {
      throw new SaveValidationError('invalid tool identity');
    }
    requireNonNegativeInteger(tool, 'durability');
    requireNonNegativeInteger(tool, 'maxDurability');
    requireNonNegativeInteger(tool, 'powerRank');
    requireNonNegativeInteger(tool, 'speedRank');
    requireNonNegativeInteger(tool, 'durabilityRank');
    if ((tool['powerRank'] as number) > 2 || (tool['speedRank'] as number) > 2 || (tool['durabilityRank'] as number) > 2) {
      throw new SaveValidationError('tool upgrade rank exceeds world Weaponsmith limit');
    }
    if (tool['drawRank'] !== undefined) {
      requireNonNegativeInteger(tool, 'drawRank');
      if ((tool['drawRank'] as number) > BOW_DRAW_MAX_RANK) throw new SaveValidationError('bow Draw rank exceeds its limit');
    }
    if ((tool['durability'] as number) > (tool['maxDurability'] as number)) {
      throw new SaveValidationError('tool durability exceeds maxDurability');
    }
  }

  // Tools put down in the world are whole instances, so they answer to the same
  // identity and wear rules as the ones in the bag — and share the entity-id
  // space, because picking one back up returns that exact instance.
  const toolDrops = state['toolDrops'];
  if (!Array.isArray(toolDrops)) throw new SaveValidationError('missing toolDrops');
  for (const drop of toolDrops) {
    if (!isRecord(drop) || typeof drop['id'] !== 'string' || !entityIds.add(drop['id'])) {
      throw new SaveValidationError('invalid toolDrop id');
    }
    if (!Number.isInteger(drop['x']) || !Number.isInteger(drop['y'])
      || !Number.isInteger(drop['expiresAtTick'])) {
      throw new SaveValidationError('invalid toolDrop placement');
    }
    const tool = drop['tool'];
    if (!isRecord(tool) || typeof tool['instanceId'] !== 'string' || !entityIds.add(tool['instanceId'])
      || typeof tool['definitionId'] !== 'string' || !TOOL_DEFINITION_IDS.has(tool['definitionId'])) {
      throw new SaveValidationError('invalid toolDrop tool identity');
    }
    requireNonNegativeInteger(tool, 'durability');
    requireNonNegativeInteger(tool, 'maxDurability');
    requireNonNegativeInteger(tool, 'powerRank');
    requireNonNegativeInteger(tool, 'speedRank');
    requireNonNegativeInteger(tool, 'durabilityRank');
    if ((tool['durability'] as number) > (tool['maxDurability'] as number)) {
      throw new SaveValidationError('toolDrop durability exceeds maxDurability');
    }
  }

  if (state['equippedToolId'] !== null && typeof state['equippedToolId'] !== 'string') {
    throw new SaveValidationError('invalid equippedToolId');
  }
  if (typeof state['equippedToolId'] === 'string' && !tools.some((tool) => isRecord(tool) && tool['instanceId'] === state['equippedToolId'])) {
    throw new SaveValidationError('equipped tool does not exist');
  }
  requireNonNegativeInteger(state, 'nextEntityId');
  requireNonNegativeInteger(state, 'actionCooldownUntilTick');

  return raw as unknown as PortableSave;
}

export class SaveValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveValidationError';
  }
}

function canonicalizeAuthoredArea(value: unknown): Record<string, unknown> {
  const area = asRecord(value);
  const x = area['x'];
  const y = area['y'];
  if (typeof x !== 'number' || typeof y !== 'number') return area;
  const authored = authoredWorldAreaAt(x, y);
  return authored
    ? { ...area, key: authored.key, x: authored.x, y: authored.y, name: authored.name, theme: authored.theme }
    : area;
}

function validateFitting(b: Record<string, unknown>): void {
  if (b['defenseSupply'] !== undefined && (typeof b['defenseSupply'] !== 'boolean'
    || !['field-cache','warehouse'].includes(b['definitionId'] as string))) throw new SaveValidationError('invalid defense supply');
  if (b['triggerTick'] !== undefined) requireNonNegativeInteger(b,'triggerTick');
  if (b['fitting'] === undefined) return;
  const def = buildableById(b['definitionId'] as Parameters<typeof buildableById>[0]);
  if (def.id === 'turret' && b['fitting'] === 'tower') return;
  const expected = def.id === 'turret' ? 'ballista' : def.surfaceKind ? 'fire'
    : def.boundaryClass === 'wall' && !b['wallLevel'] ? 'spikes'
    : def.boundaryClass === 'gate' || def.boundaryClass === 'door' ? 'gate' : null;
  if (!expected || expected !== b['fitting']) throw new SaveValidationError('invalid defense fitting');
}

function validateDefense(book: unknown, cycle: unknown): void {
  if (!isRecord(book)) throw new SaveValidationError('invalid homestead defense');
  for (const key of ['fragments', 'streak']) requireNonNegativeInteger(book, key);
  if (book['wins'] !== undefined) requireNonNegativeInteger(book,'wins');
  const trophies = book['trophies'];
  if (trophies !== undefined && (!Array.isArray(trophies) || new Set(trophies).size !== trophies.length
    || trophies.some(id => !['commander','burrower','colossus'].includes(id)))) throw new SaveValidationError('invalid trophies');
  if ((book['coverage'] !== undefined && typeof book['coverage'] !== 'boolean')
    || (book['readyArea'] !== undefined && typeof book['readyArea'] !== 'string')) throw new SaveValidationError('invalid siege readiness');
  const lists = {
    support: ['mara','garrick','kael','lyra','elowen','tavi','bram'],
    honors: ['first','streak','mastery','commander','burrower','colossus'],
  };
  for (const [field, allowed] of Object.entries(lists)) {
    const ids = book[field];
    if (ids !== undefined && (!Array.isArray(ids) || new Set(ids).size !== ids.length || ids.some(id => !allowed.includes(id))))
      throw new SaveValidationError('invalid defense ' + field);
  }
  const displays = book['displays'] ?? [];
  const seen = new Set<string>(), posts = new Set<string>();
  if (!Array.isArray(displays)) throw new SaveValidationError('invalid displays');
  for (const d of displays) {
    if (!isRecord(d) || typeof d['area'] !== 'string' || typeof d['post'] !== 'string' || typeof d['honor'] !== 'string'
      || !lists.honors.includes(d['honor']) || seen.has(d['honor']) || posts.has(d['post'])) throw new SaveValidationError('invalid display');
    seen.add(d['honor']); posts.add(d['post']);
  }
  const remote = book['remote'] ?? [];
  const areas = new Set<string>();
  if (!Array.isArray(remote)) throw new SaveValidationError('invalid defense reports');
  for (const r of remote) {
    if (!isRecord(r) || typeof r['area'] !== 'string' || areas.has(r['area']) || typeof r['held'] !== 'boolean' || typeof r['awarded'] !== 'boolean')
      throw new SaveValidationError('invalid remote defense');
    areas.add(r['area']);
    for (const field of ['cycle','defeated','total','shots','repairs','losses','arrows','fragments']) {
      requireNonNegativeInteger(r,field);
      if (!Number.isSafeInteger(r[field])) throw new SaveValidationError('invalid defense total');
    }
    if (Number(r['defeated']) > Number(r['total'])) throw new SaveValidationError('invalid remote kills');
  }
  const owned = book['owned'];
  if (!Array.isArray(owned) || new Set(owned).size !== owned.length ||
      owned.some(id => !['walls', 'mechanism', 'quickDraw'].includes(id))) {
    throw new SaveValidationError('invalid defense upgrades');
  }
  for (const key of ['active', 'last']) {
    const round = book[key];
    if (round === undefined) continue;
    if (!isRecord(round) || typeof round['area'] !== 'string' || typeof round['left'] !== 'boolean') {
      throw new SaveValidationError('invalid defense round');
    }
    if ((round['event'] !== undefined && !['commander','burrower','colossus','moon','frenzy','swarm','siege','long'].includes(round['event'] as string))
      || (round['bossId'] !== undefined && typeof round['bossId'] !== 'string')
      || (round['defeated'] !== undefined && typeof round['defeated'] !== 'boolean')
      || (round['slain'] !== undefined && typeof round['slain'] !== 'boolean')) throw new SaveValidationError('invalid siege event');
    if (round['secondWave'] !== undefined) requireNonNegativeInteger(round,'secondWave');
    if (round['needed'] !== undefined) requireNonNegativeInteger(round,'needed');
    for (const field of ['cycle', 'kills', 'turret', 'companion']) requireNonNegativeInteger(round, field);
    if (Number(round['turret']) + Number(round['companion']) > Number(round['kills'])) {
      throw new SaveValidationError('invalid defense kills');
    }
    if (key === 'active') {
      for (const field of ['enemies', 'structures', 'targets', 'purifiers']) {
        const ids = round[field];
        if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string') || new Set(ids).size !== ids.length) {
          throw new SaveValidationError('invalid defense roster');
        }
      }
      if (round['cycle'] !== cycle || Number(round['kills']) > (round['enemies'] as string[]).length) {
        throw new SaveValidationError('invalid active defense');
      }
    } else {
      for (const field of ['total', 'lost', 'stars', 'coins', 'xp', 'fragments']) requireNonNegativeInteger(round, field);
      if (Number(round['stars']) > 3 || Number(round['kills']) > Number(round['total'])) {
        throw new SaveValidationError('invalid defense report');
      }
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

const AREA_THEMES = new Set(['elaris', 'forest', 'mountain', 'meadow', 'thicket', 'marsh']);

function validateAreaDescriptor(area: Record<string, unknown>, label: string): void {
  if (area['verdantMill'] !== undefined && (area['key'] !== '1,0' ||
      (area['verdantMill'] !== null && !validMillSite(area['verdantMill'])))) {
    throw new SaveValidationError('invalid Verdant mill site');
  }
  if (typeof area['key'] !== 'string' || typeof area['name'] !== 'string' || !AREA_THEMES.has(String(area['theme']))) {
    throw new SaveValidationError(`invalid ${label} identity`);
  }
  requireNumber(area, 'x'); requireNumber(area, 'y'); requireNumber(area, 'seed');
  if (!Number.isInteger(area['x']) || !Number.isInteger(area['y'])) throw new SaveValidationError(`invalid ${label} coordinates`);
  const clearings = area['landClearingTiles'];
  if (clearings !== undefined && (!Array.isArray(clearings) || clearings.some((tile) => typeof tile !== 'string' || !/^\d{1,3},\d{1,3}$/.test(tile)))) {
    throw new SaveValidationError(`invalid ${label} landscape clearings`);
  }
}

function validateGameBalance(raw: unknown): void {
  const balance = asRecord(raw);
  const characterDefaults = asRecord(balance['characterDefaults']);
  const levelUp = asRecord(balance['levelUp']);
  const hands = asRecord(balance['hands']);
  const handDamage = asRecord(hands['damageByTarget']);
  for (const loadout of [hands, asRecord(balance['lightning']), ...Object.values(asRecord(balance['tools'])).map(asRecord)]) {
    for (const target of STRIKE_TARGETS) requireNonNegativeInteger(asRecord(loadout['damageMultiplierBpsByTarget']), target);
  }
  const objects = asRecord(balance['objects']);
  const tools = asRecord(balance['tools']);
  const bagWeight = asRecord(balance['bagWeight']);
  const itemWeights = asRecord(bagWeight['itemHundredths']);
  requirePositiveInteger(characterDefaults, 'startingHp');
  requirePositiveInteger(characterDefaults, 'startingStamina');
  requirePositiveInteger(characterDefaults, 'startingMana');
  requireNonNegativeInteger(characterDefaults, 'startingAttributePoints');
  requireNonNegativeInteger(characterDefaults, 'hpRegenBaseHundredths');
  requireNonNegativeInteger(characterDefaults, 'staminaRegenBaseHundredths');
  requireNonNegativeInteger(characterDefaults, 'manaRegenBaseHundredths');
  requirePositiveInteger(characterDefaults, 'walkSpeed');
  requirePositiveInteger(characterDefaults, 'sprintSpeedTenths');
  requireNonNegativeInteger(characterDefaults, 'sprintStaminaPerSecond');
  const attributeGains = asRecord(balance['attributeGains']);
  for (const field of ATTRIBUTE_GAIN_FIELDS) requireNonNegativeInteger(attributeGains, field.key);
  requireNonNegativeInteger(levelUp, 'attributePointsPerStat');
  requireNonNegativeInteger(levelUp, 'spendableAttributePoints');
  requireNonNegativeInteger(levelUp, 'coins');
  requirePositiveInteger(bagWeight, 'capacityHundredths');
  for (const item of ['taming-snare', 'berry', 'arrow', 'cloth-mask', 'wood', 'stone', 'fiber', 'iron-ingot', 'iron-ore', ...SALVAGE_IDS]) {
    requireNonNegativeInteger(itemWeights, item);
  }
  const outlands = asRecord(balance['outlands']);
  for (const key of OUTLANDS_POSITIVE_FIELDS) requirePositiveInteger(outlands, key);
  for (const key of OUTLANDS_NON_NEGATIVE_FIELDS) requireNonNegativeInteger(outlands, key);
  if ((outlands['strongboxBlueprintBps'] as number) > 10_000) throw new SaveValidationError('invalid strongbox blueprint chance');
  const lightning = asRecord(balance['lightning']);
  requireNonNegativeInteger(lightning, 'manaCost');
  for (const key of ['cooldownTicks', 'rangePx', 'speedPxPerSecond']) requirePositiveInteger(lightning, key);
  for (const target of STRIKE_TARGETS) requireNonNegativeInteger(asRecord(lightning['damageByTarget']), target);
  requirePositiveInteger(hands, 'actionTicks');
  requirePositiveInteger(hands, 'rangePx');
  // Hand damage spans every strike target; only resource nodes carry an
  // `objects` entry, so the two are validated over different key sets.
  for (const target of STRIKE_TARGETS) requireNonNegativeInteger(handDamage, target);
  for (const kind of RESOURCE_NODE_KINDS) {
    const object = asRecord(objects[kind]);
    requirePositiveInteger(object, 'maxHp');
    requireNonNegativeInteger(object, 'yieldMin');
    requireNonNegativeInteger(object, 'yieldMax');
    if ((object['yieldMin'] as number) > (object['yieldMax'] as number)) throw new SaveValidationError(`invalid yield range for ${kind}`);
    requireNonNegativeInteger(object, 'yieldAmount');
    if (!['wood', 'stone', 'fiber', 'iron-ore', 'iron-ingot'].includes(String(object['resource']))) {
      throw new SaveValidationError(`invalid resource drop for ${kind}`);
    }
    requireNonNegativeInteger(object, 'respawnTicks');
    requirePositiveInteger(object, 'hardness');
    requireNonNegativeInteger(object, 'minimumToolTier');
    if ((object['minimumToolTier'] as number) > 3) throw new SaveValidationError(`invalid minimum tool tier for ${kind}`);
    requireNonNegativeInteger(object, 'berryYield');
  }
  const raid = asRecord(balance['raid']);
  const raiders = asRecord(balance['raiders']);
  const defense = asRecord(balance['defense']);
  const structures = asRecord(balance['structures']);
  const wallHp = asRecord(structures['wallHp']);
  const facilityHp = asRecord(structures['facilityHp']);
  const creatures = asRecord(balance['creatures']);
  for (const key of ['safePhaseSeconds', 'waveBaseSize', 'waveMaxSize']) {
    requirePositiveInteger(raid, key);
  }
  const dangerPhaseSeconds = asRecord(raid['dangerPhaseSecondsByThreat']);
  for (const threat of DANGER_THREAT_IDS) requirePositiveInteger(dangerPhaseSeconds, threat);
  for (const key of [
    'spawnDelaySeconds', 'graceSeconds', 'exposureDamagePerSecond', 'exposureRampPerSecond',
    'exposureMaxDamagePerSecond', 'waveGrowthTenths', 'waveRatingTenths',
  ]) requireNonNegativeInteger(raid, key);
  if (!['purifier-first', 'purifier-last', 'nearest', 'player-first'].includes(String(raid['targetPriority']))) {
    throw new SaveValidationError('invalid raid target priority');
  }
  for (const kindId of RAIDER_KIND_IDS) {
    const raider = asRecord(raiders[kindId]);
    for (const key of ['maxHp', 'speedPxPerTick', 'attackCooldownTicks']) requirePositiveInteger(raider, key);
    for (const key of ['damage', 'playerDamage', 'wallDamagePercent', 'unlockCycle', 'aggroRangePx', 'levelMultiplierBps']) {
      requireNonNegativeInteger(raider, key);
    }
    // Optional: absent falls back to the shipped telegraph (combat-feel-plan.md).
    for (const key of ['windupTicks', 'openTicks']) if (raider[key] !== undefined) requireNonNegativeInteger(raider, key);
    if (raider['speedTenthsPerTick'] !== undefined) requirePositiveInteger(raider, 'speedTenthsPerTick');
    // Optional: absent is the shipped 'facilities' raid.
    if (raider['targetPriority'] !== undefined && !(RAIDER_TARGET_PRIORITIES as readonly unknown[]).includes(raider['targetPriority'])) {
      throw new SaveValidationError(`invalid ${kindId} target priority`);
    }
  }
  for (const key of [
    'turretCooldownTicks', 'turretRangeTiles', 'turretAmmoCapacity',
    'playerShotCooldownTicks', 'raiderAggroRangeTiles',
    'roamerLeashTiles', 'roamerRespawnTicks',
  ]) requirePositiveInteger(defense, key);
  for (const key of ['turretDamage', 'turretAbsentRoundShots', 'roamersPerArea']) {
    requireNonNegativeInteger(defense, key);
  }
  for (const material of WALL_MATERIAL_IDS) requirePositiveInteger(wallHp, material);
  for (const id of STRUCTURE_FACILITY_IDS) requirePositiveInteger(facilityHp, id);
  for (const definition of CREATURE_DEFINITIONS) {
    const creature = asRecord(creatures[definition.speciesId]);
    for (const key of ['maxHp', 'moveSpeed', 'attackRange']) requirePositiveInteger(creature, key);
    for (const key of ['attackPower', 'defense', 'tameEaseBps', 'dodgeBps', 'levelMultiplierBps', 'windupTicks', 'openTicks']) {
      requireNonNegativeInteger(creature, key);
    }
  }

  const spells = asRecord(balance['spells']);
  const fireball = asRecord(spells['fireball']);
  for (const key of ['cooldownTicks', 'rangePx', 'speedPxPerSecond']) requirePositiveInteger(fireball, key);
  for (const key of ['damagePerManaBps', 'enemyDamageBps']) requireNonNegativeInteger(fireball, key);
  const levitation = asRecord(spells['levitation']);
  requireNonNegativeInteger(levitation, 'manaPerSecond');
  for (const key of ['liftMilliblocks', 'cooldownTicks']) requirePositiveInteger(levitation, key);
  const shield = asRecord(spells['shield']);
  requireNonNegativeInteger(shield, 'manaCost');
  for (const key of ['durationTicks', 'cooldownTicks']) requirePositiveInteger(shield, key);
  const areaSpells = asRecord(spells['area']);
  for (const id of AREA_SPELL_IDS) {
    const spell = asRecord(areaSpells[id]);
    for (const key of ['cooldownTicks', 'radiusPx', 'maxTargets']) requirePositiveInteger(spell, key);
    for (const key of ['manaCost', 'rangePx', 'baseDamage', 'bonusScaleBps', 'delayTicks', 'hopFalloffBps', 'burnDamage', 'burnPulses', 'stunTicks']) {
      requireNonNegativeInteger(spell, key);
    }
  }

  const equipmentBalance = asRecord(balance['equipment']);
  for (const definition of EQUIPMENT) {
    const tuning = asRecord(equipmentBalance[definition.id]);
    const bonuses = asRecord(tuning['bonuses']);
    for (const key of EQUIPMENT_BONUS_KEYS) {
      if (!Number.isSafeInteger(bonuses[key])) throw new SaveValidationError(`invalid equipment bonus ${definition.id}.${key}`);
    }
    if (EQUIPMENT_RECIPES.some(recipe => recipe.equipmentId === definition.id)) {
      const craftCost = asRecord(tuning['craftCost']);
      for (const resource of EQUIPMENT_CRAFT_RESOURCES) requireNonNegativeInteger(craftCost, resource);
    }
  }
  const glyphBalance = asRecord(balance['glyphs']);
  for (const id of GLYPH_IDS) {
    const tuning = asRecord(glyphBalance[id]);
    const cost = asRecord(tuning['cost']);
    for (const resource of Object.keys(GLYPHS[id].cost)) requireNonNegativeInteger(cost, resource);
    for (const [key, value] of Object.entries(tuning)) if (key !== 'cost' && !Number.isSafeInteger(value)) throw new SaveValidationError(`invalid glyph value ${id}.${key}`);
  }

  const modifierBalance = asRecord(balance['modifiers']);
  for (const id of CORE_MODIFIER_IDS) {
    const tuning = asRecord(modifierBalance[id]);
    for (const key of Object.keys(MODIFIER_NUMBERS[id])) requireNonNegativeInteger(tuning, key);
    for (const key of MODIFIER_POSITIVE_KEYS[id]) requirePositiveInteger(tuning, key);
  }
  for (const id of RUNE_IDS) for (const key of Object.keys(RUNE_NUMBERS[id])) requireNonNegativeInteger(asRecord(asRecord(balance['runes'])[id]), key);
  for (const id of MASTERWORK_IDS) requireNonNegativeInteger(asRecord(balance['masterworks']), id);
  for (const key of WAND_BALANCE_KEYS) requireNonNegativeInteger(asRecord(balance['wands']), key);
  for (const key of WAND_CHARGE_KEYS) requirePositiveInteger(asRecord(balance['wands']), key);
  for (const key of SPELL_LEVEL_BALANCE_KEYS) requireNonNegativeInteger(asRecord(balance['spellLevels']), key);

  const world = asRecord(balance['world']);
  for (const key of ['levelBandTiles', 'maxEnemyLevel']) requirePositiveInteger(world, key);
  for (const key of ['levelsPerAreaRing', 'creaturesPerArea']) requireNonNegativeInteger(world, key);

  for (const id of TOOL_DEFINITION_IDS) {
    const tool = asRecord(tools[id]);
    const craftCost = asRecord(tool['craftCost']);
    const damage = asRecord(tool['damageByTarget']);
    const wearMultiplier = asRecord(tool['wearMultiplierByTarget']);
    requirePositiveInteger(tool, 'maxDurability');
    requirePositiveInteger(tool, 'actionTicks');
    requirePositiveInteger(tool, 'rangePx');
    requireNonNegativeInteger(tool, 'wearPerHit');
    if (toolDefinition(id as ToolDefinitionId).kind === 'bow') requireNonNegativeInteger(tool, 'shotDamage');
    for (const resource of ['wood', 'stone', 'fiber', 'iron-ore', 'iron-ingot']) requireNonNegativeInteger(craftCost, resource);
    for (const target of STRIKE_TARGETS) {
      requireNonNegativeInteger(damage, target);
      requireNonNegativeInteger(wearMultiplier, target);
      if ((damage[target] as number) > 0 && (wearMultiplier[target] as number) <= 0) {
        throw new SaveValidationError(`eligible ${id} target ${target} needs a wear multiplier`);
      }
    }
  }
}

function requireNumber(obj: Record<string, unknown>, key: string): void {
  const v = obj[key];
  if (typeof v !== 'number' || Number.isNaN(v)) {
    throw new SaveValidationError(`expected numeric ${key}`);
  }
}

function requireString(obj: Record<string, unknown>, key: string): void {
  if (typeof obj[key] !== 'string') throw new SaveValidationError(`expected string ${key}`);
}

/** Both live chasers and saved residents use the existing RaiderState shape. */
function validateRaider(raider: unknown): void {
  if (!isRecord(raider) || typeof raider['id'] !== 'string' || !isRaiderKindId(raider['kindId'])) {
    throw new SaveValidationError('invalid raider');
  }
  // Carried positions, homes and waypoints can be outside the current area.
  for (const key of ['x', 'y', 'homeX', 'homeY']) {
    if ((key === 'homeX' || key === 'homeY') && raider[key] === undefined) continue;
    if (!Number.isSafeInteger(raider[key])) throw new SaveValidationError('invalid raider ' + key);
  }
  requirePositiveInteger(raider, 'hp'); requirePositiveInteger(raider, 'maxHp');
  requirePositiveInteger(raider, 'level');
  requireNonNegativeInteger(raider, 'nextAttackTick');
  if (raider['emergedAtTick'] !== undefined) requireNonNegativeInteger(raider, 'emergedAtTick');
  // Telegraphed-attack timers (simulation/enemyWindup); the strike mark is a
  // world pixel like the raider's own position.
  for (const key of ['windupStartTick', 'impactTick', 'openUntilTick', 'staggerUntilTick']) {
    if (raider[key] !== undefined) requireNonNegativeInteger(raider, key);
  }
  for (const key of ['strikeX', 'strikeY', 'chargeOriginX', 'chargeOriginY']) {
    if (raider[key] !== undefined && !Number.isSafeInteger(raider[key])) throw new SaveValidationError('invalid raider ' + key);
  }
  if ((raider['chargeOriginX'] !== undefined || raider['chargeOriginY'] !== undefined)
    && ['chargeOriginX', 'chargeOriginY', 'strikeX', 'strikeY', 'windupStartTick', 'impactTick'].some(key => raider[key] === undefined)) {
    throw new SaveValidationError('incomplete raider charge');
  }
  if (raider['siegeStrike'] !== undefined) {
    const strike = raider['siegeStrike'];
    if (!isRecord(strike) || typeof strike['target'] !== 'string') throw new SaveValidationError('invalid siege strike');
    requireNonNegativeInteger(strike,'tick');
  }
  if (raider['raidWaypoint'] !== undefined) {
    const waypoint = raider['raidWaypoint'];
    if (!isRecord(waypoint) || !Number.isSafeInteger(waypoint['x']) || !Number.isSafeInteger(waypoint['y'])) {
      throw new SaveValidationError('invalid raid waypoint');
    }
    requireNonNegativeInteger(waypoint, 'untilTick');
  }
  if ((raider['hp'] as number) > (raider['maxHp'] as number)) throw new SaveValidationError('raider hp exceeds maxHp');
  if (raider['targetBuildingId'] !== null && typeof raider['targetBuildingId'] !== 'string') {
    throw new SaveValidationError('invalid raider target');
  }
  for (const key of ['roaming', 'chasingPlayer']) {
    if (raider[key] !== undefined && typeof raider[key] !== 'boolean') throw new SaveValidationError('invalid raider ' + key);
  }
  if (raider['lieutenant'] !== undefined && raider['lieutenant'] !== true) throw new SaveValidationError('invalid raider lieutenant');
  if (raider['provokedUntilTick'] !== undefined) requireNonNegativeInteger(raider, 'provokedUntilTick');
  if (raider['siteId'] !== undefined && typeof raider['siteId'] !== 'string') {
    throw new SaveValidationError('invalid raider site');
  }
  // What pays a hunt reward has to be what it says it is, or a save could farm it.
  const encounter = raider['encounter'];
  if (encounter !== undefined && !(encounter === 'wave' ? raider['roaming'] !== true
    : encounter === 'regional' && raider['roaming'] === true && raider['siteId'] !== undefined && isHollowHuntKind(raider['kindId']))) {
    throw new SaveValidationError('invalid raider encounter');
  }
}

/** Raid-night cap, Spitter pair and the guard hand-over from older saves. */
function validateHollowHunts(raw: unknown): void {
  if (!isRecord(raw)) throw new SaveValidationError('missing hollowHunts');
  const paid = raw['raidPaid'];
  if (raw['raidCycle'] !== null) requireNonNegativeInteger(raw, 'raidCycle');
  if (!Array.isArray(paid) || paid.some((kind) => !isHollowHuntKind(kind)) || new Set(paid).size !== paid.length
    || (raw['raidCycle'] === null && paid.length > 0)) throw new SaveValidationError('invalid hollowHunts raid record');
  requireNonNegativeInteger(raw, 'spitters');
  if ((raw['spitters'] as number) >= SPITTERS_PER_ELARIUM) throw new SaveValidationError('invalid hollowHunts Spitter count');
  const legacy = raw['legacySites'];
  if (legacy === undefined) return;
  if (!isRecord(legacy)) throw new SaveValidationError('invalid hollowHunts sites');
  requireNonNegativeInteger(legacy, 'restockIndex');
  const siteIds = legacy['siteIds'];
  if (!Array.isArray(siteIds) || siteIds.some((id) => typeof id !== 'string') || new Set(siteIds).size !== siteIds.length) {
    throw new SaveValidationError('invalid hollowHunts sites');
  }
}

function requireNonNegativeInteger(obj: Record<string, unknown>, key: string): void {
  requireNumber(obj, key);
  const value = obj[key] as number;
  if (!Number.isInteger(value) || value < 0) {
    throw new SaveValidationError(`expected non-negative integer ${key}`);
  }
}

function requirePositiveInteger(obj: Record<string, unknown>, key: string): void {
  requireNonNegativeInteger(obj, key);
  if ((obj[key] as number) === 0) {
    throw new SaveValidationError(`expected positive integer ${key}`);
  }
}

function nonNegativeIntegerOr(value: unknown, fallback: unknown): number {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value;
  if (typeof fallback === 'number' && Number.isInteger(fallback) && fallback >= 0) return fallback;
  return 0;
}

function stringArrayOrEmpty(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && QUEST_IDS.has(item)) : [];
}

/**
 * The scheduled arcane strikes, if a save was written mid-storm.
 *
 * Every field is checked because a strike is the rare piece of state that both
 * damages the player and pays them: a corrupt one could bill 35 HP for a ring
 * that was never drawn, or mint ore at a coordinate no renderer can reach.
 */
function validateArcaneStorm(state: Record<string, unknown>, entityIds: Set<string>): void {
  const storm = state['arcaneStorm'];
  if (!isRecord(storm)) throw new SaveValidationError('missing arcaneStorm');
  if (storm['cycleIndex'] !== null) requireNonNegativeInteger(storm, 'cycleIndex');
  requireNonNegativeInteger(storm, 'nextStrikeIndex');
  const strikes = storm['strikes'];
  if (!Array.isArray(strikes)) throw new SaveValidationError('invalid arcane strikes');

  const areaKeys = new Set<string>(Object.keys(asRecord(state['visitedAreas'])));
  const currentArea = asRecord(state['currentArea']);
  if (typeof currentArea['key'] === 'string') areaKeys.add(currentArea['key']);

  for (const entry of strikes) {
    if (!isRecord(entry) || typeof entry['id'] !== 'string' || !entityIds.add(entry['id'])) {
      throw new SaveValidationError('invalid arcane strike id');
    }
    if (storm['cycleIndex'] === null) throw new SaveValidationError('arcane strike outside a storm');
    if (entry['cycleIndex'] !== storm['cycleIndex']) {
      throw new SaveValidationError('arcane strike belongs to another cycle');
    }
    requireNonNegativeInteger(entry, 'strikeIndex');
    if ((entry['strikeIndex'] as number) >= (storm['nextStrikeIndex'] as number)) {
      throw new SaveValidationError('arcane strike was never scheduled');
    }
    if (typeof entry['areaKey'] !== 'string' || !areaKeys.has(entry['areaKey'])) {
      throw new SaveValidationError('invalid arcane strike area');
    }
    // Whole pixels, for the same reason raiders are: a fractional coordinate
    // makes canonicalizeGameState throw on the very next save.
    requireNonNegativeInteger(entry, 'x'); requireNonNegativeInteger(entry, 'y');
    requireNonNegativeInteger(entry, 'telegraphAtTick');
    requireNonNegativeInteger(entry, 'impactAtTick');
    requireNonNegativeInteger(entry, 'rewardIronOre');
    if ((entry['telegraphAtTick'] as number) > (entry['impactAtTick'] as number)) {
      throw new SaveValidationError('arcane strike lands before it is telegraphed');
    }
    if (entry['resolvedAtTick'] !== null) {
      requireNonNegativeInteger(entry, 'resolvedAtTick');
      if ((entry['resolvedAtTick'] as number) < (entry['impactAtTick'] as number)) {
        throw new SaveValidationError('arcane strike resolved before it landed');
      }
    }
  }
}

/**
 * The bag left where the player fell. Null is the normal case — most saves are
 * written by someone who has not died recently.
 *
 * An empty cache is rejected rather than tolerated: it would light a beacon
 * over nothing and hand the player a countdown to an empty patch of ground.
 */
/**
 * Site records are sparse and keyed by a derived site id, so an unknown key is
 * not corrupt — it is a site from an area the player walked through. What must
 * hold is that every number is a whole non-negative integer, because a
 * fraction would fail the determinism canonicaliser on the next save.
 */
function validateSiteState(state: Record<string, unknown>): void {
  const progress = state['siteProgress'];
  if (!isRecord(progress)) throw new SaveValidationError('missing siteProgress');
  for (const record of Object.values(progress)) {
    if (!isRecord(record)) throw new SaveValidationError('invalid siteProgress');
    requireNonNegativeInteger(record, 'restockIndex');
    requireNonNegativeInteger(record, 'guardsDefeated');
    const searched = record['searched'];
    if (!Array.isArray(searched) || searched.some((index) => !Number.isSafeInteger(index) || index < 0)
      || new Set(searched).size !== searched.length) {
      throw new SaveValidationError('invalid siteProgress searched');
    }
    const regional = record['regionalDefeated'];
    if (regional !== undefined && (regional !== true || record['guardsDefeated'] === 0)) {
      throw new SaveValidationError('invalid siteProgress regional guard');
    }
  }
  const heat = state['regionHeat'];
  if (!isRecord(heat)) throw new SaveValidationError('missing regionHeat');
  for (const record of Object.values(heat)) {
    if (!isRecord(record)) throw new SaveValidationError('invalid regionHeat');
    requireNonNegativeInteger(record, 'heat');
    requireNonNegativeInteger(record, 'atTick');
    if ((record['heat'] as number) > 100) throw new SaveValidationError('invalid regionHeat');
  }
  const recall = state['activeRecall'];
  if (recall !== null) {
    if (!isRecord(recall) || typeof recall['areaKey'] !== 'string') throw new SaveValidationError('invalid activeRecall');
    for (const key of ['x', 'y', 'completesAtTick']) requireNonNegativeInteger(recall, key);
  }
  const search = state['activeSearch'];
  if (search === null) return;
  if (!isRecord(search) || typeof search['siteId'] !== 'string') throw new SaveValidationError('invalid activeSearch');
  for (const key of ['containerIndex', 'startX', 'startY', 'hpAtStart', 'completesAtTick']) {
    requireNonNegativeInteger(search, key);
  }
}

/** Repeatable supply runs: carts recovered, the posted route and the run under way. */
function validateSupplyRuns(raw: unknown): void {
  if (!isRecord(raw)) throw new SaveValidationError('missing supplyRuns');
  for (const key of ['completed', 'route', 'readyAtTick']) requireNonNegativeInteger(raw, key);
  if (raw['lastAreaKey'] !== null && typeof raw['lastAreaKey'] !== 'string') throw new SaveValidationError('invalid supplyRuns lastAreaKey');
  const active = raw['active'];
  if (active === null) return;
  if (!isRecord(active) || typeof active['id'] !== 'string' || !isSupplyRunCart(active['id'])
    || !SUPPLY_BANDS.some(band => band.id === active['band'])
    || typeof active['areaKey'] !== 'string' || !/^-?\d+,-?\d+$/.test(active['areaKey'])) throw new SaveValidationError('invalid supplyRuns active');
  for (const key of ['tileX', 'tileY']) requireNonNegativeInteger(active, key);
}

/** Board commissions (Phase 3): standing, the rotation and accepted commissions. */
function validateCommissions(raw: unknown): void {
  if (!isRecord(raw)) throw new SaveValidationError('missing commissions');
  for (const key of ['standing', 'rotationIndex', 'completed']) requireNonNegativeInteger(raw, key);
  const resolved = raw['resolvedOfferKeys'];
  if (!Array.isArray(resolved) || resolved.some((key) => typeof key !== 'string') || new Set(resolved).size !== resolved.length) {
    throw new SaveValidationError('invalid commissions resolvedOfferKeys');
  }
  const active = raw['active'];
  if (!Array.isArray(active)) throw new SaveValidationError('invalid commissions active');
  const keys = new Set<string>();
  for (const commission of active) {
    if (!isRecord(commission) || typeof commission['key'] !== 'string' || keys.has(commission['key'])
      || !['recover', 'cull', 'deliver', 'survey'].includes(commission['type'] as string)
      || typeof commission['areaKey'] !== 'string'
      || (commission['siteId'] !== null && typeof commission['siteId'] !== 'string')) {
      throw new SaveValidationError('invalid commission');
    }
    keys.add(commission['key']);
    for (const field of ['resource', 'rewardResource']) {
      const value = commission[field];
      if (value !== null && !(BAG_ITEM_IDS as readonly unknown[]).includes(value)) throw new SaveValidationError(`invalid commission ${field}`);
    }
    for (const field of ['target', 'progress', 'rewardCoins', 'rewardStanding', 'rewardAmount']) requireNonNegativeInteger(commission, field);
    if ((commission['progress'] as number) > (commission['target'] as number)) throw new SaveValidationError('invalid commission progress');
  }
}

/** The civic rebuild's ledger (shared-elaris-plan.md). */
function validateCivic(raw: unknown): void {
  if (!isRecord(raw)) throw new SaveValidationError('missing civic');
  for (const key of ['day', 'laysToday', 'raiderKills']) requireNonNegativeInteger(raw, key);
  if ((raw['raiderKills'] as number) >= CORNERSTONE_RAIDER_KILLS) throw new SaveValidationError('invalid civic raiderKills');
  const lays = raw['lays'], yourLays = raw['yourLays'], filledOnDay = raw['filledOnDay'];
  if (!isRecord(lays) || !isRecord(yourLays) || !isRecord(filledOnDay)) throw new SaveValidationError('invalid civic records');
  for (const building of CIVIC_BUILDINGS) {
    requireNonNegativeInteger(lays, building.id);
    requireNonNegativeInteger(yourLays, building.id);
    if ((lays[building.id] as number) > civicBuildingTotalLays(building) || (yourLays[building.id] as number) > (lays[building.id] as number))
      throw new SaveValidationError('invalid civic lays');
    const filled = filledOnDay[building.id];
    if (filled !== null && (!Number.isInteger(filled) || (filled as number) < 0)) throw new SaveValidationError('invalid civic filledOnDay');
  }
  for (const record of [lays, yourLays, filledOnDay]) {
    if (Object.keys(record).some((id) => !(CIVIC_BUILDING_IDS as readonly string[]).includes(id))) throw new SaveValidationError('unknown civic building');
  }
  // The charter vote: pledges up to the target, and the fill order lists
  // exactly the filled charters, once each.
  const pledges = raw['charterPledges'], order = raw['charterOrder'];
  if (!isRecord(pledges) || !Array.isArray(order)) throw new SaveValidationError('invalid civic charter');
  if (Object.keys(pledges).some((id) => !(CHARTER_DISTRICT_IDS as readonly string[]).includes(id))) throw new SaveValidationError('unknown charter district');
  if (new Set(order).size !== order.length || order.some((id) => !(CHARTER_DISTRICT_IDS as readonly string[]).includes(id as string)))
    throw new SaveValidationError('invalid charter order');
  for (const id of CHARTER_DISTRICT_IDS) {
    requireNonNegativeInteger(pledges, id);
    const filled = (pledges[id] as number) >= CHARTER_PLEDGE_TARGET;
    if ((pledges[id] as number) > CHARTER_PLEDGE_TARGET || filled !== order.includes(id)) throw new SaveValidationError('invalid charter pledges');
  }
}

/** Potion cooldown and Kael's records (shared-elaris-plan.md, Phase 3). */
function validateTownServices(raw: unknown): void {
  if (!isRecord(raw)) throw new SaveValidationError('missing townServices');
  for (const key of ['potionReadyTick', 'unlearned', 'raidersDefeated', 'trialsWon']) requireNonNegativeInteger(raw, key);
  // District services (SP6). Optional so a local save from before SP6 still loads.
  for (const key of ['beaconBlessings', 'saddlebagRanks']) if (raw[key] !== undefined) requireNonNegativeInteger(raw, key);
  const day = raw['trialCornerstoneDay'];
  if (day !== null && (!Number.isInteger(day) || (day as number) < 0)) throw new SaveValidationError('invalid trialCornerstoneDay');
  const trial = raw['trial'];
  if (trial !== null) {
    if (!isRecord(trial) || !KAEL_TRIALS.some(definition => definition.tier === trial['tier'])) throw new SaveValidationError('invalid Kael trial');
    requireNonNegativeInteger(trial, 'baseline'); requireNonNegativeInteger(trial, 'deadlineDay');
    if ((trial['baseline'] as number) > (raw['raidersDefeated'] as number)) throw new SaveValidationError('invalid Kael trial baseline');
  }
}

/** Fishing Phase 1: the cast counter, the active cast and the journal. */
const QUEST_CHALLENGE_FAILURES = new Set(['time', 'left-area', 'defeated', 'collapsed', 'left-ring', 'wrong-means']);

function validateRuinsArrival(raw: unknown): void {
  const arrival = asRecord(raw);
  const step = arrival['step'];
  if (!Number.isInteger(step) || (step as number) < 0 || (step as number) > RUINS_ARRIVAL_DONE) throw new SaveValidationError('invalid ruinsArrival step');
}

function validateKeeper(raw: unknown): void {
  const step = asRecord(raw)['step'];
  if (!Number.isInteger(step) || (step as number) < 0 || (step as number) > KEEPER_DONE) throw new SaveValidationError('invalid keeper step');
}

function validateQuestChallenges(raw: unknown): void {
  const challenges = asRecord(raw);
  const known = new Set(QUEST_CHALLENGE_IDS);
  const won = challenges['won'];
  if (!Array.isArray(won) || won.some((id) => !known.has(String(id))) || new Set(won).size !== won.length) {
    throw new SaveValidationError('invalid questChallenges won');
  }
  const active = challenges['active'];
  if (active !== null) {
    if (!isRecord(active) || !known.has(String(active['id'])) || typeof active['areaKey'] !== 'string'
      || !Array.isArray(active['raiderIds']) || active['raiderIds'].some((id) => typeof id !== 'string')) {
      throw new SaveValidationError('invalid questChallenges active');
    }
    for (const key of ['startTick', 'endTick', 'gatheredAtStart']) requireNonNegativeInteger(active, key);
    const kills = active['kills'];
    if (kills !== undefined && (!Array.isArray(kills) || kills.some((source) => typeof source !== 'string'))) {
      throw new SaveValidationError('invalid questChallenges kills');
    }
    if ((active['endTick'] as number) < (active['startTick'] as number)) throw new SaveValidationError('invalid questChallenges timer');
  }
  const result = challenges['lastResult'];
  if (result !== null) {
    if (!isRecord(result) || !known.has(String(result['id'])) || !['won', 'failed'].includes(String(result['outcome']))
      || typeof result['seen'] !== 'boolean'
      || (result['outcome'] === 'failed' ? !QUEST_CHALLENGE_FAILURES.has(String(result['failure'])) : result['failure'] !== null)) {
      throw new SaveValidationError('invalid questChallenges lastResult');
    }
  }
}

function validateFishing(raw: unknown): void {
  const fishing = asRecord(raw);
  requireNonNegativeInteger(fishing, 'castIndex');
  const journal = asRecord(fishing['journal']);
  for (const [id, entry] of Object.entries(journal)) {
    if (!(FISH_IDS as readonly string[]).includes(id)) throw new SaveValidationError('invalid fishing journal species');
    requireNonNegativeInteger(asRecord(entry), 'caught');
    requireNonNegativeInteger(asRecord(entry), 'bestMm');
  }
  const session = fishing['session'];
  if (session === null) return;
  if (!isRecord(session) || !['waiting', 'bite', 'fight'].includes(String(session['stage']))
    || !(FISH_IDS as readonly string[]).includes(String(session['fishId'])) || typeof session['reeling'] !== 'boolean'
    || typeof session['areaKey'] !== 'string') {
    throw new SaveValidationError('invalid fishing session');
  }
  for (const key of ['startX', 'startY', 'hpAtStart', 'bobberX', 'bobberY', 'sizeMm', 'biteAtTick', 'hookUntilTick',
    'tensionBps', 'progressBps', 'slackTicks', 'fightTicks']) requireNonNegativeInteger(session, key);
  const fish = FISH_DEFINITIONS[session['fishId'] as keyof typeof FISH_DEFINITIONS];
  if ((session['sizeMm'] as number) > fish.maxMm * 2) throw new SaveValidationError('invalid fishing size');
}

function validateDeathCache(cache: unknown): void {
  if (cache === null || cache === undefined) return;
  if (!isRecord(cache) || typeof cache['id'] !== 'string') {
    throw new SaveValidationError('invalid deathCache id');
  }
  requireString(cache, 'areaKey');
  requireString(cache, 'areaName');
  requireNumber(cache, 'areaX');
  requireNumber(cache, 'areaY');
  requireNumber(cache, 'x');
  requireNumber(cache, 'y');
  requireNonNegativeInteger(cache, 'createdAtTick');
  requireNonNegativeInteger(cache, 'expiresAtTick');
  if ((cache['expiresAtTick'] as number) <= (cache['createdAtTick'] as number)) {
    throw new SaveValidationError('invalid deathCache lifetime');
  }

  const resources = cache['resources'];
  if (!isRecord(resources)) throw new SaveValidationError('invalid deathCache resources');
  for (const [resource, amount] of Object.entries(resources)) {
    if (!BAG_ITEM_ID_SET.has(resource)) throw new SaveValidationError('invalid deathCache resource');
    if (!Number.isInteger(amount) || (amount as number) <= 0) {
      throw new SaveValidationError('invalid deathCache amount');
    }
  }

  const tools = cache['tools'];
  if (!Array.isArray(tools)) throw new SaveValidationError('invalid deathCache tools');
  const toolIds = new Set<string>();
  for (const tool of tools) {
    if (!isRecord(tool) || typeof tool['instanceId'] !== 'string' || !toolIds.add(tool['instanceId'])
      || typeof tool['definitionId'] !== 'string' || !TOOL_DEFINITION_IDS.has(tool['definitionId'])) {
      throw new SaveValidationError('invalid deathCache tool identity');
    }
    requireNonNegativeInteger(tool, 'durability');
    requireNonNegativeInteger(tool, 'maxDurability');
    requireNonNegativeInteger(tool, 'powerRank');
    requireNonNegativeInteger(tool, 'speedRank');
    requireNonNegativeInteger(tool, 'durabilityRank');
    if ((tool['durability'] as number) > (tool['maxDurability'] as number)) {
      throw new SaveValidationError('deathCache tool durability exceeds maxDurability');
    }
  }

  if (tools.length === 0 && (!Array.isArray(cache['equipment']) || cache['equipment'].length === 0) && Object.keys(resources).length === 0) {
    throw new SaveValidationError('empty deathCache');
  }
}

/** Containers persist only identity, position, and whether they were opened. */
function validateBossSlam(slam: unknown): void {
  if (slam === undefined) return;
  if (!isRecord(slam)) throw new SaveValidationError('invalid boss slam');
  for (const field of ['x', 'y', 'impactTick']) requireNonNegativeInteger(slam, field);
  if (slam['core'] !== undefined && slam['core'] !== true) throw new SaveValidationError('invalid boss warning phase');
}

function validateWorldContainer(container: unknown): void {
  if (!isRecord(container) || typeof container['id'] !== 'string') {
    throw new SaveValidationError('invalid container id');
  }
  if (typeof container['kind'] !== 'string' || !WORLD_CONTAINER_KINDS.has(container['kind'])) {
    throw new SaveValidationError('invalid container kind');
  }
  requireNumber(container, 'x');
  requireNumber(container, 'y');
  if (typeof container['opened'] !== 'boolean') throw new SaveValidationError('invalid container opened');
}

function validateOpeningChapter(state: Record<string, unknown>): void {
  const chapter = state['onboarding'];
  if (!isRecord(chapter) || chapter['version'] !== OPENING_CHAPTER_VERSION
    || !['active', 'complete', 'legacy'].includes(String(chapter['status']))) throw new SaveValidationError('invalid opening chapter');
  const tutorial = chapter['tutorial'];
  if (tutorial !== null && (!isRecord(tutorial) || !Number.isSafeInteger(tutorial['beat'])
    || (tutorial['beat'] as number) < 0 || (tutorial['beat'] as number) > TUTORIAL_BEAT_COUNT
    || !['active', 'done', 'skipped'].includes(String(tutorial['status']))
    || tutorial['status'] === 'done' && tutorial['beat'] !== TUTORIAL_BEAT_COUNT
    || tutorial['status'] === 'active' && tutorial['beat'] === TUTORIAL_BEAT_COUNT
    || 'replay' in tutorial && (tutorial['replay'] !== true || tutorial['status'] !== 'active'))) throw new SaveValidationError('invalid tutorial');
  const milestones = chapter['completedMilestoneIds'];
  const rewards = chapter['issuedRewardIds'];
  if (!Array.isArray(milestones) || new Set(milestones).size !== milestones.length
    || milestones.some((id) => !OPENING_MILESTONES.some((milestone) => milestone.id === id))) throw new SaveValidationError('invalid opening milestones');
  if (!Array.isArray(rewards) || new Set(rewards).size !== rewards.length
    || rewards.some((id) => !['starter-partner', 'shelter-recipes', 'shelter-supplies', 'shelter-grove', 'paddock-recipes', 'paddock-supplies'].includes(id))) throw new SaveValidationError('invalid opening rewards');
  const garden = chapter['garden'];
  if (chapter['status'] === 'legacy') {
    if (garden !== null) throw new SaveValidationError('legacy garden lesson must be inactive');
  } else {
    if (!isRecord(garden)) throw new SaveValidationError('invalid opening garden');
    requireNonNegativeInteger(garden, 'harvestedFiber');
    if ((garden['harvestedFiber'] as number) > 5 || typeof garden['recapAcknowledged'] !== 'boolean'
      || garden['bedId'] !== null && (typeof garden['bedId'] !== 'string' || !garden['bedId'])
      || garden['nextGoal'] !== null && !OPENING_NEXT_GOALS.some((goal) => goal === garden['nextGoal'])) throw new SaveValidationError('invalid garden progress');
    const plan = garden['plan'];
    if (plan !== null && (!isRecord(plan) || plan['areaKey'] !== '0,0' || !Number.isSafeInteger(plan['tileX']) || !Number.isSafeInteger(plan['tileY'])
      || (plan['tileX'] as number) < 0 || (plan['tileX'] as number) + 2 > WORLD_TILES || (plan['tileY'] as number) < 0 || (plan['tileY'] as number) >= WORLD_TILES)) throw new SaveValidationError('invalid garden footprint');
    if ((plan !== null || garden['bedId'] !== null || (garden['harvestedFiber'] as number) > 0) && !milestones.includes('register-discovery')
      || milestones.includes('register-discovery') && (!milestones.includes('collect-discovery') || !Array.isArray(state['unlockedItemIds']) || !state['unlockedItemIds'].includes('garden-bed'))
      || milestones.includes('build-garden') && (!milestones.includes('register-discovery') || garden['bedId'] === null)
      || (garden['harvestedFiber'] as number) > 0 && (!milestones.includes('build-garden') || garden['bedId'] === null)
      || milestones.includes('harvest-garden') && (!milestones.includes('build-garden') || (garden['harvestedFiber'] as number) < 5)
      || (garden['recapAcknowledged'] || garden['nextGoal'] !== null) && (chapter['status'] !== 'complete' || !milestones.includes('harvest-garden'))
      || garden['nextGoal'] !== null && !garden['recapAcknowledged']) throw new SaveValidationError('inconsistent garden lesson');
  }
  const run = chapter['supplyRun'];
  if (chapter['status'] === 'legacy') {
    if (run !== null) throw new SaveValidationError('legacy supply run must be inactive');
  } else {
    if (!isRecord(run)) throw new SaveValidationError('invalid opening supply run');
    for (const key of ['discovered', 'suppliesRecovered', 'sideCacheOpened', 'blueprintClaimed']) if (typeof run[key] !== 'boolean') throw new SaveValidationError('invalid supply run flag');
    for (const key of ['blueprintInstanceId', 'blueprintDropId']) if (run[key] !== null && (typeof run[key] !== 'string' || !run[key])) throw new SaveValidationError('invalid discovery identity');
    const site = run['site'];
    if (site !== null && (!isRecord(site) || site['areaKey'] !== '0,0' || !Number.isSafeInteger(site['tileX']) || !Number.isSafeInteger(site['tileY'])
      || (site['tileX'] as number) < 5 || (site['tileX'] as number) >= WORLD_TILES || (site['tileY'] as number) < 0 || (site['tileY'] as number) >= WORLD_TILES)) throw new SaveValidationError('invalid supply cart site');
    if ((site !== null || run['discovered'] || run['suppliesRecovered'] || run['sideCacheOpened']) && !milestones.includes('return-to-follow')
      || (run['suppliesRecovered'] || run['sideCacheOpened']) && site === null
      || run['blueprintClaimed'] && !run['suppliesRecovered']
      || (run['blueprintInstanceId'] !== null || run['blueprintDropId'] !== null) && !run['blueprintClaimed']
      || milestones.includes('recover-supplies') && !run['suppliesRecovered']
      || milestones.includes('collect-discovery') && (!run['blueprintClaimed'] || !milestones.includes('recover-supplies'))) throw new SaveValidationError('inconsistent supply run progress');
  }
  const production = chapter['production'];
  if (chapter['status'] === 'legacy') {
    if (production !== null) throw new SaveValidationError('legacy production lesson must be inactive');
  } else {
    if (!isRecord(production)) throw new SaveValidationError('invalid opening production');
    for (const key of ['producedFiber', 'collectedFiber']) {
      requireNonNegativeInteger(production, key);
      if ((production[key] as number) > 2) throw new SaveValidationError('invalid opening production credit');
    }
    if ((production['collectedFiber'] as number) > (production['producedFiber'] as number)) throw new SaveValidationError('unearned production collection');
    if (production['sourceHousingId'] !== null && (typeof production['sourceHousingId'] !== 'string' || !production['sourceHousingId'])) throw new SaveValidationError('invalid production source');
    if (production['sourceAreaKey'] !== null && (typeof production['sourceAreaKey'] !== 'string' || !/^-?[0-3],-?[0-3]$/.test(production['sourceAreaKey']))) throw new SaveValidationError('invalid production area');
    if ((production['sourceAreaKey'] === null) !== (production['sourceHousingId'] === null)
      || production['producedFiber'] !== 0 && production['sourceHousingId'] === null) throw new SaveValidationError('missing production attribution');
    const plan = production['plan'];
    if (plan !== null && (!isRecord(plan) || typeof plan['areaKey'] !== 'string' || !/^-?[0-3],-?[0-3]$/.test(plan['areaKey'])
      || !Number.isSafeInteger(plan['tileX']) || !Number.isSafeInteger(plan['tileY']) || (plan['tileX'] as number) < 0 || (plan['tileY'] as number) < 0
      || (plan['tileX'] as number) + 4 > WORLD_TILES || (plan['tileY'] as number) + 2 > WORLD_TILES)) throw new SaveValidationError('invalid paddock footprint');
    if ((rewards.includes('paddock-recipes') || rewards.includes('paddock-supplies') || plan !== null) && !milestones.includes('weather-fog')) throw new SaveValidationError('unearned paddock supplies');
    if (milestones.includes('collect-production') && (production['collectedFiber'] !== 2 || !milestones.includes('build-paddock'))
      || milestones.includes('build-paddock') && !milestones.includes('weather-fog')
      || milestones.includes('return-to-follow') && !milestones.includes('collect-production')) throw new SaveValidationError('invalid production milestones');
  }
  const threat = chapter['firstThreat'];
  if (chapter['status'] === 'legacy') {
    if (threat !== null) throw new SaveValidationError('legacy opening threat must be inactive');
  } else {
    if (!isRecord(threat) || !['guided', 'ordinary'].includes(String(threat['mode'])) || typeof threat['aftermathAcknowledged'] !== 'boolean') throw new SaveValidationError('invalid opening threat');
    for (const key of ['preparationStartedAtTick', 'fogStartsAtTick', 'fogEndsAtTick', 'releasedAtTick', 'observedCycleIndex', 'lastObservedTick']) {
      if (threat[key] !== null) requireNonNegativeInteger(threat, key);
    }
    requireNonNegativeInteger(threat, 'shelteredTicks');
    if ((threat['shelteredTicks'] as number) > 60) throw new SaveValidationError('invalid opening fog observation');
    const prep = threat['preparationStartedAtTick']; const start = threat['fogStartsAtTick']; const end = threat['fogEndsAtTick'];
    if ((prep === null) !== (start === null) || (prep === null) !== (end === null)
      || prep !== null && ((prep as number) > (state['tick'] as number) || (prep as number) >= (start as number) || (start as number) >= (end as number))
      || threat['mode'] === 'ordinary' && (prep !== null || threat['releasedAtTick'] !== null)
      || prep !== null && !milestones.includes('build-shelter')) throw new SaveValidationError('invalid opening fog schedule');
    for (const key of ['releasedAtTick', 'lastObservedTick']) if (threat[key] !== null && (threat[key] as number) > (state['tick'] as number)) throw new SaveValidationError('opening fog observation is in the future');
  }
  for (const key of ['shelterPlan', 'shelterHome']) {
    const site = chapter[key];
    if (site === null) continue;
    if (!isRecord(site) || typeof site['areaKey'] !== 'string' || !/^-?[0-3],-?[0-3]$/.test(site['areaKey'])
      || !Number.isSafeInteger(site['tileX']) || !Number.isSafeInteger(site['tileY'])
      || (site['tileX'] as number) < 0 || (site['tileY'] as number) < 0
      || (site['tileX'] as number) >= WORLD_TILES || (site['tileY'] as number) >= WORLD_TILES) throw new SaveValidationError('invalid opening shelter site');
    if (key === 'shelterPlan' && ((site['tileX'] as number) + 4 > WORLD_TILES || (site['tileY'] as number) + 2 > WORLD_TILES)) throw new SaveValidationError('opening shelter footprint is outside the map');
  }
  if (chapter['companionId'] !== null && (typeof chapter['companionId'] !== 'string' || !chapter['companionId'])) throw new SaveValidationError('invalid opening companion');
  if (chapter['status'] === 'legacy') {
    if (chapter['starterWildCreatureId'] !== null || chapter['companionId'] !== null
      || chapter['shelterPlan'] !== null || chapter['shelterHome'] !== null || milestones.length || rewards.length) throw new SaveValidationError('legacy opening must be inactive');
    return;
  }
  if (chapter['starterWildCreatureId'] !== starterTuftleId(state['seed'] as number)) throw new SaveValidationError('invalid opening creature identity');
  if (chapter['status'] === 'complete') {
    if (!OPENING_MILESTONES.every((milestone) => milestones.includes(milestone.id)) || !rewards.includes('starter-partner') || !rewards.includes('shelter-recipes')
      || chapter['companionId'] === null || chapter['shelterHome'] === null) throw new SaveValidationError('incomplete opening partnership');
    return;
  }
  if (milestones.includes('befriend-tuftle')) {
    if (!milestones.includes('meet-tuftle') || chapter['companionId'] === null || !rewards.includes('starter-partner')
      || rewards.includes('shelter-recipes') !== milestones.includes('gather-together')
      || milestones.includes('build-shelter') !== (chapter['shelterHome'] !== null)
      || (!milestones.includes('gather-together') && (chapter['shelterPlan'] !== null || rewards.includes('shelter-supplies') || rewards.includes('shelter-grove')))) throw new SaveValidationError('invalid gathering partnership');
    return;
  }
  if (chapter['companionId'] !== null || rewards.length) throw new SaveValidationError('unearned opening partnership');
}

function validateQuestIds(state: Record<string, unknown>, key: string): void {
  const value = state[key];
  if (!Array.isArray(value) || value.some((id) => typeof id !== 'string' || !QUEST_IDS.has(id)) || new Set(value).size !== value.length) {
    throw new SaveValidationError(`invalid ${key}`);
  }
}

function validateNpcConsequences(value: unknown): void {
  if (!isRecord(value) || !isRecord(value['lives']) || !isRecord(value['deaths']) || !Array.isArray(value['seenGhosts'])) throw new SaveValidationError('invalid NPC consequences');
  const lives = value['lives'], deaths = value['deaths'];
  for (const [id, life] of Object.entries(lives)) {
    if (!isNpcId(id) || !isRecord(life) || typeof life['hostile'] !== 'boolean') throw new SaveValidationError('invalid NPC life');
    requireNonNegativeInteger(life, 'hp'); requireNonNegativeInteger(life, 'nextAttackTick');
    if ((life['hp'] as number) > NPC_VITALS[id].hp || ((life['hp'] === 0) !== !!deaths[id])) throw new SaveValidationError('invalid NPC health');
  }
  const orders = new Set<number>();
  for (const [id, death] of Object.entries(deaths)) {
    if (!isNpcId(id) || !isRecord(death) || !isRecord(lives[id]) || lives[id]['hp'] !== 0 || lives[id]['hostile'] !== true) throw new SaveValidationError('invalid NPC death');
    for (const key of ['tick', 'x', 'y', 'order']) requireNonNegativeInteger(death, key);
    if (typeof death['areaKey'] !== 'string' || !/^-?\d+,-?\d+$/.test(death['areaKey']) || typeof death['weapon'] !== 'string'
      || !['hands', 'arrow', 'lightning', 'fireball', ...TOOL_DEFINITION_IDS].includes(death['weapon']) || typeof death['afterFall'] !== 'boolean'
      || (death['order'] as number) < 1 || (death['order'] as number) > Object.keys(deaths).length || orders.has(death['order'] as number)) throw new SaveValidationError('invalid NPC death record');
    orders.add(death['order'] as number);
  }
  const seen = value['seenGhosts'];
  if (seen.some(id => typeof id !== 'string' || !isNpcId(id) || !deaths[id]) || new Set(seen).size !== seen.length) throw new SaveValidationError('invalid seen ghosts');
}

function validateNpcMemory(value: unknown): void {
  if (!isRecord(value)) throw new SaveValidationError('invalid npcMemory');
  const visits = value['visits'];
  if (!isRecord(visits)) throw new SaveValidationError('invalid NPC visits');
  for (const npcId of Object.keys(visits)) {
    if (!isNpcId(npcId)) throw new SaveValidationError('invalid NPC visit id');
    requireNonNegativeInteger(visits, npcId);
  }
  const seenMomentIds = value['seenMomentIds'];
  if (!Array.isArray(seenMomentIds)
    || seenMomentIds.some((id) => typeof id !== 'string' || id.length === 0 || id.length > 96)
    || new Set(seenMomentIds).size !== seenMomentIds.length) {
    throw new SaveValidationError('invalid NPC seen moments');
  }
}

function validateQuestProgress(value: unknown): void {
  const progress = asRecord(value);
  const crafted = validateCounterRecord(progress['crafted'], 'quest crafted');
  const validCrafts = new Set([...TOOL_DEFINITION_IDS, 'taming-snare', 'arrows', 'iron-ingot', 'bow', 'cloth-mask']);
  if (Object.keys(crafted).some((key) => !validCrafts.has(key))) throw new SaveValidationError('invalid quest crafted id');
  const placed = validateCounterRecord(progress['buildingsPlaced'], 'quest buildingsPlaced');
  const removed = validateCounterRecord(progress['buildingsRemoved'], 'quest buildingsRemoved');
  if ([...Object.keys(placed), ...Object.keys(removed)].some((key) => !BUILDING_DEFINITION_IDS.has(key))) {
    throw new SaveValidationError('invalid quest building id');
  }
  requireNonNegativeInteger(progress, 'renovationWoodPlaced');
  validateSpeciesCounter(progress['creatureEncounters'], 'creatureEncounters');
  validateSpeciesCounter(progress['creatureDefeats'], 'creatureDefeats');
  validateSpeciesCounter(progress['companionWins'], 'companionWins');
  const abilities = validateCounterRecord(progress['abilityUses'], 'abilityUses');
  if (Object.keys(abilities).some((key) => !isCompanionAbilityId(key))) throw new SaveValidationError('invalid quest ability id');
  const gathered = asRecord(progress['gatheredWithFollower']);
  const areaWithFollower = asRecord(progress['areaKeysVisitedWithFollower']);
  const farmOrders = asRecord(progress['farmOrders']);
  for (const definition of CREATURE_DEFINITIONS) {
    const speciesId = definition.speciesId;
    validateResourceCounter(gathered[speciesId], `gatheredWithFollower.${speciesId}`);
    const areaKeys = areaWithFollower[speciesId];
    if (!Array.isArray(areaKeys) || areaKeys.some((key) => typeof key !== 'string') || new Set(areaKeys).size !== areaKeys.length) {
      throw new SaveValidationError('invalid follower area keys');
    }
    requireNonNegativeInteger(farmOrders, speciesId);
  }
  const areaKeys = progress['areaKeysVisited'];
  if (!Array.isArray(areaKeys) || areaKeys.some((key) => typeof key !== 'string') || new Set(areaKeys).size !== areaKeys.length) {
    throw new SaveValidationError('invalid quest area keys');
  }
  const themes = progress['areaThemesVisited'];
  const validThemes = new Set(['elaris', 'forest', 'mountain', 'meadow', 'thicket', 'marsh']);
  if (!Array.isArray(themes) || themes.some((theme) => typeof theme !== 'string' || !validThemes.has(theme)) || new Set(themes).size !== themes.length) {
    throw new SaveValidationError('invalid quest area themes');
  }
  validateResourceCounter(progress['resourcesSold'], 'quest resourcesSold');
  requireNonNegativeInteger(progress, 'gardenFiberHarvested');
  requireNonNegativeInteger(progress, 'woodlotWoodHarvested');
  requireNonNegativeInteger(progress, 'storageDeposits');
  requireNonNegativeInteger(progress, 'furnaceQueuePeak');
  if ((progress['furnaceQueuePeak'] as number) > Math.max(...FURNACE_QUEUE_BY_LEVEL)) throw new SaveValidationError('invalid quest Furnace peak');
  const upgrades = validateCounterRecord(progress['upgradesPurchased'], 'upgradesPurchased');
  if (Object.keys(upgrades).some((key) => !/^(power|speed|durability)-(1|2)$/.test(key))) throw new SaveValidationError('invalid quest upgrade id');
  const roles = asRecord(progress['rolesAssigned']);
  for (const role of ['rest', 'follow', 'work']) requireNonNegativeInteger(roles, role);
  const repairCandidates = progress['criticalIronRepairCandidates'];
  if (!Array.isArray(repairCandidates) || repairCandidates.some((id) => typeof id !== 'string') || new Set(repairCandidates).size !== repairCandidates.length) {
    throw new SaveValidationError('invalid critical repair candidates');
  }
  requireNonNegativeInteger(progress, 'ironToolsRestoredFromCritical');
}

function validateRegionalProgress(value: unknown): void {
  const progress = asRecord(value);
  const mill = progress['windmill'];
  if (mill !== undefined && mill !== 'searching' && mill !== 'belt' && mill !== 'repaired')
    throw new SaveValidationError('invalid windmill repair stage');
  const validLandmarks = new Set(REGIONAL_IDENTITIES.map((definition) => definition.landmark.id));
  const discovered = progress['discoveredLandmarkIds'];
  if (!Array.isArray(discovered)
    || discovered.some((id) => typeof id !== 'string' || !validLandmarks.has(id))
    || new Set(discovered).size !== discovered.length) {
    throw new SaveValidationError('invalid regional landmark discoveries');
  }
  const contracts = asRecord(progress['contracts']);
  const definitions = new Map(REGIONAL_IDENTITIES.map((definition) => [definition.contract.id, definition]));
  for (const [contractId, rawContract] of Object.entries(contracts)) {
    const definition = definitions.get(contractId);
    if (!definition || !isRecord(rawContract)) throw new SaveValidationError('invalid regional contract');
    requireNonNegativeInteger(rawContract, 'cycleIndex');
    requireNonNegativeInteger(rawContract, 'progress');
    if ((rawContract['progress'] as number) > definition.contract.target
      || typeof rawContract['completed'] !== 'boolean') {
      throw new SaveValidationError('invalid regional contract progress');
    }
  }
  const completionCounts = asRecord(progress['contractCompletionCounts']);
  for (const contractId of Object.keys(completionCounts)) {
    if (!definitions.has(contractId)) throw new SaveValidationError('invalid regional contract completion id');
    requireNonNegativeInteger(completionCounts, contractId);
  }
}

function validateCounterRecord(value: unknown, label: string): Record<string, unknown> {
  const record = asRecord(value);
  for (const key of Object.keys(record)) requireNonNegativeInteger(record, key);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new SaveValidationError(`invalid ${label}`);
  return record;
}

function validateSpeciesCounter(value: unknown, label: string): void {
  const record = asRecord(value);
  for (const definition of CREATURE_DEFINITIONS) requireNonNegativeInteger(record, definition.speciesId);
  if (Object.keys(record).some((key) => !isSpeciesId(key))) throw new SaveValidationError(`invalid ${label}`);
}

function validateResourceCounter(value: unknown, label: string): void {
  const record = asRecord(value);
  for (const resource of ['wood', 'stone', 'fiber', 'iron-ore', 'iron-ingot']) requireNonNegativeInteger(record, resource);
  if (Object.keys(record).some((key) => !['wood', 'stone', 'fiber', 'iron-ore', 'iron-ingot'].includes(key))) {
    throw new SaveValidationError(`invalid ${label}`);
  }
}

const MAGIC_IDS: ReadonlySet<string> = new Set(MAGIC_ABILITY_IDS);
const TEMPLE_ID_SET: ReadonlySet<string> = new Set(TEMPLE_IDS);
const SPELL_STATUS_KIND_SET: ReadonlySet<string> = new Set(SPELL_STATUS_KINDS);

/** Burns, stuns and pending ground spells: bounded lists of whole numbers. */
function validateSpellField(field: unknown): void {
  if (field === null) return;
  if (!isRecord(field) || typeof field['area'] !== 'string' || !Array.isArray(field['effects']) || !Array.isArray(field['impacts'])
    || field['effects'].length > 256 || field['impacts'].length > 64) throw new SaveValidationError('invalid spell field');
  requireNonNegativeInteger(field, 'nextId');
  for (const effect of field['effects'] as unknown[]) {
    if (!isRecord(effect) || !['raider', 'creature', 'dummy'].includes(effect['target'] as string)
      || typeof effect['kind'] !== 'string' || !SPELL_STATUS_KIND_SET.has(effect['kind']) || typeof effect['id'] !== 'string') throw new SaveValidationError('invalid spell effect');
    for (const key of ['untilTick', 'nextTick', 'damage']) requireNonNegativeInteger(effect, key);
    // Shoves carry a signed whole-pixel step; nothing else does.
    for (const key of ['dx', 'dy']) {
      const value = effect[key];
      if (value !== undefined && (effect['kind'] !== 'shove' || !Number.isSafeInteger(value) || Math.abs(value as number) > 4096)) {
        throw new SaveValidationError('invalid spell effect');
      }
    }
  }
  for (const impact of field['impacts'] as unknown[]) {
    // A Cluster bomblet may come from any damage spell and always carries its payload.
    const bomblet = isRecord(impact) && impact['cluster'] !== undefined;
    if (!isRecord(impact) || typeof impact['spell'] !== 'string' || !(bomblet ? PACKET_SPELL_SET.has(impact['spell']) : isAreaSpell(impact['spell']))
      || (bomblet && (impact['cluster'] !== true || impact['payload'] === undefined))) throw new SaveValidationError('invalid spell impact');
    for (const key of ['id', 'x', 'y', 'castAtTick', 'landsAtTick', 'radiusPx', 'damage']) requireNonNegativeInteger(impact, key);
    if (impact['payload'] !== undefined) validatePacketPayload(impact['payload']);
  }
  const casts = field['casts'];
  if (casts !== undefined) {
    if (!Array.isArray(casts) || casts.length === 0 || casts.length > 16) throw new SaveValidationError('invalid spell casts');
    for (const cast of casts as unknown[]) {
      if (!isRecord(cast) || !['echo', 'carry', 'double'].includes(cast['from'] as string) || typeof cast['spell'] !== 'string'
        || !PACKET_SPELL_SET.has(cast['spell'])) throw new SaveValidationError('invalid spell cast');
      for (const key of ['id', 'atTick', 'x', 'y']) requireNonNegativeInteger(cast, key);
      for (const key of ['aimX', 'aimY', 'pitch']) {
        if (!Number.isSafeInteger(cast[key]) || Math.abs(cast[key] as number) > 1000) throw new SaveValidationError('invalid spell cast');
      }
      if (cast['hp'] !== undefined) requirePositiveInteger(cast, 'hp');
      validateComboField(cast);
      if (cast['damageBps'] !== undefined) requirePositiveInteger(cast, 'damageBps');
      const lock = cast['lock'], runes = cast['runes'];
      if (lock !== undefined && (!isRecord(lock) || typeof lock['kind'] !== 'string' || typeof lock['id'] !== 'string')) throw new SaveValidationError('invalid spell cast');
      if (runes !== undefined && (!Array.isArray(runes) || runes.length > RUNES_PER_SLOT || !runes.every(rune => isRecord(rune) && isRuneId(rune['id'])
        && Number.isInteger(rune['level']) && (rune['level'] as number) >= 1 && (rune['level'] as number) <= RUNE_MAX_LEVEL))) throw new SaveValidationError('invalid spell cast');
      const skip = cast['skip'];
      if (skip !== undefined && (!Array.isArray(skip) || skip.length === 0 || skip.length > 16 || skip.some(key => typeof key !== 'string'))) {
        throw new SaveValidationError('invalid spell cast');
      }
    }
  }
  const mines = field['mines'];
  if (mines !== undefined) {
    if (!Array.isArray(mines) || mines.length === 0 || mines.length > MAX_SPELL_MINES) throw new SaveValidationError('invalid spell mines');
    for (const mine of mines as unknown[]) {
      if (!isRecord(mine) || typeof mine['spell'] !== 'string' || !PACKET_SPELL_SET.has(mine['spell'])) throw new SaveValidationError('invalid spell mine');
      for (const key of ['id', 'x', 'y', 'armTick', 'untilTick']) requireNonNegativeInteger(mine, key);
      requirePositiveInteger(mine, 'radiusPx');
      for (const key of ['hp', 'damageBps']) if (mine[key] !== undefined) requireNonNegativeInteger(mine, key);
      if (mine['hp'] === 0) throw new SaveValidationError('invalid spell mine');
      validateComboField(mine);
    }
  }
  const zones = field['zones'];
  if (zones !== undefined) {
    if (!Array.isArray(zones) || zones.length === 0 || zones.length > MAX_LINGER_ZONES) throw new SaveValidationError('invalid spell zones');
    for (const zone of zones as unknown[]) {
      if (!isRecord(zone)) throw new SaveValidationError('invalid spell zone');
      for (const key of ['id', 'x', 'y', 'radiusPx', 'damage', 'nextTick', 'untilTick']) requireNonNegativeInteger(zone, key);
      requirePositiveInteger(zone, 'pulseTicks');
      if (zone['reaction'] !== undefined && zone['reaction'] !== 'steam') throw new SaveValidationError('invalid spell zone reaction');
      validatePacketPayload(zone['payload']);
    }
  }
}

/**
 * Save 150 (spell-modifiers-plan.md): mastery paths are retired, glyphs are
 * modifiers learned once, and Chain Lightning is Bolt with Chain and Storm.
 * - Each picked path that lives on as a modifier is learned and slotted; every
 *   other pick refunds the re-attune price.
 * - Every glyph the player knew, held or had socketed is learned and slotted
 *   where it was socketed. The stash is emptied.
 * - Chain Lightning leaves the spellbook: Bolt is learned (taking its rune-bar
 *   slot when Bolt was not on the bar), Bolt keeps the higher of the two
 *   ranks, and Chain then Storm take Bolt's free slots.
 */
export function migrateSpellModifiers(state: Record<string, unknown>): Record<string, unknown> {
  const mastery: Record<string, Record<string, unknown>> = Object.fromEntries(Object.entries(asRecord(state['spellMastery']))
    .map(([spell, entry]) => [spell, { ...asRecord(entry) }]));
  const unlockedItems = Array.isArray(state['unlockedItemIds']) ? state['unlockedItemIds'] as string[] : [];
  const learned = new Set<string>();
  for (const glyph of GLYPH_IDS) if (unlockedItems.includes(`${glyph}-glyph`)) learned.add(glyph);
  for (const [glyph, count] of Object.entries(asRecord(state['glyphStash']))) if (isGlyphId(glyph) && Number(count) > 0) learned.add(glyph);
  let refund = 0;
  const reachedRank = (spell: string, uses: number) => isMasterySpell(spell)
    ? 1 + (uses >= SPELL_MASTERY[spell].rankUses[0] ? 1 : 0) + (uses >= SPELL_MASTERY[spell].rankUses[1] ? 1 : 0) : 1;
  const slots = new Map<string, string[]>();
  for (const [spell, entry] of Object.entries(mastery)) {
    if (!isMasterySpell(spell)) continue;
    const wanted: string[] = [];
    const paths = Array.isArray(entry['paths']) ? entry['paths'] as number[] : [];
    paths.forEach((choice, index) => {
      const option = SPELL_MASTERY[spell].ranks[index]?.[choice];
      const modifier = option ? PATH_TO_MODIFIER[spell]?.[option.id] : undefined;
      if (modifier) { learned.add(modifier); wanted.push(modifier); } else refund += REATTUNE_COINS_PER_PATH;
    });
    const glyphs = Array.isArray(entry['glyphs']) ? (entry['glyphs'] as string[]).filter(isGlyphId) : [];
    for (const glyph of glyphs) { learned.add(glyph); wanted.push(glyph); }
    slots.set(spell, wanted);
    entry['paths'] = [];
    delete entry['glyphs'];
  }
  let unlocked = Array.isArray(state['unlockedMagic']) ? [...state['unlockedMagic'] as string[]] : [];
  let equipped = Array.isArray(state['equippedMagic']) ? [...state['equippedMagic'] as string[]] : [];
  if (unlocked.includes('chain-lightning')) {
    learned.add('chain'); learned.add('storm');
    if (!unlocked.includes('lightning')) unlocked.push('lightning');
    equipped = equipped.includes('lightning') ? equipped.filter(id => id !== 'chain-lightning')
      : equipped.map(id => id === 'chain-lightning' ? 'lightning' : id);
    const bolt = mastery['lightning'] ?? { uses: 0, paths: [] };
    const chain = mastery['chain-lightning'];
    bolt['uses'] = Math.min(SPELL_MASTERY.lightning.rankUses[1], Math.max(Number(bolt['uses'] ?? 0), Number(chain?.['uses'] ?? 0)));
    mastery['lightning'] = bolt;
    slots.set('lightning', ['chain', ...(slots.get('lightning') ?? []), 'storm', ...(slots.get('chain-lightning') ?? [])]);
  }
  unlocked = unlocked.filter(id => id !== 'chain-lightning');
  equipped = equipped.filter(id => id !== 'chain-lightning');
  delete mastery['chain-lightning'];
  for (const [spell, wanted] of slots) {
    const entry = mastery[spell];
    if (!entry || !isMasterySpell(spell)) continue;
    const rank = reachedRank(spell, Number(entry['uses'] ?? 0));
    const kept: string[] = [];
    for (const id of wanted) {
      if (kept.length >= rank || kept.includes(id) || !isSpellModifierId(id) || !modifierDefinition(id).fits.includes(spell)) continue;
      if (ELEMENT_MODIFIERS.has(id) && kept.some(other => ELEMENT_MODIFIERS.has(other as SpellModifierId))) continue;
      kept.push(id);
    }
    if (kept.length) entry['modifiers'] = kept; else delete entry['modifiers'];
  }
  const order = MAGIC_ABILITY_IDS as readonly string[];
  return { ...state, spellMastery: mastery, glyphStash: {},
    learnedModifiers: SPELL_MODIFIER_IDS.filter(id => learned.has(id)),
    grimoire: { combos: {}, masterworks: [] }, wands: [], drawnWandId: null, wandsFound: 0,
    unlockedMagic: unlocked.sort((a, b) => order.indexOf(a) - order.indexOf(b)), equippedMagic: equipped,
    coins: Number(state['coins'] ?? 0) + refund };
}

/** Modifiers learned for good: unique, known ids. */
function validateLearnedModifiers(raw: unknown): void {
  if (!Array.isArray(raw) || raw.some(id => typeof id !== 'string' || !isSpellModifierId(id)) || new Set(raw).size !== raw.length) {
    throw new SaveValidationError('invalid learned modifiers');
  }
}

/** Combo pages (canonical keys, two counts each) and the Masterworks found. */
function validateGrimoire(raw: unknown): void {
  const fail = () => { throw new SaveValidationError('invalid grimoire'); };
  if (!isRecord(raw) || !isRecord(raw['combos']) || !Array.isArray(raw['masterworks'])) return fail();
  const pages = Object.entries(raw['combos']);
  if (pages.length > GRIMOIRE_MAX_COMBOS) fail();
  for (const [key, page] of pages) {
    if (!parseCombo(key) || !Array.isArray(page) || page.length !== 2
      || page.some(count => !Number.isSafeInteger(count) || count < 0 || count > GRIMOIRE_MAX_COUNT)) fail();
  }
  if (!raw['masterworks'].every(isMasterworkId) || new Set(raw['masterworks']).size !== raw['masterworks'].length) fail();
}

/** The wand belt: known spells and modifiers that fit, whole charges, and a drawn wand that is on it. */
function validateWands(state: Record<string, unknown>): void {
  const fail = () => { throw new SaveValidationError('invalid wands'); };
  const wands = state['wands'];
  requireNonNegativeInteger(state, 'wandsFound');
  if (!Array.isArray(wands) || wands.length > MAX_WANDS) return fail();
  for (const wand of wands as unknown[]) {
    if (!isRecord(wand) || typeof wand['id'] !== 'string') return fail();
    const spell = WAND_SPELLS.find(id => id === wand['spell']);
    const modifiers = wand['modifiers'];
    if (!spell || !Array.isArray(modifiers) || modifiers.length !== WAND_MODIFIER_COUNT || new Set(modifiers).size !== modifiers.length
      || modifiers.some(id => !wandModifiers(spell).includes(id)) || modifiers.filter(id => ELEMENT_MODIFIERS.has(id)).length > 1) return fail();
    requirePositiveInteger(wand, 'charges');
    if ((wand['charges'] as number) > MAX_WAND_CHARGES) fail();
  }
  if (new Set(wands.map(wand => (wand as Record<string, unknown>)['id'])).size !== wands.length) fail();
  if (state['drawnWandId'] !== null && !wands.some(wand => (wand as Record<string, unknown>)['id'] === state['drawnWandId'])) fail();
}

/** A combo key on something in flight: canonical, and for the spell that carries it. */
function validateComboField(record: Record<string, unknown>): void {
  if (record['combo'] !== undefined && (typeof record['combo'] !== 'string' || parseCombo(record['combo'])?.spell !== record['spell'])) {
    throw new SaveValidationError('invalid spell combo');
  }
}

const PACKET_SPELL_SET: ReadonlySet<string> = new Set(['lightning', 'fireball', ...AREA_SPELL_IDS]);
const PACKET_EFFECT_FIELDS: Readonly<Record<string, readonly string[]>> = {
  burn: ['damage', 'pulses'], stun: ['ticks'], 'heal-caster': ['hp'], chill: ['ticks'], root: ['ticks'], soak: ['ticks'],
  shock: ['ticks'], mark: ['ticks'], weaken: ['ticks'], stagger: ['ticks'], blind: ['ticks'], knockback: ['px'], pull: ['px'],
};
/** What a projectile, meteor or zone carries from its cast: bounded whole numbers only. */
function validatePacketPayload(raw: unknown): void {
  const fail = () => { throw new SaveValidationError('invalid spell payload'); };
  if (!isRecord(raw) || typeof raw['spell'] !== 'string' || !PACKET_SPELL_SET.has(raw['spell'])
    || typeof raw['element'] !== 'string' || !(SPELL_ELEMENTS as readonly string[]).includes(raw['element'])) fail();
  const record = raw as Record<string, unknown>;
  const bounded = (value: unknown, max: number) => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= max;
  if (!bounded(record['damageBps'], 1_000_000) || (record['damageBps'] as number) < 1) fail();
  const onHit = record['onHit'];
  if (!Array.isArray(onHit) || onHit.length > 16) fail();
  for (const effect of onHit as unknown[]) {
    if (!isRecord(effect) || typeof effect['kind'] !== 'string') fail();
    const fields = PACKET_EFFECT_FIELDS[(effect as Record<string, unknown>)['kind'] as string];
    if (!fields || Object.keys(effect as object).length !== fields.length + 1
      || fields.some(field => !bounded((effect as Record<string, unknown>)[field], 100_000))) fail();
  }
  const parts: Readonly<Record<string, readonly string[]>> = {
    chain: ['hops', 'radiusPx', 'falloffBps'], arc: ['radiusPx', 'damageBps'], burst: ['radiusPx', 'damageBps'],
    linger: ['ticks', 'pulseTicks', 'radiusPx', 'damageBps'], cluster: ['count', 'radiusPx', 'spreadPx', 'damageBps', 'delayTicks'],
  };
  for (const [part, fields] of Object.entries(parts)) {
    const value = record[part];
    if (value !== undefined && (!isRecord(value) || fields.some(field => !bounded(value[field], 100_000)))) fail();
  }
  if (isRecord(record['linger']) && (record['linger']['pulseTicks'] as number) < 1) fail();
  validateComboField(record);
  if (record['masterwork'] !== undefined && !isMasterworkId(record['masterwork'])) fail();
  const carry = record['carry'];
  if (isRecord(carry)) validateComboField(carry);
  if (carry !== undefined && (!isRecord(carry) || typeof carry['spell'] !== 'string' || !PACKET_SPELL_SET.has(carry['spell'])
    || (carry['hp'] !== undefined && (!bounded(carry['hp'], 1_000_000) || (carry['hp'] as number) < 1)))) fail();
  const runes = record['runes'];
  if (runes !== undefined && (!Array.isArray(runes) || runes.length > RUNES_PER_SLOT || !runes.every(isRuneId))) fail();
  const gravity = record['gravity'];
  if (gravity !== undefined && (!isRecord(gravity) || !bounded(gravity['radiusPx'], 100_000) || !bounded(gravity['px'], 100_000))) fail();
  if (record['livingBps'] !== undefined && (!bounded(record['livingBps'], 1_000_000) || (record['livingBps'] as number) < 1)) fail();
  for (const counter of ['pierce', 'bounces']) {
    if (record[counter] !== undefined && (!bounded(record[counter], 16) || (record[counter] as number) < 1)) fail();
  }
}

/** Three: one to start and one at each slot level. */
const MAX_SPELL_SLOTS = slotsAtLevel(Number.POSITIVE_INFINITY);

/** Per-spell XP and path picks; a pick must name a real option of a slot already open. */
function validateSpellMastery(raw: unknown): void {
  if (!isRecord(raw)) throw new SaveValidationError('invalid spell mastery');
  for (const [spell, entry] of Object.entries(raw)) {
    // Mastery outlives an Admin un-grant, so an entry need not name a spell still known.
    if (!isMasterySpell(spell) || !isRecord(entry)) throw new SaveValidationError('invalid spell mastery');
    requireNonNegativeInteger(entry, 'xp');
    const paths = entry['paths'];
    const definition = SPELL_MASTERY[spell];
    const reached = slotsAtLevel(levelForXp(Number(entry['xp']))) - 1;
    if (!Array.isArray(paths) || paths.length > reached
      || paths.some((choice, index) => !Number.isInteger(choice) || choice < 0 || choice >= definition.ranks[index]!.length)) {
      throw new SaveValidationError('invalid spell paths');
    }
    // Slotted modifiers: unique, known, at most one per slot and one element.
    if (entry['glyphs'] !== undefined) throw new SaveValidationError('invalid spell glyphs');
    const modifiers = entry['modifiers'];
    if (modifiers !== undefined && (!Array.isArray(modifiers) || modifiers.length === 0 || modifiers.length > MAX_SPELL_SLOTS
      || modifiers.some(id => typeof id !== 'string' || !isSpellModifierId(id)) || new Set(modifiers).size !== modifiers.length
      || modifiers.filter(id => ELEMENT_MODIFIERS.has(id as SpellModifierId)).length > 1)) {
      throw new SaveValidationError('invalid spell modifiers');
    }
  }
}

/** Crafted glyphs waiting in the stash: a positive count per known glyph, capped. */
function validateGlyphStash(raw: unknown): void {
  if (!isRecord(raw)) throw new SaveValidationError('invalid glyph stash');
  for (const [glyph, count] of Object.entries(raw)) {
    if (!isGlyphId(glyph) || !Number.isSafeInteger(count) || (count as number) < 1 || (count as number) > GLYPH_STASH_CAP) throw new SaveValidationError('invalid glyph stash');
  }
}

/**
 * Save 165: each spell on the bar takes a slot, with the modifiers it held as
 * runes. A learned modifier that is now a rune is unlocked at level 2; every
 * other one, and the XP spells already have, becomes free rune choices.
 */
function migrateRunes(state: Record<string, unknown>): Record<string, unknown> {
  const mastery = asRecord(state['spellMastery']);
  const toRunes = (ids: unknown, spell?: string): RuneId[] => [...new Set((Array.isArray(ids) ? ids as SpellModifierId[] : [])
    .flatMap(id => MODIFIER_TO_RUNE[id] ?? []))].filter(rune => spell === undefined || runeFits(rune, spell));
  const learned = Array.isArray(state['learnedModifiers']) ? state['learnedModifiers'] as string[] : [];
  const known = toRunes(learned);
  const equipped = Array.isArray(state['equippedMagic']) ? state['equippedMagic'] as string[] : [];
  const magicSlots = Array.from({ length: MAGIC_SLOTS }, (_, index) => {
    const spell = equipped[index];
    return spell === undefined ? null
      : { spell, runes: toRunes(asRecord(mastery[spell])['modifiers'], spell).filter(rune => known.includes(rune)).slice(0, RUNES_PER_SLOT) };
  });
  const earned = Object.values(mastery).reduce<number>((sum, entry) => sum + Number(asRecord(entry)['xp'] ?? 0), 0);
  const owed = learned.length ? RUNE_CHOICE_XP[Math.min(learned.length, RUNE_CHOICE_XP.length) - 1]! : 0;
  const { equippedMagic: _equipped, ...rest } = state;
  const balance = asRecord(state['gameBalance']);
  return { ...rest, magicSlots,
    runeBook: { xp: Math.min(MAGIC_BAR_MAX_XP, Math.max(earned, owed)), chosen: known.length,
      learned: Object.fromEntries(known.map(rune => [rune, RUNE_LEVEL_XP[1]!])) },
    spellMastery: Object.fromEntries(Object.entries(mastery).map(([spell, entry]) => {
      const { modifiers: _modifiers, ...kept } = asRecord(entry);
      return [spell, kept];
    })),
    learnedModifiers: [], drawnWandId: null,
    gameBalance: { ...balance, runes: isRecord(balance['runes']) ? balance['runes'] : createDefaultRuneBalance() } };
}

function validateRunes(state: Record<string, unknown>, unlocked: readonly unknown[]): void {
  const fail = (): never => { throw new SaveValidationError('invalid runes'); };
  const book = state['runeBook'];
  if (!isRecord(book) || !isRecord(book['learned'])) return fail();
  requireNonNegativeInteger(book, 'xp');
  requireNonNegativeInteger(book, 'chosen');
  for (const [rune, xp] of Object.entries(book['learned'])) {
    if (!isRuneId(rune) || !Number.isSafeInteger(xp) || (xp as number) < 0 || (xp as number) > RUNE_MAX_XP) fail();
  }
  const slots = state['magicSlots'];
  if (!Array.isArray(slots) || slots.length !== MAGIC_SLOTS) return fail();
  for (const slot of slots) {
    if (slot === null) continue;
    if (!isRecord(slot) || typeof slot['spell'] !== 'string' || !unlocked.includes(slot['spell'])) throw new SaveValidationError('invalid magic slot');
    const runes = slot['runes'];
    if (!Array.isArray(runes) || runes.length > RUNES_PER_SLOT || !runes.every(isRuneId) || new Set(runes).size !== runes.length) fail();
  }
  const selected = state['selectedMagicSlot'];
  if (selected !== undefined && (!Number.isInteger(selected) || (selected as number) < 0 || (selected as number) >= MAGIC_SLOTS)) fail();
}

/** Spell unlocks, per-player temple progress, and the temple instance (if any). */
function validateElementalTemples(state: Record<string, unknown>): void {
  const unlocked = state['unlockedMagic'];
  if (!Array.isArray(unlocked) || unlocked.some(id => typeof id !== 'string' || !MAGIC_IDS.has(id))
    || new Set(unlocked).size !== unlocked.length) throw new SaveValidationError('invalid unlocked magic');
  validateRunes(state, unlocked);
  validateSpellField(state['spellField']);
  validateSpellMastery(state['spellMastery']);
  validateGlyphStash(state['glyphStash']);
  validateLearnedModifiers(state['learnedModifiers']);
  validateGrimoire(state['grimoire']);
  validateWands(state);
  const temples = state['elementalTemples'];
  if (!isRecord(temples) || typeof temples['fadeNoticePending'] !== 'boolean') throw new SaveValidationError('invalid elemental temples');
  requireNonNegativeInteger(temples, 'lyraStep');
  if (Number(temples['lyraStep']) > LYRA_TEMPLE_STEPS.length) throw new SaveValidationError('invalid Lyra temple step');
  const progress = temples['temples'];
  if (!isRecord(progress)) throw new SaveValidationError('invalid temple progress');
  for (const id of TEMPLE_IDS) {
    const entry = progress[id];
    if (!isRecord(entry)) throw new SaveValidationError('missing temple progress');
    for (const flag of ['discovered', 'entered', 'gateOpen', 'bossDefeated', 'rewardClaimed', 'secretClaimed']) {
      if (typeof entry[flag] !== 'boolean') throw new SaveValidationError(`invalid temple ${flag}`);
    }
    const chambers = entry['solvedChambers'];
    if (!Array.isArray(chambers) || chambers.some(chamber => typeof chamber !== 'string') || new Set(chambers).size !== chambers.length)
      throw new SaveValidationError('invalid solved chambers');
    if (entry['lastShrine'] !== null && typeof entry['lastShrine'] !== 'string') throw new SaveValidationError('invalid temple shrine');
  }
  const rings = temples['airStormRings'];
  if (!Array.isArray(rings) || rings.length > 64) throw new SaveValidationError('invalid storm rings');
  for (const ring of rings) {
    if (!isRecord(ring)) throw new SaveValidationError('invalid storm ring');
    for (const field of ['x', 'y', 'impactAtTick']) requireNonNegativeInteger(ring, field);
  }
  const instance = state['templeInstance'];
  if (instance === null) return;
  if (!isRecord(instance) || !TEMPLE_ID_SET.has(String(instance['templeId']))) throw new SaveValidationError('invalid temple instance');
  const layout = templeDefinition(instance['templeId'] as typeof TEMPLE_IDS[number]).layout;
  if (!layout) throw new SaveValidationError('temple instance has no layout');
  requireString(instance, 'returnAreaKey');
  for (const field of ['returnX', 'returnY', 'fogExposureTicks', 'fogDamageDealt', 'addsSpawned']) requireNonNegativeInteger(instance, field);
  if (instance['companionPlateId'] !== null && typeof instance['companionPlateId'] !== 'string') throw new SaveValidationError('invalid companion plate');
  if (instance['companionHolderId'] !== undefined && instance['companionHolderId'] !== null && typeof instance['companionHolderId'] !== 'string') throw new SaveValidationError('invalid companion holder');
  const parts = instance['parts'];
  if (!isRecord(parts)) throw new SaveValidationError('invalid temple parts');
  for (const def of layout.parts) {
    const part = parts[def.id];
    if (!isRecord(part) || part['kind'] !== def.kind) throw new SaveValidationError('invalid temple part');
    for (const [key, value] of Object.entries(part)) {
      if (typeof value === 'number' && !Number.isSafeInteger(value)) throw new SaveValidationError(`invalid temple part ${key}`);
    }
  }
  const keeper = instance['keeper'];
  if (keeper !== undefined) {
    if (instance['templeId'] !== 'earth' || !isRecord(keeper) || typeof keeper['id'] !== 'string' || !['watch','foreman'].includes(keeper['id'])
      || typeof keeper['phase'] !== 'string' || !['raising','exposed','landed','recovering'].includes(keeper['phase'])) throw new SaveValidationError('invalid Earth keeper');
    for (const field of ['broken','until','targetX','targetY']) requireNonNegativeInteger(keeper, field);
    if (Number(keeper['broken']) >= (keeper['id'] === 'watch' ? 1 : 3)
      || Number(keeper['targetX']) >= WORLD_TILES*TILE_SIZE || Number(keeper['targetY']) >= WORLD_TILES*TILE_SIZE)
      throw new SaveValidationError('invalid keeper strike');
  }
  const boss = instance['boss'];
  if (isRecord(boss) && boss['kind'] === 'storm-sovereign') {
    if (!['storm', 'islands', 'fog', 'stuck', 'defeated'].includes(String(boss['phase'])) || typeof boss['awake'] !== 'boolean')
      throw new SaveValidationError('invalid temple boss');
    for (const field of ['x', 'y', 'stuckUntilTick', 'nextStrikeTick']) requireNonNegativeInteger(boss, field);
    const anchors = boss['anchors'];
    if (!Array.isArray(anchors) || anchors.length > 8 || anchors.some(anchor => typeof anchor !== 'boolean')) throw new SaveValidationError('invalid storm anchors');
    const strikes = boss['strikes'];
    if (!Array.isArray(strikes) || strikes.length > 8) throw new SaveValidationError('invalid storm strikes');
    for (const strike of strikes) {
      if (!isRecord(strike)) throw new SaveValidationError('invalid storm strike');
      for (const field of ['x', 'y', 'impactAtTick']) requireNonNegativeInteger(strike, field);
    }
  } else if (isRecord(boss) && boss['kind'] === 'tide-serpent') {
    if (!['submerged', 'stranded', 'defeated'].includes(String(boss['phase'])) || typeof boss['awake'] !== 'boolean' || typeof boss['gillOpen'] !== 'boolean')
      throw new SaveValidationError('invalid temple boss');
    for (const field of ['x', 'y', 'wounds', 'circuitPx', 'nextJetTick', 'nextThrashTick']) requireNonNegativeInteger(boss, field);
    if (boss['thrashAtTick'] !== null) requireNonNegativeInteger(boss, 'thrashAtTick');
    const jets = boss['jets'];
    if (!Array.isArray(jets) || jets.length > 8) throw new SaveValidationError('invalid water-jets');
    for (const jet of jets) {
      if (!isRecord(jet)) throw new SaveValidationError('invalid water-jet');
      for (const field of ['x', 'y', 'impactAtTick']) requireNonNegativeInteger(jet, field);
    }
  } else if (isRecord(boss) && boss['kind'] === 'cinder-colossus') {
    if (!['armored', 'overheated', 'defeated'].includes(String(boss['phase'])) || typeof boss['awake'] !== 'boolean')
      throw new SaveValidationError('invalid temple boss');
    for (const field of ['x', 'y', 'phaseUntilTick', 'cracks', 'nextSlagTick', 'contactReadyTick']) requireNonNegativeInteger(boss, field);
    const slag = boss['slag'];
    if (!Array.isArray(slag) || slag.length > 8) throw new SaveValidationError('invalid slag rings');
    for (const ring of slag) {
      if (!isRecord(ring)) throw new SaveValidationError('invalid slag ring');
      for (const field of ['x', 'y', 'impactAtTick']) requireNonNegativeInteger(ring, field);
    }
  } else if (boss !== null) {
    if (!isRecord(boss) || !['idle', 'windup', 'charge', 'stunned', 'recover', 'defeated'].includes(String(boss['phase'])))
      throw new SaveValidationError('invalid temple boss');
    for (const field of ['x', 'y', 'phaseUntilTick', 'seamsBroken', 'nextSlamTick']) requireNonNegativeInteger(boss, field);
    for (const field of ['fallen','kindled']) if (boss[field] !== undefined) {
      requireNonNegativeInteger(boss,field);
      if (Number(boss[field]) >= 1<<WARDEN_PILLARS.length) throw new SaveValidationError('invalid Warden pillars');
    }
    if (Number(boss['seamsBroken'])>3 || (Number(boss['kindled']) & ~Number(boss['fallen']))!==0)
      throw new SaveValidationError('invalid Warden armour');
    const fall=boss['rockfall'];
    if (fall!==undefined) {
      if (!isRecord(fall) || boss['seamsBroken']!==2) throw new SaveValidationError('invalid Warden collapse');
      for (const field of ['x','y','at']) requireNonNegativeInteger(fall,field);
      if (Number(fall['x'])>=WORLD_TILES*TILE_SIZE || Number(fall['y'])>=WORLD_TILES*TILE_SIZE)
        throw new SaveValidationError('invalid Warden rockfall position');
    }
    for (const field of ['dirX', 'dirY']) if (!Number.isSafeInteger(boss[field])) throw new SaveValidationError('invalid temple boss direction');
  }
}

/** Reject missing, duplicated, or mismatched wearables before accepting a save. */
function validateEquipment(state: Record<string, unknown>): void {
  const owned = state['equipment'], worn = state['equippedEquipment'], drops = state['equipmentDrops'];
  if (!Array.isArray(owned) || !isRecord(worn) || !Array.isArray(drops)) throw new SaveValidationError('invalid equipment');
  const ids = new Set<string>();
  const validateItem = (item: unknown): Record<string, unknown> => {
    if (!isRecord(item) || typeof item['instanceId'] !== 'string' || !item['instanceId']
      || !EQUIPMENT.some(def => def.id === item['definitionId']) || ids.has(item['instanceId'])) throw new SaveValidationError('invalid equipment instance');
    if (item['reinforced'] !== undefined && (!Number.isInteger(item['reinforced']) || (item['reinforced'] as number) < 0 || (item['reinforced'] as number) > 3))
      throw new SaveValidationError('invalid equipment reinforcement');
    ids.add(item['instanceId']); return item;
  };
  for (const item of owned) validateItem(item);
  const cache = state['deathCache'];
  if (isRecord(cache) && cache['equipment'] !== undefined) {
    if (!Array.isArray(cache['equipment'])) throw new SaveValidationError('invalid death cache equipment');
    for (const item of cache['equipment']) validateItem(item);
  }
  const validateBuildings = (buildings: unknown) => {
    if (!Array.isArray(buildings)) return;
    for (const building of buildings) {
      if (!isRecord(building) || building['storedEquipment'] === undefined) continue;
      if (!Array.isArray(building['storedEquipment'])) throw new SaveValidationError('invalid stored equipment');
      // Builds before Nov 27, 2026 left an empty list on non-containers (blueprint
      // heat normalized every building); empty leftovers are harmless, items are not.
      if (!['field-cache', 'warehouse'].includes(building['definitionId'] as string)) {
        if (building['storedEquipment'].length === 0) continue;
        throw new SaveValidationError('invalid stored equipment');
      }
      for (const item of building['storedEquipment']) validateItem(item);
    }
  };
  validateBuildings(state['buildings']);
  for (const [key, area] of Object.entries(asRecord(state['visitedAreas']))) {
    if (key !== asRecord(state['currentArea'])['key'] && isRecord(area)) validateBuildings(area['buildings']);
  }
  const wornIds = new Set<string>();
  for (const [slot, id] of Object.entries(worn)) {
    const item = owned.find(candidate => isRecord(candidate) && candidate['instanceId'] === id);
    if (!EQUIPMENT_SLOTS.includes(slot as EquipmentSlot) || !isRecord(item) || wornIds.has(id as string)
      || !EQUIPMENT.some(def => def.id === item['definitionId'] && def.slot === slot)) throw new SaveValidationError('invalid equipped equipment');
    wornIds.add(id as string);
  }
  const dropIds = new Set<string>();
  for (const drop of drops) {
    if (!isRecord(drop) || typeof drop['id'] !== 'string' || !drop['id'] || dropIds.has(drop['id'])
      || typeof drop['areaKey'] !== 'string' || !/^-?\d+,-?\d+$/.test(drop['areaKey'])) throw new SaveValidationError('invalid equipment drop');
    dropIds.add(drop['id']); requireNonNegativeInteger(drop, 'x'); requireNonNegativeInteger(drop, 'y'); validateItem(drop['item']);
  }
}
