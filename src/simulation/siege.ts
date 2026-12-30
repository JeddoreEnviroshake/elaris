import type { BuildingState, GameState, RaiderKindId } from './state';
import { buildableById } from '../content/buildingParts';
import { supported, takeSupply } from './defenseLegacy';
import { TILE_SIZE } from '../config/platform';
import { buildingCenterPx } from './buildingGeometry';
import { BUILD_RANGE_PX, raidCanDamage, structureHp, structureMaxHp } from './gameplayCommands';
import { isCreatureAway } from './expeditions';
import { survivalSchedule } from './survivalCycle';
import { damageRaider } from './raids';

export const FITTINGS = {
  tower: { name: 'Elarium tower', host: 'turret', wood: 0, iron: 0, effect: 'Channels learned Temple spells. Draws one extra Hollow per area.' },
  spikes: { name: 'Spike barricade', host: 'wall', wood: 6, iron: 1, effect: 'Hits an adjacent Hollow for 8 each second' },
  gate: { name: 'Reinforced gate', host: 'gate or door', wood: 8, iron: 2, effect: 'Blocks Hollow with 180 HP. You can still pass.' },
  ballista: { name: 'Ballista', host: 'turret', wood: 12, iron: 4, effect: 'Triple damage, double reload time, +4 tiles. Targets Breakers first.' },
  fire: { name: 'Fire trap', host: 'ground or floor', wood: 4, iron: 2, effect: 'Burns all Hollow within 2 tiles for 18 every 4 seconds' },
} as const;
export type Fitting = keyof typeof FITTINGS;
export function fittingFor(b: BuildingState): Fitting | null {
  const def = buildableById(b.definitionId);
  if (b.definitionId === 'turret') return 'ballista';
  if (def.boundaryClass === 'wall' && !b.wallLevel) return 'spikes';
  if (def.boundaryClass === 'gate' || def.boundaryClass === 'door') return 'gate';
  return def.surfaceKind ? 'fire' : null;
}
export function nearbyPosts(s: GameState) {
  return s.buildings.filter(b => {
    const p = buildingCenterPx(b);
    return Math.hypot(p.x - s.player.x, p.y - s.player.y) <= BUILD_RANGE_PX;
  });
}
export function fitDefense(s: GameState, id: string) {
  const b = nearbyPosts(s).find(post => post.id === id);
  const kind = b && fittingFor(b);
  if (!kind || !b || b.fitting) return { ok: false, message: 'Choose an empty mounting point within 7 tiles' };
  const item = FITTINGS[kind];
  if (s.inventory.wood < item.wood || s.inventory['iron-ingot'] < item.iron)
    return { ok: false, message: 'Need ' + item.wood + ' wood and ' + item.iron + ' iron ingots' };
  s.inventory.wood -= item.wood;
  s.inventory['iron-ingot'] -= item.iron;
  b.fitting = kind;
  return { ok: true, message: item.name + ' installed' };
}

export const EVENTS = {
  swarm: ['Swarm', 'Extra Scavengers. Cover the perimeter with spikes.'],
  siege: ['Siege Night', 'Breakers attack in force. Load ballistas.'],
  moon: ['Blood Moon', 'Twice the roster up to 24. Double defense rewards.'],
  frenzy: ['Elarium Frenzy', 'Spells deal half damage. Bring arrows.'],
  long: ['Long Night', 'Two waves with a repair interval. Save ammunition.'],
  commander: ['Hollow Commander', 'Triple health. Hunt the crowned Stalker.'],
  burrower: ['Burrower', 'A tunneling champion rises close to your shelter. Watch the ground.'],
  colossus: ['Siege Colossus', 'Fivefold health. Stop the crowned Breaker before it smashes your walls.'],
} as const;
export type SiegeEvent = keyof typeof EVENTS;
export const BOSSES = ['commander', 'burrower', 'colossus'] as const;
export type SiegeBoss = typeof BOSSES[number];

export function pendingBoss(s: GameState) {
  const book = s.homesteadDefense;
  return BOSSES.find((boss, i) => (book?.wins ?? 0) >= 9 + i * 5 && !book?.trophies?.includes(boss));
}
export function readyBoss(s: GameState) {
  const boss = pendingBoss(s);
  const book = s.homesteadDefense;
  if (!book || !boss || book.active || survivalSchedule(s).phase !== 'safe')
    return { ok: false, message: 'Choose a pending siege during daylight' };
  if (book.readyArea === s.currentArea.key) delete book.readyArea;
  else book.readyArea = s.currentArea.key;
  return { ok: true, message: book.readyArea ? 'Boss ready at this base for the next live defense' : 'Siege postponed' };
}
export function nextEvent(s: GameState, raid: number): SiegeEvent | undefined {
  const book = s.homesteadDefense;
  if (book?.active) return undefined;
  if (book?.readyArea === s.currentArea.key && pendingBoss(s)) return pendingBoss(s);
  const night = (book?.wins ?? 0) + 1;
  if (night === 5) return 'siege';
  if (night < 4 || night % 2) return undefined;
  return (['swarm','siege','moon','frenzy','long'] as const)[((s.seed >>> 0) + raid) % 5];
}
export function siegeRoster(s: GameState, wave: RaiderKindId[], raid: number) {
  if (!wave.length || s.homesteadDefense?.active) return wave;
  wave = [...wave];
  const event = nextEvent(s, raid);
  const wins = s.homesteadDefense?.wins ?? 0;
  if (wins === 2) wave[0] = 'stalker';
  if (event === 'swarm') wave.push('scavenger', 'scavenger', 'scavenger', 'scavenger');
  if (event === 'moon' || event === 'long') wave.push(...wave);
  if (event === 'siege') wave.unshift('breaker', 'breaker');
  if (event === 'commander') wave.unshift('stalker');
  if (event === 'burrower') wave.unshift('scavenger');
  if (event === 'colossus') wave.unshift('breaker');
  return event ? wave.slice(0, 24) : wave;
}
export function bossHealth(event?: SiegeEvent) {
  return event === 'colossus' ? 5 : event === 'commander' || event === 'burrower' ? 3 : 1;
}

