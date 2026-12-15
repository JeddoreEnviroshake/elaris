import { describe, expect, it } from 'vitest';
import { RESIDENT_CHAPTERS, type RestorationTarget } from '../../src/content/residentRestoration';
import { MARA_OLD_FORGE, MARA_REFUGE } from '../../src/content/restoration';
import { LYRA_SHOP_REBUILD, LYRA_TEMPLE_STEPS } from '../../src/content/lyraTempleChapter';
import { TOWN_BUILDINGS } from '../../src/content/townBuildings';
import type { NpcId } from '../../src/content/npcs';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { npcServiceModel } from '../../src/presentation/npcServiceModel';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { enterWorldArea } from '../../src/simulation/areas';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { damageNpc } from '../../src/simulation/npcCombat';
import { npcTownInterior } from '../../src/simulation/npcPresence';
import { npcIsDead } from '../../src/simulation/npcConsequences';
import { npcMissionConversationTarget, lyraMissionTarget } from '../../src/simulation/npcQuestLocations';
import { maraChapterStep, performMaraAction, performResidentAction, performRestorationAction, residentChapterStep, restorationWaypoints } from '../../src/simulation/restoration';
import { questViews } from '../../src/simulation/progression';
import { isTownBuildingStanding, isTownBuildingServing } from '../../src/simulation/elarisFall';
import { lyraLocation, performLyraTempleAction, reconcileLyraChapter } from '../../src/simulation/temples';
import { RestorationGuide } from '../../src/ui/restorationGuide';
import type { InventoryPanel } from '../../src/ui/inventoryPanel';
import { completeCivic } from './civicHelpers';

function travel(state: GameState, target: RestorationTarget) {
  const [x, y] = target.areaKey.split(',').map(Number); enterWorldArea(state, x!, y!);
  state.player.x = Math.round((target.tileX + .5) * 16); state.player.y = Math.round((target.tileY + .5) * 16);
}
function killAtCurrentCounter(state: GameState, id: NpcId) {
  const building = TOWN_BUILDINGS.find(b => b.areaKey === state.currentArea.key && b.npcId === id)!;
  const hotspot = npcTownInterior(state, building)!.hotspots.find(p => p.kind === 'service' && p.npcId === id)!;
  state.player.x = Math.round((building.footprint.tileX + hotspot.x) * 16); state.player.y = Math.round((building.footprint.tileY + hotspot.y) * 16);
  expect(damageNpc(state, id, 1000, 'hands').killed).toBe(true);
}
function ghostWorld(id: NpcId): GameState {
  const state = createInitialState(731); killAtCurrentCounter(state, id);
  state.player.level = 8; state.restoration.fallenAtTick = state.tick;
  state.inventory.wood = 40; state.inventory.stone = 40; state.inventory.fiber = 40; state.inventory['iron-ore'] = 10;
  return state;
}
function portable(state: GameState, saveVersion = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}

