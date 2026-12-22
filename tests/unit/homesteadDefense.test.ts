import { describe, expect, it } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { assertValidPortableSave } from '../../src/persistence/migrations';
import { RAID_RISE_TICKS, advanceRaid, currentAreaRaidWave, damageRaider, defenseForecast } from '../../src/simulation/raids';
import { defeatProgress } from '../../src/ui/homesteadDefense';
import { exchangeDefenseFragment, buyDefenseUpgrade, defenseTurretStats, hollowWallDamage } from '../../src/simulation/homesteadDefense';
import { enterWorldArea } from '../../src/simulation/areas';
import type { GameState } from '../../src/simulation/state';
import { enclosedEnvironment } from './helpers/buildings';
import { createOrdinaryState } from './helpers/ordinaryWorld';
import { advanceGarrison, fitDefense, nextEvent, pendingBoss, postDefender, readyBoss, siegeRoster } from '../../src/simulation/siege';
import { damageStructure, setCreatureRole, structureMaxHp } from '../../src/simulation/gameplayCommands';
import { blockingBoundary } from '../../src/simulation/raids';
import { acquireWildCreature } from '../../src/simulation/creatureAcquisition';
import { TILE_SIZE } from '../../src/config/platform';
import { leveledRaiderDefinition } from '../../src/config/balance';
import { SiegeArt } from '../../src/three/siegeArt';
import { Group } from 'three';
import { resolveAbsentBaseRaids } from '../../src/simulation/raids';
import { storageBoxContents } from '../../src/simulation/storageBox';
import { claimRemote, remoteGarrison } from '../../src/simulation/remoteDefense';
import { designateSupply, displayHonor, earnedHonors, installTower, supportAvailable, supported, toggleSupport } from '../../src/simulation/defenseLegacy';
import { completeCivic, completeAllCivic } from './civicHelpers';
import { RESIDENT_CHAPTERS } from '../../src/content/residentRestoration';
import { LYRA_TEMPLE_STEPS } from '../../src/content/lyraTempleChapter';

function base(seed = 7) {
  const s = createOrdinaryState(seed);
  s.buildings = enclosedEnvironment(10, 10, 3, 2);
  s.buildings.push({ id: 'building-901', definitionId: 'air-purifier', tileX: 11, tileY: 10 },
    { id: 'building-902', definitionId: 'bed', tileX: 11, tileY: 11 });
  const r = s.gameBalance.raid;
  s.tick = (2 * r.safePhaseSeconds + r.dangerPhaseSecondsByThreat.fog + r.spawnDelaySeconds) * 60;
  return s;
}
function dawn(s: GameState) {
  const r = s.gameBalance.raid;
  s.tick = (2 * r.safePhaseSeconds + r.dangerPhaseSecondsByThreat.fog + r.dangerPhaseSecondsByThreat.raid) * 60;
  advanceRaid(s);
  return s.homesteadDefense?.last;
}
function reload(state: GameState) {
  const meta = { saveVersion: SAVE_SCHEMA_VERSION, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION,
    appVersion: 'test', savedAt: 1 };
  return assertValidPortableSave(JSON.parse(JSON.stringify({ meta, state }))).state;
}

