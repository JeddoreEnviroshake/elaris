import { TILE_SIZE } from '../config/platform';
import { LYRA_TEMPLE_STEPS } from '../content/lyraTempleChapter';
import { RESIDENT_CHAPTERS } from '../content/residentRestoration';
import { buildingCenterPx } from './buildingGeometry';
import { hasElarisFallen, isCivicRebuilt } from './elarisFall';
import { npcServiceBlockedReason } from './npcConsequences';
import { reconcileResourceStacks } from './inventoryStacks';
import { isStorageContainer, storageBoxContents } from './storageBox';
import type { BuildingState, GameState } from './state';
import type { HomesteadDefense } from './homesteadDefense';

export const SUPPORT = {
  mara: 'Mara · iron bracing reduces wall damage by 15%',
  garrick: 'Garrick · trained crews deal +2 turret damage',
  kael: 'Kael · guard drills add 3 damage per strike',
  lyra: 'Lyra · tuned Elarium towers reach 2 tiles farther',
  elowen: 'Elowen · medics recover 4 stamina instead of 3',
  tavi: 'Tavi · supply contracts extend box range to 14 tiles',
  bram: 'Bram · preparation meals shorten defender cooldowns by 0.5 seconds',
};
export type Support = keyof typeof SUPPORT;

export function supportAvailable(s: GameState, id: Support): boolean {
  if (!hasElarisFallen(s)) return false;
  if (id === 'mara') return s.restoration.maraStage === 'returned' && isCivicRebuilt(s,'weaponsmith')
    && !npcServiceBlockedReason(s,'mara-smith');
  if (id === 'lyra') return s.elementalTemples.lyraStep === LYRA_TEMPLE_STEPS.length && isCivicRebuilt(s,'magic-shop')
    && !npcServiceBlockedReason(s,'lyra-apprentice');
  const chapter = RESIDENT_CHAPTERS.find(c => c.id === id)!;
  return s.restoration.residents[id].step === chapter.steps.length && isCivicRebuilt(s,chapter.buildingId)
    && !npcServiceBlockedReason(s,chapter.npcId);
}
export function supported(s: GameState, id: Support) {
  return !!s.homesteadDefense?.support?.includes(id) && supportAvailable(s,id);
}
export function defenseBook(s: GameState): HomesteadDefense {
  return s.homesteadDefense ??= { owned:[], streak:0, fragments:0 };
}
export function toggleSupport(s: GameState, id: Support) {
  if (!Object.hasOwn(SUPPORT,id) || !supportAvailable(s,id)) return {ok:false,message:'Finish the resident’s chapter and reopen their service first'};
  const book = defenseBook(s);
  const list = book.support ??= [];
  if (list.includes(id)) book.support = list.filter(v => v !== id);
  else list.push(id);
  return {ok:true,message:supported(s,id) ? 'Resident support active' : 'Resident support paused'};
}

export const RUNES = {
  fireball: 'Fireball · +6 shot damage',
  levitation: 'Levitation · +3 range',
  shield: 'Shield · 20% less wall damage across this area',
  gale: 'Gale · 25% shorter cooldown',
};
export type Rune = keyof typeof RUNES;
export function towerRunes(s: GameState) {
  return (Object.keys(RUNES) as Rune[]).filter(id => s.unlockedMagic.includes(id));
}
export function nearbyStructure(s: GameState, id: string) {
  return s.buildings.find(b => {
    if (b.id !== id) return false;
    const p = buildingCenterPx(b);
    return Math.hypot(p.x-s.player.x,p.y-s.player.y) <= 7*TILE_SIZE;
  });
}
export function installTower(s: GameState, id: string) {
  const b = nearbyStructure(s,id);
  if (!b || b.definitionId !== 'turret' || b.fitting || !towerRunes(s).length)
    return {ok:false,message:'Choose an unfitted turret and learn a Temple spell'};
  if (!s.inventory.cornerstone) return {ok:false,message:'Need 1 Elarium'};
  s.inventory.cornerstone--;
  reconcileResourceStacks(s,'cornerstone');
  b.fitting = 'tower';
  return {ok:true,message:'Elarium tower installed'};
}
export function towerHeat(buildings: readonly BuildingState[]) {
  return buildings.some(b => b.fitting === 'tower') ? 1 : 0;
}
export function designateSupply(s: GameState, id: string) {
  const box = nearbyStructure(s,id);
  if (!box || !isStorageContainer(box)) return {ok:false,message:'Move within seven tiles of a storage box'};
  if (box.defenseSupply) delete box.defenseSupply;
  else box.defenseSupply = true;
  return {ok:true,message:box.defenseSupply ? 'Arrows and repair wood available to defenders' : 'Defense supply paused'};
}
export function supplyInRange(s: GameState, box: BuildingState, post: BuildingState, quillfinch = false) {
  if (!isStorageContainer(box) || (!box.defenseSupply && !quillfinch)) return false;
  const origin = buildingCenterPx(post), p = buildingCenterPx(box);
  const reach = box.defenseSupply && supported(s,'tavi') ? 14 : 8;
  return Math.hypot(origin.x-p.x,origin.y-p.y) <= TILE_SIZE*reach;
}

