import { RESIDENT_CHAPTERS, type ResidentId } from './residentRestoration';
import { protectionChapterForNpc, type ProtectionId } from './elarisProtections';
import { LYRA_SHOP_REBUILD, LYRA_SHOP_RETURN, LYRA_TEMPLE_STEPS, LYRA_TEMPLE_COMPLETE } from './lyraTempleChapter';
import { KEEPER_STEPS } from './keeperChapter';
import type { NpcDialogueId, NpcId, NpcService } from './npcs';
import type { MaraStage } from './restoration';
import { LYRA_FIRST_TALK, LYRA_FIRST_TALK_ACTION, type TutorialBeatId } from './tutorial';

export type DialogueCondition =
  | { readonly kind: 'resident-step'; readonly resident: ResidentId; readonly step: number }
  /** A reunion quest's current conversation step (elaris-protections-plan.md); only while the quest is open. */
  | { readonly kind: 'protection-step'; readonly protection: ProtectionId; readonly step: number }
  /** Lyra's temple chapter: matches her current step where she is (Elaris before the fall, Sylvaren after). */
  | { readonly kind: 'lyra-temple-step'; readonly step: number; readonly where: 'elaris' | 'sylvaren' }
  /** Selene's "Letters on the Pane" (snow-globe-plan.md Phase 6): her current conversation step. */
  | { readonly kind: 'keeper-step'; readonly step: number }
  | { readonly kind: 'mara-stage'; readonly stage: MaraStage }
  | { readonly kind: 'first-visit' }
  | { readonly kind: 'repeat-visit' }
  | { readonly kind: 'player-level-at-least'; readonly level: number }
  | { readonly kind: 'equipped-tool' }
  | { readonly kind: 'recent-purchase'; readonly service: NpcService }
  | { readonly kind: 'seen-moment'; readonly momentId: string }
  /** The opening tutorial is on this beat (tutorial-plan.md). */
  | { readonly kind: 'tutorial-beat'; readonly beat: TutorialBeatId };

export type DialogueAction =
  | { readonly kind: 'resident-restoration'; readonly resident: ResidentId; readonly step: number }
  | { readonly kind: 'protection-restoration'; readonly protection: ProtectionId; readonly step: number }
  | { readonly kind: 'lyra-temple'; readonly step: number }
  | { readonly kind: 'keeper'; readonly step: number }
  | { readonly kind: 'mara-restoration'; readonly action: 'accept' | 'forge-fittings' }
  | { readonly kind: 'open-service'; readonly service: NpcService }
  /** Lyra's first talk ends by teaching Bolt (tutorial-plan.md Phase 3). */
  | { readonly kind: 'learn-bolt' }
  | { readonly kind: 'close-dialogue' };

export interface DialogueChoiceDefinition {
  readonly id: string;
  readonly label: string;
  readonly targetNodeId?: string;
  readonly action?: DialogueAction;
  readonly conditions?: readonly DialogueCondition[];
}

export interface DialogueNodeDefinition {
  readonly id: string;
  readonly text: string | readonly string[];
  readonly choices: readonly DialogueChoiceDefinition[];
  readonly seenMomentId?: string;
}

export interface DialogueStartRule {
  readonly nodeId: string;
  readonly conditions: readonly DialogueCondition[];
}

export interface DialogueDefinition {
  readonly id: NpcDialogueId;
  readonly npcId: NpcId;
  /** Evaluated in order; the first matching rule wins. */
  readonly startRules: readonly DialogueStartRule[];
  readonly nodes: readonly DialogueNodeDefinition[];
}

const MAIN_CHOICES: readonly DialogueChoiceDefinition[] = [
  { id: 'tools', label: 'Let me see your tools', action: { kind: 'open-service', service: 'weaponsmith' } },
  { id: 'goodbye', label: 'Goodbye', action: { kind: 'close-dialogue' } },
];