describe('homestead defense', () => {
  it('pays once across validated reloads and counts the actual roster despite chipped walls', () => {
    let s = base();
    advanceRaid(s);
    s = reload(s);
    s.tick = Math.max(...s.raidEmergences!.map(e => e.emergesAtTick));
    advanceRaid(s);
    expect(s.raiders.length).toBeGreaterThan(1);
    const others = { ...s.raiders[0]!, id: 'roaming', roaming: true };
    s.raiders.push(others);
    damageRaider(s, others, 9999, 'turret');
    [...s.raiders].forEach((enemy, index) => damageRaider(s, enemy, 9999, index ? 'companion' : 'turret'));
    s.buildings.find(b => b.definitionId === 'wood-wall')!.hp = 1;
    const coins = s.coins;
    const report = dawn(s)!;
    expect(report).toMatchObject({ stars: 3, coins: 40, turret: 1, companion: report.total - 1, xp: 40, fragments: 4 });
    expect(s.coins).toBeGreaterThanOrEqual(coins + 20);
    s = reload(s);
    const paid = s.coins;
    advanceRaid(s);
    expect(s.coins).toBe(paid);
    expect(s.homesteadDefense).toMatchObject({ fragments: 4, streak: 1 });
  });
  it('raises spare Hollow, has them all up with a minute left, and asks only for the count', () => {
    let s = base();
    const raid = s.gameBalance.raid;
    raid.dangerPhaseSecondsByThreat.raid = 120; // the published night
    raid.spawnDelaySeconds = 0;
    s.tick = (2 * raid.safePhaseSeconds + raid.dangerPhaseSecondsByThreat.fog) * 60;
    const dawnTick = s.tick + 120 * 60;
    const asked = currentAreaRaidWave(s, 0).length;
    advanceRaid(s);
    const round = s.homesteadDefense!.active!;
    expect(round.needed).toBe(asked);
    expect(round.enemies.length).toBeGreaterThanOrEqual(asked + 2);
    expect(Math.max(...s.raidEmergences!.map(e => e.emergesAtTick)) + RAID_RISE_TICKS).toBeLessThanOrEqual(dawnTick - 60 * 60);
    rise(s);
    expect(s.raiders).toHaveLength(round.enemies.length);
    [...s.raiders].slice(0, asked).forEach(enemy => damageRaider(s, enemy, 9999));
    s = reload(s);
    expect(defeatProgress(s.homesteadDefense!.active!)).toBe(`${asked}/${asked} ✓`);
    damageRaider(s, s.raiders[0]!, 9999);
    expect(defeatProgress(s.homesteadDefense!.active!)).toBe(`${asked}/${asked} ✓`);
    expect(dawn(s)).toMatchObject({ stars: 3, needed: asked, kills: asked + 1 });
    expect(() => reload(s)).not.toThrow();
  });
  it.each([['bed', 1, 2], ['wood-wall', 2, 3], ['air-purifier', 0, 0]] as const)(
    'rates a lost %s', (part, stars, fragments) => {
      const s = base();
      advanceRaid(s); rise(s);
      damageRaider(s,s.raiders[0]!,9999);
      s.buildings = s.buildings.filter(b => b.definitionId !== part);
      expect(dawn(s)).toMatchObject({ stars, fragments });
    });
  it('forfeits on departure even if the player returns', () => {
    const s = base();
    advanceRaid(s);
    enterWorldArea(s, 1, 0);
    enterWorldArea(s, 0, 0);
    expect(dawn(s)).toMatchObject({ left: true, stars: 0, fragments: 0 });
  });
  it('does not pay for wilderness attacks', () => {
    const s = base();
    s.buildings = [];
    advanceRaid(s);
    expect(dawn(s)).toBeUndefined();
  });
  it('prices permanent upgrades once and forecasts the loaded volley', () => {
    const s = base();
    const gun = { id: 'building-903', definitionId: 'turret' as const, tileX: 9, tileY: 9, turret: { ammo: 0, nextFireTick: 0 } };
    s.buildings.push(gun);
    expect(defenseForecast(s, 1)).toMatchObject({ eligible: true, power: 0, empty: 1 });
    const original = defenseTurretStats(s, gun);
    expect(buyDefenseUpgrade(s, 'walls').ok).toBe(false);
    s.homesteadDefense = { fragments: 45, owned: [], streak: 0 };
    expect(buyDefenseUpgrade(s, 'walls').ok).toBe(true);
    expect(buyDefenseUpgrade(s, 'walls').ok).toBe(false);
    expect(hollowWallDamage(s, 100)).toBe(75);
    expect(buyDefenseUpgrade(s, 'mechanism').ok).toBe(true);
    expect(buyDefenseUpgrade(s, 'quickDraw').ok).toBe(true);
    expect(s.homesteadDefense.fragments).toBe(0);
    gun.turret.ammo = 1;
    expect(defenseForecast(s, 1).power).toBe(Math.ceil(original.damage * 1.25));
    expect(defenseTurretStats(s, gun).cooldownTicks).toBeLessThan(original.cooldownTicks);
    expect(reload(s).homesteadDefense).toEqual(s.homesteadDefense);
    s.homesteadDefense.fragments = -1;
    expect(() => reload(s)).toThrow(/fragments/);
  });
});