export const DUTIES = {
  guard: 'Guard · 10 damage within 5 tiles',
  intercept: 'Intercept · chase up to 9 tiles for 14 damage',
  patrol: 'Patrol · circle the post and strike within 4 tiles',
  heal: 'Medic · restore 3 stamina to nearby defenders',
  repair: 'Repair · spend 1 wood to restore 20 HP during a lull',
};
export type Duty = keyof typeof DUTIES;
export interface GuardPost {
  post: string;
  area: string;
  duty: Duty;
  stamina: number;
  next: number;
  actions: number;
  bond: number;
  x: number;
  y: number;
}
export function postDefender(s: GameState, id: string, post: string, duty: Duty | 'recall') {
  const pet = s.ownedCreatures.find(c => c.id === id);
  if (!pet) return { ok: false, message: 'Choose a creature' };
  if (duty === 'recall') {
    delete pet.guard;
    return { ok: true, message: pet.name + ' recalled' };
  }
  const b = nearbyPosts(s).find(p => p.id === post && raidCanDamage(p, s.gameBalance));
  if (!b || pet.role !== 'rest' || pet.guard || isCreatureAway(s, id) || !(duty in DUTIES)
    || survivalSchedule(s).phase === 'danger')
    return { ok: false, message: 'Post a resting creature at a nearby defense during daylight' };
  pet.guard = { area: s.currentArea.key, post, duty, stamina: 12, next: 0, actions: 0, bond: 0, ...buildingCenterPx(b) };
  return { ok: true, message: pet.name + ' on duty' };
}

const distance = (a: {x:number;y:number}, b: {x:number;y:number}) => Math.hypot(a.x-b.x, a.y-b.y) / TILE_SIZE;

// Tick at 5 Hz. All effects use the tracked roster, never roaming or quest enemies.
export function advanceGarrison(s: GameState) {
  const round = s.homesteadDefense?.active;
  if (!round || round.left || s.tick % 12) return false;
  const enemies = s.raiders.filter(r => round.enemies.includes(r.id) && s.tick >= (r.emergedAtTick ?? -30) + 30);
  let changed = false;
  for (const b of s.buildings) {
    if ((b.fitting !== 'fire' && b.fitting !== 'spikes') || (b.triggerTick ?? 0) > s.tick) continue;
    const fire = b.fitting === 'fire';
    const p = buildingCenterPx(b);
    const victims = enemies.filter(r => r.hp && distance(r, p) <= (fire ? 2 : 1.6));
    if (!victims.length) continue;
    for (const enemy of fire ? victims : victims.slice(0, 1)) damageRaider(s, enemy, fire ? 18 : 8);
    b.triggerTick = s.tick + (fire ? 240 : 60);
    changed = true;
  }
  for (const pet of s.ownedCreatures) {
    const g = pet.guard;
    if (!g || g.area !== round.area || !g.stamina || pet.role !== 'rest') continue;
    const post = s.buildings.find(b => b.id === g.post);
    if (!post) { delete pet.guard; changed = true; continue; }
    const home = buildingCenterPx(post);
    const intercept = g.duty === 'intercept';
    let target = home;
    if (g.duty === 'patrol') {
      const angle = (s.tick % 720) * Math.PI / 360;
      target = { x: home.x + Math.round(3*TILE_SIZE*Math.cos(angle)), y: home.y + Math.round(3*TILE_SIZE*Math.sin(angle)) };
    } else if (intercept) {
      target = enemies.find(e => e.hp && distance(home, e) <= 9) ?? home;
    }
    const step = Math.min(1, 0.9 / Math.max(0.01, distance(g, target)));
    g.x += Math.round((target.x-g.x)*step);
    g.y += Math.round((target.y-g.y)*step);
    changed = true;
    if (g.next > s.tick) continue;
    if (g.duty === 'heal') {
      const ally = s.ownedCreatures.find(c => c.guard && c.guard !== g && c.guard.area === g.area
        && c.guard.stamina > 0 && c.guard.stamina < 10 && distance(c.guard,g) <= 6)?.guard;
      if (!ally) continue;
      ally.stamina = Math.min(12,ally.stamina + (supported(s,'elowen') ? 4 : 3));
    } else if (g.duty === 'repair') {
      if (!round.kills || enemies.some(e => e.hp) || !s.raidEmergences?.length) continue;
      const damaged = s.buildings.find(b => b.hp !== undefined && b.hp < (structureMaxHp(b,s.gameBalance) ?? 0)
        && distance(g,buildingCenterPx(b)) <= 5);
      if (!damaged) continue;
      if (!takeSupply(s,s.buildings,post,'wood')) {
        if (!s.inventory.wood) continue;
        s.inventory.wood--;
      }
      damaged.hp = Math.min(structureMaxHp(damaged,s.gameBalance)!, structureHp(damaged,s.gameBalance)! + 20);
    } else {
      const enemy = enemies.find(e => e.hp && distance(g,e) <= (intercept ? 1.8 : g.duty === 'guard' ? 5 : 4));
      if (!enemy) continue;
      damageRaider(s, enemy, (intercept ? 14 : 10) + (supported(s,'kael') ? 3 : 0), 'companion');
    }
    g.actions++;
    g.stamina--;
    g.next = s.tick + (supported(s,'bram') ? 90 : 120);
    if (g.bond < 3) { pet.bondXp++; g.bond++; }
  }
  return changed;
}
