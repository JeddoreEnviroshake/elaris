import { describe, expect, it } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { TICKS_PER_SECOND } from '../../src/config/balance';
import { TILE_SIZE } from '../../src/config/platform';
import { CIVIC_BUILDINGS, CIVIC_LAYS_PER_DAY, CORNERSTONE_RAIDER_KILLS, civicBuildingTotalLays } from '../../src/content/civicBuild';
import { createOpeningChapter } from '../../src/content/onboarding';
import { LYRA_SHOP_REBUILD, LYRA_TEMPLE_STEPS } from '../../src/content/lyraTempleChapter';
import { townBuildingsInArea } from '../../src/content/townBuildings';
import { migrateToCurrent, SaveValidationError } from '../../src/persistence/migrations';
import {
  civicDay, civicLayBlockedReason, civicLaysLeftToday, civicProgress, isCivicBuildingComplete, layCivicPiece,
  nearbyCivicBuilding, recordCivicRaiderKill,
} from '../../src/simulation/civicBuild';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { isTownBuildingServing, isTownBuildingStanding, townBuildingStatusLabel } from '../../src/simulation/elarisFall';
import { npcTownInterior } from '../../src/simulation/npcPresence';
import { lyraMissionTarget, npcMissionConversationTarget } from '../../src/simulation/npcQuestLocations';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { npcServiceModel } from '../../src/presentation/npcServiceModel';
import { questViews } from '../../src/simulation/progression';
import { reconcileRestoration, residentChapterStep } from '../../src/simulation/restoration';
import { areaSites, siteContainerLoot } from '../../src/simulation/sites';
import { sellResource } from '../../src/simulation/economy';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { enterWorldArea } from '../../src/simulation/areas';
import { completeCivic } from './civicHelpers';

function fallen(): GameState {
  const state = createInitialState(612); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; reconcileRestoration(state); return state;
}
function stocked(state: GameState): GameState {
  state.inventory.fiber = 300; state.inventory.wood = 300; state.inventory.stone = 400;
  state.inventory['iron-ingot'] = 150; state.inventory.cornerstone = 10;
  return state;
}
/** Advance whole survival cycles: the single-player "day". */
function nextDay(state: GameState): void {
  const day = civicDay(state);
  while (civicDay(state) === day) state.tick += TICKS_PER_SECOND * 30;
}
function portable(state: GameState, saveVersion = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}