function prepared(wins = 0, seed = 7) {
  const s = base(seed);
  s.player.x = 11 * TILE_SIZE;
  s.player.y = 11 * TILE_SIZE;
  s.inventory.wood = 40;
  s.inventory['iron-ingot'] = 10;
  s.homesteadDefense = { wins, owned: [], fragments: 0, streak: 0 };
  s.tick -= (s.gameBalance.raid.spawnDelaySeconds + 1)*60;
  return s;
}
function start(s: GameState) {
  s.tick += (s.gameBalance.raid.spawnDelaySeconds + 1)*60;
  advanceRaid(s);
}
function rise(s: GameState) {
  s.tick = Math.max(...s.raidEmergences!.map(e => e.emergesAtTick));
  advanceRaid(s);
  s.tick += 36;
  s.tick += (12 - s.tick % 12) % 12;
}
describe('siege events', () => {
  it.each([[9,'commander',3],[14,'burrower',3],[19,'colossus',5]] as const)('reserves milestone after %i wins', (wins,boss,multiplier) => {
    let s = prepared(wins);
    s.homesteadDefense!.trophies = wins === 19 ? ['commander','burrower'] : wins === 14 ? ['commander'] : [];
    expect(pendingBoss(s)).toBe(boss);
    expect(nextEvent(s,0)).not.toBe(boss);
    expect(readyBoss(s).ok).toBe(true);
    expect(defenseForecast(s,1).event).toBe(boss);
    start(s);
    s = reload(s);
    rise(s);
    const champion = s.raiders.find(r => r.id === s.homesteadDefense!.active!.bossId)!;
    expect(champion.maxHp).toBe(multiplier*leveledRaiderDefinition(s,champion).maxHp);
    for (const r of [...s.raiders]) damageRaider(s,r,999999);
    expect(dawn(s)).toMatchObject({event:boss, stars:3, fragments:8, slain:true});
    expect(reload(s).homesteadDefense!.trophies!.filter(t => t === boss)).toHaveLength(1);
    expect(pendingBoss(s)).toBeUndefined();
  });
  it('requires a boss kill and retains the appointment on failure', () => {
    const s = prepared(9);
    readyBoss(s); start(s); rise(s);
    expect(dawn(s)).toMatchObject({ stars:0,fragments:0 });
    expect(pendingBoss(s)).toBe('commander');
  });
  it('previews milestone attackers and all five bounded event rosters', () => {
    expect(siegeRoster(prepared(2),['scavenger'],0)[0]).toBe('stalker');
    expect(siegeRoster(prepared(4),['scavenger'],0)[0]).toBe('breaker');
    const s = prepared(3);
    const events = Array.from({length:5},(_,i) => nextEvent(s,i));
    expect(new Set(events)).toEqual(new Set(['moon','swarm','frenzy','long','siege']));
    for (let i=0;i<5;i++) expect(siegeRoster(s,Array(14).fill('scavenger'),i).length).toBeLessThanOrEqual(24);
  });
  it('saves the second wave and its lull', () => {
    const s = prepared(3,4);
    start(s);
    const split = s.homesteadDefense!.active!.secondWave!;
    expect(split).toBeGreaterThan(s.tick);
    expect(reload(s).raidEmergences).toEqual(s.raidEmergences);
    expect(s.raidEmergences!.some(e => e.warningAtTick >= split)).toBe(true);
    expect(s.raidEmergences!.some(e => e.warningAtTick < split)).toBe(true);
  });
  it('halves spell damage only against frenzy attackers', () => {
    const s = prepared(3,3);
    start(s); rise(s);
    const enemy = s.raiders[0]!, before = enemy.hp;
    damageRaider(s,enemy,4,'spell:bolt');
    expect(enemy.hp).toBe(before-2);
  });
});

