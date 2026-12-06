import { TILE_SIZE } from '../config/platform';
import { npcDefinition, type NpcId } from '../content/npcs';
import { defensePower } from './characterProgression';
import { hasElarisFallen } from './elarisFall';
import { magicShieldActive } from './magicStatus';
import { npcIsDead, npcIsHostile } from './npcConsequences';
import { livingNpcsInArea, livingNpcsInRoom } from './npcPresence';
import { payStrikeCost, strikeBlockedReason, strikeProfile, strikeReachPx } from './strike';
import { beginPlayerDefeat, type PlayerDefeatResult } from './survivalCycle';
import type { GameState } from './state';

const NPC_ATTACK_INTERVAL_TICKS = 90;

export const NPC_VITALS: Readonly<Record<NpcId, { hp: number; damage: number }>> = {
  'mara-smith': { hp: 300, damage: 8 }, 'orin-stockkeeper': { hp: 220, damage: 5 },
  'tavi-trader': { hp: 200, damage: 5 }, 'elowen-caretaker': { hp: 220, damage: 4 },
  'garrick-armourer': { hp: 360, damage: 10 }, 'lyra-apprentice': { hp: 200, damage: 6 },
  'selene-arcanist': { hp: 400, damage: 12 }, 'bram-innkeeper': { hp: 260, damage: 6 },
  'kael-arena-master': { hp: 400, damage: 10 },
  'dorran-forgemaster': { hp: 380, damage: 11 }, 'hesta-drillmaster': { hp: 400, damage: 10 },
  'brannoc-armourer': { hp: 450, damage: 10 }, 'sefa-quartermaster': { hp: 280, damage: 6 },
  'maelis-infirmarian': { hp: 240, damage: 4 },
  'ondine-contemplative': { hp: 220, damage: 4 },
  'ithren-alchemist': { hp: 220, damage: 7 },
  'vaela-lector': { hp: 300, damage: 10 },
  'corvin-champion': { hp: 420, damage: 12 },
  'isolde-fencer': { hp: 350, damage: 12 },
  'wren-guildmistress': { hp: 260, damage: 6 },
  'pell-cartographer': { hp: 200, damage: 4 },
  'juno-outfitter': { hp: 200, damage: 5 },
  'marek-caravan-master': { hp: 300, damage: 7 },
  'hollis-drover': { hp: 280, damage: 6 },
  'tamsin-trapper': { hp: 240, damage: 6 },
};
export function npcHp(state: GameState, id: NpcId): number {
  return npcIsDead(state, id) ? 0 : state.npcConsequences.lives[id]?.hp ?? NPC_VITALS[id].hp;
}
export function npcMeleeReach(state: GameState): number {
  // A keeper behind a counter can be reached across it, without walking through the furniture.
  return Math.max(TILE_SIZE * 2, strikeReachPx(state));
}
export function damageNpc(state: GameState, id: NpcId, damage: number, weapon: string): { damage: number; killed: boolean } {
  if (state.pendingRespawn || !Number.isFinite(damage) || Math.floor(damage) <= 0) return { damage: 0, killed: false };
  const npc = livingNpcsInArea(state).find(npc => npc.id === id);
  if (!npc) return { damage: 0, killed: false };
  const life = state.npcConsequences.lives[id] ??= { hp: NPC_VITALS[id].hp, hostile: false, nextAttackTick: 0 };
  if (!life.hostile) {
    life.hostile = true;
    life.nextAttackTick = state.tick + NPC_ATTACK_INTERVAL_TICKS;
  }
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
  const npc = livingNpcsInRoom(state).find(npc => npc.id === id);
  if (!npc) return { ok: false, message: 'There is no living resident here to attack.' };
  if (Math.hypot(npc.x - state.player.x, npc.y - state.player.y) > npcMeleeReach(state))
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
  for (const npc of livingNpcsInRoom(state)) {
    if (!npcIsHostile(state, npc.id) || (state.player.elevation ?? 0) > 1400) continue;
    const life = state.npcConsequences.lives[npc.id]!;
    if (state.tick < life.nextAttackTick) continue;
    life.nextAttackTick = state.tick + NPC_ATTACK_INTERVAL_TICKS;
    if (!magicShieldActive(state)) state.player.hp = Math.max(0, state.player.hp - Math.max(1, NPC_VITALS[npc.id].damage - defensePower(state)));
    changed = true;
    if (state.player.hp === 0) return { changed, defeat: beginPlayerDefeat(state, 'npc') };
  }
  return { changed };
}
