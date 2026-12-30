import { ELARIS_WAYSTONE_TILE } from '../../src/content/townDefences';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_SECOND } from '../../src/config/balance';
import { CONTENT_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import {
  CHARTER_PLEDGE_TARGET, CIVIC_BUILDINGS, DISTRICTS, DISTRICT_IDS, civicBuildingTotalLays, civicBuildingsInDistrict, isCharterDistrictId,
  type CivicBuildingId,
} from '../../src/content/civicBuild';
import { signatureCompanionAbility } from '../../src/content/companionAbilities';
import { GUILD_COMMISSION_LIMIT } from '../../src/content/commissions';
import { DEATH_CACHE_TTL_TICKS, stashDeathCache } from '../../src/simulation/deathCache';
import { ATTRIBUTE_IDS } from '../../src/simulation/characterProgression';
import { commissionBoardLimit } from '../../src/simulation/commissions';
import { dispatchExpedition, expeditionRewards } from '../../src/simulation/expeditions';
import { createOpeningChapter } from '../../src/content/onboarding';
import { TOWN_BUILDINGS, townBuildingsInArea } from '../../src/content/townBuildings';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { npcServiceModel } from '../../src/presentation/npcServiceModel';
import { enterWorldArea } from '../../src/simulation/areas';
import { civicDay, civicLayBlockedReason, layCivicPiece, nearbyCivicWorksite, pledgeCharter } from '../../src/simulation/civicBuild';
import {
  DISTRICT_SKILLS, PELL_RUMOURS, buyBeaconBlessing, buyDistrictSkillPoint, buyFineArmour, buyGreaterPotion, buyIronTool,
  buyPellRumour, fitPackAtQuartermaster, fitSaddlebags, reinforceArmour, restAtCloister, upgradeBowDraw,
} from '../../src/simulation/districtServices';
import { playerShotDamage } from '../../src/simulation/raids';
import { BOW_DRAW_COSTS, CLOISTER_REST_PRICE } from '../../src/content/economy';
import { NPC_DEFINITIONS, type NpcId } from '../../src/content/npcs';
import { isDistrictOpen, isTownBuildingServing, townBuildingStatusLabel } from '../../src/simulation/elarisFall';
import { equipmentBonuses, equipEquipment } from '../../src/simulation/equipment';
import { npcTownInterior } from '../../src/simulation/npcPresence';
import { reconcileRestoration } from '../../src/simulation/restoration';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { isTownPositionBlocked } from '../../src/simulation/town';
import { travelViaWaystone, waystoneDestinations } from '../../src/simulation/waystones';
import { completeCivic } from './civicHelpers';

function fallen(): GameState {
  const state = createInitialState(905); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; reconcileRestoration(state);
  state.coins = 20_000;
  Object.assign(state.inventory, { fiber: 300, wood: 300, stone: 400, 'iron-ingot': 150, cornerstone: 20 });
  return state;
}
function completeCore(state: GameState): void {
  for (const building of CIVIC_BUILDINGS) if (!building.district) completeCivic(state, building.id);
}
function nextDay(state: GameState): void {
  const day = civicDay(state);
  while (civicDay(state) === day) state.tick += TICKS_PER_SECOND * 30;
}
/** Lay every stage of a building, a day apart, as a real player would. */
function build(state: GameState, id: CivicBuildingId): void {
  const total = civicBuildingTotalLays(CIVIC_BUILDINGS.find(building => building.id === id)!);
  for (let lay = 0; lay < total; lay++) { expect(layCivicPiece(state, id)).toMatchObject({ ok: true }); nextDay(state); }
}
function placement(civicId: string) { return TOWN_BUILDINGS.find(building => building.civicId === civicId)!; }
function standBeside(state: GameState, civicId: string): void {
  const f = placement(civicId).footprint;
  state.player.x = (f.tileX + 2) * 16; state.player.y = (f.tileY + f.tilesHigh + 1) * 16;
}

describe('districts (single player)', () => {
  it('stay locked until the core is rebuilt, then open in order with the waystone first', () => {
    const state = fallen();
    expect(isDistrictOpen(state, 'cinderpost')).toBe(false);
    expect(civicLayBlockedReason(state, 'cinderpost-waystone')).toBe('Cinderpost opens when Elaris is rebuilt.');
    expect(townBuildingStatusLabel(state, placement('cinderpost-forgeworks'))).toBe('Cinderpost Forgeworks · Opens when Elaris is rebuilt');
    enterWorldArea(state, -3, 0); standBeside(state, 'cinderpost-forgeworks');
    expect(nearbyCivicWorksite(state)).toBeNull();
    completeCore(state);
    expect(isDistrictOpen(state, 'cinderpost')).toBe(true);
    expect(isDistrictOpen(state, 'ironwatch')).toBe(false);
    expect(nearbyCivicWorksite(state)?.id).toBe('cinderpost-forgeworks');
    expect(civicLayBlockedReason(state, 'cinderpost-forgeworks')).toBe('Raise the Cinderpost Waystone first.');
    build(state, 'cinderpost-waystone');
    build(state, 'cinderpost-forgeworks');
    build(state, 'cinderpost-proving-hall');
    expect(isDistrictOpen(state, 'ironwatch')).toBe(true);
    expect(civicLayBlockedReason(state, 'ironwatch-armour-hall')).toBe('Raise the Ironwatch Waystone first.');
  });

  it('brings each keeper to their finished building and walls it only then', () => {
    const state = fallen(); completeCore(state);
    enterWorldArea(state, -3, 0);
    const forgeworks = placement('cinderpost-forgeworks');
    const inside = { x: (forgeworks.footprint.tileX + 0.2) * 16, y: (forgeworks.footprint.tileY + 0.2) * 16 };
    expect(isTownPositionBlocked(state, inside.x, inside.y)).toBe(false);
    expect(npcTownInterior(state, forgeworks)?.npcSpawns ?? []).toHaveLength(0);
    completeCivic(state, 'cinderpost-waystone'); completeCivic(state, 'cinderpost-forgeworks');
    expect(isTownPositionBlocked(state, inside.x, inside.y)).toBe(true);
    expect(npcTownInterior(state, forgeworks)!.npcSpawns.map(spawn => spawn.npcId)).toEqual(['dorran-forgemaster']);
    expect(isTownBuildingServing(state, forgeworks)).toBe(true);
    // The refuge forge beside it is untouched by the district.
    expect(townBuildingsInArea('-3,0').find(building => building.displayName === 'Cinderpost Forge')!.civicId).toBeNull();
  });

  it('sells Cinderpost’s iron tools, upgrades, Strength and Luck once its keepers arrive', () => {
    const state = fallen(); completeCore(state);
    expect(buyIronTool(state, 'iron-axe').ok).toBe(false);
    expect(buyDistrictSkillPoint(state, 'hesta-drillmaster', 'strength').ok).toBe(false);
    for (const id of ['cinderpost-waystone', 'cinderpost-forgeworks', 'cinderpost-proving-hall'] as const) completeCivic(state, id);
    expect(buyIronTool(state, 'iron-axe').ok).toBe(true);
    expect(state.tools.at(-1)!.definitionId).toBe('iron-axe');
    const strength = state.player.attributes.strength;
    expect(buyDistrictSkillPoint(state, 'hesta-drillmaster', 'strength').ok).toBe(true);
    expect(state.player.attributes.strength).toBe(strength + 1);
    expect(buyDistrictSkillPoint(state, 'hesta-drillmaster', 'health').ok).toBe(false);
    const forge = npcServiceModel(state, 'weaponsmith', 'dorran-forgemaster').offers.map(offer => offer.id);
    expect(forge).toContain('forgeworks-stock-iron-sword');
    expect(forge.some(id => id.startsWith('tool-'))).toBe(true);
  });

  it('sells Ironwatch’s finer armour, reinforcement, greater potions, packs, Health and Carry Weight', () => {
    const state = fallen(); completeCore(state);
    for (const building of CIVIC_BUILDINGS) if (building.district) completeCivic(state, building.id);
    expect(buyFineArmour(state, 'scout-boots').ok).toBe(false); // common: Garrick
    expect(buyFineArmour(state, 'iron-sabatons').ok).toBe(true);
    const boots = state.equipment.find(item => item.definitionId === 'iron-sabatons')!;
    expect(equipEquipment(state, boots.instanceId).ok).toBe(true);
    const armour = equipmentBonuses(state).armour;
    expect(reinforceArmour(state, boots.instanceId).ok).toBe(true);
    expect(equipmentBonuses(state).armour).toBe(armour + 1);
    expect(buyGreaterPotion(state, 2).ok).toBe(true); expect(state.inventory['greater-health-potion']).toBe(2);
    expect(fitPackAtQuartermaster(state).ok).toBe(true); expect(state.packRanks).toBe(1);
    expect(buyDistrictSkillPoint(state, 'sefa-quartermaster', 'carryWeight').ok).toBe(true);
    // A reinforced piece survives a save round trip.
    const loaded = migrateToCurrent(JSON.parse(JSON.stringify({ meta: { saveVersion: 120, contentVersion: CONTENT_VERSION,
      worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state }))).save.state;
    expect(loaded.equipment.find(item => item.instanceId === boots.instanceId)?.reinforced).toBe(1);
  });

  it('links a raised district waystone into the network for travel both ways', () => {
    const state = fallen(); completeCore(state);
    state.player.x = (ELARIS_WAYSTONE_TILE.x + .5) * 16;
    state.player.y = (ELARIS_WAYSTONE_TILE.y + .5) * 16;
    expect(waystoneDestinations(state).map(destination => destination.areaKey)).not.toContain('-3,0');
    completeCivic(state, 'cinderpost-waystone');
    expect(waystoneDestinations(state).map(destination => destination.name)).toContain('Cinderpost');
    expect(travelViaWaystone(state, '-3,0').ok).toBe(true);
    expect(state.currentArea.key).toBe('-3,0');
    expect(waystoneDestinations(state).map(destination => destination.areaKey)).toContain('0,0');
  });

  it('clears saved trees and crates off district ground in the schema 120 migration', () => {
    const state = createInitialState(906);
    enterWorldArea(state, -3, 0); enterWorldArea(state, 0, 0);
    const saved = state.visitedAreas['-3,0']!;
    const f = placement('cinderpost-forgeworks').footprint;
    const tree = { ...structuredClone(saved.resourceNodes[0] ?? state.resourceNodes[0]!), id: 'planted-tree', x: (f.tileX + 3) * 16, y: (f.tileY + 3) * 16 };
    saved.resourceNodes = [...saved.resourceNodes, tree];
    const old = JSON.parse(JSON.stringify({ meta: { saveVersion: 119, contentVersion: 91, worldGenVersion: 16, appVersion: 'test', savedAt: 1 }, state }));
    delete old.state.civic; delete old.state.townServices;
    const migrated = migrateToCurrent(old);
    expect(migrated.save.meta.worldGenVersion).toBe(WORLD_GEN_VERSION);
    expect(migrated.save.state.visitedAreas['-3,0']!.resourceNodes.some(node => node.id === 'planted-tree')).toBe(false);
  });

  it('opens all eight districts in order, each waystone first, each with two keepers', () => {
    const state = fallen(); completeCore(state);
    expect(DISTRICT_IDS).toHaveLength(8);
    for (const [index, district] of DISTRICTS.entries()) {
      for (const later of DISTRICTS.slice(index + 1)) expect(isDistrictOpen(state, later.id)).toBe(false);
      // After Ironwatch the charter vote picks the order; here it follows the list.
      if (isCharterDistrictId(district.id)) {
        expect(isDistrictOpen(state, district.id)).toBe(false);
        for (let pledge = 0; pledge < CHARTER_PLEDGE_TARGET; pledge++) expect(pledgeCharter(state, district.id).ok).toBe(true);
      }
      expect(isDistrictOpen(state, district.id)).toBe(true);
      const buildings = civicBuildingsInDistrict(district.id);
      const [waystone, ...rest] = buildings;
      expect(waystone!.waystone).toBeDefined();
      expect(rest).toHaveLength(2);
      expect(rest.every(building => building.npcId && building.areaKey === district.areaKey)).toBe(true);
      expect(civicLayBlockedReason(state, rest[0]!.id)).toBe(`Raise the ${waystone!.name} first.`);
      for (const building of buildings) completeCivic(state, building.id);
    }
  });

  it('places every district building beside its refuge, clear of the refuge, its door road and the through-road', () => {
    for (const district of DISTRICTS) {
      const area = townBuildingsInArea(district.areaKey);
      const refuge = area.filter(building => !building.district);
      expect(refuge.length, district.name).toBeGreaterThan(0);
      for (const building of area.filter(candidate => candidate.district === district.id)) {
        expect(building.civicId).not.toBeNull();
        const f = building.footprint;
        // The settlement through-road runs along row 85 (rows 83–87).
        expect(f.tileY + f.tilesHigh, building.displayName).toBeLessThanOrEqual(83);
        for (const other of refuge) {
          const o = other.footprint;
          const apart = f.tileX + f.tilesWide <= o.tileX - 2 || o.tileX + o.tilesWide <= f.tileX - 2
            || f.tileY + f.tilesHigh <= o.tileY - 2 || o.tileY + o.tilesHigh <= f.tileY - 2;
          expect(apart, `${building.displayName} beside ${other.displayName}`).toBe(true);
        }
      }
    }
  });

  it('sells a skill point for every live attribute somewhere', () => {
    const state = fallen(); completeCore(state);
    for (const building of CIVIC_BUILDINGS) if (building.district) completeCivic(state, building.id);
    state.coins = 100_000;
    const taught = new Map<string, NpcId>();
    for (const [npcId, attributes] of Object.entries(DISTRICT_SKILLS)) for (const attribute of attributes!) taught.set(attribute, npcId as NpcId);
    for (const attribute of ATTRIBUTE_IDS) {
      const npcId = taught.get(attribute);
      expect(npcId, attribute).toBeDefined();
      const before = state.player.attributes[attribute];
      expect(buyDistrictSkillPoint(state, npcId!, attribute), attribute).toMatchObject({ ok: true });
      expect(state.player.attributes[attribute]).toBe(before + 1);
    }
    // Every SP6 keeper has a counter with at least one offer.
    for (const building of CIVIC_BUILDINGS.filter(candidate => candidate.district && candidate.npcId)) {
      const npc = NPC_DEFINITIONS.find(candidate => candidate.id === building.npcId)!;
      expect(npcServiceModel(state, npc.service, npc.id).offers.length, npc.name).toBeGreaterThan(0);
    }
  });

  it('keeps each SP6 counter closed until its own building is complete', () => {
    const state = fallen(); completeCore(state);
    for (const building of CIVIC_BUILDINGS) if (building.district && building.district !== 'stillwater') completeCivic(state, building.id);
    expect(buyGreaterPotion(state, 1, 'maelis-infirmarian').ok).toBe(false);
    state.player.hp = 10;
    expect(restAtCloister(state).ok).toBe(false);
    completeCivic(state, 'stillwater-waystone'); completeCivic(state, 'stillwater-infirmary');
    expect(buyGreaterPotion(state, 1, 'maelis-infirmarian').ok).toBe(true);
    expect(restAtCloister(state).ok).toBe(false);
    completeCivic(state, 'stillwater-cloister');
    expect(restAtCloister(state).ok).toBe(true);
  });

  it('sells Ondine’s Rest: full health, stamina and mana, refused when already full', () => {
    const state = fallen(); completeCore(state);
    for (const building of CIVIC_BUILDINGS) if (building.district) completeCivic(state, building.id);
    Object.assign(state.player, { hp: 5, stamina: 1, mana: 0 });
    const coins = state.coins;
    expect(restAtCloister(state)).toMatchObject({ ok: true });
    expect(state.player).toMatchObject({ hp: state.player.maxHp, stamina: state.player.maxStamina, mana: state.player.maxMana });
    expect(state.coins).toBe(coins - CLOISTER_REST_PRICE);
    expect(restAtCloister(state)).toEqual({ ok: false, message: 'You are already fully rested' });
    expect(state.coins).toBe(coins - CLOISTER_REST_PRICE);
  });

  it('tunes a bow’s Draw at Isolde’s: three ranks, each adding arrow damage', () => {
    const state = fallen(); completeCore(state);
    for (const building of CIVIC_BUILDINGS) if (building.district) completeCivic(state, building.id);
    state.tools.push({ instanceId: 'test-bow', definitionId: 'bow', durability: 120, maxDurability: 120, powerRank: 0, speedRank: 0, durabilityRank: 0 });
    state.equippedToolId = 'test-bow';
    const base = playerShotDamage(state, null);
    const coins = state.coins;
    for (let rank = 1; rank <= 3; rank += 1) expect(upgradeBowDraw(state, 'test-bow').ok).toBe(true);
    expect(upgradeBowDraw(state, 'test-bow')).toEqual({ ok: false, message: 'Draw is already rank 3' });
    expect(state.coins).toBe(coins - BOW_DRAW_COSTS.reduce((sum, cost) => sum + cost, 0));
    expect(playerShotDamage(state, null)).toBe(base + 9);
    // The rank belongs to that bow: with it put away, no bonus applies.
    state.equippedToolId = null;
    expect(playerShotDamage(state, null)).toBe(base);
    // It survives a save round-trip.
    const saved = JSON.parse(JSON.stringify({ meta: { saveVersion: 146, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state }));
    expect(migrateToCurrent(saved).save.state.tools.find(tool => tool.instanceId === 'test-bow')?.drawRank).toBe(3);
  });

  it('sells the greater potions, the Beacon Blessing, charted rumours, saddlebags and a larger guild board', () => {
    const state = fallen(); completeCore(state);
    for (const building of CIVIC_BUILDINGS) if (building.district) completeCivic(state, building.id);
    expect(buyGreaterPotion(state, 2, 'maelis-infirmarian').ok).toBe(true);
    expect(state.inventory['greater-stamina-potion']).toBe(2);
    expect(buyGreaterPotion(state, 1, 'ithren-alchemist').ok).toBe(true);
    expect(state.inventory['greater-mana-potion']).toBe(1);
    expect(buyGreaterPotion(state, 1, 'vaela-lector').ok).toBe(false);

    // Beacon Blessing: one at a time, spent by the next death cache, which waits twice as long.
    expect(buyBeaconBlessing(state).ok).toBe(true);
    expect(buyBeaconBlessing(state).ok).toBe(false);
    const blessed = stashDeathCache(state, { wood: 1 }, [])!;
    expect(blessed.expiresAtTick - state.tick).toBe(DEATH_CACHE_TTL_TICKS * 2);
    expect(state.townServices.beaconBlessings).toBe(0);
    const plain = stashDeathCache(state, { wood: 1 }, [])!;
    expect(plain.expiresAtTick - state.tick).toBe(DEATH_CACHE_TTL_TICKS);

    // Pell's rumour costs less than Bram's.
    enterWorldArea(state, 1, 2);
    const coins = state.coins;
    const rumour = buyPellRumour(state);
    expect(rumour.ok).toBe(true);
    expect(coins - state.coins).toBe(PELL_RUMOURS.cost);
    expect(rumour.message).toMatch(/^Pell leans in/);

    expect(commissionBoardLimit(state, { kind: 'guild' })).toBe(GUILD_COMMISSION_LIMIT);
    expect(GUILD_COMMISSION_LIMIT).toBeGreaterThan(commissionBoardLimit(state, { kind: 'tavern' }));
  });

  it('fits saddlebags that raise every expedition haul, up to three ranks', () => {
    const state = fallen(); completeCore(state);
    for (const building of CIVIC_BUILDINGS) if (building.district) completeCivic(state, building.id);
    state.ownedCreatures.push({ id: 'creature-1', speciesId: 'tuftle', name: 'Moss', role: 'rest', assignment: null, worksiteId: null,
      nextWorkTick: 0, bondXp: 0, selectedBattleAbilityId: signatureCompanionAbility('tuftle'), housingId: null, workRemainderMs: 0 });
    expect(dispatchExpedition(state, 'creature-1', 'long-haul').ok).toBe(true);
    const haul = () => expeditionRewards(state, state.expeditions[0]!).resources[0]![1];
    const before = haul();
    for (let rank = 0; rank < 3; rank++) expect(fitSaddlebags(state).ok).toBe(true);
    expect(fitSaddlebags(state).ok).toBe(false);
    expect(state.townServices.saddlebagRanks).toBe(3);
    expect(haul()).toBeGreaterThan(before);
  });

  it('links every district waystone into the network once raised', () => {
    const state = fallen(); completeCore(state);
    for (const building of CIVIC_BUILDINGS) if (building.district && building.waystone) completeCivic(state, building.id);
    state.player.x = (ELARIS_WAYSTONE_TILE.x + .5) * 16;
    state.player.y = (ELARIS_WAYSTONE_TILE.y + .5) * 16;
    const destinations = waystoneDestinations(state).map(destination => destination.areaKey);
    for (const district of DISTRICTS) expect(destinations, district.name).toContain(district.areaKey);
  });
});
