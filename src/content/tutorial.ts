import type { QuestGuide } from './quests';

/**
 * The opening tutorial (tutorial-plan.md): a short linear run of beats that
 * answers What, How and Why in the first minute. Each beat ends when the
 * player does the thing, never by tapping OK.
 *
 * A beat ends one of three ways:
 * - `event`: the presentation reports the action (a look, a sprint, a hit),
 *   and only while that beat is the current one;
 * - `when`: a fact read off the save (Bolt learned, wood carried, axe made),
 *   so doing it early or by another route still counts;
 * - `claim`: the player collects the beat's coins from the reward banner,
 *   which is the lesson.
 *
 * Elaris has not fallen yet while this runs (the fall comes after level 7).
 */

export type TutorialEvent = 'look' | 'walk' | 'sprint' | 'hit-tree' | 'lock-tree' | 'cast-bolt' | 'fell-tree' | 'axe-chop';

export type TutorialCondition = 'bolt-learned' | 'axe-wood-carried' | 'axe-crafted' | 'axe-equipped';

export type TutorialBeatId =
  | 'look' | 'walk' | 'lyra' | 'claim-lyra'
  | 'sprint' | 'hit-tree' | 'lock-tree' | 'cast-bolt' | 'fell-tree'
  | 'gather-wood' | 'craft-axe' | 'equip-axe' | 'axe-chop' | 'claim-done';

/** What each device is told to press. Both are shown by the prompt card (Phase 2). */
export interface TutorialHint {
  readonly desktop: string;
  readonly mobile: string;
}

/**
 * HUD controls the tutorial hides until their beat (tutorial-plan.md Phase 2).
 * Each is tagged `data-tutorial-gate="<key>"` where it is built.
 */
export type TutorialGateKey = 'compass' | 'timer' | 'action' | 'magic' | 'craft' | 'menu' | 'hotbar' | 'build' | 'creatures' | 'character';

/** Controls that can glow: the gated ones, plus Make-menu parts that are never hidden. */
export type TutorialPulseKey = TutorialGateKey | 'make-tab' | 'axe-recipe';

/**
 * The beat a control appears at; null keeps it hidden until the tutorial ends.
 * The Menu is never hidden: it holds Save, Quit and Settings. The survival
 * header ("First Whiteout · build shelter") waits, since no danger runs yet.
 */
export const TUTORIAL_REVEAL_BEAT: Readonly<Record<TutorialGateKey, TutorialBeatId | null>> = {
  compass: 'lyra', action: 'lyra', magic: 'cast-bolt', craft: 'craft-axe', menu: 'look', hotbar: 'equip-axe',
  timer: null, build: null, creatures: null, character: null,
};

export interface TutorialBeat {
  readonly id: TutorialBeatId;
  /** A line of scene-setting shown above the objective (the arrival hook). */
  readonly lead?: string;
  /**
   * The controls this beat teaches; each pulses while the beat runs. A
   * walkthrough lists its steps in order (Menu, then the Make tab, then the
   * recipe), and each glows as soon as it is on screen.
   */
  readonly pulse?: readonly TutorialPulseKey[];
  readonly title: string;
  /** The quest-tracker line. `{wood}` becomes the carried/required wood count. */
  readonly objective: string;
  readonly hint: TutorialHint | null;
  /** Where the compass and world beam point, or null for a beat done in place. */
  readonly guide: QuestGuide | null;
  readonly done:
    | { readonly kind: 'event'; readonly event: TutorialEvent }
    | { readonly kind: 'when'; readonly condition: TutorialCondition }
    | { readonly kind: 'claim'; readonly coins: number };
}

const LYRA: QuestGuide = { kind: 'npc', npc: 'lyra-apprentice' };
const TREE: QuestGuide = { kind: 'gather', resources: ['wood'] };