describe('the civic rebuild of Elaris (single player)', () => {
  it('needs the fall, the stage material and an Elarium, and spends exactly that', () => {
    const before = stocked(createInitialState(612));
    expect(layCivicPiece(before, 'market').ok).toBe(false);
    const state = fallen();
    expect(civicLayBlockedReason(state, 'market')).toContain('Elarium');
    stocked(state);
    const result = layCivicPiece(state, 'market');
    expect(result.ok).toBe(true);
    expect(state.inventory.fiber).toBe(270); expect(state.inventory.cornerstone).toBe(9);
    expect(civicProgress(state, 'market')).toMatchObject({ laid: 1, stagesDone: 1, complete: false });
    expect(state.civic.yourLays.market).toBe(1);
  });

  it('cures a filled stage until the next day and caps lays per day', () => {
    const state = stocked(fallen());
    expect(layCivicPiece(state, 'market').ok).toBe(true);
    const curing = structuredClone(state.inventory);
    expect(layCivicPiece(state, 'market')).toMatchObject({ ok: false });
    expect(civicLayBlockedReason(state, 'market')).toContain('mortar');
    expect(state.inventory).toEqual(curing);
    // Other buildings are open while one cures, up to the day's cap.
    expect(layCivicPiece(state, 'church').ok).toBe(true);
    expect(layCivicPiece(state, 'tavern').ok).toBe(true);
    expect(civicLaysLeftToday(state)).toBe(0);
    expect(civicLayBlockedReason(state, 'armoury')).toContain(`${CIVIC_LAYS_PER_DAY} pieces today`);
    nextDay(state);
    expect(civicLaysLeftToday(state)).toBe(CIVIC_LAYS_PER_DAY);
    expect(layCivicPiece(state, 'market').ok).toBe(true);
    expect(civicProgress(state, 'market').stagesDone).toBe(2);
  });

  it('completes a building over four days, brings its keeper home and closes the refuge counter', () => {
    const state = stocked(fallen());
    const home = townBuildingsInArea('0,0').find(building => building.id === 'market')!;
    const refuge = townBuildingsInArea('2,-2').find(building => building.id === 'market')!;
    expect(isTownBuildingStanding(state, home)).toBe(false); expect(isTownBuildingServing(state, refuge)).toBe(true);
    for (let stage = 0; stage < 4; stage++) {
      expect(townBuildingStatusLabel(state, home)).toBe(stage === 0 ? 'Market (ruined) · Rebuild it' : 'Market · Being rebuilt');
      expect(layCivicPiece(state, 'market').ok).toBe(true);
      nextDay(state);
    }
    expect(isCivicBuildingComplete(state, 'market')).toBe(true);
    expect(isTownBuildingServing(state, home)).toBe(true); expect(isTownBuildingServing(state, refuge)).toBe(false);
    expect(townBuildingStatusLabel(state, home)).toBe('Tavi’s Market · Restored');
    expect(layCivicPiece(state, 'market').ok).toBe(false);
    // Tavi's chapter conversations now happen at her Elaris counter.
    const step = residentChapterStep(state, 'tavi')!;
    expect(step.conversation).toBe(true); expect(step.target.areaKey).toBe('0,0');
    expect(npcMissionConversationTarget(state, 'tavi-trader', step.target).label).toBe('Tavi in Elaris');
  });

  it('brings Lyra home from Sylvaren when the magic shop is rebuilt', () => {
    const state = fallen();
    const sylvaren = townBuildingsInArea('2,0').find(building => building.id === 'magic-shop')!;
    const hasLyra = () => npcTownInterior(state, sylvaren)!.npcSpawns.some(spawn => spawn.npcId === 'lyra-apprentice');
    expect(hasLyra()).toBe(true);
    completeCivic(state, 'magic-shop');
    expect(hasLyra()).toBe(false);
    const shop = townBuildingsInArea('0,0').find(building => building.id === 'magic-shop')!;
    expect(isTownBuildingServing(state, shop)).toBe(true);
    expect(isTownBuildingStanding(state, sylvaren)).toBe(true);
  });

  it('continues an Air-report save through the civic worksite, homecoming, and elemental purchases', () => {
    const old = stocked(fallen());
    const rebuild = LYRA_TEMPLE_STEPS.findIndex(step => step.id === LYRA_SHOP_REBUILD);
    old.elementalTemples.lyraStep = rebuild;
    old.coins = 500;
    const state = migrateToCurrent(portable(old, 143)).save.state;
    const dialogue = new NpcDialogueController();
    expect(state.elementalTemples.lyraStep).toBe(rebuild);
    expect(questViews(state).find(quest => quest.id === 'lyra-temple-shop-rebuild')).toMatchObject({ mapAreaKey: '0,0', complete: false });
    expect(dialogue.start(state, 'selene-arcanist').text).toContain('Magic Shop worksite');
    expect(lyraMissionTarget(state, rebuild)).toMatchObject({ areaKey: '0,0', tileX: 84, tileY: 79 });
    const stock = () => npcServiceModel(state, 'magic-shop', 'lyra-apprentice').offers;
    expect(stock().map(offer => offer.id)).not.toContain('potion-greater-mana-potion');

    for (let stage = 0; stage < 4; stage++) {
      expect(layCivicPiece(state, 'magic-shop').ok).toBe(true);
      nextDay(state);
    }
    expect(dialogue.start(state, 'selene-arcanist').nodeId).not.toMatch(/^lyra-temple-/);
    const target = lyraMissionTarget(state, state.elementalTemples.lyraStep)!;
    expect(target).toMatchObject({ areaKey: '0,0', label: 'Lyra in Elaris' });
    state.player.x = (target.tileX + .5) * TILE_SIZE;
    state.player.y = (target.tileY + .5) * TILE_SIZE;
    expect(dialogue.start(state, 'lyra-apprentice').choices).toContainEqual({ id: 'lyra-temple-progress', label: 'Open the shop with Lyra' });
    expect(stock().map(offer => offer.id)).not.toContain('potion-greater-mana-potion');
    dialogue.choose('lyra-temple-progress');
    expect(state.elementalTemples.lyraStep).toBe(LYRA_TEMPLE_STEPS.length);
    expect(questViews(state).find(quest => quest.id === 'lyra-temple-shop-return')?.complete).toBe(true);
    expect(state.elementalTemples.temples.water.secretClaimed).toBe(false);
    expect(stock().map(offer => offer.id)).toEqual(expect.arrayContaining(['stock-magic-shop-arcane-dust', 'stock-magic-shop-lens']));
    const buy = stock().find(offer => offer.id === 'potion-greater-mana-potion')!.actions[0]!;
    expect(buy.execute().ok).toBe(true);
    expect(state.inventory['greater-mana-potion']).toBe(1);
    expect(state.coins).toBe(380);
    enterWorldArea(state, 2, 0);
    expect(buy.execute().ok).toBe(false);
    expect(migrateToCurrent(portable(state)).save.state.elementalTemples.lyraStep).toBe(LYRA_TEMPLE_STEPS.length);
  });

  it('finds the building whose outline the player stands beside', () => {
    const state = fallen();
    const market = townBuildingsInArea('0,0').find(building => building.id === 'market')!;
    state.player.x = (market.footprint.tileX + 2) * 16; state.player.y = (market.footprint.tileY - 1) * 16;
    expect(nearbyCivicBuilding(state)?.id).toBe('market');
    state.player.x = 20 * 16; state.player.y = 20 * 16;
    expect(nearbyCivicBuilding(state)).toBeNull();
    expect(nearbyCivicBuilding(createInitialState(612))).toBeNull();
  });

  it('pays Elarium on counters: raider kills, strongboxes, and never at the market', () => {
    const state = fallen();
    for (let kill = 1; kill < CORNERSTONE_RAIDER_KILLS; kill++) expect(recordCivicRaiderKill(state, 100, 100)).toBe(false);
    expect(recordCivicRaiderKill(state, 100, 100)).toBe(true);
    expect(state.groundDrops.some(drop => drop.resource === 'cornerstone' && drop.amount === 1)).toBe(true);
    expect(state.civic.raiderKills).toBe(0);
    enterWorldArea(state, 2, 1);
    const site = areaSites(state.seed, state.currentArea, state.gameBalance.outlands.sitesPerArea)[0];
    if (site) {
      const strongbox = site.containers.findIndex(container => container.strongbox);
      const loot = siteContainerLoot(state.seed, site.id, strongbox, 0, 3, false);
      expect(loot.resources).toContainEqual(['cornerstone', 1]);
    }
    state.inventory.cornerstone = 2;
    expect(sellResource(state, 'cornerstone', 1).ok).toBe(false);
    expect(state.inventory.cornerstone).toBe(2);
  });

  it('migrates schema 119: restored buildings start complete and the bag gains the new items', () => {
    const state = fallen();
    state.restoration.maraStage = 'returned';
    state.restoration.residents.tavi.step = 6; // returned
    state.restoration.residents.bram.step = 6; // the old repair was paid
    state.restoration.residents.elowen.step = 4; // before the repair
    const old = JSON.parse(JSON.stringify(portable(state, 119)));
    delete old.state.civic;
    for (const id of ['cornerstone', 'minor-health-potion', 'greater-mana-potion']) {
      delete old.state.inventory[id]; delete old.state.inventoryStacks[id]; delete old.state.gameBalance.bagWeight.itemHundredths[id];
    }
    const migrated = migrateToCurrent(old).save.state;
    expect(migrated.inventory.cornerstone).toBe(0); expect(migrated.inventoryStacks['minor-health-potion']).toEqual([]);
    expect(migrated.gameBalance.bagWeight.itemHundredths.cornerstone).toBe(300);
    const total = (id: string) => civicBuildingTotalLays(CIVIC_BUILDINGS.find(building => building.id === id)!);
    expect(migrated.civic.lays).toMatchObject({ weaponsmith: total('weaponsmith'), market: total('market'), tavern: total('tavern'), church: 0, arena: 0 });
    const market = townBuildingsInArea('0,0').find(building => building.id === 'market')!;
    expect(isTownBuildingServing(migrated, market)).toBe(true);
  });

  it('rejects corrupt ledgers and keeps the hash stable mid-build', () => {
    const state = stocked(fallen());
    expect(layCivicPiece(state, 'arena').ok).toBe(true);
    const hash = canonicalizeGameState(state);
    expect(canonicalizeGameState(migrateToCurrent(JSON.parse(JSON.stringify(portable(state)))).save.state)).toBe(hash);
    for (const corrupt of [
      (s: GameState) => { s.civic.lays.market = 99; },
      (s: GameState) => { s.civic.yourLays.church = 1; },
      (s: GameState) => { (s.civic.lays as Record<string, number>)['invented'] = 0; },
      (s: GameState) => { s.civic.laysToday = -1; },
      (s: GameState) => { (s.civic.filledOnDay as Record<string, unknown>).market = 1.5; },
    ]) {
      const copy = structuredClone(state); corrupt(copy);
      expect(() => migrateToCurrent(JSON.parse(JSON.stringify(portable(copy))))).toThrow(SaveValidationError);
    }
  });
});
