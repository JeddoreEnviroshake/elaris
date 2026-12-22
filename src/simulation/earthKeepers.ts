import { TILE_SIZE } from '../config/platform';
import type { GameState } from './state';
import { isMagicUnlocked } from './magicStatus';

// Positions and telegraphs use pixels, like the Warden. These figures are
// bound to their posts, so they can never pursue a player into a home.
export const KEEPERS = {
  watch: { name: 'Road Sentinel', x: 60.5*TILE_SIZE, y: 94.5*TILE_SIZE, seals: 1, damage: 6 },
  foreman: { name: 'The Last Foreman', x: 44.5*TILE_SIZE, y: 91.5*TILE_SIZE, seals: 3, damage: 12 },
} as const;
export type KeeperId = keyof typeof KEEPERS;
export interface KeeperFight {
  id: KeeperId;
  phase: 'raising' | 'exposed' | 'landed' | 'recovering';
  until: number;
  broken: number;
  targetX: number;
  targetY: number;
}

export const MINERS = [
  { id:'runner', x:73, y:95, name:'Orra', trade:'Shift runner',
    line:'“See the red dust? Move before the hammer falls. When the seal shines, pull it free.”',
    after:'“Hear that chain? I used to count the links until I could see my street.”' },
  { id:'maker', x:68, y:82, name:'Iven', trade:'Lampmaker',
    line:'“The Foreman kept striking the rock long after the cages stopped. Three seals bind him to that hammer.”',
    after:'“Forty lights below. Forty above. I can finally put the clay away.”' },
  { id:'scribe', x:94, y:97, name:'Sella', trade:'Keeper of names',
    line:'“When the lift went quiet, I carved the names. My daughter drew the road.”',
    after:'“She always said her father could find his way home in the dark.”' },
] as const;

export function keeperAtRest(state: GameState, id: KeeperId): boolean {
  const p = state.elementalTemples.temples.earth;
  return p.bossDefeated || p.rewardClaimed || p.solvedChambers.includes(id)
    || isMagicUnlocked(state,'fireball') || (id === 'watch' && p.solvedChambers.includes('street'));
}

export function keeperZone(state: GameState): KeeperId | undefined {
  const x = state.player.x / TILE_SIZE, y = state.player.y / TILE_SIZE;
  if (x>=38 && x<50 && y>=83 && y<99) return 'foreman';
  if (x>=56 && x<66 && y>=93 && y<99 && !(state.player.elevation ?? 0)) return 'watch';
  return undefined;
}

export function windup(fight: KeeperFight) {
  return fight.id === 'watch' ? 135 : 120 - fight.broken * 15;
}
export const OPEN_TICKS = 240;
export const RECOVERY_TICKS = 85;

// First a single rockfall, then a line of falling stone. The third
// swing splits the line across the approach. The renderer uses these
// very same discs and a single impact can only damage the player once.
export function impactDiscs(fight: KeeperFight) {
  const { targetX:x, targetY:y, broken } = fight;
  const r = (fight.id === 'watch' ? 1.35 : 1.7)*TILE_SIZE;
  const zones = [{x,y,r}];
  if (broken>0) {
    const a = Math.atan2(y-KEEPERS.foreman.y,x-KEEPERS.foreman.x) + (broken===2 ? Math.PI/2 : 0);
    for (const s of [-1,1]) {
      const cx=x+s*Math.cos(a)*r*1.55, cy=y+s*Math.sin(a)*r*1.55;
      if (cx>=38*TILE_SIZE && cx<50*TILE_SIZE && cy>=83*TILE_SIZE && cy<99*TILE_SIZE) zones.push({x:cx,y:cy,r});
    }
  }
  return zones;
}

function raise(state: GameState, id: KeeperId, broken: number): KeeperFight {
  const fight: KeeperFight = {id, broken, phase:'raising', until:state.tick,
    targetX:Math.round(state.player.x), targetY:Math.round(state.player.y)};
  fight.until += windup(fight);
  return fight;
}

export function inStrike(state: GameState, fight: KeeperFight) {
  return impactDiscs(fight).some(d=>Math.hypot(d.x-state.player.x,d.y-state.player.y)<=d.r);
}

// Drain once per rendered frame even when several simulation steps ran.
const hammerHits = new WeakSet<GameState>();
const sealBreaks = new WeakSet<GameState>();
export function takeHammerHit(state: GameState) { return hammerHits.delete(state); }
export function takeSealBreak(state: GameState) { return sealBreaks.delete(state); }

export function advanceKeeper(state: GameState) {
  const instance = state.templeInstance!;
  const fight = instance.keeper;
  const id = keeperZone(state);
  if (!id || keeperAtRest(state,id)) {
    if (fight) delete instance.keeper;
    return {changed:!!fight,damage:0};
  }
  if (!fight || fight.id !== id) {
    instance.keeper = raise(state,id,0);
    return {changed:true,damage:0};
  }
  if (state.tick < fight.until) return {changed:false,damage:0};
  if (fight.phase === 'raising') {
    hammerHits.add(state);
    const hit = inStrike(state,fight);
    fight.phase = hit ? 'landed' : 'exposed';
    fight.until = state.tick + (hit ? RECOVERY_TICKS : OPEN_TICKS);
    return {changed:true,damage:hit ? KEEPERS[id].damage : 0};
  }
  instance.keeper = raise(state,id,fight.broken);
  return {changed:true,damage:0};
}

export function breakKeeperSeal(state: GameState) {
  const instance = state.templeInstance!;
  const fight = instance.keeper;
  if (!fight || fight.phase !== 'exposed' || fight.id !== keeperZone(state) || state.tick >= fight.until)
    return {ok:false,message:'Dodge the hammer to expose a seal.'};
  const def = KEEPERS[fight.id];
  sealBreaks.add(state);
  if (++fight.broken === def.seals) {
    state.elementalTemples.temples.earth.solvedChambers.push(fight.id);
    delete instance.keeper;
    return {ok:true,message:fight.id==='watch' ? 'The sentinel lowers its hammer. The bridge lies west.'
      : 'The Foreman kneels. “Take the flame. Bring them home.”'};
  }
  fight.phase='recovering';
  fight.until=state.tick+RECOVERY_TICKS;
  return {ok:true,message:`Seal broken · ${fight.broken} of ${def.seals}`};
}
