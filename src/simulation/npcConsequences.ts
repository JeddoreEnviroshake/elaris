import { NPC_DEFINITIONS, npcDefinition, type NpcId, type NpcService } from '../content/npcs';
import type { GameState } from './state';

/** Unique people, not area entities: neither displacement nor world generation can revive them. */
export function npcIsDead(state: GameState, id: NpcId): boolean {
  return state.npcConsequences?.deaths[id] !== undefined;
}
export function npcIsHostile(state: GameState, id: NpcId): boolean {
  return !npcIsDead(state, id) && state.npcConsequences?.lives[id]?.hostile === true;
}
export function residentAnger(state: GameState): number {
  return Math.min(3, Object.keys(state.npcConsequences?.deaths ?? {}).length);
}
export function npcServiceBlockedReason(state: GameState, id: NpcId): string | null {
  const name = npcDefinition(id).name;
  if (npcIsDead(state, id)) return `${name} is dead. Their shop is permanently closed.`;
  if (npcIsHostile(state, id)) return `${name} is defending themself against you.`;
  if (residentAnger(state) >= 3) return `${name} refuses to trade or train you after the killings.`;
  return null;
}
/** Atomic service commands cannot bypass a closed shop through a stale UI. */
export function serviceUnavailable(state: GameState, service: NpcService): string | null {
  const keepers = NPC_DEFINITIONS.filter(npc => npc.service === service);
  const living = keepers.filter(npc => !npcIsDead(state, npc.id));
  if (!living.length) return `${keepers.map(npc => npc.name).join(' and ')} ${keepers.length > 1 ? 'are' : 'is'} dead. These services are permanently lost.`;
  if (residentAnger(state) >= 3) return 'The surviving residents refuse trade and training after the killings.';
  if (living.every(npc => npcIsHostile(state, npc.id))) return 'The keeper is defending themself against you.';
  return null;
}
export function npcAngerLine(state: GameState, id: NpcId): string | null {
  const deaths = Object.entries(state.npcConsequences.deaths).sort((a, b) => b[1]!.order - a[1]!.order);
  const victim = deaths[0]?.[0] as NpcId | undefined;
  if (!victim) return null;
  const name = npcDefinition(victim).name;
  const lines: Record<NpcId, readonly [string, string, string]> = {
    'mara-smith': [`${name} is dead because of you. Keep your hands where I can see them.`, 'Every time you return, someone else is missing. My hammer stays close.', 'No trade. No lessons. There is blood on everything you bring me.'],
    'orin-stockkeeper': [`The animals go quiet around you now. I heard about ${name}.`, 'Stay away from the pens. They trust me to keep them safe.', 'You have taken enough lives. I will not put another in your hands.'],
    'tavi-trader': [`I heard what happened to ${name}. This is a transaction. Nothing more.`, 'I count the people who are missing now, not just the coins.', 'The market is closed to you. Some debts cannot be paid.'],
    'elowen-caretaker': [`I have written ${name} in the book of names. You know why.`, 'You keep giving me names to mourn. Do not ask me to welcome you.', 'I will help the survivors. I will teach you nothing more.'],
    'garrick-armourer': [`I know what you did to ${name}. One threatening move and I defend myself.`, 'I used to train people to protect this town. Now I watch you.', 'You will get no training here. The survivors need protection from you.'],
    'lyra-apprentice': [`I heard about ${name}. Please do not come any closer.`, 'I used to be glad when someone came through that door.', 'I will not give you another way to hurt someone.'],
    'selene-arcanist': [`${name} is gone. Do not mistake restraint for forgiveness.`, 'There is a pattern to the empty places you leave behind.', 'My teaching ends here. You have shown me how you use power.'],
    'bram-innkeeper': [`${name} had a place at this table. I am leaving it empty.`, 'Listen to how quiet the room gets when you arrive.', 'There is no welcome left for you. The empty chairs are yours.'],
    'kael-arena-master': [`You killed ${name}. That was no contest.`, 'No one here will turn their back on you again.', 'I train defenders. You have made it clear which side you are on.'],
  };
  return lines[id][residentAnger(state) - 1] ?? null;
}

export function ghostLine(state: GameState, id: NpcId): string {
  const lines: Record<NpcId, string> = {
    'mara-smith': 'The hammer rises above a cold anvil. “Set it down. I can mend it.” Her hands pass through the iron. “Why will it not hold?”',
    'orin-stockkeeper': 'He checks a ledger with no writing. “They will need feeding.” There is nothing in the pens.',
    'tavi-trader': 'She weighs something on an empty palm. “We have not settled your account.”',
    'elowen-caretaker': 'Her lantern casts no light. “There is one name I cannot bring myself to write.”',
    'garrick-armourer': 'He adjusts an invisible strap. “It should have stopped the blow.”',
    'lyra-apprentice': 'A spark circles her open hand and dies. “I thought I would have more time to learn.”',
    'selene-arcanist': 'She studies the same empty page. “Something of us remains. I had hoped that was a comfort.”',
    'bram-innkeeper': 'He sets a cup on a table that is no longer there. “Your usual? You always come back.”',
    'kael-arena-master': 'He waits for an audience that never arrives. “Again. This time, let me be ready.”',
  };
  const death = state.npcConsequences.deaths[id];
  return `${lines[id]}\n\n${npcDefinition(id).name} is dead. Their shop is closed, but their unfinished business remains.${death ? '\nThe apparition turns toward you, as though it remembers.' : ''}`;
}
