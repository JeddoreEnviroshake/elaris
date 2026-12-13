import { RESIDENT_CHAPTERS, type ResidentId } from './residentRestoration';
import { protectionChapterForNpc, type ProtectionId } from './elarisProtections';
import { LYRA_SHOP_RETURN, LYRA_TEMPLE_STEPS, LYRA_TEMPLE_COMPLETE } from './lyraTempleChapter';
import type { NpcDialogueId, NpcId, NpcService } from './npcs';
import type { MaraStage } from './restoration';

export type DialogueCondition =
  | { readonly kind: 'resident-step'; readonly resident: ResidentId; readonly step: number }
  /** A reunion quest's current conversation step (elaris-protections-plan.md); only while the quest is open. */
  | { readonly kind: 'protection-step'; readonly protection: ProtectionId; readonly step: number }
  /** Lyra's temple chapter: matches her current step where she is (Elaris before the fall, Sylvaren after). */
  | { readonly kind: 'lyra-temple-step'; readonly step: number; readonly where: 'elaris' | 'sylvaren' }
  | { readonly kind: 'mara-stage'; readonly stage: MaraStage }
  | { readonly kind: 'first-visit' }
  | { readonly kind: 'repeat-visit' }
  | { readonly kind: 'player-level-at-least'; readonly level: number }
  | { readonly kind: 'equipped-tool' }
  | { readonly kind: 'recent-purchase'; readonly service: NpcService }
  | { readonly kind: 'seen-moment'; readonly momentId: string };