describe('homestead fittings and defenders', () => {
  it('spends once, blocks the gate and displays range and trap art', () => {
    const s = prepared();
    s.buildings.push({id:'gate',definitionId:'wood-gate',tileX:9,tileY:9,boundaryEdge:'north'},
      {id:'gun',definitionId:'turret',tileX:8,tileY:10,turret:{ammo:3,nextFireTick:0}});
    const gun = s.buildings.at(-1)!;
    const stats = defenseTurretStats(s,gun);
    const wall = s.buildings.find(b => b.definitionId === 'wood-wall')!;
    for (const id of ['gate','gun',wall.id,s.buildings[0]!.id]) {
      expect(fitDefense(s,id).ok).toBe(true);
      expect(fitDefense(s,id).ok).toBe(false);
    }
    expect(s.inventory.wood).toBe(10);
    expect(s.inventory['iron-ingot']).toBe(1);
    const gate = blockingBoundary(s.buildings,9*TILE_SIZE,9*TILE_SIZE,0,-1)!;
    expect(structureMaxHp(gate)).toBe(180);
    expect(defenseTurretStats(s,gun).damage).toBe(3*stats.damage);
    s.homesteadDefense!.coverage = true;
    const root = new Group(), art = new SiegeArt(root);
    art.sync(reload(s));
    expect(root.children.some(c => c.name.startsWith('range-'))).toBe(true);
    art.clear();
    expect(root.children).toHaveLength(0);
  });
  it('triggers a fire trap once per cooldown', () => {
    const s = prepared();
    const floor = s.buildings[0]!;
    fitDefense(s,floor.id); start(s); rise(s);
    const enemy = s.raiders[0]!;
    Object.assign(enemy,{ x:10*TILE_SIZE,y:10*TILE_SIZE,hp:100,maxHp:100 });
    advanceGarrison(s); s.tick += 12; advanceGarrison(s);
    expect(enemy.hp).toBe(82);
  });
  it('locks roles, caps bond and recalls when the post is destroyed', () => {
    const s = prepared();
    const pet = acquireWildCreature(s,s.wildCreatures[0]!)!;
    expect(postDefender(s,pet.id,'building-901','guard').ok).toBe(true);
    expect(setCreatureRole(s,pet.id,'follow').ok).toBe(false);
    start(s); rise(s);
    Object.assign(s.raiders[0]!,{x:11*TILE_SIZE,y:10*TILE_SIZE,hp:500,maxHp:500});
    for (let i=0;i<15;i++) { advanceGarrison(s); s.tick+=120; }
    expect(pet.guard).toMatchObject({stamina:0,actions:12,bond:3});
    expect(reload(s).ownedCreatures.find(c=>c.id===pet.id)?.bondXp).toBe(3);
    damageStructure(s,'building-901',99999);
    expect(pet.guard).toBeUndefined();
  });
});

describe('support duties', () => {
  it('repairs only in a lull and spends one wood per repair', () => {
    const s = prepared(3,4);
    const pet = acquireWildCreature(s,s.wildCreatures[0]!)!;
    postDefender(s,pet.id,'building-901','repair');
    const wall = s.buildings.find(b => b.definitionId === 'wood-wall')!;
    wall.hp = 1;
    start(s);
    expect(wall.hp).toBe(1);
    s.tick += 120;
    advanceRaid(s);
    for (const r of [...s.raiders]) damageRaider(s,r,9999);
    advanceGarrison(s);
    expect(wall.hp).toBe(21);
    expect(s.inventory.wood).toBe(39);
    expect(pet.guard?.actions).toBe(1);
  });
  it('recalls a defender and can reassign it to healing', () => {
    const s = prepared();
    const medic = acquireWildCreature(s,s.wildCreatures[0]!)!;
    const ally = acquireWildCreature(s,s.wildCreatures.find(c=>c.speciesId!==medic.speciesId)!)!;
    postDefender(s,medic.id,'building-901','intercept');
    postDefender(s,medic.id,'','recall');
    expect(postDefender(s,medic.id,'building-901','heal').ok).toBe(true);
    postDefender(s,ally.id,'building-902','patrol');
    start(s);
    ally.guard!.stamina = 5;
    s.tick += 12;
    advanceGarrison(s);
    expect(ally.guard!.stamina).toBe(8);
    expect(medic.guard!.stamina).toBe(11);
  });
});

