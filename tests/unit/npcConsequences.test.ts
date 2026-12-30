import { describe, expect, it } from 'vitest';
import { CIVIC_BUILDINGS } from '../../src/content/civicBuild';
const DISTRICT_KEEPERS = new Set(CIVIC_BUILDINGS.filter(building => building.district && building.npcId).map(building => building.npcId!));
import { NPC_DEFINITIONS, type NpcId } from '../../src/content/npcs';
import { TOWN_BUILDINGS } from '../../src/content/townBuildings';
import { RESIDENT_CHAPTERS } from '../../src/content/residentRestoration';
import { interiorColliders } from '../../src/content/interiors';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { migrateToCurrent, SaveValidationError } from '../../src/persistence/migrations';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { npcServiceModel } from '../../src/presentation/npcServiceModel';
import { enterWorldArea } from '../../src/simulation/areas';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { isTownBuildingServing, isTownBuildingStanding, townBuildingStatusLabel } from '../../src/simulation/elarisFall';
import { sellResource } from '../../src/simulation/economy';
import { damageNpc, advanceNpcCombat, npcHp, NPC_VITALS, strikeNpc } from '../../src/simulation/npcCombat';
import { npcIsDead, npcAngerLine, npcServiceBlockedReason, residentAnger } from '../../src/simulation/npcConsequences';
import { livingNpcsInArea, npcTownInterior } from '../../src/simulation/npcPresence';
import { advancePlayerArrows, autoTargetArrowAim, fireDirectionalArrow, fireLightningBolt, takePlayerArrowHits } from '../../src/simulation/playerArrows';
import { activeQuests, questViews, reconcileQuestProgress } from '../../src/simulation/progression';
import { performMaraAction, performResidentAction, restorationWaypoints } from '../../src/simulation/restoration';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { isPlayerInsideTownBuilding } from '../../src/simulation/town';
import { performLyraTempleAction } from '../../src/simulation/temples';
import { lyraMissionTarget } from '../../src/simulation/npcQuestLocations';

function portable(state: GameState, saveVersion = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}
function approach(state: GameState, id: NpcId) {
  const building = TOWN_BUILDINGS.find(building => isTownBuildingStanding(state, building)
    && npcTownInterior(state, building)?.npcSpawns.some(spawn => spawn.npcId === id && !spawn.ghost))!;
  expect(building).toBeDefined();
  const [x, y] = building.areaKey.split(',').map(Number); enterWorldArea(state, x!, y!);
  const hotspot = npcTownInterior(state, building)!.hotspots.find(hotspot => hotspot.kind === 'service' && hotspot.npcId === id)!;
  state.player.x = Math.round((building.footprint.tileX + hotspot.x) * 16);
  state.player.y = Math.round((building.footprint.tileY + hotspot.y) * 16);
  return building;
}
function kill(state: GameState, id: NpcId) {
  const building = approach(state, id);
  expect(damageNpc(state, id, 1000, 'hands').killed).toBe(true);
  return building;
}

