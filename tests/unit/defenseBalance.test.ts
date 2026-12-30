import { describe, it, expect } from 'vitest';
import { buyDefenseUpgrade } from '../../src/simulation/homesteadDefense';
import { applyPlayerRegen } from '../../src/simulation/characterProgression';
import { createOrdinaryState } from './helpers/ordinaryWorld';
import { enclosedEnvironment } from './helpers/buildings';
import { enterWorldArea } from '../../src/simulation/areas';
import { dangerPhaseTicks, dangerThreatFor, raidNumberFor } from '../../src/simulation/survivalCycle';
import { advanceRaid, firePlayerShot, resolveAbsentBaseRaids } from '../../src/simulation/raids';
import { structureMaxHp, repairCost, gatherResource } from '../../src/simulation/gameplayCommands';
import { buildableById } from '../../src/content/buildingParts';
import { SELL_PRICES } from '../../src/content/economy';
import { ARROWS_PER_CRAFT, TICKS_PER_SECOND } from '../../src/config/balance';
import { TILE_SIZE } from '../../src/config/platform';
import type { ResourceId } from '../../src/simulation/state';

const stages = [
  { name:'first', wins:0, ring:0, guns:1 },
  { name:'fifth', wins:4, ring:1, guns:2 },
  { name:'commander', wins:9, ring:1, guns:2 },
  { name:'burrower', wins:14, ring:2, guns:3 },
  { name:'colossus', wins:19, ring:3, guns:3 },
  { name:'twentieth', wins:19, ring:3, guns:3 },
];
type Layout = 'split' | 'bow' | 'bare' | 'basic' | 'prepared';
function play(stage: typeof stages[number], layout: Layout, seed: number) {
  const s = createOrdinaryState(seed);
  if (stage.ring) enterWorldArea(s,stage.ring,0);
  const r = s.gameBalance.raid;
  let cycle = 0;
  s.tick = 0;
  while (dangerThreatFor(cycle) !== 'raid' || raidNumberFor(cycle) !== stage.wins) {
    s.tick += r.safePhaseSeconds*TICKS_PER_SECOND + dangerPhaseTicks(r,cycle++);
  }
  const dawn = s.tick + r.safePhaseSeconds*TICKS_PER_SECOND + dangerPhaseTicks(r,cycle);
  s.tick += (r.safePhaseSeconds + r.spawnDelaySeconds)*TICKS_PER_SECOND;
  s.buildings = enclosedEnvironment(48,81,4,3);
  s.buildings.push({id:'air',definitionId:'air-purifier',tileX:49,tileY:82},
    {id:'bed',definitionId:'bed',tileX:50,tileY:81});
  s.player.x = 50.5*TILE_SIZE;
  s.player.y = 82.5*TILE_SIZE;
  const prepared = layout === 'prepared' || layout === 'split';
  const count = prepared ? stage.guns : layout === 'basic' ? 1 : 0;
  s.homesteadDefense = {wins:stage.wins,owned:prepared && stage.guns===3 ? ['walls','mechanism','quickDraw'] : [],streak:0,fragments:0};
  if (['commander','burrower','colossus'].includes(stage.name)) {
    s.homesteadDefense.readyArea = s.currentArea.key;
    s.homesteadDefense.trophies = stage.wins===19 ? ['commander','burrower'] : stage.wins===14 ? ['commander'] : [];
  }
  if (stage.guns===3) s.unlockedMagic = ['fireball','shield','levitation','gale'];
  const guns = Array.from({length:count},(_,i) => ({
    id:'gun'+i,definitionId:'turret' as const,tileX:layout==='split' && i===1 ? 51 : 48+i,tileY:layout==='split' && i===1 ? 81 : 83,
    ...(!prepared || stage.guns===1 ? {} : { fitting:i===2 ? 'tower' as const : 'ballista' as const }),
    turret:{ammo:60,nextFireTick:0},
  }));
  s.buildings.push(...guns);
  if (prepared && stage.guns===1) s.buildings[5]!.fitting='fire';
  const away = structuredClone(s);
  expect(enterWorldArea(away,stage.ring,1)).toBe(true);
  resolveAbsentBaseRaids(away,cycle);
  const remote = away.homesteadDefense!.remote![0]!;
  const original = [...s.buildings];
  if (layout==='bow') {
    s.tools.push({instanceId:'bow',definitionId:'bow',durability:120,maxDurability:120,powerRank:0,speedRank:0,durabilityRank:0});
    s.equippedToolId='bow';
    s.inventory.arrow=25;
  }
  let fired=0;
  const before = s.coins;
  for (;s.tick<=dawn;s.tick++) {
    advanceRaid(s);
    if (s.pendingRespawn) break;
    if (layout==='bow' && s.tick%36===0 && firePlayerShot(s).ok) fired++;
  }
  const result = s.homesteadDefense.last;
  const report = result ?? s.homesteadDefense.active!;
  const shots = fired + guns.reduce((n,b)=>n+60-b.turret.ammo,0);
  let repairs = 0, losses = 0;
  for (const b of original) {
    const lost = !s.buildings.includes(b);
    if (!lost && (b.hp === undefined || b.hp === structureMaxHp(b,s.gameBalance))) continue;
    if (lost) losses++;
    const cost = buildableById(b.definitionId).cost;
    for (const [key,n] of Object.entries(lost ? cost : repairCost(cost))) repairs += SELL_PRICES[key as ResourceId]*n;
  }
  return {held:Number(!!result?.stars),wins:Number(!!result?.stars && result.kills>0),perfect:Number(result?.stars===3),dead:Number(!!s.pendingRespawn),
    kills:report.kills,total:report.needed!,losses,repairs,shots,
    coins:s.coins-before,net:s.coins-before-repairs-shots*(SELL_PRICES.wood+SELL_PRICES.stone)/ARROWS_PER_CRAFT,
    fragments:result?.fragments ?? 0,away:Number(remote.held),awayKills:remote.defeated,awayTotal:remote.total,
    awayShots:remote.shots,awayArrows:remote.arrows};
}