function supplied(seed = 7) {
  const s = prepared(0,seed);
  const box = {id:'box',definitionId:'field-cache' as const,tileX:11,tileY:12};
  s.buildings.push(box, {id:'gun',definitionId:'turret',tileX:10,tileY:11,turret:{ammo:0,nextFireTick:0}});
  const stock = storageBoxContents(box).inventory;
  stock.arrow = 99;
  stock.wood = 5;
  storageBoxContents(box);
  expect(designateSupply(s,box.id).ok).toBe(true);
  return s;
}
describe('remote defenses', () => {
  it('uses only the required arrows, records once and keeps rewards through loss of the chest', () => {
    let s = supplied();
    expect(fitDefense(s,'gun').ok).toBe(true);
    enterWorldArea(s,1,0);
    const reports = resolveAbsentBaseRaids(s,1);
    expect(reports).toHaveLength(1);
    const record = s.homesteadDefense!.remote![0]!;
    expect(record).toMatchObject({area:'0,0',cycle:1,arrows:5,fragments:1,held:true});
    expect(record.shots).toBeGreaterThan(0);
    expect(record.shots).toBeLessThan(s.gameBalance.defense.turretAbsentRoundShots);
    s = reload(s);
    expect(resolveAbsentBaseRaids(s,1)).toEqual([]);
    enterWorldArea(s,0,0);
    const box = s.buildings.find(b=>b.id==='box')!;
    expect(box.storage!.arrow).toBe(99-record.shots);
    damageStructure(s,box.id,99999);
    expect(claimRemote(s,box.id).ok).toBe(false);
    s.buildings.push({definitionId:'field-cache',id:'replacement',tileX:11,tileY:12});
    storageBoxContents(s.buildings.at(-1)!);
    s.inventory.wood = 99*20;
    const arrows = s.inventory.arrow;
    expect(claimRemote(s,'replacement').ok).toBe(true);
    expect(s.homesteadDefense!.fragments).toBe(1);
    expect(s.homesteadDefense!.remote![0]!.arrows).toBe(5);
    s.inventory.wood = 1;
    s = reload(s);
    expect(claimRemote(s,'replacement').ok).toBe(true);
    expect(s.inventory.arrow).toBe(arrows+5);
    expect(claimRemote(reload(s),'replacement').ok).toBe(false);
  });
  it('awards supplies for a partial hold without handing out a fragment', () => {
    const s = supplied();
    s.gameBalance.defense.turretAbsentRoundShots = 8;
    enterWorldArea(s,1,0);
    resolveAbsentBaseRaids(s,1);
    expect(s.homesteadDefense!.remote![0]).toMatchObject({held:true,arrows:2,fragments:0});
  });
  it('caps paid bases at three and rolls unpaid inventory forward', () => {
    const s = supplied();
    enterWorldArea(s,1,0);
    const home = s.visitedAreas['0,0']!;
    for (const key of ['0,1','0,2','0,3']) s.visitedAreas[key] = {...structuredClone(home),key};
    s.gameBalance.defense.turretDamage = 999;
    resolveAbsentBaseRaids(s,1);
    const records = s.homesteadDefense!.remote!;
    expect(records).toHaveLength(4);
    expect(records.reduce((n,r)=>n+r.fragments,0)).toBe(3);
    resolveAbsentBaseRaids(s,3);
    expect(records.reduce((n,r)=>n+r.fragments,0)).toBe(6);
  });
  it('shares a limited reserve across forecast guns without spending it', () => {
    const s = supplied();
    const box = s.buildings.find(b=>b.id==='box')!;
    box.storage!.arrow = 2;
    s.buildings.push({id:'extra',definitionId:'turret',tileX:12,tileY:11,turret:{ammo:0,nextFireTick:0}});
    expect(defenseForecast(s,1)).toMatchObject({reserve:2,empty:1,power:2*s.gameBalance.defense.turretDamage});
    expect(box.storage!.arrow).toBe(2);
  });
  it('respects tower coverage and never draws from an undesignated chest', () => {
    const s = supplied();
    const gun = s.buildings.find(b=>b.id==='gun')!;
    const box = s.buildings.find(b=>b.id==='box')!;
    gun.tileX += 30;
    expect(remoteGarrison(s,'0,0',s.buildings,s.buildings[0]!,600).engage(0,1,300)).toBe(false);
    gun.tileX -= 30;
    designateSupply(s,box.id);
    expect(remoteGarrison(s,'0,0',s.buildings,s.buildings[0]!,600).engage(0,1,300)).toBe(false);
    expect(box.storage!.arrow).toBe(99);
  });
  it('spends only stored wood when the repairer has a damaged survivor', () => {
    const s = supplied();
    const pet = acquireWildCreature(s,s.wildCreatures[0]!)!;
    postDefender(s,pet.id,'building-901','repair');
    const duty = remoteGarrison(s,'0,0',s.buildings,s.buildings[0]!,600);
    duty.repair(s.buildings);
    expect(duty.used.repairs).toBe(0);
    const wall = s.buildings.find(b=>b.definitionId==='wood-wall')!;
    wall.hp=1;
    duty.repair(s.buildings);
    expect(wall.hp).toBe(21);
    expect(s.buildings.find(b=>b.id==='box')!.storage!.wood).toBe(4);
    expect(s.inventory.wood).toBe(40);
  });
  it('never settles the same area live and remotely', () => {
    const s = supplied();
    start(s);
    enterWorldArea(s,1,0);
    dawn(s);
    expect(s.homesteadDefense!.remote).toBeUndefined();
    expect(s.homesteadDefense!.last?.left).toBe(true);
  });
});

