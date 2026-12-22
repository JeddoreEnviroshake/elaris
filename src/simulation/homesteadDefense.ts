import { earnedHonors, supported, towerHeat, type DisplayPiece, type Honor, type Support } from './defenseLegacy';
import type { RemoteRecord } from './remoteDefense';
import type { SiegeEvent, SiegeBoss } from './siege';
import type { BuildingState, GameState } from './state';
import { tryAddResource } from './gameplayCommands';
import { grantXp } from './characterProgression';
import { creditCoins } from './coins';
import { turretStats } from './facilityLevels';

export const DEFENSE_UPGRADES = [
  { id: 'walls', name: 'Reinforced walls', cost: 10, effect: 'Walls take 25% less Hollow damage' },
  { id: 'mechanism', name: 'Improved mechanism', cost: 15, effect: 'Turrets deal 25% more damage' },
  { id: 'quickDraw', name: 'Quick draw', cost: 20, effect: '20% shorter live turret cooldown' },
] as const;
export type DefenseUpgrade = typeof DEFENSE_UPGRADES[number]['id'];

interface CombatRecord {
  event?: SiegeEvent;
  bossId?: string;
  slain?: boolean;
  defeated?: boolean;
  secondWave?: number;
  cycle: number;
  area: string;
  left: boolean;
  kills: number;
  /** Defeats the night asks for. The roster holds spares beyond it; absent in older saves. */
  needed?: number;
  turret: number;
  companion: number;
}

/** Defeats that count as clearing the wave, out of `roster` Hollow that rose. */
export function defeatsNeeded(round: { needed?: number }, roster: number): number {
  return Math.min(round.needed ?? roster, roster);
}

interface DefenseRound extends CombatRecord {
  enemies: string[];
  structures: string[];
  targets: string[];
  purifiers: string[];
}

export interface DefenseReport extends CombatRecord {
  total: number;
  lost: number;
  stars: number;
  coins: number;
  xp: number;
  fragments: number;
}

export interface HomesteadDefense {
  remote?: RemoteRecord[];
  support?: Support[];
  honors?: Honor[];
  displays?: DisplayPiece[];
  wins?: number;
  readyArea?: string;
  trophies?: SiegeBoss[];
  coverage?: boolean;
  fragments: number;
  owned: DefenseUpgrade[];
  streak: number;
  active?: DefenseRound;
  last?: DefenseReport;
}

export function beginDefense(state: GameState, cycle: number, enemies: string[], structures: string[], targets: BuildingState[],
  needed = enemies.length) {
  if (!enemies.length || !targets.length || state.homesteadDefense?.active) return;
  const purifiers = targets.filter(b => b.definitionId === 'air-purifier').map(b => b.id);
  if (!purifiers.length) return;
  const book = state.homesteadDefense ??= { fragments: 0, owned: [], streak: 0 };
  for (const pet of state.ownedCreatures) {
    const guard = pet.guard;
    if (guard && guard.area === state.currentArea.key) {
      guard.actions = guard.bond = guard.next = 0;
      guard.stamina = 12;
    }
  }
  book.active = { cycle, area: state.currentArea.key, enemies, structures, targets: targets.map(b => b.id),
    purifiers, left: false, kills: 0, needed: Math.min(needed, enemies.length), turret: 0, companion: 0 };
}

