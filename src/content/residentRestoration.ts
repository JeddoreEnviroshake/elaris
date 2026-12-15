import type { NpcId, NpcService } from './npcs';
import type { TownBuildingId } from './townBuildings';

export const RESIDENT_IDS = ['tavi', 'elowen', 'garrick', 'bram', 'kael'] as const;
export type ResidentId = typeof RESIDENT_IDS[number];
export interface RestorationTarget { areaKey: string; tileX: number; tileY: number; label: string }
export interface ResidentProgress { step: number; challengeWinsAtStart: number | null }
export function createResidentChapters(): Record<ResidentId, ResidentProgress> {
  return Object.fromEntries(RESIDENT_IDS.map(id => [id, { step: 0, challengeWinsAtStart: null }])) as Record<ResidentId, ResidentProgress>;
}
export interface ResidentStep {
  id: string; title: string; target: RestorationTarget; objective: string; text: string; action: string; result: string;
  conversation?: boolean;
  cost?: Partial<Record<'wood' | 'stone' | 'fiber' | 'iron-ore', number>>;
  challenge?: boolean;
  /**
   * A timed challenge (content/questChallenges.ts) that replaces the tap: the
   * walk-up offers Start challenge, and winning it completes this step.
   */
  trial?: string;
  /** Coins the step's quest pays, collected from the quest banner like any quest reward. */
  reward?: number;
}
export interface ResidentChapter {
  id: ResidentId; name: string; title: string; npcId: NpcId; buildingId: TownBuildingId; service: NpcService;
  home: RestorationTarget; refuge: RestorationTarget; returnedText: string; steps: readonly ResidentStep[];
}
const target = (areaKey: string, tileX: number, tileY: number, label: string): RestorationTarget => ({ areaKey, tileX, tileY, label });
const farm = target('1,0', 78, 82, 'Verdant Reach survivor board');
const stillwater = target('-1,3', 78, 76, 'Stillwater Chapel message board');
const fallowmere = target('1,2', 78, 69, 'Fallowmere shelter board');
const kestrel = target('2,-2', 78, 69, 'Kestrel Crossing caravan board');
export const RESTORATION_MESSAGE_BOARDS: readonly RestorationTarget[] = [farm, stillwater, fallowmere, kestrel];

