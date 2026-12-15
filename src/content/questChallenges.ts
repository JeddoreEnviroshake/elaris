/**
 * Quest challenges (quest-clarity-plan.md, Phase 5): a timed task that starts
 * at a board or spot. Walk up, read the intro, tap Begin, and the timer runs.
 * Winning finishes the quest step it belongs to; running out of time, leaving
 * the region or being defeated fails it, and it can be retried from the start.
 *
 * Challenges are opt-in per step (`ResidentStep.trial`); most steps stay
 * passive. Each kind is one rule the sim checks once a second:
 *
 * - `defeat`: raiders emerge around the start; defeat them all in time. With
 *   `using`, every one must fall to that spell or weapon type: a raider
 *   finished any other way (a turret, a companion, another weapon) fails it.
 * - `gather`: collect an amount of one resource in time (anywhere in the region).
 * - `endure`: stay within the ring while Hollow miasma burns you, until the
 *   timer runs out. The miasma never kills: at its last point of health the
 *   player collapses and the challenge fails instead.
 */
import type { GatherableResourceId, RaiderKindId } from '../simulation/state';
import type { MagicAbility } from '../simulation/magicStatus';
import type { RestorationTarget } from './residentRestoration';

/** The one way a `defeat` challenge's raiders must fall. */
export type QuestChallengeMeans =
  | { readonly kind: 'spell'; readonly spell: MagicAbility; readonly label: string }
  | { readonly kind: 'weapon'; readonly weapon: 'sword' | 'bow'; readonly label: string };

export type QuestChallengeGoal =
  | { readonly kind: 'defeat'; readonly raiders: readonly RaiderKindId[]; readonly using?: QuestChallengeMeans }
  | { readonly kind: 'gather'; readonly resource: GatherableResourceId; readonly amount: number }
  | { readonly kind: 'endure'; readonly ringTiles: number; readonly drainPercentPerSecond: number };

export interface QuestChallengeDefinition {
  readonly id: string;
  readonly title: string;
  /** Where it starts; the walk-up offer and the retry both use this spot. */
  readonly start: RestorationTarget;
  /** What the player reads before tapping Begin: the situation, plainly. */
  readonly intro: string;
  /** One line under the timer, e.g. "Drive off the Scavengers". */
  readonly goalText: string;
  readonly seconds: number;
  readonly goal: QuestChallengeGoal;
  /** Shown on a win, before the step's own result. */
  readonly winText: string;
}

