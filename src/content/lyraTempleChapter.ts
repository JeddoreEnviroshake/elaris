import type { RestorationTarget } from './residentRestoration';
import type { ElementalTempleState } from './temples';

/**
 * Lyra's return chapter is the temple arc (elemental-temples-plan.md, Decisions).
 * This is its opening: Lyra explains the faded magic, the player enters the
 * Earth Temple, earns Fireball and shows her. Fire, Water and Air steps are
 * appended here as those temples are built (build order steps 6–9); her shop
 * reopens after Air.
 *
 * Before the fall Lyra keeps the Elaris magic shop. After it her shop is a
 * ruin and she studies beside her teacher Selene at the Sylvaren Arcanum, so
 * the same conversation is reached through Selene's counter there.
 */
export interface LyraTempleStep {
  readonly id: string;
  readonly title: string;
  /** Spoken in Lyra's dialogue; null for steps completed out in the world. */
  readonly conversation: { readonly text: string; readonly action: string; readonly result: string } | null;
  readonly objective: string;
  /** Where the step happens; Lyra's steps resolve to wherever Lyra is. */
  readonly target: RestorationTarget | 'lyra';
  /** World steps complete themselves when this holds. */
  readonly completeWhen?: (temples: ElementalTempleState) => boolean;
}

/**
 * The chapter opens once a player is past the first steps (or has already
 * begun it), so a brand-new character's journal still starts with the basics.
 */
export const LYRA_TEMPLE_MIN_LEVEL = 4;
export function lyraTempleChapterOpen(lyraStep: number, playerLevel: number): boolean {
  return lyraStep > 0 || playerLevel >= LYRA_TEMPLE_MIN_LEVEL;
}

export const LYRA_ELARIS: RestorationTarget = { areaKey: '0,0', tileX: 84, tileY: 79, label: 'Lyra at the Elaris magic shop' };
export const LYRA_SYLVAREN: RestorationTarget = { areaKey: '2,0', tileX: 78, tileY: 81, label: 'Lyra at the Sylvaren Arcanum' };

export const LYRA_TEMPLE_STEPS: readonly LyraTempleStep[] = [
  {
    id: 'faded', title: 'The Faded Weave', target: 'lyra',
    objective: 'Ask Lyra about the faded magic. Before the fall she keeps the Elaris magic shop; after it she studies with Selene at the Sylvaren Arcanum, region 2, 0.',
    conversation: {
      text: 'Lyra turns a dull rune-stone over in her hands. “You felt it too. Fireball, Levitation, Shield: gone, as if someone pulled a thread out of the weave. The oldest texts speak of four temples at the corners of the world, each keeping one strand. Earth is first. Its heart still burns.”',
      action: 'Ask Lyra about the old temples',
      result: 'Lyra marks four temples on your map: Earth (region 3, 3), Fire (-3, -3), Water (-3, 3) and Air (3, -3). “Earth lets in anyone who can hold their breath in fog. Bring masks. More than you think. Then more.”',
    },
  },
  {
    id: 'earth-door', title: 'The Choking Deep', target: { areaKey: '3,3', tileX: 80, tileY: 132, label: 'Earth Temple door' }, conversation: null,
    objective: 'Enter the Earth Temple in region 3, 3 (door at X 80, Y 132). Bring cloth masks, a bow and arrows, a pick, an axe and a sickle.',
    completeWhen: temples => temples.temples.earth.entered,
  },
  {
    id: 'earth-heart', title: 'The Molten Heart', target: { areaKey: '3,3', tileX: 80, tileY: 132, label: 'Earth Temple' }, conversation: null,
    objective: 'Light the three wing braziers, descend the Central Shaft, defeat the Stone Warden and take Fireball from the Molten Heart.',
    completeWhen: temples => temples.temples.earth.rewardClaimed,
  },
  {
    id: 'earth-report', title: 'A Strand Restored', target: 'lyra',
    objective: 'Show Lyra the Fireball.',
    conversation: {
      text: 'Lyra steps back as the flame curls over your palm. “Fireball spends everything: every point of MP becomes damage. The Fire Temple in region -3, -3 is shut by a Cold-Iron Seal that only breaks under one blow of 30 or more.”',
      action: 'Show Lyra your Fireball',
      result: 'Lyra writes 30 beside the Fire Temple on your map. “Fill your MP before you strike the seal, and stand close. Fire does not fly far.”',
    },
  },
];

/** Shown by Lyra once the steps built so far are finished. */
export const LYRA_TEMPLE_WAITING = 'Lyra traces the Fire Temple on her map. “Thirty, at least. When the seal breaks, tell me what waits behind it.”';
