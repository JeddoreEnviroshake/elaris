import type { NpcId } from './npcs';
import type { ResidentStep, RestorationTarget } from './residentRestoration';

/**
 * The reunion quests (elaris-protections-plan.md). When every core Elaris
 * building stands again, three quests open. Each restores one of the town's
 * protections inside the perimeter, for everyone, once its civic project is
 * complete: the walls keep the Hollow out, the Great Purifier keeps the fog out,
 * and the Ward keeps the Arcane Storm off.
 */
export const PROTECTION_IDS = ['walls', 'purifier', 'shield'] as const;
export type ProtectionId = typeof PROTECTION_IDS[number];

export interface ProtectionProgress { step: number }

export function createProtectionChapters(): Record<ProtectionId, ProtectionProgress> {
  return Object.fromEntries(PROTECTION_IDS.map(id => [id, { step: 0 }])) as Record<ProtectionId, ProtectionProgress>;
}

export function isProtectionId(value: unknown): value is ProtectionId {
  return typeof value === 'string' && (PROTECTION_IDS as readonly string[]).includes(value);
}

/** Outline of a project's worksite in Elaris, in tiles. Clear of every shop, door road and plaza. */
export interface ProtectionSite { readonly tileX: number; readonly tileY: number; readonly tilesWide: number; readonly tilesHigh: number }

export interface ProtectionChapter {
  readonly id: ProtectionId;
  readonly title: string;
  readonly leaderName: string;
  readonly npcId: NpcId;
  /** The civic ledger key of the project this quest builds. */
  readonly civicId: 'elaris-walls' | 'elaris-purifier' | 'elaris-shield';
  /** What the protection does, in one line for the journal. */
  readonly restores: string;
  readonly site: ProtectionSite;
  /** Where the leader's conversations happen when they are home (their Elaris shop). */
  readonly home: RestorationTarget;
  readonly completedText: string;
  readonly steps: readonly ResidentStep[];
}

const target = (areaKey: string, tileX: number, tileY: number, label: string): RestorationTarget => ({ areaKey, tileX, tileY, label });

/** Inside the west gate, north of the door road. */
export const WALLS_SITE: ProtectionSite = { tileX: 66, tileY: 81, tilesWide: 2, tilesHigh: 2 };
/** The lane between the forge and the magic shop. */
export const PURIFIER_SITE: ProtectionSite = { tileX: 79, tileY: 76, tilesWide: 2, tilesHigh: 2 };
/** The south lane between the market and the tavern. */
export const SHIELD_SITE: ProtectionSite = { tileX: 85, tileY: 88, tilesWide: 2, tilesHigh: 2 };

/** The walk-up point for a site: the tile just outside its south-west corner, on open ground. */
function worksite(site: ProtectionSite, label: string): RestorationTarget {
  return target('0,0', site.tileX, site.tileY + site.tilesHigh, label);
}

const garrick = target('0,0', 94, 80, 'Garrick at the Elaris armoury');
const elowen = target('0,0', 64, 80, 'Elowen at the Elaris chapel');
const lyra = target('0,0', 84, 80, 'Lyra at the Elaris magic shop');
const wallsWork = worksite(WALLS_SITE, 'Elaris walls worksite');
const purifierWork = worksite(PURIFIER_SITE, 'Great Purifier worksite');
const shieldWork = worksite(SHIELD_SITE, 'Ward of Elaris worksite');