const MARA_DIALOGUE: DialogueDefinition = {
  id: 'mara-forge',
  npcId: 'mara-smith',
  startRules: [
    ...(['returned', 'hearth', 'rebuild', 'fittings', 'tools', 'unmet'] as const).map((stage) => ({
      nodeId: `mara-${stage}`, conditions: [{ kind: 'mara-stage' as const, stage }],
    })),
    { nodeId: 'recent-purchase', conditions: [{ kind: 'recent-purchase', service: 'weaponsmith' }] },
    { nodeId: 'seasoned', conditions: [{ kind: 'repeat-visit' }, { kind: 'player-level-at-least', level: 3 }] },
    { nodeId: 'equipped', conditions: [{ kind: 'equipped-tool' }] },
    { nodeId: 'returning', conditions: [{ kind: 'repeat-visit' }] },
    { nodeId: 'first-meeting', conditions: [{ kind: 'first-visit' }] },
  ],
  nodes: [
    {
      id: 'mara-unmet',
      text: '“I’m Mara. I was the smith in Elaris until the Ward failed and the town fell. My father’s tool roll is still under my forge doorway in the ruins, X 76, Y 80. Bring it to me here at Cinderpost and we can start rebuilding the forge.”',
      choices: [
        { id: 'mara-accept', label: 'I’ll help you rebuild the forge', action: { kind: 'mara-restoration', action: 'accept' } },
        ...MAIN_CHOICES,
      ],
    },
    {
      id: 'mara-tools',
      text: '“The forge doorway is at X 76, Y 80 in the Ruins of Elaris. The roll is under the fallen lintel; open Rebuild Elaris there to dig it out. Bring 3 iron ore back with it. I’ve got a furnace here.”',
      choices: MAIN_CHOICES,
    },
    {
      id: 'mara-fittings',
      text: 'Mara unrolls the tools and lifts out a chip of scorched Elarium. “My father kept this in here for luck. It burned black the night the Ward flared, like every other bit of Elarium in town. Give me 3 iron ore and I’ll forge new hinges and hearth fittings right now.”',
      choices: [
        { id: 'mara-forge-fittings', label: 'Forge replacement fittings · 3 iron ore', action: { kind: 'mara-restoration', action: 'forge-fittings' } },
        ...MAIN_CHOICES,
      ],
    },
    {
      id: 'mara-rebuild',
      text: '“The fittings need a building to hang on. Go back to the forge doorway, X 76, Y 80, and raise it through Rebuild Elaris. Each stage takes its materials and one Elarium. I’ll come once there’s a hearth to light.”',
      choices: MAIN_CHOICES,
    },
    {
      id: 'mara-hearth',
      text: '“The forge is standing. The fittings are in your rebuilding journal; install them at the doorway and I’ll move home. I’m closing up here when I go, so look for me in Elaris after that.”',
      choices: MAIN_CHOICES,
    },
    {
      id: 'mara-returned',
      text: 'Mara strikes the anvil once and grins. “First time it’s rung since the fall. Thank you.” Her forge and the public workbench are open again. The rest of Elaris still needs rebuilding.',
      choices: MAIN_CHOICES,
    },
    {
      id: 'first-meeting',
      text: '“I’m Mara, the smith. I repair, buy and sell wooden and stone tools, and I’ll train your Melee Damage for a fee. For iron, see Dorran in Cinderpost.”',
      choices: MAIN_CHOICES,
      seenMomentId: 'mara:introduction',
    },
    { id: 'returning', text: '“Need a tool fixed, or are you buying?”', choices: MAIN_CHOICES },
    { id: 'equipped', text: 'Mara eyes the tool in your hand. “That edge has seen some use. Want me to look at it?”', choices: MAIN_CHOICES },
    { id: 'seasoned', text: '“You’ve been busy out there. Anything need mending?”', choices: MAIN_CHOICES },
    { id: 'recent-purchase', text: '“Try it out before you judge it. If it lets you down, bring it back.”', choices: MAIN_CHOICES },
  ],
};