// Opt in to real tick-by-tick raid simulations with DEFENSE_TRIALS=10.
const trials = Number(process.env.DEFENSE_TRIALS);
describe.runIf(trials > 0)('defense balance',()=>{
  for (const stage of stages) for (const layout of ['bare','basic','prepared','bow','split'] as const) {
    if (layout==='bow' && stage.ring) continue;
    if (layout==='split' && stage.name!=='twentieth') continue;
    if (['commander','burrower','colossus'].includes(stage.name) && layout!=='prepared') continue;
    it(stage.name+' '+layout,()=>{
      const rows = Array.from({length:trials},(_,i)=>play(stage,layout,7+i*11));
      const means = Object.fromEntries((Object.keys(rows[0]!) as (keyof typeof rows[number])[])
        .map(k=>[k,Math.round(rows.reduce((n,row)=>n+row[k],0)*10/trials)/10]));
      process.stdout.write(stage.name+' '+layout+' '+JSON.stringify(means)+'\n');
      expect(rows.every(row=>row.total>0 && row.awayTotal>0)).toBe(true);
      if (layout==='bare') expect(means.wins).toBe(0);
      if (layout==='prepared' || layout==='bow') expect(means.net).toBeGreaterThan(0);
      if (stage.name==='first') expect(rows.every(row=>row.total<=5)).toBe(true);
    },180000);
  }
});



// A minute chopping, allowing three seconds between trees and one tool.
it.runIf(trials > 0)('compares a minute of gathering',()=>{
  for (const tier of ['wooden','stone','iron'] as const) {
    let wood = 0;
    for(let i=0;i<trials;i++) {
      const s = createOrdinaryState(7+i*11);
      const definitionId = (tier+'-axe') as 'wooden-axe'|'stone-axe'|'iron-axe';
      const durability = s.gameBalance.tools[definitionId].maxDurability;
      s.tools.push({instanceId:'axe',definitionId,durability,maxDurability:durability,powerRank:0,speedRank:0,durabilityRank:0});
      s.equippedToolId='axe';
      const start = s.resourcesCollected.wood;
      const trees = s.resourceNodes.filter(n=>n.kind==='tree');
      let next = 0;
      for (s.tick=0;s.tick<60*TICKS_PER_SECOND;s.tick++) {
        if (s.tick%TICKS_PER_SECOND===0) applyPlayerRegen(s);
        if (s.tick<next || s.tick<s.actionCooldownUntilTick) continue;
        const tree = trees[0];
        if (!tree || !s.equippedToolId) break;
        s.player.x=tree.x;
        s.player.y=tree.y;
        const action = gatherResource(s,tree.id);
        if (!action.ok) next=s.tick+TICKS_PER_SECOND;
        if (!tree.hp) { trees.shift(); next=s.tick+3*TICKS_PER_SECOND; }
      }
      wood += s.resourcesCollected.wood-start;
    }
    expect(wood).toBeGreaterThan(0);
    process.stdout.write(tier+' gathering gross '+wood*SELL_PRICES.wood/trials+'\n');
  }
});

it.runIf(trials > 0)('tests the first purchase over three successive raids with one bow',()=>{
  let bought = 0, shots = 0;
  for (let i=0;i<trials;i++) {
    const s = createOrdinaryState(7+i*11);
    s.buildings = enclosedEnvironment(48,81,4,3);
    s.buildings.push({id:'air',definitionId:'air-purifier',tileX:49,tileY:82},
      {id:'bed',definitionId:'bed',tileX:50,tileY:81});
    s.player.x = 50.5*TILE_SIZE;
    s.player.y = 82.5*TILE_SIZE;
    s.tools.push({instanceId:'bow',definitionId:'bow',durability:120,maxDurability:120,powerRank:0,speedRank:0,durabilityRank:0});
    s.equippedToolId='bow';
    let start = 0;
    const r = s.gameBalance.raid;
    for (let cycle=0;raidNumberFor(cycle)<3;cycle++) {
      const danger = start+r.safePhaseSeconds*TICKS_PER_SECOND;
      start = danger+dangerPhaseTicks(r,cycle);
      if (dangerThreatFor(cycle)!=='raid') continue;
      // Top up to a stack between raids. Damage, progression and durability persist.
      s.inventory.arrow=25;
      for(s.tick=danger;s.tick<=start;s.tick++) {
        advanceRaid(s);
        if (s.pendingRespawn) break;
        if (s.tick%36===0 && firePlayerShot(s).ok) shots++;
      }
      if (s.pendingRespawn) break;
      if (raidNumberFor(cycle)<2) expect(buyDefenseUpgrade(s,'walls').ok).toBe(false);
      else if (buyDefenseUpgrade(s,'walls').ok) bought++;
    }
  }
  process.stdout.write('Three raids · purchases '+bought+'/'+trials+' · mean shots '+shots/trials+'\n');
  expect(bought).toBeGreaterThanOrEqual(trials*0.8);
},120000);