export const RESIDENT_CHAPTERS: readonly ResidentChapter[] = [
  {
    id: 'tavi', name: 'Tavi', title: 'The Road Home', npcId: 'tavi-trader', buildingId: 'market', service: 'market',
    refuge: target('2,-2', 78, 72, 'Tavi at Kestrel Crossing Market'), home: target('0,0', 81, 91, 'Elaris market worksite'),
    returnedText: 'Tavi hangs the brass scale back on its hook. “Open for business. First time anyone’s said that in Elaris since the fall.” Trading is back in Elaris, and Kestrel’s caravan board stays where it is. The dispatch book still has the driver’s sketch of the trail to Glowstone Cave, north of town.',
    steps: [
      { id: 'find', title: 'A Trader Without a Road', target: target('2,-2', 78, 72, 'Tavi at Kestrel Crossing Market'), conversation: true,
        objective: 'Talk to Tavi at Kestrel Crossing Market (region 2, -2), X 78, Y 72.', text: 'Tavi closes an empty ledger. “Every wagon that left Elaris was logged in my dispatch book. It’s still in the old market doorway in the ruins, X 81, Y 91. Bring it to me and we’ll know which drivers got people out.”', action: 'Help Tavi reopen the road', result: 'Tavi marks the old market doorway on your map.' },
      { id: 'ledger', title: 'Names Between the Numbers', target: target('0,0', 81, 91, 'Old market dispatch book'),
        objective: 'Search the old market doorway in the Ruins of Elaris, X 81, Y 91, for the dispatch book.',
        text: 'A warped dispatch box sits under a fallen awning. The book inside is still dry.',
        action: 'Recover the dispatch book',
        result: 'In the margin of the last entry, a driver sketched the Hollow, the creatures that feed on magic, pulling Elarium from a broken crate and running north to Glowstone Cave. The next entry sends a relief convoy to Verdant Reach.' },
      { id: 'shipment', title: 'The Last Delivery', target: farm, trial: 'verdant-relief-pouches', reward: 25,
        objective: 'Collect the signed relief receipt from the survivor board at Verdant Reach (region 1, 0), X 78, Y 82. Scavengers are at the board: expect a timed fight.',
        text: 'A weatherproof pouch on the board holds receipts from the caravans that carried survivors out.',
        action: 'Collect the relief receipt',
        result: 'Every sack of grain arrived. The driver who signed for it went back to Elaris the same night for more people.' },
      { id: 'report', title: 'An Honest Account', target: target('2,-2', 78, 72, 'Tavi at Kestrel Crossing Market'), conversation: true,
        objective: 'Bring the dispatch book and relief receipt to Tavi at Kestrel Crossing Market, X 78, Y 72.',
        text: 'Tavi follows the sketch with one finger. “Glowstone Cave. I’ll route the food wagons well clear of it.” Then Tavi reads the name on the receipt. “Went back for more people, did they? Then let’s give them a town to come home to.”',
        action: 'Give Tavi the route records', result: 'Tavi packs the brass scale and sends word that the Elaris route is reopening.' },
      { id: 'rebuild', title: 'Raise the Awning', target: target('0,0', 81, 91, 'Elaris market worksite'),
        objective: 'Build the new market at X 81, Y 91 through Rebuild Elaris. Each stage takes its materials and one Elarium.', text: 'The route records show where the old stalls stood.', action: 'Lay a piece of the market', result: 'The stalls take shape. Once the market is finished, the brass scale can go up.' },
      { id: 'return', title: 'The Road Home', target: target('0,0', 81, 91, 'Elaris market worksite'),
        objective: 'Once the market is finished, hang Tavi’s brass scale there, X 81, Y 91.', text: 'The stalls are ready. All they need is Tavi’s scale.', action: 'Hang the scale and welcome Tavi home', result: 'Tavi moves back and reopens the Elaris market. The Kestrel Crossing counter is now empty.' },
    ],
  },
  {
    id: 'elowen', name: 'Elowen', title: 'A Light for Every Name', npcId: 'elowen-caretaker', buildingId: 'church', service: 'church',
    refuge: target('-1,3', 80, 72, 'Elowen at Stillwater Chapel'), home: target('0,0', 65, 75, 'Elaris chapel worksite'),
    returnedText: 'Elowen sets the book of names beside the lamp. “Everyone who made it out is written here. The rest get a light.” The chapel and its services are open again. Stillwater’s message board stays up for travellers.',
    steps: [
      { id: 'find', title: 'The Names She Carries', target: target('-1,3', 80, 72, 'Elowen at Stillwater Chapel'), conversation: true,
        objective: 'Talk to Elowen at Stillwater Chapel (region -1, 3), X 80, Y 72.', text: 'Elowen shields a small lamp. “Families got split up when the town fell. Nobody will move home until they know who’s alive. The shelters at Verdant Reach and Fallowmere both kept lists. Start with the survivor board at Verdant Reach.”', action: 'Help Elowen find the scattered families', result: 'Elowen marks the Verdant Reach survivor board on your map.' },
      { id: 'farm', title: 'A Place at the Farm', target: farm, trial: 'verdant-drifter-bolt', reward: 25,
        objective: 'Read the survivor register on the board at Verdant Reach (region 1, 0), X 78, Y 82. Drifters are at the board: bring Bolt and expect a timed fight.',
        text: 'Survivors signed next to their shelter assignments. One family drew the route they took out of town.',
        action: 'Copy the farm’s survivor register',
        result: 'A note by the sketch reads: “The Ward flashed and the north gate fell. We followed the chapel bell down the south road. Please tell our family at Fallowmere we made it.”' },
      { id: 'shelter', title: 'Word Across the Water', target: fallowmere, trial: 'fallowmere-wet-messages', reward: 25,
        objective: 'Match the family messages on the shelter board at Fallowmere (region 1, 2), X 78, Y 69. Rain is reaching them: expect to gather fiber against the clock.',
        text: 'A ribbon ties a bundle of unanswered family messages to the board.',
        action: 'Match the separated families’ messages',
        result: 'The names match. One reply asks whether whoever kept ringing the chapel bell got out too. You leave copies at both shelters and take the replies to Elowen.' },
      { id: 'report', title: 'No Empty Names', target: target('-1,3', 80, 72, 'Elowen at Stillwater Chapel'), conversation: true,
        objective: 'Bring the matched replies to Elowen at Stillwater Chapel, X 80, Y 72.',
        text: 'Elowen reads the last reply twice. “I taught the children that bell signal every autumn. They remembered it with the whole street shaking.” She ties the bundle closed. “Tell them their families are safe. We’ll keep a light for the rest.”',
        action: 'Give Elowen the family replies', result: 'Elowen binds the replies into a book of names and gives you the chapel lamp to carry home.' },
      { id: 'rebuild', title: 'A Roof Above the Lamp', target: target('0,0', 65, 75, 'Elaris chapel worksite'),
        objective: 'Build the new chapel at X 65, Y 75 through Rebuild Elaris. Each stage takes its materials and one Elarium.', text: 'The old threshold is worn smooth by generations of feet.', action: 'Lay a piece of the chapel', result: 'The chapel walls go up. Once it’s finished, the book of names will have a dry place to rest.' },
      { id: 'return', title: 'A Light for Every Name', target: target('0,0', 65, 75, 'Elaris chapel worksite'),
        objective: 'Once the chapel is finished, set the lamp and the book of names inside, X 65, Y 75.', text: 'The lamp is ready to light beside the open book.', action: 'Light the lamp and welcome Elowen home', result: 'Elowen moves back and reopens the chapel. The Stillwater counter is now empty. The town’s defences still need repair.' },
    ],
  },
  {
    id: 'garrick', name: 'Garrick', title: 'Something Worth Guarding', npcId: 'garrick-armourer', buildingId: 'armoury', service: 'armoury',
    refuge: target('0,-3', 79, 73, 'Garrick at Ironwatch Armoury'), home: target('0,0', 88, 74, 'Elaris armoury worksite'),
    returnedText: 'Garrick hangs the dented shield above the racks. “That shield got everyone through the gate. It stays where the recruits can see it.” The armoury is open again in Elaris, and the Ironwatch counter is empty. The town walls are still broken, so Elaris isn’t safe yet.',
    steps: [
      { id: 'find', title: 'The Shield Left Behind', target: target('0,-3', 79, 73, 'Garrick at Ironwatch Armoury'), conversation: true,
        objective: 'Talk to Garrick at Ironwatch Armoury (region 0, -3), X 79, Y 73.', text: 'Garrick points at a pale, shield-shaped patch on the wall. “Our oldest shield hung there. My recruit held the retreat with it, and we left it in the armoury doorway in Elaris, X 88, Y 74. I’m not reopening the armoury without it.”', action: 'Help Garrick recover the retreat shield', result: 'Garrick marks the old armoury doorway on your map.' },
      { id: 'shield', title: 'Dents That Tell a Story', target: target('0,0', 88, 74, 'Retreat shield in the armoury rubble'),
        objective: 'Recover the retreat shield from the old armoury doorway in the Ruins of Elaris, X 88, Y 74.',
        text: 'A dented shield lies edge-up under a smashed rack.',
        action: 'Recover the retreat shield',
        result: 'Three deep claw marks cross the shield above the names of the evacuation watch. A splinter from the north gate is jammed under the grip.' },
      { id: 'approach', title: 'A Watchful Return', target: target('0,0', 91, 80, 'Armoury evacuation approach'), trial: 'armoury-route-miasma', reward: 25,
        objective: 'Look over the evacuation route just west of the armoury, X 91, Y 80. Hollow miasma lingers there: bring food and expect to hold your ground.',
        text: 'Crowded footprints head for the south road. A deep drag mark cuts across them toward the north gate.',
        action: 'Survey the evacuation approach',
        result: 'You note the survivors’ route. The drag mark starts at the broken footing of the Ward.' },
      { id: 'report', title: 'The People Behind the Shield', target: target('0,-3', 79, 73, 'Garrick at Ironwatch Armoury'), conversation: true, cost: { 'iron-ore': 3 },
        objective: 'Bring the shield, your notes and 3 iron ore to Garrick at Ironwatch, X 79, Y 73. He supplies the forge.',
        text: 'Garrick traces both routes. “So the Breakers smashed the north gate to keep us busy, and the Hollow dragged the Ward’s keystone out while we fought. That’s why the Ward failed.” He turns the shield over and reads the names. “Hand me the ore. We’ll brace the new racks.”',
        action: 'Brace the racks with Garrick', result: 'Garrick forges the rack braces. They and the shield are now in your journal.' },
      { id: 'rebuild', title: 'Racks for Tomorrow', target: target('0,0', 88, 74, 'Elaris armoury worksite'),
        objective: 'Build the new armoury at X 88, Y 74 through Rebuild Elaris. Each stage takes its materials and one Elarium.', text: 'The new braces line up with the marks left by the old racks.', action: 'Lay a piece of the armoury', result: 'The armoury walls go up. Once it’s finished, all it needs is the shield and Garrick.' },
      { id: 'return', title: 'Something Worth Guarding', target: target('0,0', 88, 74, 'Elaris armoury worksite'),
        objective: 'Once the armoury is finished, hang the retreat shield inside, X 88, Y 74.', text: 'The shield goes above the door, where every recruit will see it.', action: 'Hang the shield and welcome Garrick home', result: 'Garrick moves back and reopens the armoury. The Ironwatch counter is now empty. The town walls are still broken.' },
    ],
  },
  {
    id: 'bram', name: 'Bram', title: 'A Seat Kept Warm', npcId: 'bram-innkeeper', buildingId: 'tavern', service: 'tavern',
    refuge: target('1,2', 80, 72, 'Bram at Fallowmere Tavern'), home: target('0,0', 68, 87, 'Elaris tavern worksite'),
    returnedText: 'Bram sets the old guestbook beside a clean cup. “Your seat survived. Now let’s fill the rest.” The tavern is open again in Elaris. Fallowmere’s shelter board stays up, but Bram’s counter has moved home.',
    steps: [
      { id: 'find', title: 'An Innkeeper’s Empty Table', target: target('1,2', 80, 72, 'Bram at Fallowmere Tavern'), conversation: true,
        objective: 'Talk to Bram at Fallowmere Tavern (region 1, 2), X 80, Y 72.', text: 'Bram sets out cups for people who aren’t here. “My regulars are scattered everywhere. Pin these invitations on the caravan board at Kestrel Crossing and the message board at Stillwater, so they know the tavern’s coming back. And grab my guestbook from the old tavern doorway when you’re in Elaris.”', action: 'Help Bram gather his regulars', result: 'Bram gives you two invitations.' },
      { id: 'caravan', title: 'For Those Still on the Road', target: kestrel, trial: 'kestrel-notice-raiders', reward: 30,
        objective: 'Pin Bram’s invitation on the caravan board at Kestrel Crossing (region 2, -2), X 78, Y 69. Raiders are stripping the board: expect a timed fight.', text: 'Drivers pin their next stops under the caravan notices.', action: 'Post the caravan invitation', result: 'The invitation is up where the old regulars will see it, even after Tavi moves back to Elaris.' },
      { id: 'chapel', title: 'For Those Waiting for News', target: stillwater,
        objective: 'Pin the second invitation on the message board at Stillwater (region -1, 3), X 78, Y 76.', text: 'Travellers stop here to read news of scattered families.', action: 'Post the chapel invitation', result: 'Bram’s invitation joins the others: “First cup is free. Come home when you can.”' },
      { id: 'guestbook', title: 'The Pages That Stayed', target: target('0,0', 68, 87, 'Old tavern guestbook'),
        objective: 'Recover the guestbook from the old tavern doorway in the Ruins of Elaris, X 68, Y 87.',
        text: 'A smoke-stained book is wedged under the fallen sign.',
        action: 'Recover Bram’s guestbook',
        result: 'The last line is shaky: “Cups shook right off the table. We’ve gone out the kitchen way. Bram, keep our seats.” The guestbook is now in your journal.' },
      { id: 'report', title: 'Keep Our Seats', target: target('1,2', 80, 72, 'Bram at Fallowmere Tavern'), conversation: true,
        objective: 'Bring the guestbook to Bram at Fallowmere Tavern, X 80, Y 72, and tell him both invitations are up.', text: 'Bram laughs, then wipes the cover with his sleeve. “Half the pages are still blank. Good. We’ve got stories to fill them with.”', action: 'Return the book and share the invitations', result: 'Bram packs his cups and asks you to get the tavern ready while he closes up here.' },
      { id: 'rebuild', title: 'Set the Tables', target: target('0,0', 68, 87, 'Elaris tavern worksite'),
        objective: 'Build the new tavern at X 68, Y 87 through Rebuild Elaris. Each stage takes its materials and one Elarium.', text: 'Enough of the old bar survives to measure the new tables against.', action: 'Lay a piece of the tavern', result: 'The tavern walls go up. Once it’s finished, the guestbook can go back on the bar.' },
      { id: 'return', title: 'A Seat Kept Warm', target: target('0,0', 68, 87, 'Elaris tavern worksite'),
        objective: 'Once the tavern is finished, open the guestbook inside, X 68, Y 87.', text: 'A fresh page waits beside the old names.', action: 'Open the guestbook and welcome Bram home', result: 'Bram moves back and reopens the tavern. The Fallowmere counter is now empty.' },
    ],
  },
  {
    id: 'kael', name: 'Kael', title: 'The Courage to Return', npcId: 'kael-arena-master', buildingId: 'arena', service: 'arena',
    refuge: target('-2,-2', 83, 73, 'Kael at Hollowmarch Arena'), home: target('0,0', 71, 97, 'Elaris arena worksite'),
    returnedText: 'Kael rakes a fresh line into the sand. “First lesson here now: you fight beside your companion, not in front of it.” The arena is open again in Elaris, and the Hollowmarch counter is empty.',
    steps: [
      { id: 'find', title: 'A Lesson Interrupted', target: target('-2,-2', 83, 73, 'Kael at Hollowmarch Arena'), conversation: true,
        objective: 'Talk to Kael at Hollowmarch Arena (region -2, -2), X 83, Y 73.', text: 'Kael rubs out a half-drawn drill. “My trainees scattered with the caravans. They left a sign-in sheet on the caravan board at Kestrel Crossing. Bring me their replies. Then I want you to show them what fighting alongside a companion looks like.”', action: 'Help Kael reunite the trainees', result: 'Kael marks the Kestrel Crossing caravan board on your map.' },
      { id: 'trainees', title: 'The Names Beyond the Ring', target: kestrel, trial: 'kestrel-blade-drill', reward: 30,
        objective: 'Collect the trainees’ replies from the caravan board at Kestrel Crossing (region 2, -2), X 78, Y 69. Kael left a sword drill there: bring a sword.',
        text: 'A folded practice roster is pinned beside the notices. Someone drew Stalkers circling both sides of the road.',
        action: 'Collect the trainees’ replies',
        result: 'The trainees are safe. One wrote: “My companion spotted them while I was watching the road. Teach us to fight together.” Your next companion victory counts toward this lesson.' },
      { id: 'challenge', title: 'Stand Together', target: target('-2,-2', 83, 73, 'Kael at Hollowmarch Arena'), conversation: true, challenge: true,
        objective: 'Win one companion battle anywhere, then report to Kael at Hollowmarch Arena, X 83, Y 73. Wins from before you collected the replies don’t count.', text: 'Kael doesn’t reach for a weapon. “Don’t go picking fights to impress me. Next time something attacks you, fight it with your companion, then come tell me how it went.”', action: 'Share the companion battle lesson', result: 'Kael nods. “That’s our first lesson. Now they need a ring to practise it in.” He gives you the trainees’ banner.' },
      { id: 'rebuild', title: 'Room to Try Again', target: target('0,0', 71, 97, 'Elaris arena worksite'),
        objective: 'Build the new arena at X 71, Y 97 through Rebuild Elaris. Each stage takes its materials and one Elarium.', text: 'The ring needs a level edge and solid rails before the trainees come back.', action: 'Lay a piece of the arena', result: 'The ring takes shape. Once it’s finished, the banner can go up.' },
      { id: 'return', title: 'The Courage to Return', target: target('0,0', 71, 97, 'Elaris arena worksite'),
        objective: 'Once the arena is finished, raise the trainees’ banner over it, X 71, Y 97.', text: 'The banner has every trainee’s name on it, including the ones who were scared to come back.', action: 'Raise the banner and welcome Kael home', result: 'Kael moves back and reopens the arena. The Hollowmarch counter is now empty. The arena trains you; it doesn’t protect the town.' },
    ],
  },
];
export function residentChapter(id: ResidentId): ResidentChapter {
  return RESIDENT_CHAPTERS.find(chapter => chapter.id === id)!;
}