export const QUEST_CHALLENGES: readonly QuestChallengeDefinition[] = [
  {
    id: 'verdant-relief-pouches',
    title: 'Hands Off the Relief Pouches',
    start: { areaKey: '1,0', tileX: 78, tileY: 82, label: 'Verdant Reach survivor board' },
    intro: 'Three Scavengers are tearing open the relief pouches on the survivor board. The receipts inside are the only record of who got out. Drive them off before they scatter the pages.',
    goalText: 'Defeat the Scavengers at the board',
    seconds: 75,
    goal: { kind: 'defeat', raiders: ['scavenger', 'scavenger', 'scavenger'] },
    winText: 'The last Scavenger drops. The pouches are torn but the receipts are all there.',
  },
  {
    id: 'fallowmere-wet-messages',
    title: 'Before the Ink Runs',
    start: { areaKey: '1,2', tileX: 78, tileY: 69, label: 'Fallowmere shelter board' },
    intro: 'Rain is coming through the board’s roof and the family messages are starting to run. Gather 8 fiber so the shelter keeper can weave a cover before the names wash out.',
    goalText: 'Gather fiber for a cover',
    seconds: 120,
    goal: { kind: 'gather', resource: 'fiber', amount: 8 },
    winText: 'The keeper ties the woven cover over the board. Every name is still readable.',
  },
  {
    id: 'armoury-route-miasma',
    title: 'Hold the Retreat Line',
    start: { areaKey: '0,0', tileX: 91, tileY: 80, label: 'Armoury evacuation approach' },
    intro: 'Hollow miasma still hangs where the recruit held the retreat. Stand inside the ring until it thins and you can read the scuffs on the road. It burns while you wait. Eat if you need to, but don’t step out.',
    goalText: 'Stay inside the ring until the miasma thins',
    seconds: 40,
    goal: { kind: 'endure', ringTiles: 5, drainPercentPerSecond: 2 },
    winText: 'The miasma thins to nothing. In the road you can see where one person held a whole crowd’s escape.',
  },
  {
    id: 'kestrel-notice-raiders',
    title: 'Defend the Caravan Board',
    start: { areaKey: '2,-2', tileX: 78, tileY: 69, label: 'Kestrel Crossing caravan board' },
    intro: 'Raiders are pulling notices off the caravan board to find out which wagons carry Elarium. Stop them before they leave with the routes.',
    goalText: 'Defeat the raiders at the board',
    seconds: 90,
    goal: { kind: 'defeat', raiders: ['scavenger', 'drifter', 'scavenger', 'drifter'] },
    winText: 'The raiders are gone and the routes are safe. There’s room on the board for Bram’s invitation.',
  },
  {
    id: 'kestrel-blade-drill',
    title: 'Kael’s Drill',
    start: { areaKey: '2,-2', tileX: 78, tileY: 69, label: 'Kestrel Crossing caravan board' },
    intro: 'Pinned over the trainees’ replies is Kael’s last drill card: “Three Scavengers, one blade, no help.” The trainees won’t come home until someone shows it can be done. Use only a sword. A turret, a companion or any other weapon finishing one ends the drill.',
    goalText: 'Defeat the Scavengers with a sword',
    seconds: 90,
    goal: { kind: 'defeat', raiders: ['scavenger', 'scavenger', 'scavenger'], using: { kind: 'weapon', weapon: 'sword', label: 'a sword' } },
    winText: 'Three down, one blade. You pin the drill card back up with “done” written across it, and take the trainees’ replies.',
  },
  {
    id: 'verdant-drifter-bolt',
    title: 'Unravel the Drifters',
    start: { areaKey: '1,0', tileX: 78, tileY: 82, label: 'Verdant Reach survivor board' },
    intro: 'Two Drifters are circling the survivor board, drawn by the Elarium dust in the register’s ink. The Hollow feed on magic, and a Bolt gives them more than they can hold. Finish both with Bolt before they lick the names off the page.',
    goalText: 'Defeat the Drifters with Bolt',
    seconds: 60,
    goal: { kind: 'defeat', raiders: ['drifter', 'drifter'], using: { kind: 'spell', spell: 'lightning', label: 'Bolt' } },
    winText: 'The second Drifter comes apart in a crackle of light. The register is still legible.',
  },
];

/** Does a recorded kill (`spell:lightning`, `tool:iron-sword`, `turret`…) satisfy the means? */
export function killMatchesMeans(means: QuestChallengeMeans, source: string): boolean {
  if (means.kind === 'spell') return source === `spell:${means.spell}`;
  if (!source.startsWith('tool:')) return false;
  const tool = source.slice('tool:'.length);
  return tool === means.weapon || tool.endsWith(`-${means.weapon}`);
}

const BY_ID = new Map(QUEST_CHALLENGES.map((challenge) => [challenge.id, challenge]));
export const QUEST_CHALLENGE_IDS: readonly string[] = QUEST_CHALLENGES.map((challenge) => challenge.id);

export function questChallenge(id: string): QuestChallengeDefinition | null {
  return BY_ID.get(id) ?? null;
}

/** "Defeat 3 raiders · 75 s" — what the walk-up button promises. */
export function questChallengeSummary(challenge: QuestChallengeDefinition): string {
  const goal = challenge.goal;
  const what = goal.kind === 'defeat' ? `Defeat ${goal.raiders.length} raiders${goal.using ? ` with ${goal.using.label}` : ''}`
    : goal.kind === 'gather' ? `Gather ${goal.amount} ${goal.resource}`
    : `Hold the ring`;
  return `${what} · ${challenge.seconds} s`;
}