function simpleDialogue(
  id: NpcDialogueId,
  npcId: NpcId,
  service: NpcService,
  welcome: string,
  returning: string,
  journeyTopic?: { readonly label: string; readonly text: string },
): DialogueDefinition {
  const chapter = RESIDENT_CHAPTERS.find(chapter => chapter.npcId === npcId);
  // A reunion quest leader talks about it first, but only on its conversation steps.
  const protection = protectionChapterForNpc(npcId);
  const protectionTalks = protection ? protection.steps.flatMap((step, index) => step.conversation ? [index] : []) : [];
  // Lyra keeps the Elaris shop; after the fall she studies beside Selene at Sylvaren.
  const lyraWhere = npcId === 'lyra-apprentice' ? 'elaris' as const : npcId === 'selene-arcanist' ? 'sylvaren' as const : null;
  const lyraRules = lyraWhere ? LYRA_TEMPLE_STEPS.map((_step, index) => ({
    nodeId: `lyra-temple-${index}`, conditions: [{ kind: 'lyra-temple-step' as const, step: index, where: lyraWhere }],
  })) : [];
  const homecoming = LYRA_TEMPLE_STEPS.findIndex(step => step.id === LYRA_SHOP_RETURN);
  // Selene tells "Letters on the Pane" (snow-globe-plan.md Phase 6).
  const lyraFirst = (index: number) => !!LYRA_TEMPLE_STEPS[index]!.conversation || LYRA_TEMPLE_STEPS[index]!.id === LYRA_SHOP_REBUILD;
  const keeperTalks = npcId === 'selene-arcanist' ? KEEPER_STEPS.flatMap((step, index) => step.conversation ? [index] : []) : [];
  const goodbye: DialogueChoiceDefinition = { id: 'goodbye', label: 'Goodbye', action: { kind: 'close-dialogue' } };
  const departures: readonly DialogueChoiceDefinition[] = journeyTopic
    ? [{ id: 'ask-about-journey', label: journeyTopic.label, targetNodeId: 'journey' }, goodbye]
    : [goodbye];
  return {
    id,
    npcId,
    startRules: [
      // The tutorial's first talk leads everything while it is the current beat.
      ...(lyraWhere === 'elaris' ? [{ nodeId: 'first-talk-0', conditions: [{ kind: 'tutorial-beat' as const, beat: 'lyra' as const }] }] : []),
      ...lyraRules.filter((_, index) => index === homecoming),
      ...(protection ? protectionTalks.map(index => ({
        nodeId: `protection-${index}`, conditions: [{ kind: 'protection-step' as const, protection: protection.id, step: index }],
      })) : []),
      // Lyra's conversations and her shop rebuild come first; while her chapter
      // only points at a temple, Selene's letters take over.
      ...lyraRules.filter((_, index) => index !== homecoming && lyraFirst(index)),
      ...keeperTalks.map(index => ({ nodeId: `keeper-${index}`, conditions: [{ kind: 'keeper-step' as const, step: index }] })),
      ...lyraRules.filter((_, index) => index !== homecoming && !lyraFirst(index)),
      ...(lyraWhere === 'elaris' ? [{ nodeId: `lyra-temple-${LYRA_TEMPLE_STEPS.length}`,
        conditions: [{ kind: 'lyra-temple-step' as const, step: LYRA_TEMPLE_STEPS.length, where: lyraWhere }] }] : []),
      ...(chapter ? Array.from({ length: chapter.steps.length + 1 }, (_, index) => ({
        nodeId: `restoration-${index}`, conditions: [{ kind: 'resident-step' as const, resident: chapter.id, step: index }],
      })) : []),
      { nodeId: 'returning', conditions: [{ kind: 'repeat-visit' }] },
      { nodeId: 'welcome', conditions: [{ kind: 'first-visit' }] },
    ],
    nodes: [
      ...(lyraWhere === 'elaris' ? LYRA_FIRST_TALK.map((text, index): DialogueNodeDefinition => ({
        id: `first-talk-${index}`, text,
        choices: index < LYRA_FIRST_TALK.length - 1
          ? [{ id: 'first-talk-next', label: 'Go on', targetNodeId: `first-talk-${index + 1}` }]
          : [{ id: 'first-talk-bolt', label: LYRA_FIRST_TALK_ACTION, action: { kind: 'learn-bolt' as const } }],
      })).concat({ id: 'first-talk-learned', text: 'The spark settles into your hand. Bolt learned! It’s in your spellbook.', choices: [goodbye] }) : []),
      ...keeperTalks.map((index): DialogueNodeDefinition => {
        const step = KEEPER_STEPS[index]!;
        return { id: `keeper-${index}`, text: `${step.text}

→ ${step.objective}`,
          choices: [
            { id: 'keeper-progress', label: step.action, action: { kind: 'keeper' as const, step: index } },
            { id: 'service', label: 'Show me your services', action: { kind: 'open-service', service } },
            ...departures,
          ] };
      }),
      ...(protection ? protectionTalks.map((index): DialogueNodeDefinition => {
        const step = protection.steps[index]!;
        return { id: `protection-${index}`, text: `${step.text}

→ ${step.objective}`,
          choices: [
            { id: 'protection-progress', label: step.action,
              action: { kind: 'protection-restoration' as const, protection: protection.id, step: index } },
            { id: 'service', label: 'Show me your services', action: { kind: 'open-service', service } },
            ...departures,
          ] };
      }) : []),
      ...(lyraWhere ? Array.from({ length: LYRA_TEMPLE_STEPS.length + 1 }, (_, index): DialogueNodeDefinition => {
        const step = LYRA_TEMPLE_STEPS[index];
        const intro = lyraWhere === 'sylvaren' ? 'Lyra looks up from Selene’s star charts. ' : '';
        const text = !step ? LYRA_TEMPLE_COMPLETE : step.conversation ? step.conversation.text
          : `“You know the way. ${step.objective}”`;
        return { id: `lyra-temple-${index}`, text: `${intro}${text}${step ? `

→ ${step.objective}` : ''}`,
          choices: [
            ...(step?.conversation ? [{ id: 'lyra-temple-progress', label: step.conversation.action,
              action: { kind: 'lyra-temple' as const, step: index } }] : []),
            { id: 'service', label: 'Show me your services', action: { kind: 'open-service', service } },
            ...departures,
          ] };
      }) : []),
      ...(chapter ? Array.from({ length: chapter.steps.length + 1 }, (_, index): DialogueNodeDefinition => {
        const step = chapter.steps[index];
        return { id: `restoration-${index}`, text: step ? `${step.text}\n\n→ ${step.objective}` : chapter.returnedText,
          choices: [
            ...(step?.conversation ? [{ id: 'resident-progress', label: step.action,
              action: { kind: 'resident-restoration' as const, resident: chapter.id, step: index } }] : []),
            { id: 'service', label: 'Show me your services', action: { kind: 'open-service', service } },
            ...departures,
          ] };
      }) : []),
      { id: 'welcome', text: welcome, choices: [
        { id: 'service', label: 'Show me what you have', action: { kind: 'open-service', service } },
        ...departures,
      ] },
      { id: 'returning', text: returning, choices: [
        { id: 'service', label: 'Show me your services', action: { kind: 'open-service', service } },
        ...departures,
      ] },
      ...(journeyTopic ? [{ id: 'journey', text: journeyTopic.text, choices: [
        { id: 'service', label: 'Show me your services', action: { kind: 'open-service' as const, service } },
        goodbye,
      ] }] : []),
    ],
  };
}

