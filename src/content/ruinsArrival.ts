import type { RestorationTarget } from './residentRestoration';

/**
 * The first return to the Ruins of Elaris (elaris-rebuilding-plan.md, journey
 * step 3). Nell, the relief-wagon driver from Tavi's receipt, waits inside the
 * west gate. She sends the player past the three things the Hollow broke (the
 * north gate, the purifier, the Ward socket) to the survivor board, where the
 * player picks which scattered resident to find first.
 *
 * The three clue spots are the reunion worksites (elarisProtections.ts), so the
 * first visit shows exactly what the reunion quests rebuild much later.
 */
export interface RuinsArrivalStep {
  readonly id: 'nell' | 'gate' | 'purifier' | 'ward' | 'board';
  readonly title: string;
  readonly target: RestorationTarget;
  readonly objective: string;
  /** The walk-up button label. */
  readonly action: string;
  /** What the player learns; shown when the step completes. */
  readonly result: string;
  readonly reward?: number;
}

const spot = (tileX: number, tileY: number, label: string): RestorationTarget => ({ areaKey: '0,0', tileX, tileY, label });

export const RUINS_SURVIVOR = {
  name: 'Nell', title: 'Relief Wagon Driver', initials: 'N', primary: '#6b4a32', accent: '#e2b46a',
  /** Just inside the west gate, beside the door road. */
  tileX: 64, tileY: 84,
} as const;

/** The square's survivor board, south-west of the charter stones. */
export const RUINS_SURVIVOR_BOARD = spot(77, 86, 'Elaris survivor board');

export const RUINS_ARRIVAL_STEPS: readonly RuinsArrivalStep[] = [
  { id: 'nell', title: 'Smoke Over Elaris', target: spot(RUINS_SURVIVOR.tileX, RUINS_SURVIVOR.tileY, 'Nell inside the west gate'),
    objective: 'Go back to Elaris. Talk to Nell, the survivor inside the west gate, X 64, Y 84.',
    action: 'Talk to Nell',
    result: 'Nell says the Hollow came through the north gate. Look at the gate, the purifier and the Ward on your way to the survivor board.' },
  { id: 'gate', title: 'The North Gate', target: spot(104, 66, 'North gate breach'),
    objective: 'Look at the north gate breach in the Ruins of Elaris, X 104, Y 66.',
    action: 'Look at the breach',
    result: 'The ground under the gate is dug out from below. The Hollow tunnelled under it and pushed it open from inside.' },
  { id: 'purifier', title: 'Cold Air', target: spot(79, 78, 'Cold Great Purifier'),
    objective: 'Look at the cold Great Purifier between the forge and the magic shop, X 79, Y 78.',
    action: 'Look at the purifier',
    result: 'The purifier is cold. Without it, poison fog will reach these streets like anywhere else.' },
  { id: 'ward', title: 'The Empty Socket', target: spot(85, 90, 'Empty Ward socket'),
    objective: 'Look at the empty Ward socket in the south lane, X 85, Y 90.',
    action: 'Look at the socket',
    result: 'The keystone is gone. Claw marks and a drag trail lead north, out of town. Elaris has no Ward now: raids and fog can reach you here.' },
  { id: 'board', title: 'Where Everyone Went', target: RUINS_SURVIVOR_BOARD, reward: 15,
    objective: 'Read the survivor board in the Elaris square, X 77, Y 86, and choose who to find first.',
    action: 'Read the survivor board',
    result: 'You chose who to find first. Their quest is now pinned on your compass.' },
];

export const RUINS_ARRIVAL_DONE = RUINS_ARRIVAL_STEPS.length;

/** Nell's account, in conversation order. The last page carries the step's action. */
export const NELL_PAGES: readonly string[] = [
  'You came back. Good. I’m Nell. I drove the relief wagon to Verdant Reach that night, then came back for whoever was left.',
  'The Ward flared white. Then things came up out of the ground at the north gate. The Hollow. They didn’t want us. They went straight for the Ward’s keystone and dragged it away.',
  'Everyone else got out. The names of where they went are on the survivor board in the square. Walk past the north gate, the purifier and the Ward on the way. You should see what they did.',
];