export type DialogueAction =
  | { readonly kind: 'resident-restoration'; readonly resident: ResidentId; readonly step: number }
  | { readonly kind: 'protection-restoration'; readonly protection: ProtectionId; readonly step: number }
  | { readonly kind: 'lyra-temple'; readonly step: number }
  | { readonly kind: 'mara-restoration'; readonly action: 'accept' | 'forge-fittings' }
  | { readonly kind: 'open-service'; readonly service: NpcService }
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
  { id: 'train', label: 'Train me', targetNodeId: 'training' },
  { id: 'work', label: 'What are you working on?', targetNodeId: 'work' },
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
      text: 'Mara turns a cold hammer in her hands. “Cinderpost gave me shelter. It cannot give me home. My father’s tool roll is still beneath the doorway of our forge in Elaris. Bring it back, and perhaps we can make something of those ashes.”',
      choices: [
        { id: 'mara-accept', label: 'I’ll help you rebuild the forge', action: { kind: 'mara-restoration', action: 'accept' } },
        ...MAIN_CHOICES,
      ],
    },
    {
      id: 'mara-tools',
      text: '“The old forge doorway. X 76, Y 80 in the Ruins of Elaris. Look beneath the fallen lintel for my tool roll. Bring three pieces of iron ore too. Cinderpost has a furnace; I will handle the fire.”',
      choices: MAIN_CHOICES,
    },
    {
      id: 'mara-fittings',
      text: 'Mara touches the worn stitching on the rescued roll. “I thought I had lost this sound for good. Three iron ore will make the hinges and hearth fittings. We can forge them here, together.”',
      choices: [
        { id: 'mara-forge-fittings', label: 'Forge replacement fittings · 3 iron ore', action: { kind: 'mara-restoration', action: 'forge-fittings' } },
        ...MAIN_CHOICES,
      ],
    },
    {
      id: 'mara-rebuild',
      text: '“Good fittings need something sound to hold. Take twelve wood and eight stone to the old doorway. Open Rebuild Elaris there and brace the frame. I will follow when there is a hearth to light.”',
      choices: MAIN_CHOICES,
    },
    {
      id: 'mara-hearth',
      text: '“The frame is ready. Our fittings are safe in the rebuilding journal. Install them at the old forge doorway, and I will come home. Cinderpost will close when I leave; find me at the restored forge afterward.”',
      choices: MAIN_CHOICES,
    },
    {
      id: 'mara-returned',
      text: 'Mara lifts her hammer over a glowing hearth. “Listen. A town begins again with one familiar sound. Thank you for bringing mine home.” Her forge and the public workbench are open again; the rest of Elaris still needs rebuilding.',
      choices: MAIN_CHOICES,
    },
    {
      id: 'first-meeting',
      text: 'Mara lowers her hammer. “New face. I am Mara. Around here, a sound tool is the difference between a long day and a lost one.”',
      choices: MAIN_CHOICES,
      seenMomentId: 'mara:introduction',
    },
    { id: 'returning', text: '“Back again? Good. Metal improves under steady hands.”', choices: MAIN_CHOICES },
    { id: 'equipped', text: 'Mara studies the tool in your hand. “That one has a story already. Let me hear what the edge says.”', choices: MAIN_CHOICES },
    { id: 'seasoned', text: '“You carry yourself differently now. The road has been teaching you.”', choices: MAIN_CHOICES },
    { id: 'recent-purchase', text: '“Before you go: use what I changed. A forge promise only counts after the tool survives the field.”', choices: MAIN_CHOICES },
    {
      id: 'training',
      text: '“Strength is not swinging harder. It is putting the whole body behind one exact strike. I can drill that into you—for the usual training fee.”',
      choices: [
        { id: 'training-service', label: 'Show me the training offer', action: { kind: 'open-service', service: 'weaponsmith' } },
        { id: 'training-back', label: 'Maybe later', targetNodeId: 'returning' },
      ],
      seenMomentId: 'mara:training-explained',
    },
    {
      id: 'work',
      text: [
        '“A narrow forest axe. Less weight at the heel, so it will not fight you when the undergrowth gets close.”',
        '“A pick head for cold stone. The shape looks simple until you try to keep it from twisting.”',
        '“Balancing a sword for someone who thinks heavy means strong. The blade will teach them otherwise.”',
      ],
      choices: [
        { id: 'work-tools', label: 'Can you work on mine?', action: { kind: 'open-service', service: 'weaponsmith' } },
        { id: 'work-back', label: 'Interesting', targetNodeId: 'returning' },
      ],
      seenMomentId: 'mara:current-work',
    },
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
  const goodbye: DialogueChoiceDefinition = { id: 'goodbye', label: 'Goodbye', action: { kind: 'close-dialogue' } };
  const departures: readonly DialogueChoiceDefinition[] = journeyTopic
    ? [{ id: 'ask-about-journey', label: journeyTopic.label, targetNodeId: 'journey' }, goodbye]
    : [goodbye];
  return {
    id,
    npcId,
    startRules: [
      ...lyraRules.filter((_, index) => index === homecoming),
      ...(protection ? protectionTalks.map(index => ({
        nodeId: `protection-${index}`, conditions: [{ kind: 'protection-step' as const, protection: protection.id, step: index }],
      })) : []),
      ...lyraRules.filter((_, index) => index !== homecoming),
      ...(lyraWhere === 'elaris' ? [{ nodeId: `lyra-temple-${LYRA_TEMPLE_STEPS.length}`,
        conditions: [{ kind: 'lyra-temple-step' as const, step: LYRA_TEMPLE_STEPS.length, where: lyraWhere }] }] : []),
      ...(chapter ? Array.from({ length: chapter.steps.length + 1 }, (_, index) => ({
        nodeId: `restoration-${index}`, conditions: [{ kind: 'resident-step' as const, resident: chapter.id, step: index }],
      })) : []),
      { nodeId: 'returning', conditions: [{ kind: 'repeat-visit' }] },
      { nodeId: 'welcome', conditions: [{ kind: 'first-visit' }] },
    ],
    nodes: [
      ...(protection ? protectionTalks.map((index): DialogueNodeDefinition => {
        const step = protection.steps[index]!;
        return { id: `protection-${index}`, text: `${step.text}

${step.objective}`,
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

${step.objective}` : ''}`,
          choices: [
            ...(step?.conversation ? [{ id: 'lyra-temple-progress', label: step.conversation.action,
              action: { kind: 'lyra-temple' as const, step: index } }] : []),
            { id: 'service', label: 'Show me your services', action: { kind: 'open-service', service } },
            ...departures,
          ] };
      }) : []),
      ...(chapter ? Array.from({ length: chapter.steps.length + 1 }, (_, index): DialogueNodeDefinition => {
        const step = chapter.steps[index];
        return { id: `restoration-${index}`, text: step ? `${step.text}\n\n${step.objective}` : chapter.returnedText,
          choices: [
            ...(step?.conversation ? [{ id: 'resident-progress', label: step.action,
              action: { kind: 'resident-restoration' as const, resident: chapter.id, step: index } }] : []),
            { id: 'service', label: 'Show me your services', action: { kind: 'open-service', service } },
            ...departures,
          ] };
      }) : []),
      { id: 'welcome', text: welcome, choices: [
        { id: 'service', label: 'Let us get to work', action: { kind: 'open-service', service } },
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
    'Orin closes his ledger softly. “First time in the stockhouse? Meet every animal at its own pace. The records come second.”',
    'Orin marks your return in the ledger. “The pens remember a calm visitor. Which record shall we review?”',
    { label: 'Ask about the blight',
      text: 'Orin lays a black stalk beside a green one. “Same row. The black one grew closer to the old ward stone. I saw the crack flash and the crop fold over. The Tuftles heard something beneath it before I felt the ground shake. Take my account east to Selene. She knows what those stones were made to do.”' }),
  simpleDialogue('tavi-market', 'tavi-trader', 'market',
    'Tavi clears a space beside the brass scale. “New seller? We weigh the goods where both of us can see the tally.”',
    'Tavi taps the open space on the counter. “Back with another bundle? Let us see what the road provided.”',
    { label: 'Ask about the missing shipments',
      text: 'Tavi opens the freight ledger. “One of Orin’s wagons turned up on the eastern road. Grain sacks still tied. One crate broken from the bottom, the Elarium gone. There was dirt in the splinters. Orin kept the loading list. Ask him what went out with that wagon.”' }),
  simpleDialogue('elowen-sanctuary', 'elowen-caretaker', 'church',
    'Elowen cups a hand around a small flame. “Your first quiet moment here asks nothing from you. Stay until your breathing settles.”',
    'Elowen recognizes you with a warm nod. “You found the sanctuary again. What would you strengthen today?”'),
  simpleDialogue('garrick-armoury', 'garrick-armourer', 'armoury',
    'Garrick lowers a practice blade. “First lesson: the racks are not decoration. Every tool marks a different mistake.”',
    'Garrick glances at your stance before your face. “Better footing than last time. Ready to make it precise?”'),
  simpleDialogue('lyra-magic-shop', 'lyra-apprentice', 'magic-shop',
    'Lyra lifts a crystal from its stand. Welcome to the Elaris magic shop! Browse even if your first staff is still a distant dream. A Magic Staff costs 3,000 coins; training and Arcane Study help you grow into its power. My teacher Selene keeps the Sylvaren Arcanum, two regions east.',
    'Lyra opens a spellbook. Back for another glimpse, or ready to begin your studies? The staff display is always here to remind you what you are working toward.',
    { label: 'Ask about the Ward’s pulse',
      text: 'Lyra taps twice on the table. “When the town Ward began to fail, it flashed and the floor shook one breath later. Same interval every time. The keystone under the Ward held enough Elarium to turn storms for a century. Think how far that pulse must have carried.”' }),
  simpleDialogue('selene-arcanum', 'selene-arcanist', 'magic-shop',
    'Selene stills the nearest floating page. “A new mind changes the room’s pattern. Stand inside the rune and let it learn you.”',
    'The runes brighten before Selene turns. “They remember your cadence. Shall we continue the pattern?”',
    { label: 'Ask about the cracked ward stone',
      text: 'Selene sketches a circle with a bright fleck at its centre. “Every spell begins with Elarium. The old ward stones were cut to answer Elaris’s Ward. A cracked one lets the pulse loose. If the crops burned in a ring, the town Ward sent enough magic to reach Verdant Reach. Lyra needs to hear that.”' }),
  simpleDialogue('bram-tavern', 'bram-innkeeper', 'tavern',
    'Bram sets out a cup before you ask. “First visit buys you a welcome. The useful stories cost attention.”',
    'Bram points to the chair you used before. “Your seat survived. I have a better story for the person returning to it.”'),
  simpleDialogue('dorran-forgeworks', 'dorran-forgemaster', 'weaponsmith',
    'Dorran sets down a glowing billet. “New face. Iron is honest work, and honest work is not cheap. What needs making?”',
    'Dorran nods at your belt. “Back, and still carrying my work. Good. What has it met since?”'),
  simpleDialogue('hesta-proving-hall', 'hesta-drillmaster', 'armoury',
    'Hesta tosses you a practice hammer. “Catch it. Good. Strength first, then we see how lucky you are.”',
    'Hesta rolls her dice without looking. “You came back. The dice said you would.”'),
  simpleDialogue('brannoc-armour-hall', 'brannoc-armourer', 'armoury',
    'Brannoc looks you over like a fitting. “Garrick sent you, or the road did. Either way, you are underdressed.”',
    'Brannoc taps a dent in your gear. “Someone tested this. Let us make the next one regret it.”'),
  simpleDialogue('sefa-quartermaster', 'sefa-quartermaster', 'armoury',
    'Sefa opens a fresh ledger page. “Name, then load. Everything that leaves this store comes back counted.”',
    'Sefa finds your line in the ledger. “Still carrying too little, I see. Let us fix that.”'),
  simpleDialogue('maelis-infirmary', 'maelis-infirmarian', 'church',
    'Maelis looks up from a row of stoppered bottles. “You walk like someone who forgot to rest. Sit. Then we talk about what you need.”',
    'Maelis checks your colour before your face. “Better. Not well, but better. What will it be?”'),
  simpleDialogue('ondine-cloister', 'ondine-contemplative', 'church',
    'Ondine does not open her eyes. “Sit. Breathe. When you are ready to listen, the stones will tell me.”',
    'Ondine smiles at the stone in your hand. “You kept one. Good. Let us count again.”'),
  simpleDialogue('ithren-apothecary', 'ithren-alchemist', 'magic-shop',
    'Ithren lifts a vial to the light. “A new customer, and a tired one. Mana runs thin in the young. I can thicken it.”',
    'Ithren sets a bottle aside for you. “I hoped you would be back. This batch came out well.”'),
  simpleDialogue('vaela-lyceum', 'vaela-lector', 'magic-shop',
    'Vaela closes one of her two books. “A new student. Then we begin with how much you can hold.”',
    'Vaela marks your place in the ledger of students. “You held more last time than you knew. Again.”'),
  simpleDialogue('corvin-training-yard', 'corvin-champion', 'armoury',
    'Corvin flips a sand glass. “New legs. Show me how long they last. Then we make them last longer.”',
    'Corvin grins. “You came back faster. I can tell by how you walked in.”'),
  simpleDialogue('isolde-fencing-hall', 'isolde-fencer', 'armoury',
    'Isolde tosses you a capped foil. “Hold it like a bird. Too hard, it dies. Too soft, it flies.”',
    'Isolde taps your wrist with her foil. “Looser. Good. You remembered.”'),
  simpleDialogue('wren-guild-hall', 'wren-guildmistress', 'tavern',
    'Wren looks you up and down. “Bram says you finish things. The guild pays people who finish things.”',
    'Wren pulls three fresh contracts. “Back for more. Good. The board does not empty itself.”'),
  simpleDialogue('pell-map-room', 'pell-cartographer', 'tavern',
    'Pell unrolls a chart across the table. “New in the region? Then you are standing on things you have not found yet.”',
    'Pell taps a corner of the chart. “You went here. I can tell by the mud. Where next?”'),
  simpleDialogue('juno-outfitters', 'juno-outfitter', 'market',
    'Juno spreads her arms at the wall of gear. “First trip out of town? Let me guess what you forgot.”',
    'Juno points at your belt. “Still carrying my rod. Did it land anything worth the story?”'),
  simpleDialogue('marek-caravanserai', 'marek-caravan-master', 'market',
    'Marek opens his ledger. “Selling? I buy everything the market buys. The caravans are never full.”',
    'Marek finds your page. “Back with goods. Good. The wagons are hungry.”'),
  simpleDialogue('hollis-stockyards', 'hollis-drover', 'farm',
    'Hollis pats a Tuftle’s flank. “New drover? Every trip they make, they could carry more. Let me show you.”',
    'Hollis checks the straps on your creature’s bags. “Holding up. Want another rank?”'),
  simpleDialogue('tamsin-feed-barn', 'tamsin-trapper', 'farm',
    'Tamsin coils a snare around her wrist. “Taming something? Then you will want more than one of these.”',
    'Tamsin counts the snares on your belt. “Used a few, I see. Restock?”'),
  simpleDialogue('kael-arena', 'kael-arena-master', 'arena',
    'Kael draws a line in the sand. “First day? Cross that line only when you are ready to finish the drill you choose.”',
    'Kael studies the old marks beside your boots. “You came back. Good. Today we erase one hesitation.”'),
] as const;

export function dialogueDefinition(id: NpcDialogueId): DialogueDefinition {
  const definition = DIALOGUE_DEFINITIONS.find((dialogue) => dialogue.id === id);
  if (!definition) throw new Error(`unknown dialogue ${id}`);
  return definition;
}
