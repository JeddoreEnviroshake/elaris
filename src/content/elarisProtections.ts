import { ELARIS_SQUARE, GREAT_PURIFIER } from './elarisLots';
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
/** The lane between the forge and the armoury. */
export const PURIFIER_SITE: ProtectionSite = { tileX: GREAT_PURIFIER.x - 1, tileY: GREAT_PURIFIER.z - 1, tilesWide: 2, tilesHigh: 2 };
/** Centre the two-tile plinth on the compass in the square. */
export const SHIELD_SITE: ProtectionSite = { tileX: ELARIS_SQUARE.x - 1, tileY: ELARIS_SQUARE.y - 1, tilesWide: 2, tilesHigh: 2 };

/** The walk-up point for a site: the tile just outside its south-west corner, on open ground. */
function worksite(site: ProtectionSite, label: string): RestorationTarget {
  return target('0,0', site.tileX, site.tileY + site.tilesHigh, label);
}

const garrick = target('0,0', 88, 74, 'Garrick at the Elaris armoury');
const elowen = target('0,0', 65, 75, 'Elowen at the Elaris chapel');
const lyra = target('0,0', 98, 80, 'Lyra at the Elaris magic shop');
const wallsWork = worksite(WALLS_SITE, 'Elaris walls worksite');
export const purifierWork = worksite(PURIFIER_SITE, 'Great Purifier worksite');
export const shieldWork = worksite(SHIELD_SITE, 'Ward of Elaris worksite');

