import { TILE_SIZE } from '../config/platform';
import { npcDefinition, type NpcId } from '../content/npcs';
import { defensePower } from './characterProgression';
import { hasElarisFallen } from './elarisFall';
import { magicShieldActive } from './magicStatus';
import { npcIsDead, npcIsHostile } from './npcConsequences';
import { livingNpcsInArea, type LivingNpcPosition } from './npcPresence';
import { townBuildingContaining } from './town';
import { payStrikeCost, strikeBlockedReason, strikeProfile, strikeReachPx } from './strike';
import { beginPlayerDefeat, type PlayerDefeatResult } from './survivalCycle';
import type { GameState } from './state';

export const NPC_VITALS: Readonly<Record<NpcId, { hp: number; damage: number }>> = {
  'mara-smith': { hp: 60, damage: 8 }, 'orin-stockkeeper': { hp: 44, damage: 5 },
  'tavi-trader': { hp: 40, damage: 5 }, 'elowen-caretaker': { hp: 44, damage: 4 },
  'garrick-armourer': { hp: 72, damage: 10 }, 'lyra-apprentice': { hp: 40, damage: 6 },
  'selene-arcanist': { hp: 80, damage: 12 }, 'bram-innkeeper': { hp: 52, damage: 6 },
  'kael-arena-master': { hp: 80, damage: 10 },
  'dorran-forgemaster': { hp: 76, damage: 11 }, 'hesta-drillmaster': { hp: 80, damage: 10 },
  'brannoc-armourer': { hp: 90, damage: 10 }, 'sefa-quartermaster': { hp: 56, damage: 6 },
  'maelis-infirmarian': { hp: 48, damage: 4 },
  'ondine-contemplative': { hp: 44, damage: 4 },
  'ithren-alchemist': { hp: 44, damage: 7 },
  'vaela-lector': { hp: 60, damage: 10 },
  'corvin-champion': { hp: 84, damage: 12 },
  'isolde-fencer': { hp: 70, damage: 12 },
  'wren-guildmistress': { hp: 52, damage: 6 },
  'pell-cartographer': { hp: 40, damage: 4 },
  'juno-outfitter': { hp: 40, damage: 5 },
  'marek-caravan-master': { hp: 60, damage: 7 },
  'hollis-drover': { hp: 56, damage: 6 },
  'tamsin-trapper': { hp: 48, damage: 6 },
};
export function npcHp(state: GameState, id: NpcId): number {
  return npcIsDead(state, id) ? 0 : state.npcConsequences.lives[id]?.hp ?? NPC_VITALS[id].hp;
}
export function npcMeleeReach(state: GameState): number {
  // A keeper behind a counter can be reached across it, without walking through the furniture.
  return Math.max(TILE_SIZE * 2, strikeReachPx(state));
}
function inSameRoom(state: GameState, npc: LivingNpcPosition): boolean {
  return townBuildingContaining(state.currentArea.key, state.player.x, state.player.y) === npc.building;
}
/** This explicit conversation choice is the only way to initiate an assault. */
export function beginNpcFight(state: GameState, id: NpcId): { ok: boolean; message: string } {
  const npc = livingNpcsInArea(state).find(npc => npc.id === id);
  if (state.pendingRespawn || !npc || npcIsDead(state, id)) return { ok: false, message: 'There is no living resident here to attack.' };
  if (!inSameRoom(state, npc) || Math.hypot(npc.x - state.player.x, npc.y - state.player.y) > TILE_SIZE * 3)
    return { ok: false, message: 'Move closer to the resident first.' };
  state.npcConsequences.lives[id] ??= { hp: NPC_VITALS[id].hp, hostile: false, nextAttackTick: 0 };
  const life = state.npcConsequences.lives[id]!;
  if (life.hostile) return { ok: true, message: `${npcDefinition(id).name} is already defending themself. Attack to strike, or retreat.` };
  life.hostile = true;
  life.nextAttackTick = Math.max(life.nextAttackTick, state.tick + 90);
  return { ok: true, message: `${npcDefinition(id).name} defends themself. Attack to strike; walk away to retreat. Death is permanent.` };
}
export function damageNpc(state: GameState, id: NpcId, damage: number, weapon: string): { damage: number; killed: boolean } {
  if (!npcIsHostile(state, id) || state.pendingRespawn || !Number.isFinite(damage) || damage <= 0) return { damage: 0, killed: false };
  const npc = livingNpcsInArea(state).find(npc => npc.id === id);
  const life = state.npcConsequences.lives[id];
  if (!npc || !life) return { damage: 0, killed: false };
  const before = life.hp;
  life.hp = Math.max(0, life.hp - Math.floor(damage));
  if (life.hp === 0) state.npcConsequences.deaths[id] = {
    tick: state.tick, areaKey: state.currentArea.key, x: npc.x, y: npc.y, weapon,
    afterFall: hasElarisFallen(state), order: Object.keys(state.npcConsequences.deaths).length + 1,
  };
  return { damage: before - life.hp, killed: life.hp === 0 };
}
export function strikeNpc(state: GameState, id: NpcId): { ok: boolean; message: string; damage?: number; killed?: boolean; x?: number; y?: number } {
  if (state.pendingRespawn) return { ok: false, message: 'Cannot attack while defeated.' };
  const npc = livingNpcsInArea(state).find(npc => npc.id === id);
  if (!npc || !npcIsHostile(state, id)) return { ok: false, message: 'Choose Attack in a resident’s conversation to start a fight.' };
  if (!inSameRoom(state, npc) || Math.hypot(npc.x - state.player.x, npc.y - state.player.y) > npcMeleeReach(state))
    return { ok: false, message: 'Move closer to strike.' };
  if ((state.player.elevation ?? 0) > 1200) return { ok: false, message: 'Come down to the resident’s level to strike.' };
  const blocked = strikeBlockedReason(state);
  if (blocked) return { ok: false, message: blocked };
  const profile = strikeProfile(state, 'creature');
  if (profile.damage <= 0 || profile.tool && profile.tool.durability <= 0) return { ok: false, message: 'Equip a usable weapon, or use bare hands.' };
  const result = damageNpc(state, id, profile.damage, profile.tool?.definitionId ?? 'hands');
  payStrikeCost(state, profile);
  return { ok: true, ...result, x: npc.x, y: npc.y,
    message: result.killed ? `${npcDefinition(id).name} is dead. Their shop closes; their ghost can continue their story after the fall. The other residents will remember.`
      : `${npcDefinition(id).name} · ${npcHp(state, id)}/${NPC_VITALS[id].hp} HP` };
}
export function advanceNpcCombat(state: GameState): { changed: boolean; defeat?: PlayerDefeatResult } {
  if (state.pendingRespawn) return { changed: false };
  let changed = false;
  for (const npc of livingNpcsInArea(state)) {
    if (!npcIsHostile(state, npc.id) || !inSameRoom(state, npc) || Math.hypot(npc.x - state.player.x, npc.y - state.player.y) > TILE_SIZE * 2.5
      || (state.player.elevation ?? 0) > 1400) continue;
    const life = state.npcConsequences.lives[npc.id]!;
    if (state.tick < life.nextAttackTick) continue;
    life.nextAttackTick = state.tick + 90;
    if (!magicShieldActive(state)) state.player.hp = Math.max(0, state.player.hp - Math.max(1, NPC_VITALS[npc.id].damage - defensePower(state)));
    changed = true;
    if (state.player.hp === 0) return { changed, defeat: beginPlayerDefeat(state, 'npc') };
  }
  return { changed };
}