describe('personal missions from the ghosts in Elaris', () => {
  it('plays Mara’s whole ghost chapter from Elaris, restores the forge, and never revives her or reopens trade', () => {
    const state = ghostWorld('mara-smith');
    expect(maraChapterStep(state)?.destination.areaKey).toBe('0,0');
    expect(questViews(state).find(q => q.id === 'mara-find')).toMatchObject({ mapAreaKey: '0,0', failed: false });
    travel(state, MARA_REFUGE); expect(performMaraAction(state, 'accept').ok).toBe(false);
    travel(state, npcMissionConversationTarget(state, 'mara-smith', MARA_REFUGE));
    const controller = new NpcDialogueController(); let view = controller.start(state, 'mara-smith');
    expect(view.npcTitle).toBe('An echo of the dead'); expect(view.choices.map(c => c.id)).toEqual(['mara-accept', 'goodbye']);
    controller.choose('mara-accept'); expect(state.restoration.maraStage).toBe('tools');
    travel(state, MARA_OLD_FORGE); expect(performMaraAction(state, 'recover-tools').ok).toBe(true);
    travel(state, maraChapterStep(state)!.destination); view = controller.start(state, 'mara-smith');
    expect(view.choices.some(c => c.id === 'mara-forge-fittings')).toBe(true);
    controller.choose('mara-forge-fittings'); expect(state.inventory['iron-ore']).toBe(7);
    travel(state, MARA_OLD_FORGE); expect(performMaraAction(state, 'repair-forge').ok).toBe(true);
    expect(performMaraAction(state, 'light-forge').ok).toBe(false);
    completeCivic(state, 'weaponsmith');
    expect(performMaraAction(state, 'light-forge').ok).toBe(true);
    const unchanged = canonicalizeGameState(state); expect(performMaraAction(state, 'light-forge').ok).toBe(false);
    expect(canonicalizeGameState(state)).toBe(unchanged);
    const forge = TOWN_BUILDINGS.find(b => b.areaKey === '0,0' && b.npcId === 'mara-smith')!;
    expect(isTownBuildingStanding(state, forge)).toBe(true); expect(isTownBuildingServing(state, forge)).toBe(false);
    expect(npcIsDead(state, 'mara-smith')).toBe(true);
    expect(questViews(state).filter(q => q.id.startsWith('mara-')).every(q => q.complete && !q.failed)).toBe(true);
    expect(npcServiceModel(state, 'weaponsmith').offers[0]?.id).toBe('shop-closed');
  });

  for (const chapter of RESIDENT_CHAPTERS) it(`${chapter.name}'s ghost keeps every adventure objective and completes their chapter in Elaris`, () => {
    const state = ghostWorld(chapter.npcId);
    for (let index = 0; index < chapter.steps.length; index++) {
      const step = residentChapterStep(state, chapter.id)!;
      if (step.conversation) {
        expect(step.target.areaKey).toBe('0,0');
        travel(state, chapter.refuge); expect(performResidentAction(state, { resident: chapter.id, step: index }).ok).toBe(false);
      } else expect(step.target).toEqual(chapter.steps[index]!.target);
      travel(state, step.target);
      const marker = questViews(state).find(q => q.id === `${chapter.id}-restoration-${step.id}`)!;
      expect(marker.failed).toBe(false); expect(marker.mapAreaKey).toBe(step.target.areaKey);
      expect(restorationWaypoints(state)).toContainEqual(step.target);
      if (step.challenge) state.questProgress.companionWins.tuftle += 1;
      if (step.trial) state.questChallenges.won.push(step.trial);
      if (step.id === 'return') completeCivic(state, chapter.buildingId);
      if (step.conversation) {
        const dialogue = new NpcDialogueController(); const view = dialogue.start(state, chapter.npcId);
        expect(view.choices.map(c => c.id)).toEqual(['resident-progress', 'goodbye']); dialogue.choose('resident-progress');
      } else expect(performResidentAction(state, { resident: chapter.id, step: index }).ok).toBe(true);
      expect(state.restoration.residents[chapter.id].step).toBe(index + 1);
    }
    const home = TOWN_BUILDINGS.find(b => b.areaKey === '0,0' && b.npcId === chapter.npcId)!;
    expect(isTownBuildingStanding(state, home)).toBe(true); expect(isTownBuildingServing(state, home)).toBe(false);
    expect(npcTownInterior(state, home)!.npcSpawns.filter(p => p.ghost)).toHaveLength(1);
    const loaded = migrateToCurrent(portable(state)).save.state;
    expect(loaded.npcConsequences.deaths).toEqual(state.npcConsequences.deaths);
    expect(loaded.restoration).toEqual(state.restoration);
    const unchanged = canonicalizeGameState(state);
    expect(performResidentAction(state, { resident: chapter.id, step: chapter.steps.length - 1 }).ok).toBe(false);
    expect(canonicalizeGameState(state)).toBe(unchanged);
  });

  it('pauses a killed Lyra before the fall, then resumes her temple story and quest teaching from Elaris', () => {
    const state = createInitialState(731); state.player.level = 4; killAtCurrentCounter(state, 'lyra-apprentice');
    expect(questViews(state).find(q => q.id === 'lyra-temple-faded')).toMatchObject({ paused: true, failed: false, mapAreaKey: null });
    expect(performLyraTempleAction(state, 0).ok).toBe(false);
    state.player.level = 8; state.restoration.fallenAtTick = state.tick;
    const target = lyraMissionTarget(state, 0)!; travel(state, target);
    const dialogue = new NpcDialogueController(); dialogue.start(state, 'lyra-apprentice');
    expect(state.unlockedMagic).toContain('lightning'); dialogue.choose('lyra-temple-progress');
    state.elementalTemples.temples.earth.entered = true; expect(reconcileLyraChapter(state)).toBe(true);
    state.elementalTemples.temples.earth.rewardClaimed = true; expect(reconcileLyraChapter(state)).toBe(true);
    expect(state.elementalTemples.lyraStep).toBe(3); expect(lyraLocation(state)).toBe('elaris');
    enterWorldArea(state, 2, 0); expect(performLyraTempleAction(state, 3).ok).toBe(false);
    travel(state, lyraMissionTarget(state, 3)!); expect(performLyraTempleAction(state, 3).ok).toBe(true);
    expect(npcServiceModel(state, 'magic-shop', 'lyra-apprentice').offers[0]?.id).toBe('shop-closed');
  });

  it('lets Lyra’s ghost dedicate the rebuilt shop without reopening trade', () => {
    const state = ghostWorld('lyra-apprentice');
    state.elementalTemples.lyraStep = LYRA_TEMPLE_STEPS.findIndex(step => step.id === LYRA_SHOP_REBUILD);
    completeCivic(state, 'magic-shop');
    expect(reconcileLyraChapter(state)).toBe(true);
    travel(state, lyraMissionTarget(state, state.elementalTemples.lyraStep)!);
    const dialogue = new NpcDialogueController();
    expect(dialogue.start(state, 'lyra-apprentice').choices).toContainEqual({ id: 'lyra-temple-progress', label: 'Dedicate the shop with Lyra' });
    const result = dialogue.choose('lyra-temple-progress');
    expect(result.kind === 'view' && result.view.text).toContain('stands in her memory');
    expect(state.elementalTemples.lyraStep).toBe(LYRA_TEMPLE_STEPS.length);
    expect(npcIsDead(state, 'lyra-apprentice')).toBe(true);
    expect(npcServiceModel(state, 'magic-shop', 'lyra-apprentice').offers[0]?.id).toBe('shop-closed');
  });

  it('recovers an existing killed resident’s partly finished chapter without resetting death, materials or rewards', () => {
    const state = createInitialState(731); state.player.level = 8; state.restoration.fallenAtTick = 0;
    travel(state, MARA_REFUGE); performMaraAction(state, 'accept');
    travel(state, MARA_OLD_FORGE); performMaraAction(state, 'recover-tools');
    travel(state, MARA_REFUGE); killAtCurrentCounter(state, 'mara-smith'); state.coins = 555;
    const loaded = migrateToCurrent(portable(state, 114)).save.state;
    expect(loaded.restoration.maraStage).toBe('fittings'); expect(loaded.coins).toBe(555);
    expect(loaded.npcConsequences).toEqual(state.npcConsequences);
    expect(maraChapterStep(loaded)?.destination.areaKey).toBe('0,0');
    expect(questViews(loaded).find(q => q.id === 'mara-fittings')?.failed).toBe(false);
    travel(loaded, MARA_REFUGE); expect(performMaraAction(loaded, 'forge-fittings').ok).toBe(false);
  });

  it('shows a playable ghost story in the rebuilding journal rather than a failed chapter', () => {
    const state = ghostWorld('mara-smith'); let panel!: HTMLElement;
    const guide = new RestorationGuide(state, action => performRestorationAction(state, action));
    guide.attachToMenu({ registerTab: (_id: string, _title: string, root: HTMLElement) => { panel = root; } } as unknown as InventoryPanel);
    guide.refresh(); expect(panel.textContent).toContain('Rebuild the town');
    Array.from(panel.querySelectorAll('button')).find(button => button.textContent === 'Mara')!.click();
    expect(panel.textContent).toContain('Mara’s ghost waits in her old Elaris forge');
    expect(panel.textContent).not.toContain('Chapter failed'); guide.destroy();
  });
});