describe('resident support and Temple towers', () => {
  it('requires both the personal chapter and the living, serving resident', () => {
    const s = prepared();
    expect(supportAvailable(s,'mara')).toBe(false);
    s.restoration.fallenAtTick = 1;
    completeCivic(s,'weaponsmith');
    expect(toggleSupport(s,'mara').ok).toBe(false);
    s.restoration.maraStage = 'returned';
    expect(toggleSupport(s,'mara').ok).toBe(true);
    expect(hollowWallDamage(s,100)).toBe(85);
    Object.assign(s.npcConsequences!.deaths,{'mara-smith':{}});
    expect(supported(s,'mara')).toBe(false);
    expect(hollowWallDamage(s,100)).toBe(100);
  });
  it('unlocks each service independently without restoring the others', () => {
    const s = prepared();
    s.restoration.fallenAtTick = 1;
    completeAllCivic(s);
    for (const chapter of RESIDENT_CHAPTERS) {
      expect(supportAvailable(s,chapter.id)).toBe(false);
      s.restoration.residents[chapter.id].step = chapter.steps.length;
      expect(toggleSupport(s,chapter.id).ok).toBe(true);
      expect(supported(s,chapter.id)).toBe(true);
    }
    expect(toggleSupport(s,'lyra').ok).toBe(false);
    s.elementalTemples.lyraStep = LYRA_TEMPLE_STEPS.length;
    expect(toggleSupport(s,'lyra').ok).toBe(true);
  });
  it('prices a tower once, channels learned spells and forecasts attraction', () => {
    const s = supplied(), gun = s.buildings.find(b=>b.id==='gun')!;
    const baseStats = defenseTurretStats(s,gun);
    s.inventory.cornerstone = 1;
    expect(installTower(s,'gun').ok).toBe(false);
    s.unlockedMagic = ['fireball','levitation','shield','gale'];
    expect(installTower(s,'gun').ok).toBe(true);
    expect(installTower(s,'gun').ok).toBe(false);
    expect(s.inventory.cornerstone).toBe(0);
    expect(defenseForecast(s,1).towerHeat).toBe(1);
    const stats = defenseTurretStats(s,gun);
    expect(stats.damage).toBe(baseStats.damage+6);
    expect(stats.rangeTiles).toBe(baseStats.rangeTiles+3);
    expect(stats.cooldownTicks).toBeLessThan(baseStats.cooldownTicks);
    expect(hollowWallDamage(s,100)).toBe(80);
    expect(reload(s).buildings.find(b=>b.id==='gun')!.fitting).toBe('tower');
  });
});

describe('defense collection', () => {
  it('keeps a streak banner through defeat and renders a temporary ghost without saving it', () => {
    const s = prepared(2);
    s.homesteadDefense!.streak=2;
    start(s); rise(s); damageRaider(s,s.raiders[0]!,9999); dawn(s);
    expect(earnedHonors(s.homesteadDefense)).toEqual(['first','streak']);
    s.homesteadDefense!.streak=0;
    const before = JSON.stringify(s);
    expect(displayHonor(s,'streak','building-901','preview').ok).toBe(true);
    expect(JSON.stringify(s)).toBe(before);
    const root = new Group(), art = new SiegeArt(root);
    art.sync(s);
    expect(root.children.some(c=>c.name.startsWith('preview-streak'))).toBe(true);
    expect(displayHonor(s,'colossus','building-901','place').ok).toBe(false);
    displayHonor(s,'streak','building-901','place');
    displayHonor(s,'streak','building-902','place');
    expect(s.homesteadDefense!.displays).toHaveLength(1);
    const saved = reload(s);
    damageStructure(saved,'building-902',9999);
    expect(saved.homesteadDefense!.displays).toEqual([]);
    expect(displayHonor(saved,'streak','building-901','place').ok).toBe(true);
    art.clear();
  });
});