export const PROTECTION_CHAPTERS: readonly ProtectionChapter[] = [
  {
    id: 'walls', title: 'Hold the Line', leaderName: 'Garrick', npcId: 'garrick-armourer', civicId: 'elaris-walls',
    restores: 'The Hollow cannot enter Elaris or hunt anyone inside its walls.',
    site: WALLS_SITE, home: garrick,
    completedText: 'Garrick drops the bar across the west gate and listens to it settle. “The Hollow can feel magic through stone. Let them feel it. Our gates go all the way down this time.”',
    steps: [
      { id: 'find', title: 'Open Doors, Open Walls', target: garrick, conversation: true,
        objective: 'Speak to Garrick at the Elaris armoury about the town’s defences.',
        text: 'Garrick watches the street fill. “Every shop has its lights on again. I want the people inside to see morning. The old wall survey is at Ironwatch. I marked the ground where the Hollow came up.”',
        action: 'Help Garrick rebuild the walls', result: 'Garrick marks the old Ironwatch armoury counter on your map.' },
      { id: 'survey', title: 'The Old Survey', target: target('0,-3', 79, 73, 'Wall survey at the Ironwatch armoury counter'),
        objective: 'Recover the wall survey from the old armoury counter at Ironwatch, region 0, -3, X 79, Y 73.',
        text: 'A rolled survey sits under the counter, tied with a quartermaster’s cord.',
        action: 'Recover the wall survey', result: 'Garrick marked old shafts beyond the north gate. His last note reads, “Three tremors. From all three, toward the Ward.”' },
      { id: 'breach', title: 'Where They Came Through', target: target('0,0', 104, 72, 'North gate breach'),
        objective: 'Walk the breach inside the north gate of Elaris, X 104, Y 72, and mark it against the survey.',
        text: 'Deep claw marks point into town. The drag ruts run back out from the Ward’s footing. This is where the Breakers came in and the keystone went out.',
        action: 'Mark the breaches on the survey', result: 'The survey now shows both routes. The north gate needs new fittings before anything else.' },
      { id: 'report', title: 'Iron for the Gates', target: garrick, conversation: true, cost: { 'iron-ore': 6 },
        objective: 'Bring the marked survey and 6 iron ore for the gate fittings to Garrick.',
        text: 'Garrick runs a thumb along your marks. “Good. Six ore will make the fittings. The rest is timber, stone and stubbornness.”',
        action: 'Give Garrick the survey and the ore', result: 'Garrick hands you an Elarium. “The walls are the town’s work now. Lay the first section at the west gate.”' },
      { id: 'rebuild', title: 'Section by Section', target: wallsWork,
        objective: 'Lay a piece of the Elaris walls at the west gate worksite. Each stage needs its material and an Elarium.',
        text: 'Stakes and string follow the old line of the fence.',
        action: 'Lay a piece of the walls', result: 'A section of the walls rises. When the walls are whole, the gates can be barred.' },
      { id: 'return', title: 'Hold the Line', target: wallsWork,
        objective: 'When the Elaris walls are fully rebuilt, bar the west gate with Garrick.',
        text: 'The last gate hangs true on its new hinges.',
        action: 'Bar the gate', result: 'The walls of Elaris stand. The Hollow cannot enter or hunt anyone inside them.' },
    ],
  },
  {
    id: 'purifier', title: 'Air Fit to Breathe', leaderName: 'Elowen', npcId: 'elowen-caretaker', civicId: 'elaris-purifier',
    restores: 'Poison fog cannot reach anyone inside the walls of Elaris.',
    site: PURIFIER_SITE, home: elowen,
    completedText: 'Elowen stands in the clean air beside the Great Purifier and breathes slowly. “Now, when the fog comes, nobody in Elaris has to choose who gets the last mask.”',
    steps: [
      { id: 'find', title: 'The Cold Column', target: elowen, conversation: true,
        objective: 'Speak to Elowen at the Elaris chapel about the town’s purifier.',
        text: 'Elowen looks toward the lane where the Great Purifier stood. “The Ward went white, then the north gate gave way. The fog came later. I counted the masks twice that night. The filter pattern was carried to Stillwater with the names of the people we got out.”',
        action: 'Help Elowen restore the purifier', result: 'Elowen sends you to the Stillwater message board.' },
      { id: 'pattern', title: 'The Filter Pattern', target: target('-1,3', 78, 76, 'Stillwater Chapel message board'),
        objective: 'Find the purifier’s filter pattern at the Stillwater message board, region -1, 3, X 78, Y 76.',
        text: 'Behind the notices is an oilcloth packet: a weaving pattern for filter cloth, signed by the town’s old purifier keeper.',
        action: 'Take the filter pattern', result: 'The pattern calls for fibre woven tight and moss to bind it. Orin keeps the moss at Verdant Reach.' },
      { id: 'moss', title: 'Binding Moss', target: target('1,0', 78, 82, 'Verdant Reach survivor board'), cost: { fiber: 20 },
        objective: 'At Verdant Reach’s survivor board, region 1, 0, X 78, Y 82, trade 20 fiber for Orin’s binding moss.',
        text: 'A crate of damp moss waits by the board with a note: “For Elowen. Fibre in trade, if you have it.”',
        action: 'Trade the fiber for the moss', result: 'You pack the moss in wet cloth. It will keep until you reach Elowen.' },
      { id: 'report', title: 'Woven Clean', target: elowen, conversation: true,
        objective: 'Bring the filter pattern and the binding moss to Elowen.',
        text: 'Elowen spreads the pattern across the pew. “I can weave this. The column itself is for all of us to raise.”',
        action: 'Give Elowen the pattern and the moss', result: 'Elowen hands you an Elarium. “Lay the first stone where the column stood, between the forge and the magic shop.”' },
      { id: 'rebuild', title: 'Stone by Stone', target: purifierWork,
        objective: 'Lay a piece of the Great Purifier between the forge and the magic shop. Each stage needs its material and an Elarium.',
        text: 'The cracked plinth of the old purifier is still here under the ash.',
        action: 'Lay a piece of the purifier', result: 'The column rises. When it is whole, Elowen’s filters can be fitted and lit.' },
      { id: 'return', title: 'Air Fit to Breathe', target: purifierWork,
        objective: 'When the Great Purifier is fully rebuilt, fit Elowen’s filters and light it.',
        text: 'The bellows are ready; only the filters are missing.',
        action: 'Fit the filters and light the purifier', result: 'The Great Purifier breathes again. Poison fog cannot reach anyone inside the walls of Elaris.' },
    ],
  },
  {
    id: 'shield', title: 'A Sky That Holds', leaderName: 'Lyra', npcId: 'lyra-apprentice', civicId: 'elaris-shield',
    restores: 'Arcane Storm strikes cannot land inside the walls of Elaris.',
    site: SHIELD_SITE, home: lyra,
    completedText: 'Lyra watches the clouds pass over the Ward. “One steady note, held inside the ring. If the waystones pick up anything louder out past the trade roads, we’ll know where to look next.”',
    steps: [
      { id: 'find', title: 'The Broken Promise', target: lyra, conversation: true,
        objective: 'Speak to Lyra at the Elaris magic shop about the town’s old shield.',
        text: 'Lyra holds up a scorched mounting pin. “The Ward turned storms aside for a hundred years. On the night it broke, the Hollow came straight for its keystone. Selene kept the original ward notes. We can use them to build a smaller focus that holds its charge inside the ring.”',
        action: 'Help Lyra raise the Ward', result: 'Lyra sends you to Selene’s Arcanum in Sylvaren.' },
      { id: 'notes', title: 'Selene’s Ward Notes', target: target('2,0', 78, 81, 'Ward notes at the Sylvaren Arcanum'),
        objective: 'Collect the ward notes at the Sylvaren Arcanum, region 2, 0, X 78, Y 81.',
        text: 'Selene’s diagrams show how the old temples ground excess magic through rings of dead stone. A copy of the north-shaft survey points to Rimegate Bastion, where the stolen keystone may still be pulsing.',
        action: 'Collect the ward notes', result: 'The notes show how to tune a replacement focus in the open at Hollowmarch. The shaft survey marks Rimegate Bastion in your journal.' },
      { id: 'focus', title: 'Tuning the Focus', target: target('-2,-2', 83, 73, 'Old storm ground at Hollowmarch'), cost: { stone: 20 },
        objective: 'At the old storm ground in Hollowmarch, region -2, -2, X 83, Y 73, set 20 stone in a ring to tune the focus.',
        text: 'The ground here is glassy where the old storms struck. With the focus set in its stone ring, each flare sinks into the ground.',
        action: 'Set the stone ring and tune the focus', result: 'The pulses fade, leaving a steady glow inside the ring. Bring the contained focus to Lyra.' },
      { id: 'report', title: 'One Clear Note', target: lyra, conversation: true,
        objective: 'Bring the tuned focus and Selene’s notes to Lyra.',
        text: 'Lyra listens to the focus with her eyes closed. “That’s it. It’s drawing from the Elarium, and I can barely hear it from here. A pylon will let it turn the next storm above the roofs.”',
        action: 'Give Lyra the focus and the notes', result: 'Lyra hands you an Elarium. “Lay the footing in the south lane, between the market and the tavern.”' },
      { id: 'rebuild', title: 'The Pylon', target: shieldWork,
        objective: 'Lay a piece of the Ward of Elaris between the market and the tavern. Each stage needs its material and an Elarium.',
        text: 'Lyra has chalked the Ward’s footprint on the paving.',
        action: 'Lay a piece of the Ward', result: 'The pylon rises. When it is whole, the focus can be set in its crown.' },
      { id: 'return', title: 'A Sky That Holds', target: shieldWork,
        objective: 'When the Ward of Elaris is fully rebuilt, set the focus in its crown with Lyra.',
        text: 'The empty crown of the pylon waits for the focus.',
        action: 'Set the focus and raise the Ward', result: 'The new Ward holds its Elarium charge inside the ring. Arcane Storm strikes cannot land inside the walls. The town’s waystones will carry word of its return.' },
    ],
  },
];

export function protectionChapter(id: ProtectionId): ProtectionChapter {
  return PROTECTION_CHAPTERS.find(chapter => chapter.id === id)!;
}

export function protectionChapterForNpc(npcId: NpcId): ProtectionChapter | null {
  return PROTECTION_CHAPTERS.find(chapter => chapter.npcId === npcId) ?? null;
}
