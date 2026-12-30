import { TILE_SIZE } from '../config/platform';
import { buildableById } from '../content/buildingParts';
import { buildingCenterPx } from './buildingGeometry';
import { defenseBook, nearbyStructure, supported, takeSupply } from './defenseLegacy';
import { raidCanDamage, structureMaxHp, tryAddResource } from './gameplayCommands';
import { defenseTurretStats } from './homesteadDefense';
import { isStorageContainer } from './storageBox';
import type { BuildingState, GameState, OwnedCreatureState } from './state';

export interface RemoteRecord {
  area: string;
  cycle: number;
  defeated: number;
  total: number;
  shots: number;
  repairs: number;
  losses: number;
  held: boolean;
  awarded: boolean;
  arrows: number;
  fragments: number;
}

export function recordRemote(s: GameState, report: RemoteRecord) {
  const records = defenseBook(s).remote ??= [];
  const prior = records.findIndex(r => r.area === report.area);
  const old = records[prior];
  if (old && old.cycle >= report.cycle) return;
  // Fold unclaimed goods forward. Only the latest combat report per region is kept.
  const clear = report.defeated === report.total;
  // A clean sweep salvages up to half the volley. Waste never pays for itself.
  const arrows = clear ? Math.max(4, Math.min(24, Math.floor(report.shots / 2))) : 2;
  report.arrows = (old?.arrows ?? 0) + (report.awarded ? arrows : 0);
  report.fragments = (old?.fragments ?? 0) + (report.awarded && clear ? 1 : 0);
  if (prior < 0) records.push(report);
  else records[prior] = report;
}

export function claimRemote(s: GameState, id: string) {
  const box = nearbyStructure(s,id);
  const book = s.homesteadDefense;
  const record = book?.remote?.find(r => r.area === s.currentArea.key);
  if (!box || !isStorageContainer(box) || !book || !record)
    return {ok:false,message:'Use a local Storage Box or Warehouse to collect this base’s supplies'};
  const fragments = record.fragments;
  book.fragments += fragments;
  record.fragments = 0;
  let arrows = 0;
  while (record.arrows > 0 && tryAddResource(s,'arrow',1)) { record.arrows--; arrows++; }
  if (!arrows && !fragments) return {ok:false,message:record.arrows ? 'Bag full. Supplies remain here.' : 'Already collected'};
  return {ok:true,message:`Collected ${arrows} arrows and ${fragments} fragment${fragments===1?'':'s'} · ${record.arrows} arrows remaining`};
}

function distance(a: BuildingState, b: BuildingState) {
  const p = buildingCenterPx(a), q = buildingCenterPx(b);
  return Math.hypot(p.x-q.x,p.y-q.y)/TILE_SIZE;
}
function act(pet: OwnedCreatureState) {
  const g = pet.guard!;
  g.stamina--;
  g.actions++;
  if (g.bond < 3) { g.bond++; pet.bondXp++; }
}

// Sample one approach per attacker. Each defender and turret has a shared round
// budget across all approaches. Shots that overkill do not hit the next enemy.
export function remoteGarrison(s: GameState, area: string, buildings: readonly BuildingState[], anchor: BuildingState, duration: number) {
  const perimeter = buildings.filter(b => buildableById(b.definitionId).layer === 'boundary'
    && raidCanDamage(b,s.gameBalance) && distance(b,anchor) <= 12);
  const guns = buildings.filter(b => b.definitionId === 'turret').map(gun => {
    const stats = defenseTurretStats(s,gun);
    const quill = s.ownedCreatures.some(c => c.speciesId === 'quillfinch' && c.role === 'work'
      && c.worksiteId === gun.id && !!c.housingId && buildings.some(b => b.id === c.housingId));
    return {gun,stats,quill,spent:0};
  });
  const guards = s.ownedCreatures.flatMap(pet => {
    const g = pet.guard;
    if (!g || g.area !== area || pet.role !== 'rest') return [];
    const post = buildings.find(b => b.id === g.post);
    if (!post) return [];
    g.stamina = 12;
    g.actions = g.bond = g.next = 0;
    return [{pet,g,post}];
  });
  const attackTicks = supported(s,'bram') ? 90 : 120;
  const bonus = supported(s,'kael') ? 3 : 0;
  const recovery = supported(s,'elowen') ? 4 : 3;
  const traps = buildings.filter(b => b.fitting === 'spikes' || b.fitting === 'fire');
  const shotsCap = s.gameBalance.defense.turretAbsentRoundShots;
  const used = {shots:0, repairs:0};
  return {
    used,
    engage(index: number, hp: number, ticks: number) {
      const path = perimeter[index % perimeter.length] ?? anchor;
      if (ticks <= 0) return false;
      for (const trap of traps) {
        if (distance(path,trap) <= (trap.fitting === 'fire' ? 2 : 1.6)) hp -= trap.fitting === 'fire' ? 18 : 8;
      }
      for (const {pet,g,post} of guards) {
        if (hp <= 0 || !g.stamina || g.duty === 'repair') continue;
        if (g.duty === 'heal') {
          const ally = guards.find(a => a.g !== g && a.g.stamina < 10 && a.g.stamina > 0 && distance(post,a.post) <= 6);
          if (ally) { ally.g.stamina = Math.min(12,ally.g.stamina+recovery); act(pet); }
          continue;
        }
        if (distance(post,path) > (g.duty === 'intercept' ? 9 : g.duty === 'patrol' ? 7 : 5)) continue;
        const strikes = Math.min(g.stamina, Math.ceil(ticks/attackTicks), Math.ceil(duration/attackTicks)-g.actions);
        for (let i=0; i<strikes && hp>0; i++) {
          hp -= (g.duty === 'intercept' ? 14 : 10) + bonus;
          act(pet);
        }
      }
      for (const source of guns) {
        const {gun,stats,quill} = source;
        if (hp <= 0) break;
        if (distance(gun,path) > stats.rangeTiles) continue;
        const limit = Math.min(shotsCap, Math.ceil(duration/stats.cooldownTicks), source.spent + Math.ceil(ticks/stats.cooldownTicks));
        while (hp > 0 && source.spent < limit) {
          if (gun.turret?.ammo) gun.turret.ammo--;
          else if (!takeSupply(s,buildings,gun,'arrow',quill)) break;
          hp -= stats.damage;
          source.spent++;
          used.shots++;
        }
      }
      return hp <= 0;
    },
    repair(survivors: readonly BuildingState[]) {
      for (const {pet,g,post} of guards) {
        if (g.duty !== 'repair' || !pet.guard || !survivors.includes(post)) continue;
        const damaged = survivors.find(b => b.hp !== undefined && b.hp < (structureMaxHp(b,s.gameBalance) ?? 0)
          && distance(b,post) <= 5);
        if (!damaged || !takeSupply(s,survivors,post,'wood')) continue;
        damaged.hp = Math.min(structureMaxHp(damaged,s.gameBalance)!, damaged.hp! + 20);
        act(pet);
        used.repairs++;
      }
    },
  };
}
