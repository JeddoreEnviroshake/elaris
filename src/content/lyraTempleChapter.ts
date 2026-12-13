import type { RestorationTarget } from './residentRestoration';
import type { ElementalTempleState } from './temples';

/**
 * Lyra's return chapter is the temple arc (elemental-temples-plan.md, Decisions).
 * The four temples lead back to her Elaris shop and its civic worksite.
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
export const LYRA_SHOP_REBUILD = 'shop-rebuild';
export const LYRA_SHOP_RETURN = 'shop-return';

export const LYRA_TEMPLE_STEPS: readonly LyraTempleStep[] = [
  {
    id: 'faded', title: 'The Faded Weave', target: 'lyra',
    objective: 'Ask Lyra about the faded magic. Before the fall she keeps the Elaris magic shop; after it she studies with Selene at the Sylvaren Arcanum, region 2, 0.',
    conversation: {
      text: 'Lyra turns a dull rune-stone in her hands. “Elarium is the source of every spell. The four temples taught us how to draw different kinds of magic from the same stone. Fireball, Levitation and Shield have faded from our runes, but the old temple hearts still hold their power. Earth is first.”',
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
      text: 'Lyra steps back as flame curls over your palm. “The Molten Heart left some of its charge in you. The Hollow can sense it in the open, even when you’re between spells. They take in magic until their hunger quiets. Then it starts again.”',
      action: 'Show Lyra your Fireball',
      result: 'Lyra marks the Cold-Iron Seal at the Fire Temple (region -3, -3). “One Fireball of 30 or more. Every point of MP becomes damage. Fill up and stand close. Fire does not fly far.”',
    },
  },
  {
    id: 'fire-seal', title: 'The Cold-Iron Seal', target: { areaKey: '-3,-3', tileX: 80, tileY: 134, label: 'Fire Temple gate' }, conversation: null,
    objective: 'Break the Cold-Iron Seal on the Fire Temple gate in region -3, -3 with a Fireball of 30 or more. Fireball damage equals the MP it spends.',
    completeWhen: temples => temples.temples.fire.gateOpen,
  },
  {
    id: 'fire-updraft', title: 'The Unbanked Forge', target: { areaKey: '-3,-3', tileX: 80, tileY: 134, label: 'Fire Temple' }, conversation: null,
    objective: 'Light the three furnaces, cross the Forge Floor, overheat and crack the Cinder Colossus, and take Levitation from the Updraft. Seals want exact heat: Bolt costs 2 MP if you need to come down.',
    completeWhen: temples => temples.temples.fire.rewardClaimed,
  },
  {
    id: 'fire-report', title: 'Lighter Than Air', target: 'lyra',
    objective: 'Show Lyra that you can levitate.',
    conversation: {
      text: 'Lyra watches your feet lift. “The Forge used rings of stone to contain all that Elarium heat. I copied the pattern. It might let us draw enough power to keep a Ward standing without sending another flare across Elaris. Levitation costs 5 MP every second you hold it.”',
      action: 'Show Lyra your Levitation',
      result: 'Lyra marks the Water Temple (region -3, 3). “Its door is on an island eight tiles beyond the causeway. Fill your MP on the shore and do not stop halfway.”',
    },
  },
  {
    id: 'water-door', title: 'The Drowned Choir', target: { areaKey: '-3,3', tileX: 80, tileY: 112, label: 'Water Temple door' }, conversation: null,
    objective: 'Levitate from the end of the causeway to the Water Temple door on its island in region -3, 3 (X 80, Y 112), and go in. Bring arrows: every valve inside turns on a shot.',
    completeWhen: temples => temples.temples.water.entered,
  },
  {
    id: 'water-bell', title: 'The Pressure Bell', target: { areaKey: '-3,3', tileX: 80, tileY: 112, label: 'Water Temple' }, conversation: null,
    objective: 'Make the three Choir Stones sing, run the Drowned Nave, strand and wound the Tide Serpent three times, and take Shield from the Pressure Bell. Each arrow at a valve moves its water one level.',
    completeWhen: temples => temples.temples.water.rewardClaimed,
  },
  {
    id: 'water-report', title: 'The Bell’s Gift', target: 'lyra',
    objective: 'Show Lyra your Shield.',
    conversation: {
      text: 'Lyra raps a knuckle on the shimmer around you, and it rings like the bell. “The Choir kept its water out with this. Ten MP, five seconds, and nothing touches you. The Air Temple’s storm never stops. This is the only way through it.”',
      action: 'Show Lyra your Shield',
      result: 'Lyra marks the Air Temple (region 3, -3). “The storm rings fall on the plateau without a pause. Raise your Shield at the edge of the field and walk straight to the door before it fades.”',
    },
  },
  {
    id: 'air-door', title: 'The Storm Crown', target: { areaKey: '3,-3', tileX: 80, tileY: 132, label: 'Air Temple door' }, conversation: null,
    objective: 'Raise a Shield at the edge of the storm field in region 3, -3 and walk to the Air Temple door (X 80, Y 132) before it fades, then go in. Bring arrows and a few cloth masks.',
    completeWhen: temples => temples.temples.air.entered,
  },
  {
    id: 'air-crown', title: 'The Wind’s Own Spell', target: { areaKey: '3,-3', tileX: 80, tileY: 132, label: 'Air Temple' }, conversation: null,
    objective: 'Climb the Storm Stair, light both Crown Stones, relight the four sockets in the Hall of the Four, bring down the Storm Sovereign and take Gale from the Storm Crown.',
    completeWhen: temples => temples.temples.air.rewardClaimed,
  },
  {
    id: 'air-report', title: 'The Crown’s Gift', target: 'lyra',
    objective: 'Show Lyra your Gale.',
    conversation: {
      text: 'You dash across the room and the gust of it flips every page on Lyra’s desk. She laughs and does not pick them up. “Gale. Five tiles in a heartbeat, through a wall of wind as if it were a curtain. The old temples kept rooms behind walls like that, rooms for spells their makers had not given you yet.”',
      action: 'Show Lyra your Gale',
      result: 'Lyra gathers the four sigils into a cloth wrap. “There’s a vault under the Choking Deep, a slag hall in the Forge, and a wind-sealed loft in the Choir. Go back whenever you’re ready. These four are coming home with me.”',
    },
  },
  {
    id: LYRA_SHOP_REBUILD, title: 'The Runes Beneath the Rubble',
    target: { ...LYRA_ELARIS, label: 'Elaris Magic Shop worksite' }, conversation: null,
    objective: 'Finish the Magic Shop worksite in the Rebuild Elaris journal’s Town tab. Clear the glass, reset the foundation runes, raise the walls, and timber the roof.',
  },
  {
    id: LYRA_SHOP_RETURN, title: 'A Light in the Magic Shop', target: 'lyra',
    objective: 'Welcome Lyra home at the rebuilt Elaris Magic Shop.',
    conversation: {
      text: 'Four sigils hang over the counter. Lyra touches each one in turn. “I used to think all I could do here was mind Selene’s shelves. I think I know what to put on my own now.”',
      action: 'Open the shop with Lyra',
      result: 'Lyra turns the sign to Open. You can now buy Greater Mana Potions, Arcane Dust, and Glass Lenses at the Elaris Magic Shop.',
    },
  },
];

export const LYRA_TEMPLE_COMPLETE = 'Lyra looks up from the counter. “The elemental shelves are open. Come in whenever you need to replenish your supplies.”';
