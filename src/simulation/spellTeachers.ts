import type { NpcId } from '../content/npcs';
import { npcIsDead, npcServiceBlockedReason } from './npcConsequences';
import { residentChapterReturned } from './restoration';
import { magicAbility, spellTaught, unlockMagic, type MagicAbility } from './magicStatus';
import type { GameState } from './state';

/**
 * Resident teachers (magic-and-tools-plan.md §5, Phase 3). A resident brought
 * home by their questline teaches one spell the first time you speak with them
 * afterwards, as Lyra teaches Bolt. A furious resident refuses, and a ghost's
 * services stay closed, so neither teaches.
 */
export interface SpellTeacher {
  readonly npcId: NpcId;
  readonly spell: MagicAbility;
  /** Shown before the dialogue the moment the spell is learned. */
  readonly line: string;
  /** Whether the teacher is ready to teach (their questline is done). */
  readonly ready: (state: GameState) => boolean;
}

export const SPELL_TEACHERS: readonly SpellTeacher[] = [
  {
    npcId: 'kael-arena-master', spell: 'flame-nova',
    line: 'Kael claps once and the air around his fists catches. “You brought me home, so here’s a spell. When they surround you, this burns everything around you.”',
    // Kael's chapter, The Courage to Return, is the rebuild that brings him home.
    ready: state => residentChapterReturned(state, 'kael'),
  },
  {
    npcId: 'vaela-lector', spell: 'chain-lightning',
    line: 'Vaela turns a page on her floating lectern and a spark leaps from it to you, then to the lamp, then back. “Put these in your Bolt and it jumps from one target to the next. Use it on groups.”',
    // Vaela only arrives once her Sylvaren lyceum stands, so meeting her is the questline's end.
    ready: () => true,
  },
];

/** What a teacher would teach right now, or null. Read-only. */
export function teachableSpell(state: GameState, npcId: NpcId): SpellTeacher | null {
  const teacher = SPELL_TEACHERS.find(entry => entry.npcId === npcId);
  if (!teacher || spellTaught(state, teacher.spell)) return null;
  if (npcIsDead(state, npcId) || npcServiceBlockedReason(state, npcId) || !teacher.ready(state)) return null;
  return teacher;
}

/** Teach on meeting, once. Returns the line and spell name to show, or null. */
export function teachSpellOnMeeting(state: GameState, npcId: NpcId): { line: string; spell: string } | null {
  const teacher = teachableSpell(state, npcId);
  if (!teacher || !unlockMagic(state, teacher.spell)) return null;
  // Chain Lightning is taught as Bolt's Chain and Storm modifiers (spell-modifiers-plan.md).
  return { line: teacher.line, spell: teacher.spell === 'chain-lightning' ? 'Chain and Storm for Bolt' : magicAbility(teacher.spell).label };
}