export const PROTECTION_CHAPTERS: readonly ProtectionChapter[] = [
  {
    id: 'walls', title: 'Hold the Line', leaderName: 'Garrick', npcId: 'garrick-armourer', civicId: 'elaris-walls',
    restores: 'The Hollow cannot enter Elaris or hunt anyone inside its walls.',
    site: WALLS_SITE, home: garrick,
    completedText: 'Garrick drops the bar across the west gate. “The Hollow can sense magic through stone, so they’ll know we’re here. Doesn’t matter. These walls go all the way down this time.”',
    steps: [
      { id: 'find', title: 'Open Doors, Open Walls', target: garrick, conversation: true,
        objective: 'Talk to Garrick at the Elaris armoury, X 88, Y 74, about the town walls.',
        text: 'Garrick watches the street fill up. “Every shop is open again, and there’s still nothing stopping the Hollow from walking in. My old wall survey is under the counter at Ironwatch, X 79, Y 73. It shows where they came up out of the ground.”',
        action: 'Help Garrick rebuild the walls', result: 'Garrick marks the Ironwatch counter on your map.' },
      { id: 'survey', title: 'The Old Survey', target: target('0,-3', 79, 73, 'Wall survey at the Ironwatch armoury counter'),
        objective: 'Recover the wall survey from under the old counter at Ironwatch (region 0, -3), X 79, Y 73.',
        text: 'A rolled survey sits under the counter, tied with a quartermaster’s cord.',
        action: 'Recover the wall survey', result: 'Garrick marked three old shafts beyond the north gate. His last note reads: “Three tremors, one from each shaft, all heading for the Ward.”' },
      { id: 'breach', title: 'Where They Came Through', target: target('0,0', 104, 66, 'North gate breach'),
        objective: 'Mark the breach just inside the north gate of Elaris, X 104, Y 66, on the survey.',
        text: 'Deep claw marks point into town. Drag ruts run back out from the Ward’s footing. The Breakers came in here, and the keystone went out the same way.',
        action: 'Mark the breaches on the survey', result: 'Both routes are on the survey now. The north gate needs new iron fittings before anything else.' },
      { id: 'report', title: 'Iron for the Gates', target: garrick, conversation: true, cost: { 'iron-ore': 6 },
        objective: 'Bring the marked survey and 6 iron ore to Garrick at the Elaris armoury, X 88, Y 74.',
        text: 'Garrick runs a thumb along your marks. “That’s the route. Six ore makes the gate fittings. The rest is timber and stone, and everyone in town can help with that.”',
        action: 'Give Garrick the survey and the ore', result: 'Garrick hands you an Elarium. “Start at the west gate. Anyone in town can add a section.”' },
      { id: 'rebuild', title: 'Section by Section', target: wallsWork,
        objective: 'Build the Elaris walls at the west gate worksite, X 66, Y 83, through Rebuild Elaris. Each stage takes its materials and one Elarium.',
        text: 'Stakes and string mark the line of the old wall.',
        action: 'Lay a piece of the walls', result: 'A section of wall goes up. Once the walls are finished, the gates can be barred.' },
      { id: 'return', title: 'Hold the Line', target: wallsWork,
        objective: 'Once the walls are finished, bar the west gate with Garrick at the worksite, X 66, Y 83.',
        text: 'The last gate hangs straight on its new hinges.',
        action: 'Bar the gate', result: 'The walls of Elaris are back. The Hollow can’t get in or hunt anyone inside them.' },
    ],
  },
  {
    id: 'purifier', title: 'Air Fit to Breathe', leaderName: 'Elowen', npcId: 'elowen-caretaker', civicId: 'elaris-purifier',
    restores: 'The Whiteout cannot reach anyone inside the walls of Elaris.',
    site: PURIFIER_SITE, home: elowen,
    completedText: 'Elowen breathes in the clean air beside the Great Purifier. “Next time the Whiteout comes, nobody in Elaris has to decide who gets the last mask.”',
    steps: [
      { id: 'find', title: 'The Cold Column', target: elowen, conversation: true,
        objective: 'Talk to Elowen at the Elaris chapel, X 65, Y 75, about the Great Purifier.',
        text: 'Elowen looks down the lane where the Great Purifier stood. “It kept the Whiteout out of town. It was wrecked the night the north gate fell, and when the Whiteout rolled in we didn’t have enough masks. The filter pattern went to Stillwater with the survivor lists. It should be on the message board there.”',
        action: 'Help Elowen restore the purifier', result: 'Elowen marks the Stillwater message board on your map.' },
      { id: 'pattern', title: 'The Filter Pattern', target: target('-1,3', 78, 76, 'Stillwater Chapel message board'),
        objective: 'Find the filter pattern on the message board at Stillwater (region -1, 3), X 78, Y 76.',
        text: 'Behind the notices is an oilcloth packet: a weaving pattern for filter cloth, signed by the town’s old purifier keeper.',
        action: 'Take the filter pattern', result: 'The pattern calls for tightly woven fiber bound with moss. Orin grows the moss at Verdant Reach.' },
      { id: 'moss', title: 'Binding Moss', target: target('1,0', 78, 82, 'Verdant Reach survivor board'), cost: { fiber: 20 },
        objective: 'Trade 20 fiber for Orin’s binding moss at the survivor board in Verdant Reach (region 1, 0), X 78, Y 82.',
        text: 'A crate of damp moss sits by the board with a note: “For Elowen. 20 fiber in trade.”',
        action: 'Trade the fiber for the moss', result: 'You wrap the moss in wet cloth. It’ll keep until you get it to Elowen.' },
      { id: 'report', title: 'Woven Clean', target: elowen, conversation: true,
        objective: 'Bring the filter pattern and the moss to Elowen at the Elaris chapel, X 65, Y 75.',
        text: 'Elowen spreads the pattern across a pew. “I can weave the filters. The column is too big for one person, so the whole town will have to help raise it.”',
        action: 'Give Elowen the pattern and the moss', result: 'Elowen hands you an Elarium. “It stood between the forge and the armoury. Start there.”' },
      { id: 'rebuild', title: 'Stone by Stone', target: purifierWork,
        objective: 'Build the Great Purifier between the forge and the armoury, X 81, Y 77, through Rebuild Elaris. Each stage takes its materials and one Elarium.',
        text: 'The old purifier’s cracked base is still here under the ash.',
        action: 'Lay a piece of the purifier', result: 'The column goes up. Once it’s finished, Elowen’s filters can go in.' },
      { id: 'return', title: 'Air Fit to Breathe', target: purifierWork,
        objective: 'Once the Great Purifier is finished, fit Elowen’s filters and light it, X 81, Y 77.',
        text: 'The bellows are ready. Only the filters are missing.',
        action: 'Fit the filters and light the purifier', result: 'The Great Purifier is running. The Whiteout can’t reach anyone inside the walls of Elaris.' },
    ],
  },
  {
    id: 'shield', title: 'A Sky That Holds', leaderName: 'Lyra', npcId: 'lyra-apprentice', civicId: 'elaris-shield',
    restores: 'Strikes from the Shake cannot land inside the walls of Elaris.',
    site: SHIELD_SITE, home: lyra,
    completedText: 'Lyra watches the clouds slide past the Ward. “Steady charge, no flares. If the waystones pick up a pulse from past the trade roads, we’ll know where to look next.”',
    steps: [
      { id: 'find', title: 'The Broken Ward', target: lyra, conversation: true,
        objective: 'Talk to Lyra at the Elaris magic shop, X 98, Y 80, about rebuilding the Ward.',
        text: 'Lyra holds up a scorched mounting pin. “The Ward kept the Shake off this town for a hundred years, until the Hollow stole its keystone. Without it, part of the crack in the Pane stays open. Selene has the original ward notes at the Sylvaren Arcanum. With them I can build a smaller focus that holds its charge instead of flaring.”',
        action: 'Help Lyra raise the Ward', result: 'Lyra marks the Sylvaren Arcanum on your map.' },
      { id: 'notes', title: 'Selene’s Ward Notes', target: target('2,0', 78, 81, 'Ward notes at the Sylvaren Arcanum'),
        objective: 'Collect the ward notes at the Sylvaren Arcanum (region 2, 0), X 78, Y 81.',
        text: 'Selene’s diagrams show how the old temples drained extra magic into rings of plain stone. Tucked inside is a copy of the north-shaft survey. It points to Rimegate Bastion, where the stolen keystone may still be pulsing.',
        action: 'Collect the ward notes', result: 'The notes say to tune the new focus on open ground at Hollowmarch. Rimegate Bastion is now marked in your journal.' },
      { id: 'focus', title: 'Tuning the Focus', target: target('-2,-2', 83, 73, 'Old storm ground at Hollowmarch'), cost: { stone: 20 },
        objective: 'Set 20 stone in a ring at the old storm ground in Hollowmarch (region -2, -2), X 83, Y 73, to tune the focus.',
        text: 'Old lightning strikes have turned the ground here to glass. Inside a ring of stone, each flare from the focus drains into the earth.',
        action: 'Set the stone ring and tune the focus', result: 'The flares die down to a steady glow. The focus is tuned.' },
      { id: 'report', title: 'One Clear Note', target: lyra, conversation: true,
        objective: 'Bring the tuned focus and Selene’s notes to Lyra at the Elaris magic shop, X 98, Y 80.',
        text: 'Lyra listens to the focus with her eyes closed. “That’s it. It’s drawing on its Elarium and I can barely hear it. Put it on top of a pylon and it’ll turn the next Shake away before it reaches the roofs.”',
        action: 'Give Lyra the focus and the notes', result: 'Lyra hands you an Elarium. “Set the pylon at the heart of the compass in the town square.”' },
      { id: 'rebuild', title: 'The Pylon', target: shieldWork,
        objective: 'Build the Ward of Elaris at the centre of the compass in the town square, X 81, Y 86, through Rebuild Elaris. Each stage takes its materials and one Elarium.',
        text: 'Lyra has chalked the pylon’s outline on the paving.',
        action: 'Lay a piece of the Ward', result: 'The pylon goes up. Once it’s finished, the focus can go on top.' },
      { id: 'return', title: 'A Sky That Holds', target: shieldWork,
        objective: 'Once the Ward of Elaris is finished, set the focus on top with Lyra in the town square, X 81, Y 86.',
        text: 'The empty socket at the top of the pylon is waiting for the focus.',
        action: 'Set the focus and raise the Ward', result: 'The new Ward is holding steady. Strikes from the Shake can’t land inside the walls, part of the crack in the Pane has closed, and the town’s waystones will spread word that it’s back.' },
    ],
  },
];

export function protectionChapter(id: ProtectionId): ProtectionChapter {
  return PROTECTION_CHAPTERS.find(chapter => chapter.id === id)!;
}

export function protectionChapterForNpc(npcId: NpcId): ProtectionChapter | null {
  return PROTECTION_CHAPTERS.find(chapter => chapter.npcId === npcId) ?? null;
}