export const TUTORIAL_BEATS: readonly TutorialBeat[] = [
  { id: 'look', title: 'Look around', guide: null,
    lead: 'Welcome to Elaris, the walled town in the middle of the Pane, the glass sky over the world. Lyra at the magic shop sent for help, and you came.',
    objective: 'Look around you.',
    hint: { desktop: 'Click the world to capture the mouse, then move the mouse to look.', mobile: 'Drag on the screen to look.' },
    done: { kind: 'event', event: 'look' } },
  { id: 'walk', title: 'Walk', guide: null,
    objective: 'Walk a few steps.',
    hint: { desktop: 'Walk with W, A, S and D.', mobile: 'Drag on the lower left of the screen to walk.' },
    done: { kind: 'event', event: 'walk' } },
  { id: 'lyra', title: 'Meet Lyra', guide: LYRA, pulse: ['compass'],
    objective: 'Talk to Lyra at the Elaris magic shop, X 98, Y 79. Your next quest is always on your compass at the top of the screen.',
    hint: { desktop: 'Walk up to Lyra and press E to talk.', mobile: 'Walk up to Lyra and tap Talk.' },
    done: { kind: 'when', condition: 'bolt-learned' } },
  { id: 'claim-lyra', title: 'Collect your reward', guide: null,
    objective: 'Quests pay coins. Tap the flashing banner to collect them.',
    hint: { desktop: 'Click the flashing banner, or press G.', mobile: 'Tap the flashing banner.' },
    done: { kind: 'claim', coins: 10 } },
  { id: 'sprint', title: 'Sprint to a tree', guide: TREE,
    objective: 'Sprint to the tree on your compass. Sprinting uses SP, the green bar. SP refills when you stop.',
    hint: { desktop: 'Press Shift to start sprinting, then walk.', mobile: 'Drag further from where you touched to sprint.' },
    done: { kind: 'event', event: 'sprint' } },
  { id: 'hit-tree', title: 'Hit the tree', guide: TREE, pulse: ['action'],
    objective: 'Hit the tree with your hands.',
    hint: { desktop: 'Face the tree and left click, or press E.', mobile: 'Face the tree and tap the action button.' },
    done: { kind: 'event', event: 'hit-tree' } },
  { id: 'lock-tree', title: 'Lock on', guide: TREE,
    objective: 'Lock on to the tree. A lock steers your spells toward it, but you can still miss.',
    hint: { desktop: 'Aim the crosshair at the tree.', mobile: 'Tap the tree.' },
    done: { kind: 'event', event: 'lock-tree' } },
  { id: 'cast-bolt', title: 'Cast Bolt', guide: TREE, pulse: ['magic'],
    objective: 'Cast Bolt at the tree. Spells use MP, the blue bar. MP refills over time; Lyra sells Minor Mana Potions.',
    hint: { desktop: 'Right click to cast.', mobile: 'Tap the Magic button.' },
    done: { kind: 'event', event: 'cast-bolt' } },
  { id: 'fell-tree', title: 'Fell the tree', guide: TREE,
    objective: 'Keep hitting the tree until it falls. Its wood goes in your Bag.',
    hint: null,
    done: { kind: 'event', event: 'fell-tree' } },
  { id: 'gather-wood', title: 'Wood for an axe', guide: TREE,
    lead: 'Wood goes in your Bag, and your Bag has a weight limit. When it fills, put things in the Storage Box in front of the Market, X 79, Y 90, or sell them to Tavi inside for coins. Both are marked on your compass.',
    objective: 'Fell more trees until you carry enough wood for a Wooden Axe: {wood} wood.',
    hint: null,
    done: { kind: 'when', condition: 'axe-wood-carried' } },
  { id: 'craft-axe', title: 'Make an axe', guide: null, pulse: ['menu', 'make-tab', 'axe-recipe'],
    objective: 'Open Make, choose the Wooden Axe and make it from your wood.',
    hint: { desktop: 'Press C to open Make.', mobile: 'Tap Menu, then Make.' },
    done: { kind: 'when', condition: 'axe-crafted' } },
  { id: 'equip-axe', title: 'Hold your axe', guide: null, pulse: ['hotbar'],
    objective: 'Put your Wooden Axe in your hands from the hotbar.',
    hint: { desktop: 'Press the axe\u2019s number key.', mobile: 'Tap the axe on the hotbar.' },
    done: { kind: 'when', condition: 'axe-equipped' } },
  { id: 'axe-chop', title: 'Try your axe', guide: TREE,
    objective: 'Chop a tree with your axe. It cuts far faster than your hands.',
    hint: null,
    done: { kind: 'event', event: 'axe-chop' } },
  { id: 'claim-done', title: 'Ready to explore', guide: null,
    objective: 'You know the basics. Collect your reward from the flashing banner.',
    hint: null,
    done: { kind: 'claim', coins: 20 } },
];

export const TUTORIAL_BEAT_COUNT = TUTORIAL_BEATS.length;

/**
 * Lyra's first talk (tutorial-plan.md beat 2, Phase 3): who she is, Elarium,
 * the Ward, and a hint that the Elarium is weakening. It must not spoil the
 * fall: the Hollow are never named, only the scratching in the shafts.
 * The last page teaches Bolt and sends the player to the trees.
 */
export const LYRA_FIRST_TALK: readonly string[] = [
  '“Hi, you came! I’m Lyra. I run the magic shop while my teacher Selene works at the Sylvaren Arcanum, two regions east. Elaris needs more hands, so I sent for help.”',
  'Lyra holds up a chip of glittering crystal. “This is Elarium, the crystal every spell runs on. It’s the glitter in the snow, too. Elaris was built on top of the biggest vein of it in the Pane.”',
  '“The largest piece is the keystone under the town. It powers the Ward, the shield over Elaris. The Ward turns aside the Whiteout, the white fog you can’t breathe in, and the Shake, when the whole world tips and glitter strikes fall. That’s why people live here.”',
  '“Lately the Ward flickers at night. The keystone is losing power faster than it should, and the night watch hear scratching in the old shafts under the roads. Selene says the stone is just old. I want us ready either way.”',
  'Lyra presses a spark into your palm. “Your first spell is Bolt. It runs on your MP, your own share of Elarium, and MP refills while you rest. Try it on the trees outside the west gate, and bring back wood for a Wooden Axe. Your compass will point to the nearest tree.”',
];

/** The button on Lyra's last page; choosing it teaches Bolt. */
export const LYRA_FIRST_TALK_ACTION = 'Take the spark';

/**
 * Whether a world made with New Game starts the tutorial (tutorial-plan.md
 * Phase 5). `createInitialState` itself stays neutral, so simulation tests and
 * playtest builders begin exactly as before; `beginNewCharacter` turns it on.
 */
export const TUTORIAL_ENABLED = true;

/**
 * Test-fixture only: browser specs seed this key so a new world starts
 * without the tutorial, the way every world did before it existed. The game
 * never writes it and no UI offers it.
 */
export const TEST_SKIP_TUTORIAL_KEY = 'elaris.testSkipTutorial';

export interface TutorialState {
  /** Index into TUTORIAL_BEATS of the current beat; TUTORIAL_BEAT_COUNT once finished. */
  beat: number;
  status: 'active' | 'done' | 'skipped';
  /** A replay from Settings after finishing: claim beats pass without paying again. */
  replay?: true;
}

export function createTutorialState(): TutorialState {
  return { beat: 0, status: 'active' };
}