describe('unattended and live comparison', () => {
  it.each([7,19,73])('compares the same supplied ballista on seed %i', seed => {
    const live = supplied(seed);
    live.gameBalance.raid.waveMaxSize = 5;
    expect(fitDefense(live,'gun').ok).toBe(true);
    const away = structuredClone(live);
    enterWorldArea(away,1,0);
    resolveAbsentBaseRaids(away,1);
    const report = away.homesteadDefense!.remote![0]!;
    start(live);
    const end = live.tick + 60*(live.gameBalance.raid.dangerPhaseSecondsByThreat.raid-live.gameBalance.raid.spawnDelaySeconds);
    while (live.tick < end-1) { live.tick++; advanceRaid(live); }
    // Remote combat assumes an open approach. On seed 19 the terrain keeps
    // two full-health attackers on detours outside ballista range until dawn.
    const stranded = live.raiders.filter(r => r.raidWaypoint && r.hp === r.maxHp).length;
    live.tick++; advanceRaid(live);
    const result = live.homesteadDefense!.last!;
    const spent = 99 - (live.buildings.find(b=>b.id==='box')?.storage?.arrow ?? 0);
    expect(result.kills).toBeGreaterThan(0);
    expect(result.needed).toEqual(report.total);
    expect(report.held).toBe(result.stars>0);
    // The live roster also holds spares, so only the asked-for count is comparable.
    expect(report.defeated).toBe(result.needed);
    expect(result.kills + stranded).toBeGreaterThanOrEqual(result.needed!);
    expect(report.shots).toBe(2 * report.defeated);
    expect(spent).toBe(2 * result.kills);
  });
});

describe('defense balance',()=>{
  it('preserves a streak without advancing it or awarding a banner for hiding',()=>{
    const s = prepared();
    start(s); rise(s);
    expect(dawn(s)).toMatchObject({coins:0,xp:0,fragments:1,kills:0});
    expect(earnedHonors(s.homesteadDefense)).toEqual([]);
    expect(reload(s).homesteadDefense).toMatchObject({wins:0,streak:0});
    const veteran = prepared(4);
    veteran.homesteadDefense!.streak = 2;
    start(veteran); rise(veteran);
    expect(dawn(veteran)?.fragments).toBe(1);
    expect(veteran.homesteadDefense).toMatchObject({wins:4,streak:2});
  });
  it('pays the forecast purse once across a large wave and its perfect clear',()=>{
    const s = prepared(4);
    s.gameBalance.raid.waveBaseSize = 14;
    const forecast = defenseForecast(s,1);
    expect(forecast.bounty).toBeGreaterThan(0);
    expect(forecast.bounty).toBeLessThanOrEqual(260);
    const before = s.coins;
    start(s); rise(s);
    for (const r of [...s.raiders]) {
      damageRaider(s,r,9999);
      expect(damageRaider(s,r,9999).bounty).toBe(0);
    }
    expect(s.coins-before).toBe(forecast.bounty);
    expect(dawn(s)).toMatchObject({coins:50,fragments:6});
  });
  it('uses a fragment only when the whole arrow bundle fits',()=>{
    const s = prepared();
    s.homesteadDefense!.fragments = 1;
    s.inventory.wood = 99*20;
    expect(exchangeDefenseFragment(s).ok).toBe(false);
    expect(s.homesteadDefense!.fragments).toBe(1);
    s.inventory.wood = 1;
    const arrows = s.inventory.arrow;
    expect(exchangeDefenseFragment(s).ok).toBe(true);
    expect(exchangeDefenseFragment(s).ok).toBe(false);
    expect(s.inventory.arrow).toBe(arrows+6);
    expect(reload(s).homesteadDefense?.fragments).toBe(0);
  });
});