export function takeSupply(s: GameState, buildings: readonly BuildingState[], post: BuildingState,
  resource: 'wood'|'arrow', quillfinch = false) {
  for (const box of buildings) {
    if (!box.storage?.[resource] || !supplyInRange(s,box,post,quillfinch)) continue;
    storageBoxContents(box).inventory[resource]--;
    storageBoxContents(box);
    return true;
  }
  return false;
}

export const HONORS = {
  first: 'Dawn banner · first victory',
  streak: 'Vigil banner · three consecutive victories',
  mastery: 'Gilded crest · ten victories',
  commander: 'Commander’s standard',
  burrower: 'Burrower’s crystal',
  colossus: 'Colossus gauntlet',
};
export type Honor = keyof typeof HONORS;
export function earnedHonors(book?: HomesteadDefense): Honor[] {
  const earned = new Set<Honor>(book?.honors);
  if (book?.wins || book?.streak || (book?.last?.stars && book.last.kills)) earned.add('first');
  if ((book?.streak ?? 0) >= 3) earned.add('streak');
  if ((book?.wins ?? 0) >= 10) earned.add('mastery');
  for (const trophy of book?.trophies ?? []) earned.add(trophy);
  return [...earned];
}
export interface DisplayPiece { honor: Honor; area: string; post: string }
export const displayPreview = new WeakMap<GameState, DisplayPiece>();
export function displayHonor(s: GameState, honor: Honor, post: string, mode: 'preview'|'place'|'recall') {
  const book = s.homesteadDefense;
  if (!book || !earnedHonors(book).includes(honor)) return {ok:false,message:'Earn this decoration first'};
  const placed = book.displays ?? [];
  if (mode === 'recall') {
    displayPreview.delete(s);
    book.displays = placed.filter(d => d.honor !== honor);
    return {ok:true,message:'Decoration returned to collection'};
  }
  const b = nearbyStructure(s,post);
  if (!b) return {ok:false,message:'Choose a nearby structure'};
  const area = s.currentArea.key;
  const piece = {honor,area,post};
  if (mode === 'preview') {
    const old = displayPreview.get(s);
    if (old && old.area === area && old.post === post && old.honor === honor) {
      displayPreview.delete(s);
      return {ok:true,message:'Preview canceled'};
    }
    displayPreview.set(s,piece);
    return {ok:true,message:'Close the menu to view the ghost. Preview again to cancel.'};
  }
  book.displays = placed.filter(d => d.honor !== honor && !(d.area === area && d.post === post));
  book.displays.push(piece);
  displayPreview.delete(s);
  return {ok:true,message:'Decoration placed. Previous display returned to collection.'};
}
export function releaseDisplay(s: GameState, post: string) {
  const book = s.homesteadDefense;
  if (book?.displays) book.displays = book.displays.filter(d => d.post !== post);
  if (displayPreview.get(s)?.post === post) displayPreview.delete(s);
}