export function finishDefense(state: GameState, cycle: number) {
  const book = state.homesteadDefense;
  const round = book?.active;
  if (!book || !round) return;
  delete book.active;
  if (cycle !== round.cycle || !round.enemies.length || (book.last && book.last.cycle >= cycle)) return;
  const { area, kills, turret, companion } = round;
  const left = round.left || area !== state.currentArea.key;
  const standing = new Set(state.buildings.map(b => b.id));
  const lost = left ? 0 : round.structures.filter(id => !standing.has(id)).length;
  const total = round.enemies.length;
  const needed = defeatsNeeded(round, total);
  const stars = left || round.defeated || (round.bossId && !round.slain) || !round.purifiers.some(id => standing.has(id)) ? 0
    : !round.targets.every(id => standing.has(id)) ? 1
    : lost || kills < needed ? 2 : 3;
  const event = round.event;
  const multiplier = !event ? 2 : round.bossId || event === 'moon' ? 4 : 3;
  const victory = stars > 0 && kills > 0;
  const fragments = victory ? Math.min(8, Math.floor((stars + 1) * multiplier / 2)) : stars ? 1 : 0;
  if (victory) {
    book.wins = (book.wins ?? 0) + 1;
    if (round.slain && (event === 'commander' || event === 'burrower' || event === 'colossus')) {
      const trophies = book.trophies ??= [];
      if (!trophies.includes(event)) trophies.push(event);
      delete book.readyArea;
    }
  }
  const xp = victory ? fragments * 10 : 0;
  const bonus = victory ? fragments * 5 + (stars === 3 ? 20 : 0) : 0;
  const coins = bonus && creditCoins(state, bonus, 'Homestead defense').ok ? bonus : 0;
  if (xp) grantXp(state, xp);
  book.fragments += fragments;
  book.streak = victory ? book.streak + 1 : stars ? book.streak : 0;
  book.honors = earnedHonors(book);
  book.last = { ...(round.defeated ? {defeated:true} : {}), ...(event ? {event} : {}), ...(round.bossId ? {bossId:round.bossId, slain:!!round.slain} : {}), cycle, area, left, total, needed, kills, turret, companion, lost, stars, coins, xp, fragments };
}

export const ARROWS_PER_FRAGMENT = 6;

export function exchangeDefenseFragment(state: GameState) {
  const book = state.homesteadDefense;
  if (!book?.fragments) return { ok: false, message: 'Need 1 Hollow Fragment' };
  if (!tryAddResource(state, 'arrow', ARROWS_PER_FRAGMENT)) return { ok: false, message: 'Make room for arrows first' };
  book.fragments--;
  return { ok: true, message: 'Added ' + ARROWS_PER_FRAGMENT + ' arrows to your bag' };
}

export function buyDefenseUpgrade(state: GameState, id: DefenseUpgrade) {
  const book = state.homesteadDefense;
  const item = DEFENSE_UPGRADES.find(entry => entry.id === id);
  if (!item) return { ok: false, message: 'Upgrade unavailable' };
  if (book?.owned.includes(id)) return { ok: false, message: 'You already own this upgrade' };
  if (!book || book.fragments < item.cost) return { ok: false, message: `Need ${item.cost - (book?.fragments ?? 0)} more Hollow Fragments` };
  book.fragments -= item.cost;
  book.owned.push(id);
  return { ok: true, message: item.name + ' unlocked for all homesteads' };
}

export function defenseTurretStats(state: GameState, turret: BuildingState) {
  const stats = { ...turretStats(turret, state.gameBalance.defense) };
  const owned = state.homesteadDefense?.owned;
  if (owned?.includes('mechanism')) stats.damage = Math.ceil(stats.damage * 5 / 4);
  if (owned?.includes('quickDraw')) stats.cooldownTicks = Math.max(1, Math.round(stats.cooldownTicks * 4 / 5));
  if (supported(state,'garrick')) stats.damage += 2;
  if (turret.fitting === 'tower') {
    if (state.unlockedMagic.includes('fireball')) stats.damage += 6;
    if (state.unlockedMagic.includes('levitation')) stats.rangeTiles += 3;
    if (state.unlockedMagic.includes('gale')) stats.cooldownTicks = Math.max(1, Math.round(stats.cooldownTicks * .75));
    if (supported(state,'lyra')) stats.rangeTiles += 2;
  }
  if (turret.fitting === 'ballista') {
    stats.damage *= 3;
    stats.cooldownTicks *= 2;
    stats.rangeTiles += 4;
  }
  return stats;
}

export function wallDamagePercent(state: GameState) {
  return 100 - (state.homesteadDefense?.owned.includes('walls') ? 25 : 0)
    - (supported(state,'mara') ? 15 : 0)
    - (state.unlockedMagic.includes('shield') && towerHeat(state.buildings) ? 20 : 0);
}

export function hollowWallDamage(state: GameState, damage: number) {
  return Math.ceil(damage * wallDamagePercent(state) / 100);
}
