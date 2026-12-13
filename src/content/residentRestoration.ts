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
    refuge: target('2,-2', 78, 72, 'Tavi at Kestrel Crossing Market'), home: target('0,0', 79, 85, 'Elaris market worksite'),
    returnedText: 'Tavi hangs the rescued brass scale. “A market is a promise that someone will come back tomorrow. We can make that promise again.” Trade has returned to Elaris. Kestrel’s caravan board stays on the road. The dispatch book holds the driver’s sketch of the trail to Glowstone Cave, north of town.',
    steps: [
      { id: 'find', title: 'A Trader Without a Road', target: target('2,-2', 78, 72, 'Tavi at Kestrel Crossing Market'), conversation: true,
        objective: 'Speak to Tavi at Kestrel Crossing Market, region 2, -2, X 78, Y 72.', text: 'Tavi closes an empty ledger. “I counted crates while people were leaving. Now I keep counting the names. Find our dispatch book in the old market doorway. It will tell us who made it out.”', action: 'Help Tavi reopen the road', result: 'Tavi marks the old market doorway on your map.' },
      { id: 'ledger', title: 'Names Between the Numbers', target: target('0,0', 79, 85, 'Old market dispatch book'),
        objective: 'Search the old market doorway in Elaris, X 79, Y 85, for the dispatch book.',
        text: 'A warped dispatch box rests beneath a fallen awning. A driver squeezed a sketch of Glowstone Cave into the margin of the last route entry.',
        action: 'Recover the dispatch book',
        result: 'The driver saw the Hollow take Elarium from a broken crate and run north toward Glowstone Cave. The next entry shows a relief convoy diverted to Verdant Reach.' },
      { id: 'shipment', title: 'The Last Delivery', target: farm,
        objective: 'At Verdant Reach’s survivor board, region 1, 0, X 78, Y 82, collect the signed relief receipt.',
        text: 'A weatherproof pouch holds receipts for the caravans that carried the survivors.',
        action: 'Collect the relief receipt',
        result: 'Every sack of grain reached the farm. The driver who signed the receipt led a second trip that night to bring people out of Elaris.' },
      { id: 'report', title: 'An Honest Account', target: target('2,-2', 78, 72, 'Tavi at Kestrel Crossing Market'), conversation: true,
        objective: 'Return the dispatch book and relief receipt to Tavi at Kestrel Crossing.',
        text: 'Tavi follows the driver’s sketch with one finger. “Glowstone Cave. I’ll route the food wagons wide of it.” Then Tavi reads the signatures aloud. “They went back for people. Let’s give them somewhere to come home to.”',
        action: 'Give Tavi the route records', result: 'Tavi packs the brass scale and sends word that the Elaris route will reopen.' },
      { id: 'rebuild', title: 'Raise the Awning', target: target('0,0', 79, 85, 'Elaris market worksite'),
        objective: 'Lay a piece of the new market at X 79, Y 85. Each stage needs its material and an Elarium.', text: 'The saved route records show where the new stalls should stand.', action: 'Lay a piece of the market', result: 'The new stalls take shape. When the market is whole, the brass scale can hang.' },
      { id: 'return', title: 'The Road Home', target: target('0,0', 79, 85, 'Elaris market worksite'),
        objective: 'When the market is fully rebuilt, hang Tavi’s brass scale to welcome the trader home.', text: 'One familiar scale will make this a market again.', action: 'Hang the scale and welcome Tavi home', result: 'Tavi returns to the restored market. Trading reopens in Elaris; Kestrel Crossing’s counter is unattended.' },
    ],
  },
  {
    id: 'elowen', name: 'Elowen', title: 'A Light for Every Name', npcId: 'elowen-caretaker', buildingId: 'church', service: 'church',
    refuge: target('-1,3', 80, 72, 'Elowen at Stillwater Chapel'), home: target('0,0', 64, 80, 'Elaris chapel worksite'),
    returnedText: 'Elowen opens the book of names beside the lamp. “No one has to be forgotten for us to begin again.” The chapel’s caretaker services are open. Stillwater’s message board remains for travelers; Elowen now tends Elaris.',
    steps: [
      { id: 'find', title: 'The Names She Carries', target: target('-1,3', 80, 72, 'Elowen at Stillwater Chapel'), conversation: true,
        objective: 'Speak to Elowen at Stillwater Chapel, region -1, 3, X 80, Y 72.', text: 'Elowen shields a tiny lamp. “I cannot ask anyone to come home while their families are still searching. Two shelters kept registers. Bring their messages, and we can put names together again.”', action: 'Help Elowen find the scattered families', result: 'Elowen directs you first to the survivor board at Verdant Reach.' },
      { id: 'farm', title: 'A Place at the Farm', target: farm,
        objective: 'Read the survivor register at Verdant Reach, region 1, 0, X 78, Y 82.',
        text: 'Survivors have signed beside their shelter assignments. One family has drawn the road they took out of town.',
        action: 'Copy the farm’s survivor register',
        result: 'A note beside the sketch reads, “The Ward flashed and the north gate fell. We followed the chapel bell to the south road. Please tell our family at Fallowmere we made it.”' },
      { id: 'shelter', title: 'Word Across the Water', target: fallowmere,
        objective: 'Match the family messages at Fallowmere’s shelter board, region 1, 2, X 78, Y 69.',
        text: 'A ribbon ties a bundle of unanswered family messages to the shelter board.',
        action: 'Match the separated families’ messages',
        result: 'The names match. One reply asks whether the person who kept ringing the bell made it out too. You leave copies for both shelters and carry the replies to Elowen.' },
      { id: 'report', title: 'No Empty Names', target: target('-1,3', 80, 72, 'Elowen at Stillwater Chapel'), conversation: true,
        objective: 'Bring the matched family messages to Elowen at Stillwater.',
        text: 'Elowen rests a finger on the last reply. “I taught the children that bell signal every autumn. They remembered it with the whole street shaking. Tell them their families are here. We’ll leave a light for the rest.”',
        action: 'Give Elowen the family replies', result: 'Elowen binds the replies into a book of names and entrusts you with the chapel lamp.' },
      { id: 'rebuild', title: 'A Roof Above the Lamp', target: target('0,0', 64, 80, 'Elaris chapel worksite'),
        objective: 'Lay a piece of the new chapel at X 64, Y 80. Each stage needs its material and an Elarium.', text: 'The old threshold still bears the marks of generations of footsteps.', action: 'Lay a piece of the chapel', result: 'The chapel begins to rise. When it is whole, there will be a dry place for the book of names.' },
      { id: 'return', title: 'A Light for Every Name', target: target('0,0', 64, 80, 'Elaris chapel worksite'),
        objective: 'When the chapel is fully rebuilt, set the rescued lamp and book of names inside.', text: 'The lamp waits beside the open book.', action: 'Light the lamp and welcome Elowen home', result: 'Elowen returns. The chapel and its caretaker services reopen; Stillwater’s counter is unattended. Elaris’s town defences still need repair.' },
    ],
  },
  {
    id: 'garrick', name: 'Garrick', title: 'Something Worth Guarding', npcId: 'garrick-armourer', buildingId: 'armoury', service: 'armoury',
    refuge: target('0,-3', 79, 73, 'Garrick at Ironwatch Armoury'), home: target('0,0', 94, 80, 'Elaris armoury worksite'),
    returnedText: 'Garrick leaves a battered shield above the racks. “That one got everyone through the gate. We keep it where we can see it.” Armoury services have returned to Elaris. Ironwatch is unattended; the town’s breached perimeter still offers no immunity.',
    steps: [
      { id: 'find', title: 'The Shield Left Behind', target: target('0,-3', 79, 73, 'Garrick at Ironwatch Armoury'), conversation: true,
        objective: 'Speak to Garrick at Ironwatch Armoury, region 0, -3, X 79, Y 73.', text: 'Garrick polishes a shield-shaped patch on the wall. “My recruit held the retreat with our oldest shield. We left it in the armoury doorway. I will not hang new weapons over an empty memory.”', action: 'Help Garrick recover the retreat shield', result: 'Garrick asks you to recover the shield from the old armoury doorway.' },
      { id: 'shield', title: 'Dents That Tell a Story', target: target('0,0', 94, 80, 'Retreat shield in the armoury rubble'),
        objective: 'Recover the retreat shield at the old armoury doorway, X 94, Y 80.',
        text: 'A dented shield lies edge-up beneath a shattered rack.',
        action: 'Recover the retreat shield',
        result: 'Three deep claw marks cross the face above the names of the evacuation watch. Someone wedged a splinter from the north gate under the torn leather grip.' },
      { id: 'approach', title: 'A Watchful Return', target: target('0,0', 91, 80, 'Armoury evacuation approach'),
        objective: 'Survey the evacuation approach west of the armoury, X 91, Y 80.',
        text: 'Crowded footprints lead toward the south road. A deep drag mark crosses them, leading back toward the north gate.',
        action: 'Survey the evacuation approach',
        result: 'You mark the survivors’ way out and follow the drag mark with your eye. It starts at the Ward’s broken footing.' },
      { id: 'report', title: 'The People Behind the Shield', target: target('0,-3', 79, 73, 'Garrick at Ironwatch Armoury'), conversation: true, cost: { 'iron-ore': 3 },
        objective: 'Bring the shield, survey, and 3 iron ore to Garrick at Ironwatch. He supplies the forge.',
        text: 'Garrick traces the two routes. “The Breakers came through the north gate. My watch held the south road while the Hollow hauled something out of the Ward. Those ruts tell us what mattered to them.” He turns over the shield and reads the names.',
        action: 'Brace the racks with Garrick', result: 'Garrick supplies the fuel and tools. The new rack braces and the retreat shield are secured in your journal.' },
      { id: 'rebuild', title: 'Racks for Tomorrow', target: target('0,0', 94, 80, 'Elaris armoury worksite'),
        objective: 'Lay a piece of the new armoury at X 94, Y 80. Each stage needs its material and an Elarium.', text: 'The new braces fit the marks left by the old racks.', action: 'Lay a piece of the armoury', result: 'The armoury begins to rise. When it is whole, only its old shield and its keeper will be missing.' },
      { id: 'return', title: 'Something Worth Guarding', target: target('0,0', 94, 80, 'Elaris armoury worksite'),
        objective: 'When the armoury is fully rebuilt, hang the retreat shield inside.', text: 'The shield belongs above the door, where every recruit can see it.', action: 'Hang the shield and welcome Garrick home', result: 'Garrick returns and reopens armoury services. Ironwatch is unattended. The town’s wider defences remain breached.' },
    ],
  },
  {
    id: 'bram', name: 'Bram', title: 'A Seat Kept Warm', npcId: 'bram-innkeeper', buildingId: 'tavern', service: 'tavern',
    refuge: target('1,2', 80, 72, 'Bram at Fallowmere Tavern'), home: target('0,0', 90, 85, 'Elaris tavern worksite'),
    returnedText: 'Bram sets the old guestbook beside a clean cup. “Your seat survived. This time, let us fill the others too.” Tavern services are open in Elaris. Fallowmere’s shelter board remains available, though Bram’s counter has moved home.',
    steps: [
      { id: 'find', title: 'An Innkeeper’s Empty Table', target: target('1,2', 80, 72, 'Bram at Fallowmere Tavern'), conversation: true,
        objective: 'Speak to Bram at Fallowmere Tavern, region 1, 2, X 80, Y 72.', text: 'Bram sets out cups for people who are not there. “A tavern is not its sign. It is knowing who will take the next chair. Leave invitations on the caravan and chapel boards. Let them know there will be a table again.”', action: 'Help Bram gather his regulars', result: 'Bram gives you two invitations and asks you to recover the old guestbook on your way home.' },
      { id: 'caravan', title: 'For Those Still on the Road', target: kestrel,
        objective: 'Post Bram’s invitation at Kestrel’s caravan board, region 2, -2, X 78, Y 69.', text: 'Drivers pin their next destinations beneath the caravan notices.', action: 'Post the caravan invitation', result: 'You leave an invitation where the old regulars will find it, even after Tavi returns to Elaris.' },
      { id: 'chapel', title: 'For Those Waiting for News', target: stillwater,
        objective: 'Post the second invitation at Stillwater’s message board, region -1, 3, X 78, Y 76.', text: 'Travelers pause here to read news of the scattered families.', action: 'Post the chapel invitation', result: 'Bram’s invitation joins the messages: “No coin needed for the first cup. Just come home when you can.”' },
      { id: 'guestbook', title: 'The Pages That Stayed', target: target('0,0', 90, 85, 'Old tavern guestbook'),
        objective: 'Recover the guestbook from the old tavern doorway, X 90, Y 85.',
        text: 'A smoke-dark book is wedged beneath the fallen sign.',
        action: 'Recover Bram’s guestbook',
        result: 'The last signed line wanders down the page. “Cups shook right off the table. We’ve gone out the kitchen way. Bram, keep our seats.” You secure the guestbook in your journal.' },
      { id: 'report', title: 'Keep Our Seats', target: target('1,2', 80, 72, 'Bram at Fallowmere Tavern'), conversation: true,
        objective: 'Bring the guestbook back to Bram and tell him both invitations are posted.', text: 'Bram laughs once, then wipes the cover with his sleeve. “Blank pages. That is what I needed. We still have stories to put in them.”', action: 'Return the book and share the invitations', result: 'Bram packs his cups. He asks you to ready the tables while he closes up his refuge.' },
      { id: 'rebuild', title: 'Set the Tables', target: target('0,0', 90, 85, 'Elaris tavern worksite'),
        objective: 'Lay a piece of the new tavern at X 90, Y 85. Each stage needs its material and an Elarium.', text: 'Enough of the old bar remains to measure the new tables against.', action: 'Lay a piece of the tavern', result: 'The tavern begins to rise. When it is whole, a clean place will wait for the guestbook.' },
      { id: 'return', title: 'A Seat Kept Warm', target: target('0,0', 90, 85, 'Elaris tavern worksite'),
        objective: 'When the tavern is fully rebuilt, open the guestbook inside to welcome Bram home.', text: 'A fresh page lies open beside the rescued names.', action: 'Open the guestbook and welcome Bram home', result: 'Bram returns to the restored tavern. Tavern services reopen; Fallowmere’s counter is unattended.' },
    ],
  },
  {
    id: 'kael', name: 'Kael', title: 'The Courage to Return', npcId: 'kael-arena-master', buildingId: 'arena', service: 'arena',
    refuge: target('-2,-2', 83, 73, 'Kael at Hollowmarch Arena'), home: target('0,0', 72, 93, 'Elaris arena worksite'),
    returnedText: 'Kael brushes a fresh line into the arena sand. “Courage is coming back with someone who trusts you. We teach that first now.” Arena services have returned to Elaris. Hollowmarch’s counter is unattended.',
    steps: [
      { id: 'find', title: 'A Lesson Interrupted', target: target('-2,-2', 83, 73, 'Kael at Hollowmarch Arena'), conversation: true,
        objective: 'Speak to Kael at Hollowmarch Arena, region -2, -2, X 83, Y 73.', text: 'Kael rubs out a half-finished drill. “My trainees scattered with the caravans. Find their sign-in sheet at Kestrel. Before we go back, show them that strength can mean keeping a companion beside you.”', action: 'Help Kael reunite the trainees', result: 'Kael points you to the trainees’ sign-in sheet on Kestrel’s caravan board.' },
      { id: 'trainees', title: 'The Names Beyond the Ring', target: kestrel,
        objective: 'Collect the trainees’ signed replies at Kestrel’s caravan board, region 2, -2, X 78, Y 69.',
        text: 'The trainees have left a folded practice roster beside the caravan notices. Someone drew the Stalkers circling both sides of the road.',
        action: 'Collect the trainees’ replies',
        result: 'The trainees are safe. One writes, “My companion saw them coming while I was watching the road. Teach us to fight together.” Your next companion victory counts toward that lesson.' },
      { id: 'challenge', title: 'Stand Together', target: target('-2,-2', 83, 73, 'Kael at Hollowmarch Arena'), conversation: true, challenge: true,
        objective: 'Earn one new companion battle victory after collecting the replies, then report to Kael at Hollowmarch. Any region counts; a victory recorded before this lesson does not.', text: 'Kael listens without reaching for a weapon. “Do not pick a fight for my pride. When danger comes, face it with your companion. Then tell me what you learned together.”', action: 'Share the companion battle lesson', result: 'Kael nods. “Then we have our first lesson. Now give them somewhere to practice it.” He entrusts you with the trainees’ banner.' },
      { id: 'rebuild', title: 'Room to Try Again', target: target('0,0', 72, 93, 'Elaris arena worksite'),
        objective: 'Lay a piece of the new arena at X 72, Y 93. Each stage needs its material and an Elarium.', text: 'The ring needs a level edge and sound rails before the trainees return.', action: 'Lay a piece of the arena', result: 'The ring begins to take shape. When it is whole, the saved banner will mark its first new lesson.' },
      { id: 'return', title: 'The Courage to Return', target: target('0,0', 72, 93, 'Elaris arena worksite'),
        objective: 'When the arena is fully rebuilt, raise the trainees’ banner over it.', text: 'The banner carries every trainee’s name, including those who were afraid to return.', action: 'Raise the banner and welcome Kael home', result: 'Kael returns and reopens arena services. Hollowmarch’s counter is unattended. The arena is a place to prepare, not a shield around the town.' },
    ],
  },
];
export function residentChapter(id: ResidentId): ResidentChapter {
  return RESIDENT_CHAPTERS.find(chapter => chapter.id === id)!;
}