export const DIALOGUE_DEFINITIONS: readonly DialogueDefinition[] = [
  MARA_DIALOGUE,
  simpleDialogue('orin-stockhouse', 'orin-stockkeeper', 'farm',
    '“I’m Orin. I run the stockhouse at Verdant Reach. I sell snares and trained copies of animals you’ve tamed, and I can send your creatures out to gather.”',
    'Orin opens his ledger. “Back for the pens? Pick an animal, or send one of yours out.”',
    { label: 'Ask about the blight',
      text: 'Orin lays a black stalk beside a green one. “Same row. The black one grew next to the old ward stone, one of the stones that carries the Ward’s power out here. I watched it crack and flash, and the crop around it died in a ring. Selene at the Sylvaren Arcanum, one region east, knows what those stones do. Take her my account.”' }),
  simpleDialogue('tavi-market', 'tavi-trader', 'market',
    '“I’m Tavi. I buy resources, salvage and fish, and I sell rods, snares, masks and basic materials. Everything’s weighed on the scale where you can see it.”',
    '“What have you brought me today?”',
    { label: 'Ask about the missing shipments',
      text: 'Tavi opens the freight ledger. “One of Orin’s wagons turned up on the eastern road. The grain was untouched, but the Elarium crate was broken open from underneath, with dirt packed in the splinters. The Hollow, the things that feed on magic, dug up to it through the shafts under the road. Orin at Verdant Reach has the loading list. Ask him what else was on that wagon.”' }),
  simpleDialogue('elowen-sanctuary', 'elowen-caretaker', 'church',
    '“I’m Elowen. I keep the chapel. I sell stamina potions and the Safeguard Charm, and you’re welcome to sit here as long as you need.”',
    'Elowen nods. “Welcome back. Potions, or the charm?”'),
  simpleDialogue('garrick-armoury', 'garrick-armourer', 'armoury',
    '“Garrick. I sell basic armour and health potions. For packs and better armour, see Brannoc and Sefa at Ironwatch.”',
    'Garrick checks your stance before your face. “Still in one piece. What do you need?”'),
  simpleDialogue('lyra-magic-shop', 'lyra-apprentice', 'magic-shop',
    '“Hi! I’m Lyra. I run the magic shop while my teacher Selene works at the Sylvaren Arcanum, two regions east. Mana potions are on the shelf. The Magic Staff in the case is 3,000 coins; training and Arcane Study will get you strong enough to use it.”',
    '“Back to look at the staff? Still 3,000 coins. Mana potions are on the shelf if you need them.”',
    { label: 'Ask about the Ward’s pulse',
      text: 'Lyra taps the table twice. “When the town Ward started failing, it flashed, then the floor shook a breath later. Same gap every time. That’s the Elarium keystone under the Ward breaking down. It held a century’s worth of power, so the pulse could easily reach Verdant Reach. That’s what burned Orin’s crops.”' }),
  simpleDialogue('selene-arcanum', 'selene-arcanist', 'magic-shop',
    '“I’m Selene. I teach Magic here at the Sylvaren Arcanum and sell enchanted staves. Step into the rune circle when you want a lesson.”',
    'The runes brighten as you come in. “Ready for another lesson?”',
    { label: 'Ask about the cracked ward stone',
      text: 'Selene sketches a circle with a bright dot in the middle. “Every spell runs on Elarium. The ward stones in the fields were cut to relay Elaris’s Ward. If one cracked and the crops died in a ring around it, the Ward itself sent that pulse all the way to Verdant Reach. Lyra at the Elaris magic shop needs to hear this.”' }),
  simpleDialogue('bram-tavern', 'bram-innkeeper', 'tavern',
    'Bram sets out a cup before you ask. “First one’s free. I’m Bram. I post commissions and sell rumours about what’s still hidden out in the regions.”',
    '“Your seat’s still free. Work, or a rumour?”'),
  simpleDialogue('dorran-forgeworks', 'dorran-forgemaster', 'weaponsmith',
    '“Dorran. I sell iron tools, repair anything with an edge, and upgrade Power, Speed and Durability. It isn’t cheap, but it holds.”',
    'Dorran nods at your belt. “Still carrying my work. What has it run into?”'),
  simpleDialogue('hesta-proving-hall', 'hesta-drillmaster', 'armoury',
    'Hesta tosses you a practice hammer. “Nice catch. I’m Hesta. Hammer drills train Melee Damage. Flat fee per lesson.”',
    'Hesta rolls her dice without looking. “Hammer or dice today?”'),
  simpleDialogue('brannoc-armour-hall', 'brannoc-armourer', 'armoury',
    '“Brannoc. I sell better armour than Garrick, reinforce what you’re already wearing, and sell Greater Health Potions. You look underdressed.”',
    'Brannoc taps a dent in your gear. “That needs reinforcing. Let me see it.”'),
  simpleDialogue('sefa-quartermaster', 'sefa-quartermaster', 'armoury',
    '“I’m Sefa, quartermaster. I fit Reinforced Packs and run loaded marches that train Health and Weight. Sign the ledger first.”',
    'Sefa finds your line in the ledger. “Back to carry more?”'),
  simpleDialogue('maelis-infirmary', 'maelis-infirmarian', 'church',
    '“You look worn out. I’m Maelis. I sell Greater Stamina Potions and the Beacon Blessing, which keeps your dropped cache waiting twice as long if you fall.”',
    'Maelis checks your colour. “Better than last time. Potions, or the blessing?”'),
  simpleDialogue('ondine-cloister', 'ondine-contemplative', 'church',
    '“I’m Ondine. Rest here in the cloister and you leave with full health, stamina and mana. One fee for the cot and the quiet.”',
    'Ondine opens her eyes. “Back to practise? Sit, and we’ll count.”'),
  simpleDialogue('ithren-apothecary', 'ithren-alchemist', 'magic-shop',
    '“Ithren. I distil Greater Mana Potions from moonbark sap. Lyra sends me her customers when they run dry.”',
    'Ithren sets a bottle aside for you. “Fresh batch today. How many?”'),
  simpleDialogue('vaela-lyceum', 'vaela-lector', 'magic-shop',
    '“I’m Vaela. Selene trains how you cast; I train how much you can hold. Mana, one lesson at a time.”',
    'Vaela marks your place in her student ledger. “You held more last time. Another lesson?”'),
  simpleDialogue('corvin-training-yard', 'corvin-champion', 'armoury',
    '“I’m Corvin. I won in Kael’s arena for years. Now I run Stamina and Movement Speed drills. Ready when you are.”',
    'Corvin flips his sand glass. “You walked in faster. Again?”'),
  simpleDialogue('isolde-fencing-hall', 'isolde-fencer', 'armoury',
    'Isolde tosses you a capped foil. “Isolde. I fence, and I tune bows. Every Draw rank I set on your bow adds 3 damage to each arrow. Three ranks at most.”',
    'Isolde taps your wrist with her foil. “Looser. Better. Another lesson?”'),
  simpleDialogue('wren-guild-hall', 'wren-guildmistress', 'tavern',
    '“I’m Wren. I run the guild board. Bram finds the work, I hand it out three contracts at a time, and the guild pays when you finish.”',
    '“New contracts on the board. Want one?”'),
  simpleDialogue('pell-map-room', 'pell-cartographer', 'tavern',
    '“I’m Pell. For a few coins I’ll mark the nearest unopened cache or sealed crate on your map.”',
    'Pell taps the chart. “Need another spot marked?”'),
  simpleDialogue('juno-outfitters', 'juno-outfitter', 'market',
    '“I’m Juno. Willow Rods, plus the road supplies Tavi restocks. First trip out? Take a spare rod.”',
    'Juno points at your belt. “Did that rod catch anything?”'),
  simpleDialogue('marek-caravanserai', 'marek-caravan-master', 'market',
    '“Marek. I buy anything the caravans can carry, at market prices. Wagons leave at dawn.”',
    '“Got goods? The wagons are loading.”'),
  simpleDialogue('hollis-stockyards', 'hollis-drover', 'farm',
    'Hollis pats a Tuftle’s flank. “I’m Hollis. I fit saddlebags so your creatures bring home more from expeditions. Each rank adds to the load.”',
    'Hollis checks the straps on your creature’s bags. “Holding up. Want another rank?”'),
  simpleDialogue('tamsin-feed-barn', 'tamsin-trapper', 'farm',
    '“Tamsin. I sell snares and Reinforced Snares. If you’re taming, buy more than one. Every throw spends one, even when the tame fails.”',
    'Tamsin counts the snares on your belt. “Running low?”'),
  simpleDialogue('kael-arena', 'kael-arena-master', 'arena',
    '“I’m Kael. I run trials, drill you alongside your companion, and can reset a skill point so you can spend it again.”',
    'Kael looks up from the sand. “Back for a trial, or a drill?”'),
] as const;

export function dialogueDefinition(id: NpcDialogueId): DialogueDefinition {
  const definition = DIALOGUE_DEFINITIONS.find((dialogue) => dialogue.id === id);
  if (!definition) throw new Error(`unknown dialogue ${id}`);
  return definition;
}
