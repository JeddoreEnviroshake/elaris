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

export const LYRA_ELARIS: RestorationTarget = { areaKey: '0,0', tileX: 98, tileY: 79, label: 'Lyra at the Elaris magic shop' };
export const LYRA_SYLVAREN: RestorationTarget = { areaKey: '2,0', tileX: 78, tileY: 81, label: 'Lyra at the Sylvaren Arcanum' };
export const LYRA_SHOP_REBUILD = 'shop-rebuild';
export const LYRA_SHOP_RETURN = 'shop-return';

export const LYRA_TEMPLE_STEPS: readonly LyraTempleStep[] = [
  {
    id: 'faded', title: 'The Faded Weave', target: 'lyra',
    objective: 'Ask Lyra about the faded spells at the Elaris magic shop, X 98, Y 79. After the fall she’s with Selene at the Sylvaren Arcanum (region 2, 0), X 78, Y 81.',
    conversation: {
      text: 'Lyra turns a dull rune-stone in her hands. “Every spell runs on Elarium, and each of the four old temples taught a different way to draw on it. Fireball, Levitation and Shield have faded out of our runes, but each temple’s heart still holds its spell. Start with the Earth Temple.”',
      action: 'Ask Lyra about the old temples',
      result: 'Lyra marks four temples on your map: Earth (region 3, 3), Fire (-3, -3), Water (-3, 3) and Air (3, -3). “They stand in the four corners of the world, right up against the Pane. The miners buried a flame beneath the old kingdom. They say it still burns west of the royal court.”',
    },
  },
  {
    id: 'earth-door', title: 'The Buried Kingdom', target: { areaKey: '3,3', tileX: 80, tileY: 28, label: 'Earth Temple door' }, conversation: null,
    objective: 'Enter the Earth Temple in region 3, 3 (door at X 80, Y 28).',
    completeWhen: temples => temples.temples.earth.entered,
  },
  {
    id: 'earth-heart', title: 'The Molten Heart', target: { areaKey: '3,3', tileX: 80, tileY: 28, label: 'Earth Temple' }, conversation: null,
    objective: 'Inside the Earth Temple (region 3, 3, door at X 80, Y 28): find the buried flame, restore the ancient lift and claim the Heart beyond the Stone Warden.',
    completeWhen: temples => temples.temples.earth.rewardClaimed,
  },
  {
    id: 'earth-report', title: 'A Strand Restored', target: 'lyra',
    objective: 'Show Lyra the Fireball at the Elaris magic shop, X 98, Y 79, or at the Sylvaren Arcanum, X 78, Y 81, after the fall.',
    conversation: {
      text: 'Lyra steps back as flame curls over your palm. “The Molten Heart left some of its charge in you. The Hollow feed on magic, so now they can sense you out in the open, even between spells. They eat until they’re full, then come back hungry.”',
      action: 'Show Lyra your Fireball',
      result: 'Lyra marks the Fire Temple (region -3, -3) on your map. “Its gate has a Cold-Iron Seal. Break it with one Fireball of 30 MP or more; Fireball does as much damage as the MP you spend. Fill up first and stand close, because it doesn’t fly far.”',
    },
  },
  {
    id: 'fire-seal', title: 'The Cold-Iron Seal', target: { areaKey: '-3,-3', tileX: 80, tileY: 134, label: 'Fire Temple gate' }, conversation: null,
    objective: 'Break the Cold-Iron Seal on the Fire Temple gate in region -3, -3, X 80, Y 134, with a Fireball of 30 or more. Fireball damage equals the MP it spends.',
    completeWhen: temples => temples.temples.fire.gateOpen,
  },
  {
    id: 'fire-updraft', title: 'The Unbanked Forge', target: { areaKey: '-3,-3', tileX: 80, tileY: 134, label: 'Fire Temple' }, conversation: null,
    objective: 'Inside the Fire Temple (region -3, -3, gate at X 80, Y 134): light the three furnaces, cross the Forge Floor, overheat and crack the Cinder Colossus, and take Levitation from the Updraft. Seals want exact heat: Bolt costs 2 MP if you need to come down.',
    completeWhen: temples => temples.temples.fire.rewardClaimed,
  },
  {
    id: 'fire-report', title: 'Lighter Than Air', target: 'lyra',
    objective: 'Show Lyra that you can levitate, at the Elaris magic shop, X 98, Y 79, or at the Sylvaren Arcanum, X 78, Y 81, after the fall.',
    conversation: {
      text: 'Lyra watches your feet lift. “The Forge used stone rings to hold all that Elarium heat in. I copied the pattern. It could let us power a new Ward without it flaring across Elaris again. Careful: Levitation costs 5 MP every second you hold it.”',
      action: 'Show Lyra your Levitation',
      result: 'Lyra marks the Water Temple (region -3, 3). “Its door is on an island eight tiles past the end of the causeway. Fill your MP on the shore and don’t stop halfway.”',
    },
  },
  {
    id: 'water-door', title: 'The Drowned Choir', target: { areaKey: '-3,3', tileX: 80, tileY: 112, label: 'Water Temple door' }, conversation: null,
    objective: 'Levitate from the end of the causeway to the Water Temple door on its island in region -3, 3 (X 80, Y 112), and go in. Bring arrows: every valve inside turns on a shot.',
    completeWhen: temples => temples.temples.water.entered,
  },
  {
    id: 'water-bell', title: 'The Pressure Bell', target: { areaKey: '-3,3', tileX: 80, tileY: 112, label: 'Water Temple' }, conversation: null,
    objective: 'Inside the Water Temple (region -3, 3, door at X 80, Y 112): make the three Choir Stones sing, run the Drowned Nave, strand and wound the Tide Serpent three times, and take Shield from the Pressure Bell. Each arrow at a valve moves its water one level.',
    completeWhen: temples => temples.temples.water.rewardClaimed,
  },
  {
    id: 'water-report', title: 'The Bell’s Gift', target: 'lyra',
    objective: 'Show Lyra your Shield at the Elaris magic shop, X 98, Y 79, or at the Sylvaren Arcanum, X 78, Y 81, after the fall.',
    conversation: {
      text: 'Lyra raps a knuckle on the shimmer around you, and it rings like the bell. “The Choir kept its water out with this. Ten MP buys five seconds where nothing can touch you. The storm around the Air Temple never stops, and this is the only way through it.”',
      action: 'Show Lyra your Shield',
      result: 'Lyra marks the Air Temple (region 3, -3). “Lightning hits that plateau nonstop. Raise your Shield at the edge of the storm and walk straight to the door before it runs out.”',
    },
  },
  {
    id: 'air-door', title: 'The Storm Crown', target: { areaKey: '3,-3', tileX: 80, tileY: 132, label: 'Air Temple door' }, conversation: null,
    objective: 'Raise a Shield at the edge of the storm field in region 3, -3 and walk to the Air Temple door (X 80, Y 132) before it fades, then go in. Bring arrows and a few cloth masks.',
    completeWhen: temples => temples.temples.air.entered,
  },
  {
    id: 'air-crown', title: 'The Wind’s Own Spell', target: { areaKey: '3,-3', tileX: 80, tileY: 132, label: 'Air Temple' }, conversation: null,
    objective: 'Inside the Air Temple (region 3, -3, door at X 80, Y 132): climb the Storm Stair, light both Crown Stones, relight the four sockets in the Hall of the Four, bring down the Storm Sovereign and take Gale from the Storm Crown.',
    completeWhen: temples => temples.temples.air.rewardClaimed,
  },
  {
    id: 'air-report', title: 'The Crown’s Gift', target: 'lyra',
    objective: 'Show Lyra your Gale at the Elaris magic shop, X 98, Y 79, or at the Sylvaren Arcanum, X 78, Y 81, after the fall.',
    conversation: {
      text: 'You dash across the room and the gust of it flips every page on Lyra’s desk. She laughs and leaves them. “Gale. Five tiles in a heartbeat, straight through a wall of wind. The temples hid rooms behind walls like that, with spells you haven’t found yet.”',
      action: 'Show Lyra your Gale',
      result: 'Lyra wraps the four temple sigils in cloth. “There’s a vault under the Earth Temple, a slag hall in the Fire Temple, and a wind-sealed loft in the Water Temple. Go back for them whenever you’re ready. These sigils are going home to my shop.”',
    },
  },
  {
    id: LYRA_SHOP_REBUILD, title: 'The Runes Beneath the Rubble',
    target: { ...LYRA_ELARIS, label: 'Elaris Magic Shop worksite' }, conversation: null,
    objective: 'Finish the Magic Shop worksite in Elaris, X 98, Y 79, from the Rebuild Elaris journal’s Town tab. Clear the glass, reset the foundation runes, raise the walls, and timber the roof.',
  },
  {
    id: LYRA_SHOP_RETURN, title: 'A Light in the Magic Shop', target: 'lyra',
    objective: 'Welcome Lyra home at the rebuilt Elaris Magic Shop, X 98, Y 79.',
    conversation: {
      text: 'Four sigils hang over the counter. Lyra touches each one in turn. “I used to think all I could do here was mind Selene’s shelves. Now I know what to stock myself.”',
      action: 'Open the shop with Lyra',
      result: 'Lyra turns the sign to Open. You can now buy Greater Mana Potions, Arcane Dust, and Glass Lenses at the Elaris Magic Shop.',
    },
  },
];

export const LYRA_TEMPLE_COMPLETE = 'Lyra looks up from the counter. “The elemental shelves are open. Come in whenever you need to replenish your supplies.”';