describe('permanent residents, anger, and ghosts', () => {
  it('keeps every named death through travel, the fall and save reload; each ghost has one original shop', () => {
    const state = createInitialState(731);
    // The nine original residents; district keepers arrive only with their buildings.
    for (const npc of NPC_DEFINITIONS.filter(npc => !DISTRICT_KEEPERS.has(npc.id))) kill(state, npc.id);
    expect(residentAnger(state)).toBe(3);
    expect(Object.keys(state.npcConsequences.deaths)).toHaveLength(9);
    expect(TOWN_BUILDINGS.flatMap(b => npcTownInterior(state, b)?.npcSpawns.filter(n => n.ghost) ?? [])).toHaveLength(0);
    state.player.level = 8; reconcileQuestProgress(state);
    const ghosts = TOWN_BUILDINGS.flatMap(b => (npcTownInterior(state, b)?.npcSpawns ?? []).filter(n => n.ghost).map(n => [n.npcId, b.areaKey]));
    expect(ghosts).toHaveLength(9);
    expect(ghosts.filter(([id]) => id === 'mara-smith')).toEqual([['mara-smith', '0,0']]);
    expect(ghosts.filter(([id]) => id === 'orin-stockkeeper')).toEqual([['orin-stockkeeper', '1,0']]);
    for (const b of TOWN_BUILDINGS) expect(isTownBuildingServing(state, b)).toBe(false);
    const loaded = migrateToCurrent(JSON.parse(JSON.stringify(portable(state)))).save;
    expect(loaded.state.npcConsequences).toEqual(state.npcConsequences);
    expect(canonicalizeGameState(loaded.state)).toBe(canonicalizeGameState(state));
    for (const death of Object.values(loaded.state.npcConsequences.deaths)) expect(death?.weapon).toBe('hands');
  });

  it('uses a deliberate assault, normal strike costs, permanent wounds, and a defending resident', () => {
    const state = createInitialState(731); approach(state, 'mara-smith');
    expect(state.npcConsequences.lives['mara-smith']).toBeUndefined();
    expect(npcHp(state, 'mara-smith')).toBe(300);
    const before = state.player.stamina;
    expect(strikeNpc(state, 'mara-smith').ok).toBe(true);
    expect(npcHp(state, 'mara-smith')).toBeLessThan(NPC_VITALS['mara-smith'].hp);
    expect(state.player.stamina).toBeLessThan(before);
    expect(strikeNpc(state, 'mara-smith').ok).toBe(false);
    const life = state.npcConsequences.lives['mara-smith']!;
    expect(life.hostile).toBe(true);
    expect(advanceNpcCombat(state).changed).toBe(false);
    state.tick = life.nextAttackTick; state.player.hp = 1;
    expect(advanceNpcCombat(state).defeat?.cause).toBe('npc');
    expect(npcIsDead(state, 'mara-smith')).toBe(false);
    expect(migrateToCurrent(portable(state)).save.state.npcConsequences.lives).toEqual(state.npcConsequences.lives);
  });

  it('never attacks from another region or through a shop wall', () => {
    const state = createInitialState(731); approach(state, 'mara-smith'); expect(strikeNpc(state, 'mara-smith').ok).toBe(true);
    state.player.x = 0; state.player.y = 0; state.tick = 200;
    const hp = state.player.hp;
    expect(advanceNpcCombat(state).changed).toBe(false);
    enterWorldArea(state, 1, 1); state.tick = 400;
    expect(advanceNpcCombat(state).changed).toBe(false); expect(state.player.hp).toBe(hp);
  });

  it('escalates individual dialogue and blocks services atomically after three killings', () => {
    const state = createInitialState(731); state.coins = 1000; state.inventory.wood = 10;
    const offer = npcServiceModel(state, 'market').offers.flatMap(offer => offer.actions).find(action => action.id === 'sell-one-wood')!;
    kill(state, 'mara-smith'); expect(residentAnger(state)).toBe(1);
    expect(npcAngerLine(state, 'bram-innkeeper')).toContain('Mara');
    // Mara's counter closes with her; Strength now trains in Cinderpost.
    expect(npcServiceModel(state, 'weaponsmith', 'mara-smith').offers[0]?.id).toBe('shop-closed');
    kill(state, 'garrick-armourer'); expect(residentAnger(state)).toBe(2);
    expect(npcAngerLine(state, 'bram-innkeeper')).toContain('quiet');
    kill(state, 'kael-arena-master'); expect(residentAnger(state)).toBe(3);
    const coins = state.coins;
    expect(npcServiceBlockedReason(state, 'tavi-trader')).toContain('refuses');
    expect(offer.execute().ok).toBe(false); expect(sellResource(state, 'wood', 1).ok).toBe(false);
    expect(state.coins).toBe(coins); expect(state.inventory.wood).toBe(10);
    const dialogue = new NpcDialogueController().start(state, 'bram-innkeeper');
    expect(dialogue.text).toContain('no welcome');
    expect(npcServiceModel(state, 'tavern').offers[0]?.id).toBe('shop-closed');
    new NpcDialogueController().start(state, 'lyra-apprentice'); expect(state.unlockedMagic).not.toContain('lightning');
    state.player.level = 8; state.restoration.fallenAtTick = state.tick;
    const chapter = RESIDENT_CHAPTERS.find(chapter => chapter.id === 'tavi')!;
    enterWorldArea(state, 2, -2); state.player.x = Math.round((chapter.refuge.tileX + .5) * 16); state.player.y = Math.round((chapter.refuge.tileY + .5) * 16);
    expect(performResidentAction(state, { resident: 'tavi', step: 0 }).ok).toBe(true);
  });

  it('keeps unfinished ghost stories available and preserves completed restoration without reopening services', () => {
    const state = createInitialState(731); state.player.level = 8; state.restoration.fallenAtTick = 0;
    state.restoration.maraStage = 'rebuild'; state.inventory.wood = 20; state.inventory.stone = 20;
    kill(state, 'mara-smith');
    expect(performMaraAction(state, 'repair-forge').ok).toBe(false); expect(state.inventory.wood).toBe(20);
    expect(restorationWaypoints(state).some(target => target.label.includes('Mara'))).toBe(false);
    expect(questViews(state).find(quest => quest.id === 'mara-rebuild')).toMatchObject({ failed: false, mapAreaKey: '0,0' });
    expect(activeQuests(state).some(quest => quest.failed)).toBe(false);
    const tavi = RESIDENT_CHAPTERS.find(chapter => chapter.id === 'tavi')!;
    state.restoration.residents.tavi.step = tavi.steps.length;
    const market = kill(state, 'tavi-trader');
    expect(isTownBuildingStanding(state, market)).toBe(true);
    expect(isTownBuildingServing(state, market)).toBe(false);
    expect(isPlayerInsideTownBuilding(state)).toBe(true);
    expect(performResidentAction(state, { resident: 'tavi', step: 0 }).ok).toBe(false);
    expect(state.restoration.residents.tavi.step).toBe(tavi.steps.length);
    expect(questViews(state).filter(quest => quest.id.startsWith('tavi-restoration-')).every(quest => quest.complete && !quest.failed)).toBe(true);
  });

  it('lets an intangible ghost teach quest magic and continue the temple story without selling or training', () => {
    const state = createInitialState(731); kill(state, 'lyra-apprentice'); state.player.level = 8;
    const shop = TOWN_BUILDINGS.find(b => b.interiorId === 'elaris-magic-shop')!;
    const room = npcTownInterior(state, shop)!;
    expect(room.npcSpawns[0]?.ghost).toBe(true); expect(room.props).toHaveLength(0);
    expect(interiorColliders(room)).toHaveLength(0);
    expect(townBuildingStatusLabel(state, shop)).toContain('Haunted');
    const controller = new NpcDialogueController(); const ghost = controller.start(state, 'lyra-apprentice');
    expect(ghost.nodeId).toBe('lyra-temple-0'); expect(ghost.choices.map(c => c.id)).toEqual(['lyra-temple-progress', 'goodbye']);
    expect(state.unlockedMagic).toContain('lightning');
    const target = lyraMissionTarget(state, 0)!;
    enterWorldArea(state, 0, 0); state.player.x = (target.tileX + .5) * 16; state.player.y = (target.tileY + .5) * 16;
    expect(performLyraTempleAction(state, 0).ok).toBe(true);
    expect(npcServiceModel(state, 'magic-shop', 'lyra-apprentice').offers[0]?.id).toBe('shop-closed');
  });

  it('keeps displaced Lyra alive and reachable in Selene’s shop even if Selene is dead', () => {
    const state = createInitialState(731); kill(state, 'selene-arcanist'); state.player.level = 8;
    enterWorldArea(state, 2, 0);
    expect(livingNpcsInArea(state).map(npc => npc.id)).toContain('lyra-apprentice');
    const controller = new NpcDialogueController(); const view = controller.start(state, 'lyra-apprentice');
    expect(view.nodeId).toBe('lyra-temple-0');
    controller.choose('lyra-temple-progress'); expect(state.elementalTemples.lyraStep).toBe(1);
    expect(state.unlockedMagic).toContain('lightning');
    expect(npcServiceModel(state, 'magic-shop', 'lyra-apprentice').offers[0]?.id).not.toBe('shop-closed');
  });

  it('starts a fight when Bolt hits a neutral resident and passes harmlessly through their ghost', () => {
    const state = createInitialState(731); approach(state, 'mara-smith'); state.unlockedMagic = ['lightning'];
    state.gameBalance.lightning.damageByTarget.creature = 200;
    const target = livingNpcsInArea(state).find(npc => npc.id === 'mara-smith')!;
    const aim = { x: target.x - state.player.x, y: target.y - state.player.y };
    function cast() {
      state.actionCooldownUntilTick = 0; state.player.mana = state.player.maxMana;
      expect(fireLightningBolt(state, aim).ok).toBe(true);
      for (let i = 0; i < 20; i++) { state.tick++; advancePlayerArrows(state); }
      return takePlayerArrowHits(state).find(hit => hit.kind === 'npc');
    }
    expect(cast()).toMatchObject({ id: target.id, damage: 200, killed: false });
    expect(npcHp(state, target.id)).toBe(100);
    expect(state.npcConsequences.lives[target.id]?.hostile).toBe(true);
    expect(cast()).toMatchObject({ id: target.id, damage: 100, killed: true });
    expect(state.npcConsequences.deaths[target.id]?.weapon).toBe('lightning');
    state.restoration.fallenAtTick = state.tick;
    expect(cast()).toBeUndefined();
  });

  it('can lock a neutral resident with a bow and save the shot in flight', () => {
    const state = createInitialState(731);
    approach(state, 'mara-smith');
    state.tools = [{ instanceId: 'bow', definitionId: 'bow', durability: 100, maxDurability: 100,
      powerRank: 0, speedRank: 0, durabilityRank: 0 }];
    state.equippedToolId = 'bow';
    state.inventory.arrow = 1;
    const lock = { kind: 'npc', id: 'mara-smith' } as const;
    const aim = autoTargetArrowAim(state, { x: 0, y: 1 }, 0, lock);
    expect(aim.target).toEqual(lock);
    expect(fireDirectionalArrow(state, aim.direction, aim.pitchDegrees, aim.target).ok).toBe(true);
    const loaded = migrateToCurrent(portable(state)).save.state;
    expect(loaded.playerArrowFlight?.arrows[0]?.homing).toEqual(lock);
    for (let i = 0; i < 20; i++) { loaded.tick++; advancePlayerArrows(loaded); }
    expect(takePlayerArrowHits(loaded).find(hit => hit.kind === 'npc')).toMatchObject({ id: lock.id, killed: false });
    expect(npcHp(loaded, lock.id)).toBeLessThan(NPC_VITALS[lock.id].hp);
    expect(loaded.npcConsequences.lives[lock.id]?.hostile).toBe(true);
  });

  it('preserves the health fraction and retaliation timing of wounded residents from older saves', () => {
    const state = createInitialState(731);
    state.npcConsequences.lives['mara-smith'] = { hp: 24, hostile: true, nextAttackTick: 90 };
    const loaded = migrateToCurrent(portable(state, 134)).save.state;
    expect(loaded.npcConsequences.lives['mara-smith']).toEqual({ hp: 120, hostile: true, nextAttackTick: 90 });
  });

  it('migrates existing worlds with all residents alive and rejects malformed or contradictory death records', () => {
    const old = createInitialState(731); old.restoration.fallenAtTick = 0; old.restoration.maraStage = 'returned'; old.coins = 555;
    const input = portable(old, 113) as any; delete input.state.npcConsequences;
    const migrated = migrateToCurrent(input).save;
    expect(migrated.state.npcConsequences).toEqual({ lives: {}, deaths: {}, seenGhosts: [] });
    expect(migrated.state.coins).toBe(555); expect(migrated.state.restoration.maraStage).toBe('returned');
    kill(migrated.state, 'mara-smith');
    const corrupt = structuredClone(portable(migrated.state));
    corrupt.state.npcConsequences.lives['mara-smith']!.hp = 10;
    expect(() => migrateToCurrent(corrupt)).toThrow(SaveValidationError);
  });
});
