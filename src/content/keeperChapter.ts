import type { ResidentStep, RestorationTarget } from './residentRestoration';

/**
 * "Letters on the Pane" (snow-globe-plan.md Phase 6): Selene's questline about
 * the words that appear in the frost on the outside of the glass. It keeps
 * the mystery: nobody learns who writes them. It ends by opening the Globe
 * Key, a town project that winds the music box under the world.
 *
 * Steps follow the reunion quests' shape: conversations with Selene happen at
 * her Sylvaren counter (the simulation resolves her current spot), the
 * `rebuild` step lays pieces of the Globe Key civic project, and `return`
 * waits until every stage stands.
 */

/** Beside the arena lane in the Elaris square. The key's shaft comes up from the music box below. */
export const GLOBE_KEY_SITE = { tileX: 92, tileY: 80, tilesWide: 2, tilesHigh: 2 } as const;

const target = (areaKey: string, tileX: number, tileY: number, label: string): RestorationTarget => ({ areaKey, tileX, tileY, label });

/** Placeholder for Selene's counter; `keeperStepAt` swaps in where she is now. */
export const KEEPER_SELENE = target('2,0', 78, 81, 'Selene at the Sylvaren Arcanum');
const northFrost = target('0,-3', 80, 4, 'Frost on the Pane, north edge');
const westFrost = target('-3,0', 4, 80, 'Wiped frost, west edge');
const keyWork = target('0,0', GLOBE_KEY_SITE.tileX, GLOBE_KEY_SITE.tileY + GLOBE_KEY_SITE.tilesHigh, 'Globe Key worksite');

export const KEEPER_CHAPTER_TITLE = 'Letters on the Pane';

export const KEEPER_STEPS: readonly ResidentStep[] = [
  { id: 'find', title: 'Letters on the Pane', target: KEEPER_SELENE, conversation: true,
    objective: 'Talk to Selene at the Sylvaren Arcanum (region 2, 0), X 78, Y 81, about the words on the Pane.',
    text: 'Selene turns a page of copied letters toward you. “Every few days a word shows up in the frost on the Pane, written backwards. It’s written from the outside. I’ve copied forty-one of them, and I need someone to read the frost up close. Go to the north edge of the world at Ironwatch, X 80, Y 4.”',
    action: 'I’ll read the frost', result: 'Selene marks the north edge at Ironwatch on your map.' },
  { id: 'north', title: 'The Frost Line', target: northFrost, reward: 15,
    objective: 'Read the frost on the Pane at the north edge, Ironwatch (region 0, −3), X 80, Y 4.',
    text: 'The Pane rises past the last stones. Frost covers the outside of the glass.',
    action: 'Read the frost',
    result: 'The frost is on the outside of the glass. A line as wide as a road is wiped through it. A second wiped patch shows at the west edge, Cinderpost (region −3, 0), X 4, Y 80.' },
  { id: 'west', title: 'Half a Word', target: westFrost,
    objective: 'Read the wiped frost at the west edge, Cinderpost (region −3, 0), X 4, Y 80.',
    text: 'Letters taller than a watchtower are pressed into the frost here.',
    action: 'Copy the letters',
    result: 'You copy W, I and N. The rest is wiped away. Take the sketch to Selene at the Sylvaren Arcanum.' },
  { id: 'report', title: 'Someone Outside', target: KEEPER_SELENE, conversation: true, reward: 25,
    objective: 'Bring the sketch to Selene at the Sylvaren Arcanum (region 2, 0), X 78, Y 81.',
    text: 'Selene lays your sketch beside her copies. “W, I, N. Wind, window, winter? I can’t tell you who writes them, or whether they can see us. Every word is written from the outside. One thing I do know: there’s a key on the music box under Elaris, and it hasn’t turned since the fall. Its shaft comes up beside the arena lane, X 92, Y 80.”',
    action: 'Ask about the key', result: 'Selene marks the Globe Key in Elaris. Rebuilding it is a town project.' },
  { id: 'rebuild', title: 'The Globe Key', target: keyWork,
    objective: 'Build the Globe Key in Elaris, X 92, Y 80, through Rebuild Elaris. Each stage takes its materials and one Elarium.',
    text: 'A brass shaft as thick as a tree trunk comes up through the paving. The key that fit it is gone.',
    action: 'Lay a piece of the Globe Key', result: 'The key goes up piece by piece. The last piece winds it.' },
  { id: 'return', title: 'Wind the Key', target: keyWork, reward: 40,
    objective: 'Once the Globe Key is wound, listen at it in Elaris, X 92, Y 80.',
    text: 'The Globe Key is wound. Far below, the music box is playing.',
    action: 'Listen at the key',
    result: 'The tune comes up the shaft. Now it can be heard faintly all over the world. The words keep coming on the Pane, and nobody knows who writes them.' },
];

export const KEEPER_DONE = KEEPER_STEPS.length;
/** The step that lays Globe Key pieces; the project opens when a player reaches it. */
export const KEEPER_KEY_STEP = KEEPER_STEPS.findIndex(step => step.id === 'rebuild');
